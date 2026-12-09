# Rescate de San Carlos ePCR 2.0 — Project Review Guide

**Purpose:** prepare to explain *every part* of the project in a demo: what it is, why it exists, how it works, and how the parts talk to each other. Built from a full read of the source on branch `search-page-functionality` (HEAD `3b1d3be`, 2026-12-08), with test counts measured the same day. Where the repo's older docs disagree with the code, **the code wins** and this guide says so.

---

## 1. The project in one page
**What it is.** A ground-up rewrite of the electronic Patient Care Report (ePCR) system for **Rescate de San Carlos**, a volunteer rescue and clinic organization in San Carlos, Sonora, Mexico. Medics and clinic providers fill in a **chart** for each patient encounter, either a **clinic visit** or an **ambulance call**. The old system (Express + Create React App, JWT login) is frozen under `legacy/` for reference. This is a class senior project with the organization as sponsor.

**The four roles**

| Role       | What they can do                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `admin`    | Everything: create/view charts, add notes and attachments, insights, **invite people**, **read the audit log** |
| `provider` | Create charts, view/search charts, add notes and attachments, see insights                                     |
| `board`    | **Insights only** (statistics; no patient charts)                                                              |
| `trainee`  | Fill in the chart form for **practice**: fully validated, then thrown away, never stored                       |

**Features that exist today**
1. **Invite-only accounts.** An admin invites by email; the person gets a single-use link, picks a password (12+ characters), then can log in. The very first admin is created by a command-line script.
2. **Server-side sessions** with an HttpOnly cookie, idle and absolute timeouts, lockout after 5 wrong passwords (15 minutes), a login rate limit, and one identical error for every login failure.
3. **Role-based access** enforced by a *default-deny* guard on the server, mirrored by the menus in the browser (the client only hides things; the server is the authority).
4. **A server-driven "New Chart" form.** The server says which natures of call exist, which sections a given chart needs, and what every field is (type, limits, choices). The React form draws itself from those answers. Bilingual (English/Spanish).
5. **Chart submission** with many business rules, saved **atomically** across up to ~15 tables in one database transaction.
6. **Chart search** (View Charts): fuzzy name matching (SOUNDEX), age matching, nature-of-call matching in either language, incident number, date range, sorting, paging.
7. **Immutable charts + append-only addenda.** A submitted chart can never be edited or deleted; providers can add **notes** (with a reason) and **attachments** (JPEG, PNG, HEIC, PDF, up to 10 MB).
8. **Insights dashboard** (admin/provider/board): nature-of-call counts, ambulance phase times, average clinic visit length per day, patient traffic, with a date range.
9. **Audit log** of logins, failed logins, lockouts, logouts, chart submits, **chart views**, note additions, file uploads and file downloads, readable by admins on an Audit log page.
10. **Light / Dark / Auto theme**, English/Spanish switch (and a saved per-account language), 44 px touch targets (tablets, gloves).
11. **Local draft saving** so an unfinished chart survives a closed tab or lost connection (48 hours, per user, on the device).

**What does NOT exist yet**
Password change/reset flow and admin password reset, role editing for existing users, offline mode and sync, signature drawing (consent is a typed name), CSV/PDF export, a settings page, trend indicators and visit-type/incident-type dashboard filters, automated backups, data migration of the old five years of charts, TLS/encryption-at-rest configuration (a deployment task), the 15-minute idle timeout (it defaults to 120 minutes; see FR/NFR table).

**Tech stack**

| Layer     | Technology                                                           | Why                                                                                               |
| --------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Runtime   | Node 24, TypeScript 7 (strict, ES modules)                           | Type safety across API and web                                                                    |
| API       | **Fastify 5**                                                        | Built-in JSON-schema validation, plugin encapsulation, hooks (used by the guard), good TypeScript |
| DB access | **Kysely** over **mysql2**                                           | Typed SQL builder (not an ORM): SQL-shaped code with compile-time column checking                 |
| Database  | **MySQL 8.4** (Docker)                                               | Sponsor's legacy system was MySQL; relational data                                                |
| Auth      | **bcryptjs** (cost 12), **@fastify/cookie**, **@fastify/rate-limit** | Standard; no native build step                                                                    |
| Mail      | **nodemailer** → **Mailpit** (fake inbox) in dev                     | Safe local email testing                                                                          |
| Uploads   | **@fastify/multipart**                                               | Streaming multipart with size limits                                                              |
| Web       | **React 19**, **Vite 8**, **MUI 9**, **@mui/x-charts**, `dayjs`      | Accessible components, theming, charts                                                            |
| Tests     | **Vitest 5**, Testing Library, jsdom                                 | One runner for both apps                                                                          |
| Lint      | **oxlint**                                                           | Fast                                                                                              |
| CI        | GitHub Actions                                                       | Typecheck, lint, migrations against real MySQL, tests with a 70% coverage gate                    |

---
## 2. Architecture: how everything talks to everything
### 2.1 The whole system

```
 Browser (React + Vite dev server, http://localhost:5173)
   |  fetch("/api/...")      cookie: rescate_session (HttpOnly, sent auto)
   v
 Vite dev proxy   -- strips the "/api" prefix, forwards to http://localhost:3000
   v
 Fastify app (127.0.0.1:3000)
   |  1. CORS (one allowed origin, credentials on)
   |  2. cookie plugin
   |  3. GUARD  (onRoute: route must declare public|permission;  
   |             onRequest: session + role + Origin)
   v
 Routes        src/http/routes/*     HTTP in/out, schema validation, status 
   |                                 codes. Nothing else.
   v
 Services      src/services/*        business rules, validation, orchestration
   v
 Repositories  src/repositories/*    the ONLY place SQL lives (Kysely)
   v
 MySQL 8.4 (Docker, named volume)    26 tables, built by numbered migration files

 Side systems:  
 Mailpit (SMTP :1025, inbox UI :8025)
 attachment files on local disk (StorageService)
 
 Pure logic:    src/domain/*  (types, section registry, labels, incident 
                               numbers) used by services/repos, no HTTP, no SQL
```

### 2.2 The layering rule 

**Routes know HTTP. Services know rules. Repositories know SQL. `domain/` knows neither.** Each layer only calls the layer below it.

Consequences:
- A rule change ("a clinic chart needs a provider") touches only `ChartService.ts`.
- A table change touches only a repository and `db/types.ts`.
- Any layer can be swapped for a fake in tests, so most tests need no database.

### 2.3 Dependency injection by factory functions

Every repository and service is built by a `createXxx(deps)` function that *receives* what it needs, for example `createChartService({ charts, patients, users, traumaCauses, storage })`.
**`src/main.ts` is the only place that builds the real objects and wires them together** (the "composition root"). Tests call the same factories with fakes. 

Wiring order in `main.ts`: 
database connection → mail transport + `MailService` → `UserRepository` → `AccountService` (setup links last 24 h) → `AuditRepository` → `SessionRepository` → `AuthService` (idle/absolute from config, 5 attempts, 15-minute lock) → `ChartRepository` → `ReportService` → `PatientRepository` → `TraumaCauseRepository` → local file `StorageService` → `ChartService` → `AddendumRepository`/`AddendumService` → `AttachmentRepository`/`AttachmentService` → `AuditService` → `buildApp(...)` → registers `/reports` routes → deletes expired sessions now and hourly → listens on `127.0.0.1`.

### 2.4 How a request travels 
1. Browser code calls `fetch("/api/<path>")`. The cookie rides along automatically.
2. Vite's proxy removes `/api` and forwards to the API (in dev). The browser therefore sees **one origin**, which is why cookies "just work" and CORS is a second line of defense, not the main path.
3. Fastify runs CORS and the cookie parser, then the **guard's `onRequest` hook**:
   - for data-changing methods (POST/PUT/PATCH/DELETE): if an `Origin` header exists and is not exactly the configured origin → **403**;
   - public route (login, logout, me, setup)? allow;
   - read the `rescate_session` cookie; none → **401**;
   - `AuthService.authenticate(token)`: finds the session (joined to its user in one query), kills it if the user was deactivated, the 12-hour absolute limit passed, or the idle limit passed; otherwise refreshes `last_used_at`; no live session → clear cookie and **401**;
   - the route's declared permission vs. the user's role (`permissions.ts`) → **403** if missing;
   - otherwise attach `request.currentUser`.
1. Fastify validates the route's JSON schema (and coerces types: path ids become real integers); bad input → **400** 
2. The **route handler** translates HTTP to a service call and the service result back to a status code. It takes identity from `request.currentUser`, never from the body.
3. The **service** applies business rules and calls repositories.
4. The **repository** runs SQL through Kysely (parameterized).
5. The response travels back; the web `request()` helper turns non-OK answers into an `ApiError` and reports any 401 to the whole app.

### 2.5 How the frontend pieces talk to each other
```
 main.tsx ──(path is /setup?)──> SetupPage (outside the signed-in shell)
     └─────────────────────────> App
 App  (owns: language, theme preference, session = undefined | null | Session)
   ├─ session undefined  -> spinner         (while GET /api/auth/me is in flight)
   ├─ session null       -> LoginPage       (POST /api/auth/login via   
   ├                                        auth/api.ts)
   └─ session present    -> AppContent (key = user_id so a new user starts clean)
        ├─ NavBar  (language switch, theme toggle, nav menu, 
        |           account menu from useAppMenus)
        ├─ view = 'chart'    -> ChartFormPage        (chartForm/*)
        ├─ view = 'lookup'   -> ChartBrowser         
        |                        -> opens ChartDetailDialog -> ChartAddenda
        ├─ view = 'insights' -> DashboardPage (lazy) -> 4 chart cards
        ├─ view = 'audit'    -> AuditPage (lazy, admins)
        ├─ view = 'invite'   -> InvitePage (lazy, admins)
        └─ view = 'none'     -> "no pages for your role"
 Cross-cutting hooks between modules:
   auth/unauthorized.ts - tiny publish/subscribe: 
        any module reports "I got a 401" -> App wipes local data and shows login
   auth/localData.ts      wipes cached patient data on sign-out
   chartForm/draft.ts     localStorage draft, tagged with the owner's user id
   theme/*                MUI theme from one token file; 
						  light/dark resolved from a data attribute or the OS
```
There is **no router library**. The app has a handful of views driven by permissions held in state; only `/setup`, `/invite` and `?view=` are read from the URL.

### 2.6 Single sources of truth (each concept lives in exactly one place)

| Concept                      | Where                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Who may do what              | `apps/api/src/http/permissions.ts` (the browser receives the list at login, so it cannot drift) |
| Which sections a chart needs | `apps/api/src/domain/sections.ts` (the "section registry")                                      |
| Field names, types, limits   | `apps/api/src/http/submissionParser.ts` (it also generates `GET /form/fields`)                  |
| Nature-of-call names (EN/ES) | `apps/api/src/domain/natureLabels.ts` (the DB stores the **code**)                              |
| Table types                  | `apps/api/src/db/types.ts`                                                                      |
| Colors and fonts             | `apps/web/src/theme/tokens.ts`                                                                  |
| Env variables                | `apps/api/src/config/index.ts` (only file that reads `process.env`)                             |

---
## 3. Repo map

```
rescate_senior_project/
├── .env.example            template for the root .env (shared by Docker Compose │                           AND the API)
├── docker-compose.yml      MySQL 8.4 (named volume db_data, healthcheck) + 
│                           Mailpit v1.32.0
├── .github/                workflows/main.yml (CI), pull_request_template.md, 
│                           dependabot.yml
├── README.md               short setup guide
├── repo-map.md             a file-by-file map 
├── apps/
│   ├── api/                Fastify API
│   │   ├── migrations/     0001 ... 0012 numbered SQL files (run in order on an 
│   │   │                   EMPTY database)
│   │   ├── seeds/          001 (4 patients, 16 charts), 002 (demo insights: 48 
│   │   │                   patients, ~460 charts)
│   │   ├── scripts/        create-admin.ts, write-form-fields-fixture.ts
│   │   ├── src/            main.ts, config/, db/, domain/, http/, 
│   │   │                   repositories/, services/
│   │   └── test/           48 test files (+ support/fakeDb.ts)
│   └── web/                React app
│       ├── src/            App, NavBar, AppMenus, LoginPage, ChartBrowser, 
│       │                   chartBrowse + folders
│       │                   account/ addenda/ audit/ auth/ chartForm/ 
│       │                   components/ insights/ layout/ theme/
│       └── test/           14 test files + fixtures/formFields.json
└── legacy/                 read-only legacy system;
```

Empty placeholder folders also exist under `apps/api/src` (`infrastructure`, `jobs`, `security`, `http/middleware`) and `apps/web/src` (`features/*`, `i18n`, `offline`, `api`, `app`). They are planned structure, **not features**. Do not explain them as built.

---
## 4. Requirements traceability (FR1–FR31, NFR1–NFR15)

**Legend:** DONE = implemented and covered; 
PARTIAL = part of the requirement exists; 
NOT BUILT = not in the code. "Where" points to the file(s) to open if asked.

### 4.1 Level 1 functional requirements

| ID | Requirement (short) | Status | What exists and where | Gap / what to say |
|---|---|---|---|---|
| **FR1** | Login required; each user has a role | **DONE** | `routes/auth.ts`, `AuthService`, `guard.ts`, four roles in `db/types.ts`, `LoginPage.tsx`. Tests: `authService.test.ts`, `authRoutes.test.ts`, `guard.test.ts`, web `auth.test.tsx` | Demo: log in as each role. |
| **FR2** | Role-based privileges; unauthorized access gets "access denied" and data is protected | **DONE** | One permission table `permissions.ts`; default-deny guard (app will not start if a route lacks a declaration); 401/403 JSON errors; menus hide pages. Tests: `permissions.test.ts` (pins the matrix), `guard.test.ts`, `auditRoutes.test.ts` | "Admin can see all and has extensive settings" → there is **no settings page** yet (permission `settings.manage` exists, no routes). Provider "sees all" except admin-only pages (invite, audit). Board: insights only. Trainee: new chart only. |
| **FR3** | Admin creates/edits accounts with a role; email sends setup link; **link expires within 10 min**; admin can change roles | **PARTIAL** | Create + email: `POST /users/invite` → `AccountService.invite` → `MailService.sendSetup` (EN/ES). Single-use, hashed token in `user_tokens`. `InvitePage.tsx`, `SetupPage.tsx`. User can log in right after setup | **Link currently lives 24 hours** (`SETUP_LINK_MINUTES = 1440` in `main.ts` and `create-admin.ts`), not 10 minutes; it is a one-number change. **No route or page to edit/change an existing user's role.** Re-inviting an unfinished account re-sends a fresh link. |
| **FR4** | Everyone changes own password via email link; admins reset anyone's; link expires in 10 min | **NOT BUILT** (plumbing exists) | `user_tokens` already supports `purpose = reset`; `MailService.sendReset` exists and is unit-tested; `UserRepository.saveToken/consumeToken` are reusable | No route, no page. The login page says to contact an administrator. Be upfront; explain the reusable pieces. |
| **FR5** | Separate clinic-visit and ambulance-call workflows | **DONE** | First screen is Clinic vs Ambulance; separate DB tables `clinic_visits` / `ambulance_calls`; separate field sets; 4 natures are clinic-only; sections allowed per call type in `domain/sections.ts`; `vehicle_accident` is ambulance-only | |
| **FR6** | Only fields relevant to the visit type are shown | **DONE** | Server-driven: `GET /form/definition` returns required/allowed sections for call type + nature + checkboxes; short form for 10 natures; `FieldInput` draws only what is described | Tests: `sections.test.ts`, `chartService.test.ts`, web `chartForm.test.tsx`. |
| **FR7** | Providers create, edit, save, search charts; addenda follow PCRs | **DONE** (edit = addenda by design) | Create/save: `POST /charts`. Search: `GET /charts/search`. Addenda: notes + attachments on submitted charts | "Edit" is replaced by FR12's rule: no edits, only addenda. |
| **FR8** | English and Spanish with a toggle | **DONE (review needed)** | EN/ES switch in `NavBar`; every page has an `{en, es}` copy table; option labels by code; account saves `language_preferred` and login switches to it; emails sent in the chosen language; a test fails if a field/section/choice lacks an EN or ES label | Spanish wording has **not been reviewed by fluent providers** (open question). Server's fallback `message` is English; the web translates by stable error **code**. |
| **FR9** | Responsive on desktop and tablet | **DONE (not formally tested)** | MUI responsive grids, 44 px touch targets, sidebar moves below the form on small screens, native date pickers | No browser/device end-to-end tests; checked by hand. |
| **FR10** | Five years of legacy data migrated with no loss; backup before schema change | **NOT BUILT** (safety net built) | `charts_v1_archive` table (untouched JSON copy of legacy rows, unique on entity + legacy id), `LegacyArchiveRepository` with tests, `charts.legacy_chart_id` unique column | No migration tool run, no automated backup step. PR template asks for a backup. |
| **FR11** | Secure storage: encryption in transit and at rest, **access logging**; HIPAA/NOM-024 aligned | **PARTIAL** | **Access logging is done**: `audit_log` records logins, failed logins, lockouts, logouts, chart submits, **chart views**, notes, uploads, downloads with user, time, IP, user agent; admin-only `GET /audit` + Audit log page. Bcrypt hashing, hashed session/invite tokens, no patient data in audit details, patient contact fields never returned, API bound to localhost | **TLS and encryption at rest are deployment settings, not in this repo** (API speaks HTTP on localhost; cookie `Secure` flag turns on with `NODE_ENV=production`). Say "design is ready; production hosting config pending." |
| **FR12** | No editing of charts; addenda/notes after submission | **DONE** | There is no update/delete code path for charts, notes or attachments. Notes/attachments require the chart to be **submitted** (409 otherwise). Add-only repositories. Tests: `addendum*.test.ts`, `attachment*.test.ts` | Key demo point. |
| **FR13** | In-progress charts auto-saved to a cache and only pushed to the DB on submit; return within 5 min and it is still tied to the provider | **PARTIAL (device-local)** | `chartForm/draft.ts`: saved to browser `localStorage` on every change, **owned by the user id**, expires after **48 hours** (longer than 5 min), Resume/Discard prompt, nothing hits the DB until Submit | Cache is on the **device**, not server-side: it does not follow the user to another device, and files are not kept. Wiped only on submit/discard/expiry/other user signs in. |

### 4.2 Level 2 functional requirements

| ID | Requirement (short) | Status | Notes |
|---|---|---|---|
| **FR14** | Complete PCRs offline | **NOT BUILT** | Only local drafts; submit needs a connection. `apps/web/src/offline/` is an empty placeholder. |
| **FR15** | Offline sync + conflict flagging | **NOT BUILT** | Schema has `charts.needs_review` reserved for it; nothing writes it. |
| **FR16** | Consent/AMA forms signable on a tablet, EN/ES, attached to chart | **PARTIAL** | Consent forms in EN/ES exist as `chart_forms` rows (signer name, language, text version, witness for AMA); **signature is a typed name**. Backend/DB already support PNG signature images stored as attachments; the web form does not send them yet. |
| **FR17** | Attach images before saving, with size/type limits | **DONE** | "Notes & attachments" step (`ChartExtras.tsx`) sends multipart with the chart; also after submit via the addenda panel. JPEG/PNG/HEIC/PDF, 10 MB, max 10 files at submit, real type by magic bytes. |
| **FR18** | Dashboard filters (date range, visit type, incident type) + meaning (trends, summaries) | **PARTIAL** | Date-range filter with default last 7 days, empty states, overall averages. **No visit-type or incident-type filters, no trend indicators or plain-language summaries yet.** |
| **FR19** | Metrics refined with sponsor and board | **IN PROGRESS** | Four metrics exist; refinement is a process item. |
| **FR20** | Export reports/charts (PDF/CSV) | **NOT BUILT** | `ChartCard`'s header mentions CSV/PDF but the export strings are commented out in `insights/copy.ts`. |
| **FR21** | Follow HIPAA and NOM-024-SSA3-2012 | **PARTIAL** | Controls in place: access control, audit trail, immutability, data minimization. Formal compliance review and hosting controls pending. |
| **FR22** | Sidebar with important timestamps and call reference info | **DONE** | `SummarySidebar.tsx`: call type, nature, patient, encounter/arrival times, transport times, AMA badge; click-to-edit, shares state with the tabs; "Now" buttons. |
| **FR23** | Trainee role for practice | **DONE** | Trainee runs the full validation; `ChartService` returns `practice_discarded`; nothing (patient, chart, files) is stored. |
| **FR24** | Light/dark mode | **DONE** | Auto/Light/Dark toggle; `theme/tokens.ts` has per-mode roles; saved in `localStorage`. |

### 4.3 Level 3 functional requirements (all future work)

| ID | Status | Notes |
|---|---|---|
| FR25 native apps | NOT BUILT | |
| FR26 extra accessibility modes | NOT BUILT | Dark mode and 16 px base font exist; no high-contrast or dyslexia font. |
| FR27 automated trend alerts | NOT BUILT | |
| FR28 open-source packaging | NOT BUILT | Config is centralized via env vars, which helps. |
| FR29 more languages | NOT BUILT | Each page uses an `{en, es}` table, so a third language is additive but wide. |
| FR30 admin-added custom fields | NOT BUILT | The server-driven form makes this feasible: fields are described by data. |
| FR31 medication-name spell check | NOT BUILT | |

### 4.4 Non-functional requirements

| ID        | Requirement (short)                                                                    | Status                           | Evidence / gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------- | -------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NFR1**  | Pages load in ≤ 2 s on 10 Mbps                                                         | **UNMEASURED**                   | Vite production build; dashboard and invite/audit pages are lazy-loaded. No timing test.                                                                                                                                                                                                                                                                                                                                                                                                |
| **NFR2**  | Search ≤ 2 s on 50,000 charts                                                          | **UNMEASURED**                   | Indexes on `charts(encounter_date, chart_id)` and `patients(last_name, first_name)`; count and page queries run in parallel. **But** `LIKE '%token%'` and per-row `SOUNDEX` cannot use those indexes, and only ~460 demo charts exist. Needs a load test with generated data.                                                                                                                                                                                                           |
| **NFR3**  | 25 concurrent users, ≤ 10% slowdown                                                    | **UNMEASURED**                   | Stateless API with DB-backed sessions; default mysql2 pool. Not load-tested.                                                                                                                                                                                                                                                                                                                                                                                                            |
| **NFR4**  | Offline data encrypted, cleared after sync                                             | N/A                              | Offline not built.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **NFR5**  | TLS 1.2+ in transit                                                                    | **DEPLOYMENT**                   | Not configurable in the repo; production should terminate TLS (reverse proxy/host). Cookie `Secure` flag is on in production.                                                                                                                                                                                                                                                                                                                                                           |
| **NFR6**  | Salted slow hash; **≥ 12 characters with special characters**                          | **PARTIAL**                      | bcrypt cost 12 (salted, slow); minimum **12 chars**, max 72 bytes (bcrypt limit); passwords never stored or logged in plain text. **A special-character rule is not enforced.**                                                                                                                                                                                                                                                                                                         |
| **NFR7**  | Sessions expire after **15 minutes** of inactivity                                     | **PARTIAL**                      | Idle timeout is implemented and enforced server-side, but the **default is 120 minutes**. Setting `SESSION_IDLE_MINUTES=15` in `.env` meets it with no code change. (Absolute limit is 12 h.)                                                                                                                                                                                                                                                                                           |
| **NFR8**  | Offline sync with 0% loss; retry and notify                                            | N/A                              | Offline not built. Online saves are one atomic transaction (no partial charts).                                                                                                                                                                                                                                                                                                                                                                                                         |
| **NFR9**  | Daily automated backups; backup before migrations                                      | **NOT BUILT**                    | DB lives in a Docker named volume; no scheduled backup.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **NFR10** | 98% monthly uptime                                                                     | **DEPLOYMENT**                   | Not applicable until hosted.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **NFR11** | WCAG 2.1 AA contrast 4.5:1, base font ≥ 16 px                                          | **DONE (computed, not audited)** | Base font 16 px (`htmlFontSize`/`fontSize` = 16 in `muiTheme.ts`). Computed ratios: body text 13.5:1 light / 13.5:1 dark; muted text 6.4–10.5:1; button text 6.95:1 light / 8.0:1 dark. Error red is now per mode in `theme/tokens.ts`: `#b3261e` in light mode (6.5:1 on white, 6.0:1 on the page background) and `#ff8a80` in dark mode (6.4:1 on the page background, 5.5:1 on cards). Ratios are computed by hand; there is no automated contrast test or full accessibility audit. |
| **NFR12** | ≤ 10 core fields per screen                                                            | **PARTIAL**                      | Sections are split into one step each, and the registry avoids irrelevant fields. But some screens exceed 10: vitals row 19 fields, obstetrics 18, ambulance call block 16. Not enforced by a test.                                                                                                                                                                                                                                                                                     |
| **NFR13** | New volunteer completes a chart within 10 min of training (usability test, ≥ 3 people) | **PROCESS**                      | Trainee practice mode exists to support this; the usability study itself is outside the code.                                                                                                                                                                                                                                                                                                                                                                                           |
| **NFR14** | ≥ 70% backend unit-test coverage, tests in CI on every PR                              | **DONE**                         | `vitest.config.ts` fails the run under 70% (lines, functions, branches, statements) for **both** apps; CI runs on every push and PR. Today: API **703 tests passing** (97 skipped DB-integration tests that need `RUN_DB_TESTS=1`), web **220 passing**.                                                                                                                                                                                                                                |
| **NFR15** | Every PR reviewed by another team member                                               | **PROCESS**                      | PR template has the checklist ("asked a teammate other than the author to review", requirement IDs). Enforcement depends on GitHub branch-protection settings (not visible in the repo).                                                                                                                                                                                                                                                                                                |

### 4.5 Quick "score" you can say

"Level 1 is substantially complete: login, roles, default-deny authorization, clinic/ambulance workflows, server-driven forms, immutable charts with addenda, search, EN/ES, audit logging, drafts. The Level 1 items **not** done are password change/reset (FR4), editing roles (FR3), the 10-minute link expiry, legacy data migration and backups (FR10/NFR9), and deployment-level encryption. Level 2: trainee mode, sidebar, dark mode, attachments and part of the dashboard are done; offline, signatures, exports and dashboard trends are not."

---
## 5. The database
### 5.1 Shape
MySQL 8.4, InnoDB, `utf8mb4`. **26 tables**, built by 12 numbered migrations. Primary keys are named for the table (`patient_id`, `chart_id`, `vital_id`, ...), not just `id`, so joins read clearly.

```
patients 1 ---- * charts 1 ---- 0..1 clinic_visits        (call_type = clinic)
                         1 ---- 0..1 ambulance_calls      (call_type = ambulance)
                         1 ---- 0..1 transports           (when Transport=True)
                         1 ---- 0..1 vehicle_accident, wound_care, obstetrics,  
                                     chart_patient_info, assessments
                         1 ---- 0..* vitals, medications_given,    
                                     procedures_performed, fluid_intake_output,
                                     physical_exam, chart_crew, chart_forms, 
                                     notes, attachments
users 1 ---- * charts (created_by)
users 1 ---- * notes, attachments, chart_crew, sessions, user_tokens, audit_log
trauma_causes 1 ---- * charts (trauma_cause_id)
chart_forms ---> attachments   (signature/witness signature are attachment rows)
charts_v1_archive              (standalone JSON copy of legacy rows)
```

**The core design idea.** Fields every chart shares live in `charts`. Clinic-only and ambulance-only fields live in **their own tables**. Every other part (vitals, medications, wound care, ...) is its **own table keyed by `chart_id`**, and which tables a chart uses depends on call type and nature. Why: a clinic B/P check is not weighed down by dispatch columns, there are no wide mostly-NULL tables (NFR12), and the schema mirrors the code (one table, one section, one writer function). Child tables use `ON DELETE CASCADE`, but **no code path ever deletes a chart**.

### 5.2 Tables by group
**People and access**

| Table | Holds | Key details |
|---|---|---|
| `users` | Staff accounts | `email` required + unique; `role` (`admin/provider/board/trainee`); `language_preferred`; `is_active`; `password_hash` (only `AuthRepository` reads it); `password_set_at` (NULL until setup finished = "invited, not usable"); `invited_by`; `last_login_at`; `failed_login_attempts`, `locked_until`; `certifications`, `phone`, `username`, `name` (name/username/password nullable until setup) |
| `user_tokens` | Single-use setup/reset links | stores the **SHA-256 hash** of the token, never the token; `purpose` (`setup`/`reset`), `expires_at`, `used_at` |
| `sessions` | Login sessions | `token_hash` (SHA-256 of the cookie value, unique), `created_at`, `expires_at`, `last_used_at`; cascade-deleted with the user; index on `expires_at` |
| `audit_log` | Who did what, when, from where | `user_id` (nullable for failed logins with unknown account), `action`, `entity`, `entity_id`, `ip_address`, `user_agent`, `details` JSON, `created_at` |

**Patients and charts**

| Table | Holds | Key details |
|---|---|---|
| `patients` | A person receiving care | All identity fields nullable (unconscious patients, children); `estimated_age` with a CHECK 0..130; `birth_date`; phone/email/home address exist but are **never returned** by repository reads |
| `charts` | What every chart shares | `chart_uuid`, `incident_number` (**unique**), `patient_id`, `created_by`, `nature_of_call` (a **code**), `call_type`, `encounter_date` (DATETIME), `narrative`, `trauma_cause_id`, `is_completed`, `needs_review`, `submitted_at`, `legacy_chart_id` (unique), `created_at` |
| `clinic_visits`, `ambulance_calls`, `transports` | Call-type blocks and transport | PK is `chart_id` itself (one row per chart) |
| `vehicle_accident`, `wound_care`, `obstetrics`, `chart_patient_info`, `assessments` | One-row sections | PK `chart_id` |
| `vitals`, `medications_given`, `procedures_performed`, `fluid_intake_output`, `physical_exam`, `chart_crew`, `chart_forms` | Many-row sections | own id + `chart_id`. `fluid_intake_output` unique on (chart, kind, phase); `physical_exam` unique on (chart, region, side, finding); `chart_crew` requires a user id or a name |
| `notes` | Addendum notes | `chart_id`, `user_id`, `note`, `reason`, `date_added` (set by MySQL) |
| `attachments` | **Metadata** for files | `attachment_uuid` (the public id), `storage_key` (file name on disk, never sent to the client), `file_type`, `original_name`, `size_bytes`, `uploaded_by`, `time_captured`, `uploaded_at` |

**Lookups and safety net**

| Table | Holds |
|---|---|
| `trauma_causes` | 20 causes with `code`, `name_en`, `name_es`, `is_active` (a retired cause stays on old charts but is no longer offered) |
| `procedure_catalog` | Searchable procedure list with FULLTEXT index; **currently empty** |
| `charts_v1_archive` | JSON copy of legacy rows (entity + legacy id unique) for the future data migration (FR10) |

### 5.4 Seeds
- `001_prototype_seed.sql`: **empties `charts` and `patients`**, then inserts 4 patients and 16 charts. These rows store **labels** like "B/P check" in `nature_of_call` (they predate the "store the code" decision) and have no `submitted_at`, so the notes/attachments panel says they can't take notes. It contains real-looking team names/emails (a note in project memory says to replace them with fake data).
- `002_demo_insights_seed.sql`: 48 fictional patients (emails end `@demo.rescate.test`) and ~460 charts (clinic and ambulance, some with transports) dated **relative to the day it runs** so the default "last 7 days" dashboard is full. Safe to re-run (deletes only its own rows). 
- CI loads migrations and only seed `001`.

### 5.5 Types and conventions (`db/types.ts`)
Kysely needs a TypeScript type per table. The file documents how **mysql2** delivers values and how repositories convert: `BOOLEAN` arrives as 0/1; `DECIMAL` arrives as a **string**; `SET` columns arrive as comma-separated strings; `JSON` columns must be **stringified on write**; nullable yes/no columns must keep "not answered" as `NULL` (helper `boolToDb`). 

### 5.6 Time handling caveat
`DATETIME` has **no time zone**. The form sends local wall-clock text (`2026-11-28T10:15`), the parser makes a `Date` in the API machine's zone, mysql2 writes it as local time, and the API replies with ISO text the browser shows in its own zone. This is consistent when the server and users share a zone (one clinic, one site). Reports use **UTC day boundaries**, so a range can shift by the zone offset in other setups. This is documented as an open decision.

---
## 6. Backend deep dive (`apps/api`)
### 6.1 `src/main.ts`: the composition root
sessions are cleaned at startup and **hourly** with an unreferenced timer; the server listens on `127.0.0.1` only; on a listen failure it logs, closes the DB pool and exits with status 1. The `/reports` plugin is registered *after* `buildApp` but still passes through the guard's route check.
### 6.2 `config/index.ts` and `db/index.ts`
`config` has a `required()` helper that throws naming the missing variable for any DB variable, which is why the API "exits naming a missing env variable". It is the only file that reads `process.env`. `createDb` returns a Kysely instance over a `MysqlDialect` with a mysql2 pool (default pool settings).

| Variable | Default | Purpose |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | required | MySQL connection (also feeds Docker Compose) |
| `API_PORT` | 3000 | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | The one allowed browser origin; also the only `Origin` the guard accepts on data-changing requests |
| `ATTACHMENTS_DIR` | `attachments` | Folder for uploaded files |
| `SMTP_HOST/PORT/USER/PASSWORD`, `MAIL_FROM` | Mailpit on localhost:1025 | Outgoing mail |
| `APP_URL` | `http://localhost:5173` | Base of invite links in emails |
| `SESSION_IDLE_MINUTES` | **120** | Idle timeout (set to 15 for NFR7) |
| `SESSION_ABSOLUTE_HOURS` | 12 | Hard session lifetime |
| `NODE_ENV` | | `production` turns on the cookie `Secure` flag; `test` silences the logger |

### 6.3 `http/app.ts`: building the Fastify app
`buildApp(repositories, services, formRoutes)`. Services are **optional** so tests can build a minimal app with fakes and only the routes under test. Registration order matters:

1. **CORS** (`origin: config.corsOrigin`, `credentials: true`) and the **cookie** plugin.
2. **Guard** (only if an `auth` service is supplied; `main.ts` always supplies it).
3. Inline read routes (all go through the guard): `GET /charts` (everything, a prototype leftover), `GET /charts/search`, `GET /charts/:id`, `GET /patients/search`, `GET /patients/:id`, `GET /patients/:id/charts`.
4. Feature route groups: addenda, attachments, accounts, auth, audit, chart form.

Fastify's **JSON schema** validates and coerces: path ids are integers ≥ 1 (so `/charts/abc` is a 400 before any code runs); the search query enforces `q` ≤ 100 characters, `from`/`to` as `YYYY-MM-DD`, `sort` from an enum, `limit` 1–100 (default 25), `offset` ≥ 0. The handler rejects `from > to`, then splits `q` into **up to 8 tokens**. `GET /charts/:id` records a chart-view audit row; `GET /charts/search` does not (it returns names, not charts).

### 6.4 `http/permissions.ts` and `http/guard.ts`: default-deny security

**permissions.ts**: one table, role → permissions. Nine permissions: `chart.create`, `chart.view`, `chart.append`, `insights.view`, `lookup.view` (reference labels with no patient data; every role), `patient.search` (find an existing patient while charting without opening anyone's saved chart), `audit.view` (admin only), `user.invite`, `settings.manage`.

| Permission      | admin | provider | board | trainee |
| --------------- | :---: | :------: | :---: | :-----: |
| chart.create    |   ✔   |    ✔     |       |    ✔    |
| chart.view      |   ✔   |    ✔     |       |         |
| chart.append    |   ✔   |    ✔     |       |         |
| insights.view   |   ✔   |    ✔     |   ✔   |         |
| lookup.view     |   ✔   |    ✔     |   ✔   |    ✔    |
| patient.search  |   ✔   |    ✔     |       |    ✔    |
| audit.view      |   ✔   |          |       |         |
| user.invite     |   ✔   |          |       |         |
| settings.manage |   ✔   |          |       |         |

**guard.ts** does two things:
1. **At route registration (`onRoute`)**: every route must declare `config.public` or `config.permission`; otherwise the app **refuses to start**. A forgotten route can never be accidentally open.
2. **On every request (`onRequest`)**: Origin check for data-changing methods; public routes pass; otherwise cookie → `AuthService.authenticate` → permission check → attaches `request.currentUser`. No cookie or dead session → 401 (and the cookie is cleared); missing permission → 403.

Handlers **never trust client-supplied identity**: `created_by`, note author and uploader come from `request.currentUser`; the chart parser even rejects a `created_by` field.

### 6.5 Complete route table

| Method + path                                   | Permission                 | Purpose                                                               |
| ----------------------------------------------- | -------------------------- | --------------------------------------------------------------------- |
| `POST /auth/login`                              | public (10/min rate limit) | start a session                                                       |
| `POST /auth/logout`                             | public                     | end the session; always 204                                           |
| `GET /auth/me`                                  | public                     | who is logged in + permissions, or 401                                |
| `POST /auth/setup`                              | public                     | finish an invited account using the emailed token                     |
| `POST /users/invite`                            | `user.invite`              | admin invites by email                                                |
| `GET /form/natures`                             | `lookup.view`              | the 21 natures with EN/ES labels, short-form flag, allowed call types |
| `GET /form/incident-number`                     | `chart.create`             | a fresh server-made incident number                                   |
| `GET /form/definition`                          | `chart.create`             | required/allowed sections for a selection                             |
| `GET /form/fields`                              | `chart.create`             | description of every field                                            |
| `GET /form/trauma-causes`                       | `chart.create`             | active trauma causes                                                  |
| `GET /form/staff?role=`                         | `chart.create`             | active staff (the crew picker)                                        |
| `POST /charts`                                  | `chart.create`             | submit a chart (JSON, or multipart with files)                        |
| `GET /charts`                                   | `chart.view`               | all charts (prototype leftover)                                       |
| `GET /charts/search`                            | `chart.view`               | search, filter, sort, page                                            |
| `GET /charts/:id`                               | `chart.view`               | chart summary row (audited as a view)                                 |
| `GET /charts/:id/detail`                        | `chart.view`               | whole chart with every section (audited as a view)                    |
| `GET /patients/search?q=`                       | `patient.search`           | find an existing patient (max 10)                                     |
| `GET /patients/:id`, `GET /patients/:id/charts` | `chart.view`               | patient / that patient's charts                                       |
| `POST /charts/:id/notes`                        | `chart.append`             | add an addendum note                                                  |
| `GET /charts/:id/notes`                         | `chart.view`               | list notes (oldest first)                                             |
| `POST /charts/:id/attachments`                  | `chart.append`             | upload a file                                                         |
| `GET /charts/:id/attachments`                   | `chart.view`               | list attachment metadata                                              |
| `GET /attachments/:uuid`                        | `chart.view`               | download a file (audited)                                             |
| `GET /audit`                                    | `audit.view`               | read the audit log                                                    |
| `GET /reports/dashboard`                        | `insights.view`            | the four insights reports                                             |

**Status codes:** 400 schema/shape; 401 not signed in; 403 not allowed or foreign Origin; 404 unknown id; 409 conflict (email taken, chart not submitted); 413 file too large/too many; 415 unsupported file type; 422 `validation_failed` (with an `issues` list) or `database_rejected_value`; 429 rate limit; 500 `internal_error` (generic message, no internals). Domain errors use **short stable codes** (`chart_not_submitted`) so the web can translate them.

### 6.6 Authentication and sessions (the most security-relevant part)

**Files:** `routes/auth.ts`, `services/AuthService.ts`, `repositories/AuthRepository.ts`, `SessionRepository.ts`, `AuditRepository.ts`.

**Login (`POST /auth/login`)**
1. Route schema: email (format, ≤ 255) and password (1–200 chars). Rate limit **10 requests/minute** (rate-limit plugin registered in an encapsulated scope with `global: false`; only login opts in).
2. If the browser already sent a session cookie, the old session is **logged out first** (no leftover sessions, no session fixation).
3. `AuthService.login`:
   - lowercases/trims the email and loads the account;
   - the account is **usable** only if it exists, has a password hash, has `password_set_at`, and is active;
   - **always runs exactly one bcrypt comparison**, against the real hash or against a lazily created dummy hash, so response time doesn't reveal "no such account";
   - unusable → audit `auth.login_failed` (reason `unusable_account`) and `invalid_credentials`;
   - **locked** (`locked_until` in the future) → audit (`locked`) and fail even with the right password;
   - wrong password → increments the DB counter; at **5 failures** sets `locked_until = now + 15 min`, resets the counter, audits `auth.account_locked`; always audits `auth.login_failed` (`bad_password`);
   - success → 32 random bytes (`base64url`) as the token; only its **SHA-256 hash** goes into `sessions` with `expires_at = now + 12 h`; failure counters reset; `last_login_at` set; audit `auth.login`.
4. Every failure returns the same `401 { error: "invalid_credentials" }`.
5. The cookie `rescate_session`: `httpOnly`, `sameSite: lax`, `path: /`, `secure` in production, expires at the absolute limit. Response has `Cache-Control: no-store`. The body is `{ user, permissions }`, where permissions come straight from the permission table.

**Per-request check (`authenticate`)**: one query returns the session joined to its user. It is treated as dead if the user was deactivated, `now >= expires_at`, or `now - last_used_at` exceeds the idle limit (default 120 min). Dead sessions are deleted. Live sessions get `last_used_at` refreshed (sliding idle window capped by the absolute limit). Because the user row is joined every time, **deactivating a user kills their session immediately**.

**Logout** deletes the session row and audits `auth.logout`; the route always clears the cookie and returns 204. **`GET /auth/me`** is how the page learns on load whether someone is signed in.

**Why sessions instead of JWT** (the legacy system used JWT): instant revocation, deactivation works immediately, idle timeout is enforceable, nothing sensitive lives in the browser (an opaque random id), and a database leak exposes only hashes that can't be replayed as cookies.

### 6.7 Accounts: invite and setup (`AccountService`, `accounts.ts`, `UserRepository`, `MailService`)

1. **Admin invites** (`POST /users/invite`): body `{ email, role, language }` (schema-validated). `AccountService.invite(invitedBy, request)`: normalizes email; existing user **with** a password → `409 email_taken`; existing **without** → sends a fresh link (`200 { resent: true }`); new → creates the user (email, role, language, `invited_by`), sends the link (`201 { resent: false }`).
2. **The link**: random 32-byte token; only its SHA-256 hash is stored in `user_tokens` (purpose `setup`, expires in **24 h**); the URL is `APP_URL/setup?token=...`; the email is sent in the language the admin chose.
3. **Setup** (`POST /auth/setup`, public): token, name (required), optional username/phone, password. Rules: **≥ 12 characters and ≤ 72 bytes** (bcrypt ignores bytes past 72, so more would be silently ignored). The token is **consumed atomically** with a single conditional UPDATE (matching hash, purpose `setup`, not used, not expired); exactly one updated row means valid, so tokens are single-use even with two simultaneous clicks. Then bcrypt cost 12 hashes the password and the user row is completed (`password_set_at` set, which is what makes the account usable for login).
4. **First admin**: `scripts/create-admin.ts` reuses the same invite flow with `invitedBy = null`; it refuses if a login-capable admin already exists unless `--force`. No password is typed or stored by the script.
5. **MailService** is the only code that sends email: `sendSetup` and `sendReset` (reset has no route yet), EN/ES text, `formatDuration` turns 1440 minutes into "24 hours"/"24 horas".

### 6.8 Chart form lookups and the section registry

`routes/chartForm.ts` registers the lookups. `GET /form/definition` validates every query value (known call type, known nature, `true`/`false` flags; bad input → `400 invalid_request` with `issues`), then `chartService.describeForm(...)` returns `{ uses_full_chart, has_short_form, required_sections, allowed_sections, requires_trauma_cause }`. The web asks again **whenever the nature or a checkbox changes**.

**Section registry (`domain/sections.ts`)** records for each section: its table, one-or-many rows, which call types allow it, and **when it is required** under the short tier and the full tier. A requirement is `always`, `never`, `if_transport`, `if_vehicle_accident`, or a list of natures. `requiredSections(callType, nature, options)` returns the required list (an AMA returns only `consent_forms`); `allowedSections(callType)` returns what may be present. **Allowed but not required = an optional extra** the user may add.

- **21 natures**: `bp_check, injection, cardiac, ob, pulmonary, trauma, minor_wound, suture_removal, significant_injury_or_illness, medical_other, abd_pain, stroke, cardiac_arrest_death, seizure, diabetic_problem, mental_health, drugs_alcohol, wound_check, nausea_vomiting, heat_injury, cold_injury`.
- **4 clinic-only** natures: `bp_check, injection, minor_wound, suture_removal`.
- **10 short-form** natures (the 4 above plus `abd_pain, mental_health, drugs_alcohol, diabetic_problem, wound_check, nausea_vomiting`).
- `usesFullChart`: ambulance → always full; a nature without a short form → full; otherwise whatever `full_chart` says (the web always sends false; its "Show all sections" box only reveals optional sections).

Examples (all also require `crew`, `consent_forms` and the call block):

| Chart | Required sections beyond those |
|---|---|
| Clinic B/P check (short) | `vitals` |
| Clinic injection (short) | `chart_patient_info`, `medications_given` |
| Clinic minor wound / suture removal / wound check (short) | `wound_care` |
| Clinic abd pain (short) | `chart_patient_info`, `vitals`, `physical_exam` |
| Clinic mental health / drugs-alcohol / nausea-vomiting (short) | `chart_patient_info`, `vitals` |
| Clinic diabetic problem (short) | `chart_patient_info`, `vitals`, `medications_given` |
| Any ambulance chart, or clinic chart of a non-short nature (full) | `chart_patient_info`, `vitals`, plus `obstetrics` for `ob`, `vehicle_accident` if ticked, `wound_care`/`medications_given`/`physical_exam` only for natures that demand them |
| Transport ticked | adds `transport` (five fields then required) |
| AMA | **only** `consent_forms` |

### 6.9 `http/submissionParser.ts`: shape-checking the JSON
Turns "whatever JSON the browser sent" into a **typed `ChartSubmission`** or a precise list of issues. It checks **shape**, not business rules.
- A declarative **field spec** table defines every field of the clinic block, ambulance block, new patient, options and each section: `kind` (string, int, uint, number, boolean, datetime, date, json, enum, list), `required`, `min`, `max`, `maxLength`. Builder helpers keep it compact.
- **The same table feeds `describeFields()`**, which is what `GET /form/fields` returns, so the parser and the form can't disagree. A test checks the web's saved copy equals the real description.
- It rejects unknown keys (`unknown_field`), reports errors with a **dotted path** (`sections.vitals.0.heart_rate`) so the form can highlight the exact input, and treats null/empty/missing as "no answer".
- Dates: a date-only string becomes **noon local time** (no time zone can shift it a day); impossible dates like Feb 31 are rejected.
- `parseSubmission` rejects `created_by`, requires `call_type`, `nature_of_call`, `encounter_date`, accepts `narrative` (max 60,000), `trauma_cause_id`, `incident_number`, `patient` (**either** `{patient_id}` **or** `{new_patient: {...}}`), the call block, each section, and `options`.

### 6.10 `services/ChartService.ts`: every business rule

`submit(actor, submission, extras)`:
1. **Role gate**: `board` and unknown roles → `ForbiddenError` (403).
2. **Validate**, collecting **all** issues (each `{ field, code, message }`):
   - known nature and call type; a clinic-only nature on an ambulance chart → `not_allowed_for_call_type`;
   - `incident_number`, if present, must match the exact server pattern (a person can't invent one);
   - valid `encounter_date`; **narrative required**;
   - the call block exists (ambulance needs `call_category` = scene or transfer);
   - **patient**: exactly one of existing/new; an existing id must exist; **a birth date or an estimated age is required**; birth date not in the future; estimated age an integer 0–130;
   - sections **not allowed** for this call type → `not_allowed`; sections **required** by the registry must be present and non-empty → `required`;
   - **consent/AMA forms**: signer name, `signed_at`, language `en/es`, text version ≥ 1; an **AMA needs a witness**; on AMA, care sections (meds, procedures, wound care, fluids) → `not_allowed_with_ama`;
   - **transport ticked**: five fields required (destination, in-transport, arrive, transfer of care, transferred-to-doctor);
   - **medications**: each needs a name and an administration time;
   - **crew**: every user id must exist (`not_found`) and be active (`inactive`); a **clinic chart with a crew must include a provider or admin** (`provider_required`; AMA needs no crew);
   - **trauma cause**: required for `trauma`; if given must exist and be active;
   - **notes/files sent with the chart**: ≤ 20 notes of ≤ 5,000 chars; ≤ 10 files; each non-empty, ≤ 10 MB, and a real JPEG/PNG/HEIC/PDF by magic bytes.
3. Any issue → `ValidationError` → route returns `422 { error: "validation_failed", issues }`.
4. **Trainee** → returns `{ status: "practice_discarded" }` (200). Nothing stored.
5. **Admin/provider save**:
   - files go to **storage first** (under server-made `<uuid>.<ext>` names), notes get the fixed reason "Entered with the chart";
   - `toNewChart` drops the checkboxes and sets `created_by` from the logged-in actor;
   - `charts.insertSubmitted(...)` in a **retry loop**: on a duplicate-key error (1062) a new incident number is generated and the whole transaction retried (up to 5 attempts);
   - if saving fails for any reason, stored files are **removed**, so no orphan files remain.
6. Returns `{ status: "saved", chart_id, chart_uuid }` (201). `newIncidentNumber()`, `listNatures()`, `describeForm()` are the helpers the lookup routes call.

**Route-level error handling** (`chartForm.ts`): `ValidationError` → 422; `ForbiddenError` → 403; specific MySQL errors (NULL violation 1048, out-of-range 1264/1265, bad value 1292/1366/1406, FK 1452, check constraint 3819) → `422 database_rejected_value` with a logged warning (means a check the service missed); anything else → logged, `500 internal_error` with a generic message (**no internals or patient data leak**).

**Multipart submit**: `POST /charts` lives in its own scope with `@fastify/multipart` (10 MB per file, max 10 files, max 2 non-file fields). A multipart request carries the chart JSON in a field named `chart` plus files; an optional top-level `notes` list is pulled out before the strict parser sees it. Too-large files → 413 `file_too_large`; too many → 413 `too_many_files`.

### 6.11 Persistence: `repositories/chart/*`
- **`insertSubmitted.ts`**: `assertWritable` double-checks no disallowed section; the chart UUID is generated in the app; then **one transaction**: create the new patient if needed → insert `charts` (`is_completed = 1`, `submitted_at = now`) → write the call block, crew, vehicle accident, patient info, vitals, medications, wound care, obstetrics, transport, procedures, fluids, physical exam, assessments, consent forms → notes → attachments → **the `chart.submit` audit row in the same transaction**. Any failure rolls back everything (no half-saved chart, no orphan patient, no audit row for a failed attempt).
- **`sectionWriters.ts`**: one small writer per section. Rules: missing optional field → `NULL`; nullable yes/no keeps "not answered" as `NULL`; many-row writers return early on an empty list (Kysely rejects zero-row inserts); required-by-DB fields throw a clear error first; SET columns joined with commas; JSON stringified. `writeConsentForms` also creates attachment rows for signature images when signature keys are supplied (web doesn't send them yet).
- **`readChart.ts`**: one "head" query joins `charts`, `patients`, `users` (creator name), `trauma_causes`; then **15 section queries run in parallel**. `fromRow` **drops nulls**, converts DECIMAL strings to numbers, 0/1 to booleans, SET strings to arrays. Consent signatures are exposed only as attachment UUIDs. Returns `undefined` if not found.
- **`ChartRepository.ts`**: `listCharts`, `searchCharts`, `getChartById`, `listChartsByPatientId`, `insertSubmitted`, `findById`, `findByUuid`, and the three **report queries**.

### 6.12 Chart search (`ChartRepository.searchCharts`)
The text is split into up to 8 tokens; a chart must satisfy **all tokens (AND)**. A token of 1–3 digits matches the patient's **age** (`COALESCE(TIMESTAMPDIFF(YEAR, birth_date, CURDATE()), estimated_age)`, so a real birth date wins). Any other token matches if first/last name, `nature_of_call` or `incident_number` contains it (`LIKE`), **or** it appears (accent-insensitive) in a nature's English or Spanish label and the chart's nature code is in that set, **or** (token ≥ 3 chars) `SOUNDEX` of first/last name equals SOUNDEX of the token (phonetic: "Jon" finds "John"). LIKE wildcards in user input are **escaped**. Dates: `from` ≥ midnight, `to` **inclusive**. Sort by date or name, always tie-broken by `chart_id desc` for stable paging. A parallel `COUNT(*)` gives the total for "Showing 25 of 140".

### 6.13 Patients
Reads return only **public columns** (id, names, birth date, estimated age, gender): never phone, email or address. `searchByName(tokens)` powers the "existing patient" picker (same token rules; at least one name; max 10). `insertPatient` works on any Kysely handle so it runs standalone or inside the chart transaction. `create` and `findCandidates` exist but aren't wired to any route.

### 6.14 Addenda
**Notes** (`addenda.ts` → `AddendumService` → `AddendumRepository`): body `{ note (1–5000, must contain a non-space), reason (1–255) }`. The chart must **exist** (404) and be **submitted** (409 `chart_not_submitted`). Author is the logged-in user, `date_added` is set by MySQL, and the **note and its `chart.note_added` audit row are saved in one transaction** (the audit row holds only the note id, never the text). No edit or delete exists.

**Attachments** (`attachments.ts` → `AttachmentService` → `AttachmentRepository` + `StorageService`):
- Upload: one multipart `file`, optional `?time_captured=`. Checks in order: chart exists, submitted, ≤ 10 MB, non-empty, **real type from the first bytes** (JPEG `FF D8 FF`, PNG 8-byte signature, PDF `%PDF-`, HEIC via the `ftyp` brand). A renamed `.exe` gets 415.
- The stored file name is a **server-made random UUID** + extension; the DB row has a **different** UUID (the one the web uses), so guessing a URL means guessing a random UUID.
- Order: write the file → insert the row (with its audit row in one transaction); if the insert fails, **delete the file**.
- Listings strip `storage_key` and the numeric id.
- Download (`chart.view`): UUID format-checked; the **audit row is written first and its failure is not caught**, so no file is ever sent without a record; headers `Content-Type` from the DB, `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- **StorageService** is an interface (`save`, `read`, `remove`); the local implementation validates keys against a strict UUID+extension pattern (no `../`), uses the `wx` flag (never overwrite). **Cloud storage later = one new implementation; nothing else changes.**

### 6.15 Insights (`ReportService`, `reportRoutes`)
`GET /reports/dashboard?startDate&endDate` (`insights.view`): unknown query params rejected, dates must be `YYYY-MM-DD`, default **last 7 days including today**, max 366 days; a reversed/over-long/impossible range → `400 { message }`. `getDashboard` runs four builders in parallel from three read-only repository queries.

| Report | Source | Calculation |
|---|---|---|
| **Nature of call** | `charts.nature_of_call` in range | count per nature (blank → "Unspecified"), sorted by count desc then name |
| **Ambulance average times** | `ambulance_calls` joined to charts in range | four phases: Dispatched→Enroute, Enroute→Arrive, Arrive→Patient contact, Patient contact→Depart; average minutes (1 decimal), skipping runs with a missing or out-of-order timestamp; reports `sampleSizes` and `totalRuns` |
| **Average patient (visit) time** (`providerTime`) | `clinic_visits` by `intake_time` | minutes between intake and discharge, averaged **per day** (days with none are `null` so the line has gaps); overall average and completed-visit count |
| **Patient traffic** | `clinic_visits` | clinic intakes per day plus total (it counts **clinic** visits only) |

All ranges are half-open `[from, to)` and use **UTC day boundaries** (see 5.6). The service never touches the DB directly; it receives an injected repository, which is why it has a clean unit test with a fixed clock.

### 6.16 Audit log
- **Writer** `auditWriter.insertAuditEvent`: validates action/entity/entity-id lengths, truncates IP and user agent to the column size (a long header can't cause the audit write to fail), stringifies `details`. Header warning: **never put patient information in `details`**.
- **Events recorded**: `auth.login`, `auth.login_failed`, `auth.account_locked`, `auth.logout`; `chart.submit`, `chart.view` (opening `GET /charts/:id` or `/charts/:id/detail`), `chart.note_added`, `chart.attachment_added`, `chart.attachment_downloaded`. Chart events use `entity = chart` and `entity_id = chart id`, so one filter shows a chart's whole history.
- **Atomicity**: submit, note, and upload write their audit row **inside the same transaction** as the action. A **download** and a **view** are not writes, so the service/route records the event first and does not catch a failure: if the audit write fails, the chart or file is not sent ("no patient data is served without a record"). `chartViewAudit.ts` implements the view rule; a chart that doesn't exist is not logged.
- Trainee practice charts are discarded and therefore not audited. Search lists, notes lists, attachment lists, and `GET /patients/...` are not audited.
- **Reading**: `GET /audit` needs `audit.view` (admin only) and `AuditService` checks the admin role again (defense in depth). Filters `user_id`, `action`, `entity`, `entity_id`, `from` (inclusive), `to` (exclusive), `limit` (≤ 200), `offset`; newest first, joined to the user's name. The comment recommends the production DB user have only INSERT and SELECT on this table.
- `origin.ts` (`originOf`) reads the IP and browser from the request so routes can hand them to services (services never see the HTTP request).

### 6.17 Built ahead of need (not wired to a route or only used by a script)
`LegacyArchiveRepository` (for the data migration), `UserRepository.listProviders`, `PatientRepository.create/findCandidates`, `MailService.sendReset`, `SessionRepository.deleteAllForUser`, `AuthRepository.hasLoginAdmin` (used by `create-admin`). Each has its own tests.

---

## 7. Frontend deep dive (`apps/web`)

### 7.1 Boot and routing
`index.html` has one `<div id="root">`. `src/main.tsx` reads `window.location.pathname` once: **`/setup`** renders `SetupPage` (wrapped in `ThemeBridge`, with the `?token=` from the email link); anything else renders `<App />`. Everything else is **view state**, not URLs.

**`App.tsx`** has two layers:
- **`App`** (wrapper) holds `language`, the theme preference, and the **session**: `undefined` (still asking), `null` (nobody), or a `Session`. On mount it calls `fetchSession()` (`GET /api/auth/me`) and, if signed in, switches to the account's **saved language**. While waiting it shows a spinner; no session → `LoginPage`; session → `AppContent`. It also: removes an unfinished chart draft belonging to a **different user** (`dropDraftOfOtherUser`); subscribes to `onUnauthorized` so **any 401 anywhere** wipes cached local data and returns to the login page with "your session ended"; handles login and logout.
- **`AppContent`** (the signed-in shell) holds the `view`: `lookup | chart | invite | insights | audit | none`, plus the chart open in the detail dialog. The **initial view**: `/invite` if the user may invite, else `?view=` if they have that permission, else the first page their role allows (create → New Chart; view → View Charts; insights → Insights; else a "no pages for your role" notice). It renders `NavBar`, the page and `ChartDetailDialog`, and has `key={user_id}` so a new user never inherits the previous user's page state.
- **Lazy loading**: `InvitePage`, `DashboardPage` and `AuditPage` load with `React.lazy` + `Suspense` (the chart library is large).

### 7.2 Permissions on the client
`auth/api.ts` defines `Role`, `Permission`, `Session` and three functions: `login` (maps 401/400 → `invalid_credentials`, 429 → `rate_limited`, network failure → `network_error`, validates the response shape), `fetchSession`, `logout`. The **permission list comes from the server**; `useAppMenus` shows only the menu items it allows: New Chart (`chart.create`), View Charts (`chart.view`), Insights (`insights.view`), Audit log (`audit.view`), Invite people (`user.invite`), Settings (always visible; it only scrolls to the language/theme controls, since no settings page exists). **This is cosmetic.** The server enforces everything; a browser that edits its own permissions still gets 403s.

`auth/unauthorized.ts` is a tiny publish/subscribe (`onUnauthorized`, `reportUnauthorized`) so deep code can say "I got a 401" without knowing about `App`. `auth/localData.ts` removes the cached last-search key on sign-out/session end so the next person on a shared tablet never sees the previous person's patients. (An unfinished chart draft is deliberately **kept** on sign-out so a timed-out session doesn't destroy real work; drafts are tied to a user id instead.)

### 7.3 Shell UI
- **`NavBar`**: sticky top bar with the navigation menu button, logo, a **language switch** (EN/ES), a **theme toggle** (Auto/Light/Dark), and the account menu. Reused by the login page.
- **`AppMenus.tsx`**: `useAppMenus` returns the navigation and account dropdowns, built with accessibility in mind (`aria-expanded`, `aria-controls`, close on outside click and Escape, small open/close animation state). The account menu shows the user's name/email, Settings and Logout.
- **`LoginPage.tsx`**: email + password; one generic error for wrong credentials, a different message for rate limiting, one for network failure; shows "Your session ended" after a 401; "Forgot password"/"Register" explain that reset isn't available and accounts are invitation-only.
- **`layout/PageHeader.tsx`** (org name, the page's single `h1`, subtitle, optional actions) and **`layout/pageWidth.ts`** (standard widths) keep pages consistent.
- **`components/DateField.tsx`**: the one date / date-time input, wrapping the browser's **native** picker (no picker library); supports min/max and an end adornment (the Now button).

### 7.4 Theme system (`theme/`)
- **`tokens.ts`**: palette (blues and one red) and, for each mode, semantic **roles** (`bg, surface, border, text, textMuted, textSubtle, primary, primaryHover, onPrimary, focus, danger`). Colors are defined **once**.
- **`muiTheme.ts`**: `createAppTheme(mode)` builds a MUI theme from those roles; **44 px minimum touch targets**; no text-transform on buttons; 16 px base font. (MUI's `error` color = the `danger` role, which is a darker red in light mode and a lighter red in dark mode for contrast.)
- **`useThemePreference`**: `system | light | dark`, stored in `localStorage` (`rescate:theme`) and applied as a `data-theme` attribute on `<html>`; bad saved values fall back to system. **`useResolvedMode`** computes light vs. dark *right now* (attribute or OS preference, live via `MutationObserver`/`matchMedia`). **`ThemeBridge`** wraps children in MUI's `ThemeProvider` + `CssBaseline`.

### 7.5 The New Chart form (`chartForm/`): the biggest piece

**State model (`chartState.ts`)**: one `DraftState` object holds everything: call type, nature, checkboxes (`fullChart`, `transport`, `vehicleAccident`, `ama`), trauma cause, encounter date (local `YYYY-MM-DDTHH:mm`), incident number, narrative, patient (mode new/existing, id, values), clinic and ambulance blocks, a `sections` dictionary, optional `extraSections`, and `notes`. `buildSubmission(state, definition)` turns it into the API request: removes empty values, trims text, includes only the sections that apply, drops the estimated age if a birth date is given, forces each consent form's `form_type` to `ama` or `consent`, sends `options` (transport, vehicle_accident; `full_chart` always false), and adds notes, incident number and trauma cause when relevant.

**`ChartFormPage.tsx`** is the controller. On mount it loads, in parallel, natures + field descriptions + trauma causes (a failure shows an error with Retry) and the staff list for the crew, and asks for an **incident number** right away. Whenever call type, nature, transport, vehicle accident or AMA changes it asks `GET /form/definition`; the answer decides the **steps** (tabs with a progress bar, "Step 3 of 8"):

| Step | Content |
|---|---|
| `type` | two big buttons: Clinic / Ambulance (no tabs yet) |
| `call` | nature buttons (filtered to the call type), encounter date/time with **Now**, read-only incident number, checkboxes (Show all sections, Transport, Vehicle accident (ambulance only), AMA), trauma cause dropdown when required, a readout "What this chart needs: ...", and toggle-able **extra-section chips** |
| `patient` | New vs. Existing toggle (Existing only if the user has `patient.search`). New: fields from `GET /form/fields`, birth date before age; with a birth date the age is **computed and read-only**, else the estimated-age box. Existing: `PatientSearch` (debounced 300 ms, ≤ 10 matches) |
| `visit` | the clinic or ambulance block fields + the **crew** checklist of active staff (board members excluded) |
| `section:<key>` | one step per required/chosen section, drawn by `SectionForm` |
| `narrative` | required free text with a character count |
| `consent` | consent form (typed name); AMA adds witness fields; a row is auto-created on entering the step |
| `extras` | notes and files to save with the chart (`ChartExtras`) |
| `review` | summary, a list of server problems each with a **Fix** button, and Submit |

For an **AMA** chart the visit and section steps disappear (the server requires only the consent form). Tabs with unresolved issues turn **red**. Back/Next walk the list. A trainee sees a "practice" banner; a board user would see a warning and a disabled Submit (board has no `chart.create`, so the page isn't normally reachable for them).

**How an error finds its screen**: the server returns issues with dotted paths. `issues.ts` maps a path to a step (`narrative` → narrative; `patient.*` → patient; `sections.vitals.0.heart_rate` → the vitals step; `sections.crew` → visit; `sections.consent_forms.*` → consent; unknown → review) and translates the stable **code** into EN/ES text, falling back to the server's English message. `messagesByPath` feeds inline messages under each input.

**Generic rendering (`FieldInput.tsx`, `SectionForm.tsx`)**: `FieldInput` draws any field from its description: boolean → checkbox; SET (`choices`) → checkbox group; `choice` → select with translated labels; int/uint/number → numeric input with min/max; date/datetime → `DateField` (+ **Now**); strings → text input with `maxLength` (multiline above 255). `SectionForm` draws one object or a **list of cards** (Add/Remove) for many-row sections. **Adding a field on the server needs no new UI**.

**Labels**: `labels.ts` maps every field, section, row noun and choice to `{en, es}` (with a humanized fallback); a **test fails if the server describes anything with no EN or ES label**. `copy.ts` holds all form text, step names, error codes and buttons. **Option labels are looked up by code**, never stored as display text.

**Sidebar (`SummarySidebar.tsx`)**: live summary (call type, nature, patient, encounter/arrival times, transport times, AMA badge). Each line is **click-to-edit** and writes into the **same state** as the tabs, so they always agree.

**Drafts (`draft.ts`)**: after the first edit, the draft is saved to `localStorage` (`rescate:chart-draft`) on every change with a timestamp and the **owner's user id**; it expires after **48 hours**; corrupt data is discarded; another user's draft is deleted; on load the page offers **Resume / Discard**. Files aren't kept in the draft (memory only). Cleared after a successful submit.

**Result (`ResultView.tsx`)**: a **saved** result fetches `GET /charts/:id/detail` and shows the chart read back from the server (proof it persisted), or the **practice** message for trainees. `ChartDetailView` is reused by the detail dialog (headline facts, patient with computed age, visit block, narrative, then every section as cards with translated labels).

**Other pieces**: `age.ts` (age/months from birth date as of the call date, handles leap days), `NowButton.tsx`, `PatientSearch.tsx`, `ChartExtras.tsx` + `extras.ts` (client-side pre-checks of type/size; the server re-checks real bytes), `types.ts` (API shapes).

**`chartForm/api.ts`**: a single `request()` helper prefixes `/api`, sends JSON or `FormData` (the browser sets the multipart header), parses the body, **reports 401 to the whole app**, and throws an `ApiError` with `status`, `code`, `message`, `issues`. The `api` object has `natures`, `fields`, `incidentNumber`, `traumaCauses`, `definition`, `staff`, `submit`, `searchPatients`, `detail`.

### 7.6 View Charts (`ChartBrowser.tsx`, `chartBrowse.ts`)
Search box, From/To dates, sort dropdown, Clear, a list of 25 per page with "Load more". Typing is **debounced 300 ms**; every request uses an **`AbortController`** so a newer search cancels an older one and a slow old answer can't overwrite a newer one; `searchUrl` builds `/api/charts/search?...`; `isChartPage` validates the response; offset 0 **replaces**, later offsets **append**. A start date after the end date is caught on the client (no request) and on the server (400). Nature codes are shown as titles in the chosen language via `/form/natures`. Rows show patient name (or "Unnamed patient"), age (from birth date, else estimate), nature, date, incident number; clicking opens `ChartDetailDialog`.

### 7.7 Chart detail dialog and addenda
The dialog loads `GET /charts/:id/detail` (which also writes a `chart.view` audit row), shows `ChartDetailView`, and under it `ChartAddenda`: lists notes (text, reason, when) and attachments (name, size, date, a **View** link to `/api/attachments/<uuid>`); a form to add a note (note + required reason) and a file picker. It explains when a chart is not submitted, and translates each API error code. `addenda/api.ts` wraps the four calls; nothing in the panel can edit or delete.

### 7.8 Insights dashboard (`insights/`)
`DashboardPage` holds a date range (default last 7 days), a Reset button, client-side range validation (start ≤ end, ≤ 366 days), loads `GET /api/reports/dashboard` with an `AbortController`, shows loading bars, an error alert with Retry, and four cards in a responsive grid built on `ChartCard` (title, description, loading bar, empty state): `NatureOfCall` (bar chart), `AmbulanceAverageTime` (bar), `PatientAverageTime` (line with gaps), `TotalTraffic` (total + bar). `insights/api.ts` mirrors the report types and maps a 400 to an `invalid-range` error; `insights/copy.ts` is EN/ES. Inside the app shell the page follows the shell's language.

### 7.9 Audit page (`audit/`)
`AuditPage` (admins): filters for action (a dropdown of the **nine** actions that have EN/ES labels in `audit/copy.ts`; including "Chart viewed" / "Expediente consultado" for `chart.view`), chart number, date range; 50 entries at a time with "Load more"; each row shows when, who (name or "User #n"/System), plain-language action (EN/ES), chart number, IP address (user agent on hover), and details as text. `audit/api.ts` builds the URL (an inclusive end date becomes the API's exclusive upper bound by adding a day), validates the response, and maps 403/network/server errors. Same debounce + abort pattern as View Charts.

### 7.10 Account pages (`account/`)
- **`InvitePage`** (admin, narrow layout): email (checked), role dropdown, **email language** dropdown; calls `POST /api/users/invite`; success messages differ for "sent" vs. "resent"; errors: email taken, not signed in, not allowed, invalid email.
- **`SetupPage`** (from the email link, outside the shell): name (required), optional username/phone, password (≥ 12) + confirm; client checks mirror the server; maps `invalid_or_expired_link` and `weak_password`; success shows a Sign in button; starts in the browser's language.

### 7.11 `localStorage` keys

| Key | Purpose | Cleared when |
|---|---|---|
| `rescate:theme` | light/dark choice | choosing Auto |
| `rescate:chart-draft` | unfinished chart (with owner id) | submit succeeds, Discard, 48 h expiry, another user signs in |
| `rescate:last-record` | cached last search from the old prototype page | sign-out/session end (current code only clears it) |

---

## 8. Cross-cutting concerns

### 8.1 Security model

| Concern | What's in place | Where |
|---|---|---|
| Authentication | Email + password, bcrypt cost 12, ≥ 12-char passwords, server-side sessions | `AuthService`, `AccountService` |
| Brute force | 10 logins/min per client; 5 failures → 15-minute lock; identical error for every failure; dummy bcrypt equalizes timing | `routes/auth.ts`, `AuthService` |
| Session theft | HttpOnly + SameSite=Lax cookie (Secure in production); only the **hash** is stored; idle + absolute timeouts; deactivation kills sessions; old session ended on new login | `routes/auth.ts`, `SessionRepository` |
| Authorization | Default-deny guard; app won't start if a route lacks a declaration; one permission table; service-level re-check for the audit log | `guard.ts`, `permissions.ts`, `AuditService` |
| CSRF | SameSite=Lax + `Origin` allow-list on all data-changing requests + CORS limited to one origin | `guard.ts`, `app.ts` |
| Invitations | Random 32-byte single-use tokens, stored hashed, 24 h expiry, atomic consume | `AccountService`, `UserRepository` |
| Input validation | JSON schema on routes; strict typed parser rejecting unknown fields; business rules in the service; DB CHECK constraints | `submissionParser.ts`, `ChartService`, migrations |
| Identity spoofing | `created_by`/author/uploader always from the session; parser refuses `created_by` | `guard.ts`, `submissionParser.ts` |
| SQL injection | Kysely parameterizes; LIKE wildcards escaped | repositories |
| File uploads | Magic-byte detection, 10 MB cap, random names, path-traversal-proof keys, `nosniff`/no-store, behind login | `AttachmentService`, `StorageService` |
| Data minimization | Patient reads omit phone/email/address; storage keys and internal ids never sent; audit details hold no patient data; 500s return generic text | repositories, routes |
| Integrity | Charts immutable; one transaction per chart; files removed on failure; unique incident numbers | `insertSubmitted`, services |
| Network exposure | API, DB and Mailpit bound to `127.0.0.1` | `main.ts`, `docker-compose.yml` |
| Shared devices | Sign-out wipes cached search; drafts keyed to the user | `localData.ts`, `draft.ts` |
| Traceability | Audit log of auth events, chart submit/view, notes, uploads, downloads; admin-only viewer | `AuthService`, `AuditRepository`, `AuditService` |

Not covered by the app (deployment/ops): TLS, encryption at rest, backups, security headers like `helmet` (the legacy app had `helmet`; the new API does not set it).

### 8.2 Internationalization
There is no i18n library. Every module has a typed `{ en, es }` copy table (`chartForm/copy.ts`, `account/copy.ts`, `insights/copy.ts`, `audit/copy.ts`, `addenda/copy.ts`, and inline tables in `App.tsx`, `AppMenus.tsx`, `ChartBrowser.tsx`, ...). **Server errors travel as stable codes** and are translated in the web. **Data is stored as codes** (nature codes, option values), labels come from `natureLabels.ts` (server) and `labels.ts` (web). The account stores `language_preferred`, applied at login; invite emails are sent in the invitee's chosen language. Locale-aware dates use `toLocaleString`.

### 8.3 Error handling philosophy
Validation problems return **all** issues at once with a dotted path and a stable code, so the form can highlight every bad input and jump to the right screen. Unexpected errors return a generic 500 and log details server-side. The web never shows raw server text for known codes.

### 8.4 Time handling
See 5.6. Date-only inputs become noon local; reports use UTC day boundaries; the browser displays instants in its own zone.

### 8.5 Files
Uploads enter through multipart, are type-sniffed by magic bytes, saved under random UUID names, recorded as metadata rows, and served only through an authenticated, audited route with `nosniff`. A rollback path deletes the file if the database write fails.

---

## 9. End-to-end flows

### 9.1 Page load and login
1. The browser loads `index.html`; `main.tsx` mounts `App`, which calls `GET /api/auth/me`.
2. No cookie → 401 → `fetchSession` returns `null` → `LoginPage`.
3. Submit → `POST /api/auth/login` → Vite proxy → Fastify → rate limit → `AuthService.login` (lookup, bcrypt, lockout logic, create session, audit) → `Set-Cookie` + `{ user, permissions }`.
4. `App` stores the session and switches to the user's saved language; `AppContent` picks the first allowed page; menus show only what the permissions allow.
5. Every later request carries the cookie; the guard authenticates, refreshes `last_used_at`, and checks the permission.

### 9.2 Inviting a person and setting up an account
Admin opens **Invite people** → `POST /users/invite` → user row (email + role, no password) + hashed token row + email through Mailpit (read it at `localhost:8025`) → invitee opens `/setup?token=...` → `POST /auth/setup` → token consumed atomically, password hashed, `password_set_at` set → "Sign in" → normal login. (The first admin comes from `npm run create-admin -- you@example.com`.)

### 9.3 Creating a chart (clinic B/P check, as a provider)
1. **New Chart** → `ChartFormPage` loads natures, fields, trauma causes, staff; requests an incident number.
2. Pick **Clinic**, then **B/P check** → `GET /form/definition` → `required_sections: [clinic, crew, vitals, consent_forms]` → steps: Call, Patient, Visit (+crew), Vital signs, Narrative, Consent, Notes & attachments, Review.
3. Patient: new patient with a birth date → age computed. Crew: provider ticked. Vitals row added. Narrative typed. Consent: typed signer name.
4. Throughout, every change is saved to the local draft.
5. **Submit** → `buildSubmission` → `POST /api/charts` → guard (session, `chart.create`, Origin) → route → `parseSubmission` → `ChartService.submit` → `insertSubmittedChart` (transaction: patient, chart, clinic block, crew, vitals, consent, audit row) → `201 { status: saved, chart_id, chart_uuid }`.
6. `ResultView` calls `GET /charts/:id/detail` and shows the chart read back; the draft is cleared.
7. If a rule fails: `422` with issues → page jumps to Review → each issue has a **Fix** button to the right tab; inline translated messages show under inputs.

### 9.4 Trainee practice
Same screens, same validation. The Review step shows a practice notice. On submit the service runs the entire validation and returns `practice_discarded`; **no patient, chart, file, note or audit row** is stored.

### 9.5 AMA (against medical advice)
Tick AMA on the Call step → the definition changes to `required_sections: [consent_forms]` → Visit and section steps vanish → the consent step shows witness fields → submitted as `ama`. The server enforces a witness and no care sections.

### 9.6 Searching, opening, and adding to a chart
1. **View Charts** → `GET /api/charts/search?sort=date-desc&limit=25&offset=0`.
2. Typing "jon 34" → after 300 ms → tokens `jon` and `34`: name/nature/incident LIKE or SOUNDEX for `jon`, AND age = 34.
3. Click a row → dialog → `GET /charts/:id/detail` (writes a `chart.view` audit row) plus notes and attachments lists.
4. Add a note (reason required) → `POST /charts/:id/notes` → service verifies the chart is submitted → note and `chart.note_added` audit row in one transaction → panel reloads.
5. Upload a photo → multipart `POST /charts/:id/attachments` → magic-byte check → file to disk under a random name → DB row + audit row in one transaction; on DB failure the file is removed. **View** opens `/api/attachments/<uuid>` (a `chart.attachment_downloaded` audit row is written before the file is sent).

### 9.7 Insights
Admin/provider/board opens **Insights** → default last 7 days → `GET /api/reports/dashboard?startDate&endDate` → `ReportService` runs three DB queries and builds four reports → four charts render. Changing the dates re-fetches (older request aborted).

### 9.8 Reading the audit log
Admin opens **Audit log** → `GET /api/audit?limit=50&offset=0` → guard checks `audit.view` → `AuditService` re-checks admin → `AuditRepository.query` joins users → table renders; filters re-query; "Load more" adds the next 50.

### 9.9 Draft rescue
Start a chart, close the tab. Reopen **New Chart**: a banner offers Resume/Discard (owner and 48 h age are checked). Resume restores the state; submitting clears it. Sign in as someone else and the old draft is deleted.

---

## 10. Testing and CI

**Numbers (measured today, 2026-12-08):** API **703 passed, 97 skipped** (48 files: 34 run by default; 14 are database "integration" files that only run with `npm run test:db`). Web **220 passed** (14 files). Both apps **fail CI under 70%** coverage (lines, functions, branches, statements). Lint (oxlint) and typecheck must be clean.

### 10.1 API test kinds

| Kind | Examples | Idea |
|---|---|---|
| Rules | `sections.test.ts`, `chartService.test.ts` (biggest), `natureLabels.test.ts` | Pure logic with fake repositories; every sponsor rule has a case |
| Parser | `submissionParser.test.ts` | every type/limit/choice/unknown key/error path |
| Routes | `http.test.ts`, `chartFormRoutes.test.ts`, `authRoutes.test.ts`, `accountRoutes.test.ts`, `addendumRoutes.test.ts`, `attachmentRoutes.test.ts`, `auditRoutes.test.ts` | Fastify `inject` (no network) with fakes: status codes and JSON |
| Security | `guard.test.ts`, `permissions.test.ts`, `authService.test.ts` | no cookie/dead session refused, each role reaches only its routes, foreign Origin refused, a route without a declaration can't start, lockout and timeouts using a **clock the test moves by hand** |
| Audit | `auditEvents.test.ts`, `auditEvents.integration.test.ts`, `chartViewAudit.test.ts` | each action writes a row with ids only; none for a rolled-back chart |
| Repositories with fake DB | `chartInsert.test.ts`, `sectionWriters.test.ts`, `writerColumns.test.ts`, `sessionRepository.test.ts`, ... | `support/fakeDb.ts` runs Kysely with a **dummy driver** that records the compiled SQL so tests can assert exact columns and values |
| Real database | `*.integration.test.ts` | Same code against real MySQL: whole-chart save and read-back, **rollback leaves nothing**, unique incident number. Each file tags its rows with a random marker and deletes only its own |
| Fixture sync | `formFieldsFixture.test.ts` | the web's saved `/form/fields` equals the real one |

### 10.2 Web test kinds
`chartForm.test.tsx` (whole New Chart page against a fake server: clinic chart to saved, ambulance trauma, AMA, trainee behavior, each error answer, drafts, sidebar sync, Now buttons, labels exist in both languages), `auth.test.tsx` (sign-in page, per-role access, 401 handling, wipe on sign-out, drafts per user), `app.test.tsx`, `chartState.test.ts`, `chartBrowse.test.ts`, `summarySidebar.test.tsx`, `chartAddenda.test.tsx`, `dashboardPage.test.tsx`, `natureOfCall.test.tsx`, `auditPage.test.tsx`, `invitePage.test.tsx`, `setupPage.test.tsx`, `age.test.ts`, `theme.test.tsx`. Queries are by role and visible text (how a person experiences the page).

### 10.3 Testing principles (from `docs/testing.md`)
1. **A test must be able to fail**: after writing it, break the code on purpose and confirm it goes red. 2. Test behavior, not wording. 3. Name the rule in the test name. 4. One reason to fail. 5. Use real shapes. 6. Keep DB tests independent. 7. If a test and a doc disagree, find out which is wrong.

**Gaps:** no browser end-to-end tests, no automated accessibility audit, no load/performance tests (NFR1–3), migrations are not tested against an old database.

### 10.4 CI (`.github/workflows/main.yml`)
Runs on every push and pull request, cancels superseded runs. **API job:** MySQL 8.4 service container; `npm ci`; `tsc --noEmit`; lint; applies **every migration in order**, then seed `001`; runs all tests with `RUN_DB_TESTS=1` and the coverage gate; uploads the coverage report. **Web job:** `npm ci`; lint; `npm run build` (typecheck then bundle); tests with the coverage gate. **Dependabot** opens weekly grouped dependency PRs (npm for api and web, GitHub Actions). The **PR template** enforces requirement IDs, tests, a reviewer other than the author (NFR15), migration/backup notes, EN+ES strings, accessibility, and security checks (new routes declare a permission and appear in the role-matrix test; audit events; no patient data in logs).

---

## 11. The legacy system and what changed

`legacy/` holds the previous system untouched: an **Express 4** backend (a router/controller/repository trio per entity: charts, notes, patients, users), **JWT** auth, `bcrypt`, `helmet`, `express-fileupload`, `pdfkit` PDF generation with EN/ES locale files, `moment`, raw `mysql`; and a **Create React App** frontend with `i18next` English/Spanish. Nothing in the new code imports from it.

| Area | Legacy | Now |
|---|---|---|
| Language | JavaScript | TypeScript, strict |
| Structure | per-entity router/controller/repository | routes → services → repositories + a pure `domain/` |
| Auth | stateless JWT | server-side sessions, hashed ids, lockout, timeouts, audit |
| Chart form | one long form | tiered: required sections depend on call type, nature, checkboxes; server-driven |
| Chart editing | editable (an update route exists) | immutable + append-only addenda |
| Practice | `is_practice` flag | trainee role: validate and discard, never stored |
| Data | one wide chart table | `charts` + per-section tables, nature codes |
| UI | CRA, custom CSS | Vite, MUI, light/dark, 44 px targets |
| Quality | minimal | ~920 automated tests, CI with real MySQL, coverage gates |
| Data safety | n/a | `charts_v1_archive` for a safe future data migration |

**Not yet recreated from legacy:** PDF export of a chart (layout unspecified), password change/reset, admin user management (the legacy had add/update/delete/elevate user routes), the legacy statistics beyond the four new cards.

---

## 12. Design decisions and "why" answers

**Architecture**
1. **Why three layers?** HTTP details, business rules and SQL change for different reasons, and it makes testing cheap: services with fake repositories, routes with fake services, repositories with a fake database driver.
2. **Why factory functions and passing dependencies in?** A test can hand in a fake; `main.ts` is the single place real objects are built; no hidden global state.
3. **Why Kysely and not an ORM?** The schema is wide and hand-designed; we wanted explicit SQL-shaped queries (joins, `TIMESTAMPDIFF`, `SOUNDEX`, transactions) with compile-time column checking and no generated magic.
4. **Why Fastify over Express?** Built-in JSON-schema validation/coercion, encapsulated plugins (multipart and rate-limit scoped to specific routes), hooks that let the guard run on every route, first-class TypeScript.
5. **Why a `domain/` folder?** Chart types, the section registry, labels and incident numbers have no HTTP or SQL, so they're unit-testable in isolation.
6. **Why does the server drive the form?** The sponsor's rules about which sections apply are complex and change; one registry on the server means the web can't disagree with the validator, and a new field needs no new screen.

**Data**
7. **Why a table per section?** Clinic charts shouldn't carry ambulance columns; nothing wide and mostly NULL (NFR12); one table = one section = one writer.
8. **Why store nature as a code?** Counting for insights, translation without data changes, no typos.
9. **Why are charts never updated or deleted?** FR12 and medical-legal integrity. Corrections are addenda with author, time and reason.
10. **Why a transaction per chart?** ~15 tables must succeed or fail together; a half-saved medical record is worse than none.
11. **Why UUIDs for attachments and charts?** Public identifiers that can't be enumerated by counting.
12. **Why is trauma cause a foreign key?** So the board can count it and it's translated.
13. **Why is transport its own section?** Crews often decide to transport mid-call, and clinic patients can be sent to a hospital too.
14. **Why DB CHECK constraints (age 0..130, crew identity)?** The database is the last line of defense if a bug slips past the service.

**Security**
15. **Why sessions instead of JWT?** Revocation and idle timeout; deactivated users lose access immediately; the browser holds only an opaque random value.
16. **Why hash session and invite tokens?** A database leak shouldn't hand out working credentials.
17. **Why one generic login error and a dummy bcrypt?** Prevents account enumeration by message or by timing.
18. **Why default-deny with a startup failure?** Forgetting to protect a route is the classic mistake; we made it impossible to boot with one.
19. **Why check magic bytes?** File names and browser-reported types are attacker-controlled.
20. **Why a 12-character minimum and a 72-byte maximum?** Length is the best cheap strength rule; bcrypt ignores bytes past 72, so we reject rather than silently truncate.
21. **Why audit before sending a chart or file?** FR11: no patient data is served without a record; if the log can't be written, the read fails.
22. **Why write audit rows inside the same transaction?** The action and its record succeed or fail together.

**Frontend**
23. **Why no router library?** A handful of views driven by permissions; state is simpler. Trade-off: few deep links.
24. **Why the Vite proxy / one origin?** Cookies and CORS "just work"; production would also put web and API behind one origin.
25. **Why MUI and 44 px targets?** Accessible components; users are on tablets, sometimes wearing gloves.
26. **Why drafts in localStorage and why 48 h?** Field connectivity is unreliable and tabs get closed; 48 h bounds how long patient data lingers on a device; drafts are per user.
27. **Why do the sidebar and tabs share one state object?** One source of truth: edits in either show up in both.
28. **Why native date pickers?** Each platform's own picker is already familiar; no extra library.
29. **Why lazy-load the dashboard, invite and audit pages?** The chart library is large and most users never open them in a session.

**Process**
30. **Why requirement IDs in PRs?** Traceability from requirement to change to test (NFR15, NFR14).

---

## 13. Hard questions, honest answers

- **"Your spec says 15-minute idle timeout. Why 120?"** The mechanism is implemented and enforced server-side; the default was set generously during development. `SESSION_IDLE_MINUTES=15` meets NFR7 with no code change; we'd set it for production.
- **"Your spec says setup links expire in 10 minutes."** They currently expire in 24 hours (`SETUP_LINK_MINUTES`), a single constant in `main.ts` and `create-admin.ts`; the single-use + hashed-token design already exists.
- **"Where is password reset?"** Not built. The token table supports a `reset` purpose and the reset email template exists in EN/ES; what's missing is a route and a page. Same for admins editing roles.
- **"Is the data encrypted?"** Passwords are bcrypt-hashed, session and invite tokens are stored as hashes. TLS in transit and encryption at rest are hosting configuration, not part of this repo; the cookie's `Secure` flag turns on in production.
- **"Can a provider edit a chart?"** No. There is no update or delete path anywhere. A provider adds a note (with a reason) or an attachment, which is logged to the audit log.
- **"What if two people submit at once and the incident number collides?"** The DB has a unique key; the service catches the duplicate-key error, makes a new number and retries the whole transaction up to 5 times.
- **"What if the server crashes mid-save?"** Everything for a chart is one transaction, so either every table is written or none. Uploaded files are removed again if the save fails.
- **"Can a board member see patient data?"** No. They have only `insights.view` and `lookup.view`; `/charts*`, `/patients*`, `/attachments*` return 403. The dashboard returns aggregates, not patient rows.
- **"Can the UI be tricked into showing admin pages?"** The menu only hides items; the API checks every request. A browser that claims extra permissions still gets 403.
- **"What stops someone from guessing chart or file URLs?"** Authentication on every route, numeric chart ids behind `chart.view`, attachment downloads by random UUID, and an audit row for every download.
- **"What if the audit log fails to write?"** For views and downloads the request fails rather than serving data without a record. For submit/note/upload, the action itself rolls back.
- **"Will search be fast with 50,000 charts?"** We added indexes for date and name sorting and run the page and count queries in parallel, but the fuzzy `LIKE`/`SOUNDEX` matching is not index-friendly and we have only tested with ~460 demo charts. A load test with generated data is the next step.
- **"Offline mode?"** Not built. Drafts are saved on the device, but submitting needs a connection. The schema reserves `needs_review` for sync conflicts.
- **"Is the Spanish correct?"** It is complete (a test fails if a label is missing) but hasn't been reviewed by fluent providers yet.
- **"Does it work on tablets?"** Layouts are responsive and targets are 44 px; it has been checked manually, not with automated device tests.
- **"What about WCAG contrast?"** Body, muted and button text are all above 4.5:1, and error red uses a darker shade in light mode and a lighter shade in dark mode so it clears 4.5:1 on every background. These are computed ratios; we haven't run an automated audit.
- **"Who can see the audit log?"** Admins only, enforced twice (route permission and service role check).
- **"How do you know the tests are meaningful?"** Mutation checks (deliberately break the code and watch the test fail), tests against real MySQL in CI for transactions and rollbacks, and a 70% coverage gate.
- **"Why is `docs/` not in git?"** An old ignore rule; only `append_to_chart.md` was force-added. Don't claim the docs are versioned.

---

## 14. Known gaps, quirks, stale docs

**Product gaps (not built):** 
- password change/reset
- role editing
- settings page
- offline + sync
- signature drawing
- CSV/PDF export
- procedure picker (`procedure_catalog` is empty)
- dashboard trend indicators and visit/incident-type filters
- automated backups and legacy data migration
- special-character password rule
- 10-minute link expiry.

**Behavior quirks**
- **Time zones**: DATETIMEs have no zone while reports use UTC day boundaries (see 5.6).
- `GET /charts` (list everything) is a prototype leftover; the web uses `/charts/search`.
- The guard **allows data-changing requests with no `Origin` header** (non-browser clients like curl); the session cookie is still required. Be ready to explain if asked about CSRF.
- Dashboard "Patient traffic" counts **clinic** visits only, though a file comment says "clinic and ambulance".
- In `ChartAddenda`, notes show the label "Staff" instead of the author's name (the API returns `user_id` only), and Spanish dates may use the wrong locale.
- `docs/` pages and some header comments are stale (below).
- `ChartExtras.tsx` header says notes/files are saved *after* the chart; the current code sends them **with** the chart in one multipart request (the server saves them in the same transaction).
- `ChartCard.tsx` header mentions CSV/PDF buttons that don't exist.

**Stale or wrong documentation (do not quote blindly)**
- `docs/` is **gitignored** (line 10 of `.gitignore`); only `docs/append_to_chart.md` is tracked. The README and the local `docs/` pages no longer link to missing files; `docs/` pages are still local-only because of the ignore rule.
- `README.md` "Current Status" describes the first prototype (lookup by patient/chart number, 30-minute cache); the current View Charts page replaced it. Its "Sessions end after 2 hours idle" is true by default.
- `repo-map.md` (2026-12-01) says insights/audit weren't built, mentions a deleted seed `002_demo_users_seed.sql`, and lists migrations only to 0011.
- `DEMO_STUDY_GUIDE.md` predates chart-view auditing, the `audit.view`/`patient.search`/`lookup.view` permissions, the Audit page and migration 0012; it also says reads are "deliberately not audited" and that `ReportService.ts` contains a commented-out copy (both are no longer true).
- `docs/data-model.md` stops at migration 0008; `docs/testing.md` has old counts; `docs/append_to_chart.md` names the attachments migration `0006_...` (it is `0009_edit_attachments.sql`).
- `db/types.ts` header says it covers migrations 0001–0009.
- `docs/open-questions.md` lists unresolved sponsor questions (procedure/fluid/exam requirements, wound-care sharing, trauma/vehicle-accident auto-tick, typed vs. drawn signature, PDF layout, insights details, retention, Spanish review, offline scope, time zone rule).

---
## 15. Glossary

| Term | Meaning |
|---|---|
| ePCR | electronic Patient Care Report |
| RdSC | Rescate de San Carlos |
| Chart | one patient encounter record |
| Nature of call (NoC) | the type of problem, stored as a code |
| Short form | the reduced clinic form for 10 natures |
| Section | one table-backed part of a chart (vitals, meds, ...) |
| Registry | `domain/sections.ts`, the rules for which sections are required |
| AMA | against medical advice (patient refused care) |
| Addendum | a note or attachment added after submission |
| Trainee / practice | validate-and-discard role |
| Incident number | server-made unique id, `RSC-YYYYMMDD-XXXXXX` |
| Aggregate | one object (`Chart`) holding a whole chart |
| Repository | the code that contains the SQL for one entity |
| Service | business rules between routes and repositories |
| Guard | Fastify hook that authenticates and authorizes every request |
| Permission | a named capability (`chart.view`, ...) |
| Session | server-side login record identified by a hashed cookie value |
| Composition root | the one file (`main.ts`) that builds and wires every real object |
| Magic bytes | first bytes of a file that reveal its true type |
| Kysely | typed SQL query builder |
| Mailpit | local fake SMTP inbox |
| SOUNDEX | phonetic algorithm so names that sound alike match |
| AVPU | Alert/Verbal/Pain/Unresponsive scale |
| RASS | Richmond Agitation-Sedation Scale |
| MAP | mean arterial pressure |
| GCS | Glasgow Coma Scale |
| APGAR | newborn score at 1, 5, 10 minutes |
| FR / NFR | functional / non-functional requirement |

---
## 16. File cheat sheet

| Topic | File |
|---|---|
| Wiring / dependency injection | `apps/api/src/main.ts` |
| Who can do what | `apps/api/src/http/permissions.ts` |
| Default-deny and Origin check | `apps/api/src/http/guard.ts` |
| Login, lockout, sessions | `apps/api/src/services/AuthService.ts`, `routes/auth.ts` |
| Invite and setup | `AccountService.ts`, `routes/accounts.ts`, `scripts/create-admin.ts` |
| Which sections a chart needs | `apps/api/src/domain/sections.ts` |
| Every chart rule | `apps/api/src/services/ChartService.ts` |
| Field definitions and shape validation | `apps/api/src/http/submissionParser.ts` |
| Save a chart atomically | `apps/api/src/repositories/chart/insertSubmitted.ts` |
| Read a chart back | `apps/api/src/repositories/chart/readChart.ts` |
| Search | `searchCharts` in `repositories/ChartRepository.ts` |
| Upload safety | `AttachmentService.ts` (`detectFileType`), `StorageService.ts` |
| Notes | `AddendumService.ts`, `AddendumRepository.ts` |
| Audit write / view / read | `auditWriter.ts`, `http/chartViewAudit.ts`, `AuditService.ts`, `routes/audit.ts` |
| Dashboard math | `apps/api/src/services/ReportService.ts` |
| Form controller | `apps/web/src/chartForm/ChartFormPage.tsx` |
| Draft to request | `apps/web/src/chartForm/chartState.ts` |
| Drafts | `apps/web/src/chartForm/draft.ts` |
| Generic input | `apps/web/src/chartForm/FieldInput.tsx` |
| Session/401 handling | `apps/web/src/App.tsx`, `auth/unauthorized.ts` |
| Chart search page | `apps/web/src/ChartBrowser.tsx`, `chartBrowse.ts` |
| Dashboard page | `apps/web/src/insights/DashboardPage.tsx` |
| Audit page | `apps/web/src/audit/AuditPage.tsx` |
| Theme | `apps/web/src/theme/tokens.ts`, `muiTheme.ts` |
| CI | `.github/workflows/main.yml` |

---

## 17. Demo script and opening statement

**Before the demo:** start Docker; run all 12 migrations and both seeds (re-run `002` the same day so "last 7 days" is full); start the API and web; make sure you have one admin, then invite and set up a provider, a board member and a trainee to show every role. Keep a small JPEG and PDF ready.

**Suggested walkthrough (about 10–12 minutes)**
1. **Login** as admin: one generic error on a bad password; mention lockout, rate limit, and server-side sessions.
2. **Menus per role**: board sees only Insights, trainee only New Chart (use another browser profile). "The server enforces it; the menu just reflects it."
3. **Invite** someone: Invite people → Mailpit → setup link → password rule → sign in.
4. **New chart, clinic B/P check**: server-driven steps, Now button, birth date → age computed, sidebar edits sync with tabs; submit; read-back. Then a validation failure (skip the narrative) and the **Fix** buttons.
5. **Ambulance trauma + transport + vehicle accident**: more sections appear; trauma cause required; five transport fields become required.
6. **AMA**: steps collapse to consent + witness.
7. **Trainee**: submit → "checked and discarded."
8. **View Charts**: search a misspelled name (SOUNDEX), an age, a nature in Spanish after switching language, a date range, sort, Load more. Open a chart.
9. **Addendum**: add a note with a reason; upload a photo/PDF; try a renamed `.exe` to show the magic-byte rejection.
10. **Audit log** (as admin): show the entries your demo just created: login, chart submit, note, upload, download. Filter by "Chart viewed" to show the read trail.
11. **Insights**: the four charts; change the range; show empty states.
12. **Language and theme**, plus the draft banner (start a chart, refresh, Resume).

**Three sentences to open with:** "Rescate ePCR 2.0 replaces the legacy patient-chart system with a TypeScript Fastify API on MySQL and a React/MUI web app. The core ideas are that the server owns every business rule and describes the form to the client, that saved charts are immutable with append-only addenda and a full audit trail, and that every route is default-deny behind server-side sessions and a single permission table. It is bilingual, tablet-friendly, covered by about 920 automated tests, and runs in CI against a real MySQL."

**Numbers to memorize:** 4 roles · 9 permissions · 21 natures (4 clinic-only, 10 short-form) · 15 chart sections · 26 tables · 12 migrations · 5 failed logins → 15-minute lock · 10 logins/min · 12-hour absolute session (120-minute idle default) · bcrypt cost 12 · 12-character passwords · 24-hour invite link · 10 MB files, 10 files per chart · JPEG/PNG/HEIC/PDF · 48-hour drafts · 300 ms search debounce · 25 per page (50 for the audit log) · 5 incident-number retries · 70% coverage gate · 703 API + 220 web tests.
