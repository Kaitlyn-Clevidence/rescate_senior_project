# Rescate de San Carlos ePCR 2.0: Demo Study Guide

Everything you need to explain **every part of the project**: what it is, why each piece exists, how it works, and how the pieces connect. Written from a full read of the source on branch `search-page-functionality` (HEAD `d8a23a6`), not just from the old docs. Where the repo's own docs are stale or wrong, this guide says so (see section 15).

**How to use it:** Section 1 to 3 is the 10 minute overview. Sections 4 to 9 are the deep dive, in the order a request travels. Section 10 traces six full flows end to end. Section 13 is likely "why did you do X?" questions with answers. Section 15 is the honest list of gaps so nobody can surprise you with them. Section 17 is a demo cheat sheet.

---

## Table of contents

1. The project in one page
2. Architecture at a glance
3. Repo map
4. Running it locally (setup, env, Docker)
5. Domain concepts (the vocabulary you must own)
6. The database
7. Backend deep dive (`apps/api`)
8. Frontend deep dive (`apps/web`)
9. Security model, summarized
10. End-to-end flows
11. Testing and CI
12. The legacy system and what changed
13. Design decisions and "why" answers
14. Who built what
15. Known gaps, quirks and stale docs (read this!)
16. Glossary
17. Demo cheat sheet

---

## 1. The project in one page

**What it is.** A rewrite of the electronic Patient Care Report (ePCR) system for **Rescate de San Carlos**, a volunteer rescue and clinic organization in San Carlos, Sonora, Mexico. Medics and clinic providers fill in a "chart" for every patient encounter (a clinic visit or an ambulance call). The old system (Express + React with JWT login) is kept read-only under `legacy/`. This is a class senior project with the organization as sponsor.

**Who uses it (four roles).**

| Role | What they do in the system |
|---|---|
| `admin` | Everything: create and view charts, add notes/attachments, see insights, **invite people**, (settings later) |
| `provider` | Create charts, view charts, add notes/attachments to saved charts, see insights |
| `board` | **Insights dashboard only** (board members who look at statistics, never at patient data entry) |
| `trainee` | Fill in the chart form for **practice**: it is fully validated and then thrown away, never saved |

**What it does today (features that actually exist in code).**

1. **Invite-only accounts.** An admin invites someone by email; they get a single-use link, choose a password, and can log in. The first admin is made with a command-line script.
2. **Login with real server-side sessions.** HttpOnly cookie, idle timeout (2 h) and absolute timeout (12 h), lockout after 5 wrong passwords for 15 minutes, login rate limit, audit log of auth events, and of chart submits, note additions, file uploads and file downloads, readable by admins on an Audit log page.
3. **Role-based access** enforced by a default-deny guard on the server, and mirrored in the menus on the client (the client only *hides* things; the server is the authority).
4. **A server-driven "New chart" form.** The server says which natures of call exist, which sections a given chart needs, and what every field is (type, limits, choices). The React form draws itself from those answers. Bilingual (English/Spanish).
5. **Chart submission** with a long list of business rules, saved atomically in one database transaction across up to ~15 tables.
6. **Chart browsing/search** with fuzzy name matching, age matching, nature-of-call matching (in either language), incident-number matching, date range, sorting and paging.
7. **Append-only addenda:** after a chart is submitted it can never be edited, but providers can add **notes** (with a reason) and **attachments** (JPEG, PNG, HEIC, PDF up to 10 MB).
8. **Insights dashboard** for admin/provider/board: nature-of-call counts, ambulance phase times, average clinic visit length, patient traffic, with a date range.
9. **Light/Dark/Auto theme and EN/ES language switch**, 44px touch targets (tablets and gloves).
10. **Local draft saving** so an unfinished chart survives a closed tab or lost connection (48 hours, per user).

**What does NOT exist yet** (say this before they ask): password reset, 90-day password expiry, two-factor auth, a settings page, PDF export of a chart, CSV export, offline sync, drawn signatures (consent is a typed name), a procedure picker (the `procedure_catalog` table is empty), the second-semester insights filters.

**Tech stack.**

| Layer | Technology | Why |
|---|---|---|
| Runtime | Node 24, TypeScript 7 (strict, ES modules) | Type safety across API and web |
| API framework | **Fastify 5** | Fast, built-in JSON-schema validation, plugin encapsulation, good TypeScript support |
| DB access | **Kysely** over **mysql2** | Typed SQL builder (not an ORM): you still write SQL-shaped code, but column names and types are checked at compile time |
| Database | **MySQL 8.4** in Docker | Sponsor's legacy system was MySQL; relational data |
| Auth | **bcryptjs** (cost 12), `@fastify/cookie`, `@fastify/rate-limit` | Standard, no native build step |
| Mail | **nodemailer** → **Mailpit** (fake inbox) in dev | Safe local email testing |
| Uploads | `@fastify/multipart` | Streaming multipart with size limits |
| Web | **React 19 + Vite 8 + MUI 9**, `@mui/x-charts`, `dayjs` | Accessible component library, theming |
| Tests | **Vitest 5**, Testing Library, jsdom | One runner for both apps |
| Lint | **oxlint** | Fast |
| CI | GitHub Actions | Typecheck, lint, migrations on real MySQL, tests with coverage gate |

---

## 2. Architecture at a glance

```
Browser (React + Vite, port 5173)
   |  fetch("/api/...")   cookie: rescate_session (HttpOnly)
   v
Vite dev proxy  (strips "/api", forwards to http://localhost:3000)
   v
Fastify app (127.0.0.1:3000)
   |  CORS (one allowed origin, credentials on)  ->  cookie plugin  ->  GUARD (onRequest hook)
   v
Routes   (src/http/routes/*)         translate HTTP <-> service calls, nothing else
   v
Services (src/services/*)            business rules, validation, orchestration
   v
Repositories (src/repositories/*)    the ONLY place SQL lives (Kysely)
   v
MySQL 8.4 (Docker, named volume)     26 tables, created by numbered migration files

Side systems:  Mailpit (SMTP fake inbox, :1025 / UI :8025)   |   attachments folder on disk (StorageService)
```

**The layering rule** (memorize this, it explains the whole codebase): *routes know HTTP, services know rules, repositories know SQL, and `domain/` knows neither.* Each layer only calls the layer below it. Consequences:

- A rule change (for example "a clinic chart needs a provider") touches only `ChartService.ts`.
- A table change touches only a repository and `db/types.ts`.
- Tests can swap any layer for a fake (see "dependency injection" below).

**Dependency injection by factory functions.** There are no classes with hidden globals (except `ReportService`, a class with an injected repository). Every repository and service is created by a `createXxx(deps)` function that receives what it needs: `createChartService({ charts, patients, users, traumaCauses, storage })`. `src/main.ts` is the **only** place that builds the real objects and wires them together (the "composition root"). Tests build the same things with fakes. That is the answer to "how do you test without a database?".

**Server-driven form.** The React form has almost no hardcoded business knowledge. It asks the server: `GET /form/natures` (what can be picked), `GET /form/definition` (which sections are required/allowed for this selection), `GET /form/fields` (every field's type, limits, choices). A new field added to the server's parser description appears in the form with no new screen code, because `FieldInput.tsx` draws any field from its description.

**Single sources of truth** (each concept lives in exactly one place):

| Concept | Where |
|---|---|
| Who may do what | `apps/api/src/http/permissions.ts` (the client receives the list from the server at login, so it cannot drift) |
| Which sections a chart needs | `apps/api/src/domain/sections.ts` (the "section registry") |
| Field names, types, limits | `apps/api/src/http/submissionParser.ts` (also generates `GET /form/fields`) |
| Nature-of-call names (EN/ES) | `apps/api/src/domain/natureLabels.ts` (nature **codes** are stored in the DB) |
| Table types | `apps/api/src/db/types.ts` |
| Colors/fonts | `apps/web/src/theme/tokens.ts` |

---

## 3. Repo map

```
rescate_senior_project/
├── .env.example            template for the root .env (shared by Docker Compose AND the API)
├── docker-compose.yml      MySQL 8.4 (named volume db_data) + Mailpit
├── .github/                CI workflow (main.yml), PR template, dependabot
├── README.md               short setup guide
├── repo-map.md             a (partly stale) file-by-file map written 2026-12-01
├── docs/                   api-reference, data-model, getting-started, testing, open-questions,
│                           append_to_chart  (NOTE: docs/ is gitignored except append_to_chart.md)
├── apps/
│   ├── api/                the Fastify API
│   │   ├── migrations/     0001..0011 numbered SQL files (run in order on an empty DB)
│   │   ├── seeds/          001 (4 patients, 16 charts) and 002 (demo insights data)
│   │   ├── scripts/        create-admin.ts, write-form-fields-fixture.ts
│   │   ├── src/
│   │   │   ├── main.ts     composition root: builds everything, starts server
│   │   │   ├── config/     the only file that reads environment variables
│   │   │   ├── db/         Kysely connection + TypeScript types for every table
│   │   │   ├── domain/     Chart types, section registry, nature labels, incident numbers
│   │   │   ├── http/       app.ts, guard.ts, permissions.ts, submissionParser.ts, routes/
│   │   │   ├── repositories/   all SQL (plus chart/ with the big writers/reader)
│   │   │   └── services/   business rules, mail, storage, reports
│   │   └── test/           44 test files (+ support/fakeDb.ts)
│   └── web/                the React app
│       ├── src/            App, NavBar, menus, LoginPage, ChartBrowser, and folders:
│       │                   account/ addenda/ auth/ chartForm/ insights/ components/ layout/ theme/
│       └── test/           13 test files + fixtures/formFields.json
├── legacy/                 old Express + React system (read-only reference, not used)
├── packages/shared/        EMPTY placeholder folders (not used)
└── forms/                  empty
```

Empty placeholder folders exist in `apps/api/src` (`infrastructure`, `jobs`, `security`, `http/middleware`) and `apps/web/src` (`features/*`, `i18n`, `offline`, ...). They are planned structure, not code. Don't be caught explaining them as features.

---

## 4. Running it locally

**Prerequisites:** Docker Desktop running; Node 24+.

**One-time setup**

1. Copy `.env.example` to `.env` at the repo root and set a dev DB password. This one file feeds **both** Docker Compose (`${DB_PASSWORD}` etc.) and the API (`node --env-file=../../.env`).
2. `npm install` in `apps/api` and in `apps/web`.
3. `docker compose up -d`, wait for the `db` health check to say `healthy` (it pings MySQL every 5 s).
4. Run **every** migration in file-name order, then **every** seed, by piping each `.sql` into `mysql` inside the container with `--default-character-set=utf8mb4` (without it Spanish accents are mangled to `Ã³`). Migrations are for a **new, empty database**: they add and drop columns, so a second run fails with "Duplicate column name". To start over: `docker compose down -v`, then up again, then redo step 4. (There is deliberately no automatic init-folder mount; the loops make a new migration get picked up without editing docs.)
5. Create the first admin: from `apps/api`, `npm run create-admin -- you@example.com`. It sends a setup link through Mailpit; open `http://localhost:8025`, click it, choose a password of at least 12 characters, then log in.

**Every time (two terminals)**

- API: `cd apps/api && npm run dev` (tsx watch, loads `../../.env`), listens on `127.0.0.1:3000`.
- Web: `cd apps/web && npm run dev`, serves on `http://localhost:5173`. Vite proxies `/api/*` to the API and strips the `/api` prefix, so the browser sees **one origin** (this is why cookies "just work" and why CORS is a second line of defense, not the main path).

**Environment variables** (all read in `apps/api/src/config/index.ts`, nowhere else)

| Variable | Default | Purpose |
|---|---|---|
| `DB_HOST/PORT/USER/PASSWORD/NAME` | required (app exits naming the missing one) | MySQL connection |
| `API_PORT` | 3000 | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | The one origin allowed to call the API; also the only Origin the guard accepts on data-changing requests |
| `ATTACHMENTS_DIR` | `attachments` | Folder for uploaded files (gitignored) |
| `SMTP_HOST/PORT/USER/PASSWORD`, `MAIL_FROM` | Mailpit on localhost:1025 | Outgoing mail |
| `APP_URL` | `http://localhost:5173` | Base of the invite link in emails |
| `SESSION_IDLE_MINUTES` | 120 | Idle timeout |
| `SESSION_ABSOLUTE_HOURS` | 12 | Hard session lifetime |
| `NODE_ENV` | | `production` turns on the cookie `Secure` flag; `test` silences the Fastify logger |

**Docker Compose** defines two services: `db` (mysql:8.4, bound to `127.0.0.1` only, named volume so data survives restarts, healthcheck) and `mail` (Mailpit v1.32.0, SMTP on 1025, web inbox on 8025, both bound to localhost).

**Useful commands**

| What | Command (in the app's folder) |
|---|---|
| API typecheck | `npx tsc --noEmit` |
| API lint | `npm run lint` |
| API tests, no DB | `npm test` |
| API tests with real DB | `npm run test:db` (sets `RUN_DB_TESTS=1`, loads root `.env`) |
| Web lint / typecheck / build / test | `npm run lint`, `npx tsc -b`, `npm run build`, `npm test` |
| Coverage gate (70%) | `npm run test:coverage` |
| Refresh the web's saved copy of `/form/fields` | `npx tsx scripts/write-form-fields-fixture.ts` (in `apps/api`) |

A TypeScript quirk worth knowing: imports of your own files must end in `.js` (for example `./http/app.js`) even though the files are `.ts`, because of `module: nodenext`.

---

## 5. Domain concepts (the vocabulary you must own)

**Chart** = one patient encounter, a legally meaningful medical record. Once submitted it is **immutable** (no update/delete code path exists). Corrections are **addenda**.

**Call type** = `clinic` (patient came to the clinic) or `ambulance` (an emergency response). Exactly one per chart. Each has its own "block" with its own table: `clinic_visits` (intake/discharge times, reason, instructions) or `ambulance_calls` (location, unit, care level, five dispatch timeline timestamps, etc.).

**Nature of call** = the type of problem, one of **21 codes**: `bp_check, injection, cardiac, ob, pulmonary, trauma, minor_wound, suture_removal, significant_injury_or_illness, medical_other, abd_pain, stroke, cardiac_arrest_death, seizure, diabetic_problem, mental_health, drugs_alcohol, wound_check, nausea_vomiting, heat_injury, cold_injury`. The database stores the **code**, never the label; labels (EN/ES) live in `natureLabels.ts`. Four natures are **clinic-only** (`bp_check`, `injection`, `minor_wound`, `suture_removal`); the other 17 can be either call type.

**Short form vs full chart.** Ten natures have a **short clinic form** (the four clinic-only ones plus `abd_pain, mental_health, drugs_alcohol, diabetic_problem, wound_check, nausea_vomiting`). A clinic chart of a short-form nature requires fewer sections. **Every ambulance chart, and every clinic chart of a non-short-form nature, uses the full chart.** The rule (`usesFullChart`): ambulance → full; nature not in the short list → full; otherwise whatever the request's `full_chart` option says. (The web form never sets it: its "Show all sections" checkbox only reveals optional sections, so short-form natures always use the short tier from this form.)

**Sections.** A chart is a header plus "sections", each a table keyed by `chart_id`:

| Section key | Table | Rows | Notes |
|---|---|---|---|
| `clinic` / `ambulance` | `clinic_visits` / `ambulance_calls` | exactly 1 | the call-type block |
| `crew` | `chart_crew` | many | real system users on the call; each member must be an active user |
| `vehicle_accident` | `vehicle_accident` | 1 | ambulance only; type, impact, speed, safety equipment, ejection |
| `chart_patient_info` | `chart_patient_info` | 1 | weight, classification, allergies, history, medicines, alcohol/drug use |
| `vitals` | `vitals` | many | heart rate, BP, SpO2, GCS, temp, pain, AVPU, RASS, MAP, ECG, blood glucose... |
| `medications_given` | `medications_given` | many | name, dose, unit, route, infusion fields, time, who gave |
| `wound_care` | `wound_care` | 1 | one section serves minor wound, suture removal, wound check |
| `obstetrics` | `obstetrics` | 1 | gravida/para, delivery, APGAR scores |
| `transport` | `transports` | 1 | destination and times; optional on either call type |
| `consent_forms` | `chart_forms` | many | consent or AMA form: signer, language, text version, witness |
| `procedures_performed` | `procedures_performed` | many | optional |
| `fluid_intake_output` | `fluid_intake_output` | many | optional |
| `physical_exam` | `physical_exam` | many | region + side + finding; required for `abd_pain` |
| `assessments` | `assessments` | 1 | pulse, burn calc, stroke screen; optional |

**The section registry** (`domain/sections.ts`) records for each section: its table, whether it has one or many rows, which call types allow it, and **when it is required** under the short form and under the full chart. A requirement is one of: `always`, `never`, `if_transport` (the Transport checkbox), `if_vehicle_accident` (the checkbox), or a list of natures. Function `requiredSections(callType, nature, options)` returns the list; `allowedSections(callType)` returns what may be present at all. **Anything allowed but not required is an optional extra** the user can add.

What that produces (useful examples, all also require `crew` and `consent_forms`, plus the call block):

| Chart | Required sections beyond crew, consent and the call block |
|---|---|
| Clinic B/P check (short) | `vitals` |
| Clinic injection (short) | `chart_patient_info`, `medications_given` |
| Clinic minor wound / suture removal / wound check (short) | `wound_care` |
| Clinic abd pain (short) | `chart_patient_info`, `vitals`, `physical_exam` |
| Clinic mental health / drugs-alcohol / nausea-vomiting (short) | `chart_patient_info`, `vitals` |
| Clinic diabetic problem (short) | `chart_patient_info`, `vitals`, `medications_given` |
| Any ambulance chart or non-short clinic nature (full) | `chart_patient_info`, `vitals` (+ `obstetrics` for `ob`, + `vehicle_accident` if ticked, + `wound_care`/`medications_given`/`physical_exam` only for the natures that demand them) |
| Any chart with **Transport** ticked | adds `transport` (and then 5 transport fields become required) |
| An **AMA** chart | **only** `consent_forms` |

**AMA ("against medical advice").** The patient refused care and left. An AMA is represented as a consent form whose `form_type` is `ama`. It needs a **witness**, requires only the consent section, and **forbids** care sections (medications, procedures, wound care, fluids). The server detects AMA from the presence of an AMA form.

**Trauma cause.** A `trauma` chart must pick one of 20 causes from the `trauma_causes` lookup table (foreign key, bilingual), so the board can count causes later.

**Incident number.** Every chart gets a server-made unique id like `RSC-20261128-K7M2QX` (date + 6 characters from an alphabet that omits look-alikes `0,1,I,L,O`, generated with `crypto.randomInt`). The form **asks the server for it** when a chart is started and shows it read-only; a person never types one. The DB has a unique key, and on a rare collision the service generates a new number and retries up to 5 times.

**Patient identity.** Everything about a patient is optional (unconscious patients, children), **except** that every chart needs a **birth date or an estimated age (0 to 130)**. With a birth date the age is calculated; the estimate is only used when there is none.

**Trainee / practice.** A trainee's submission goes through the full validation and is then discarded: response `practice_discarded`, nothing stored (not even uploaded files). This lets new people practice with real rules and zero data risk.

**Addendum.** Notes and attachments added to a **submitted** chart afterwards. Add-only, with author and timestamp. This is how "charts are never edited" and "mistakes can still be corrected" coexist.

**Requirement IDs.** Code comments cite sponsor/class requirements: FR1, FR3, FR4 (accounts), FR10 (legacy data safety net), FR11 (audit log), FR12 (immutable records), NFR9, NFR12, NFR15. PRs must list the IDs they serve (see the PR template).

---

## 6. The database

### 6.1 Shape

MySQL 8.4, InnoDB, `utf8mb4`. **26 tables.** Primary keys are named for the table (`patient_id`, `chart_id`, `vital_id`, ...), not just `id`, so joins read clearly.

```
patients 1 ---- * charts 1 ---- 0..1 clinic_visits        (call_type = clinic)
                        1 ---- 0..1 ambulance_calls       (call_type = ambulance)
                        1 ---- 0..1 transports            (either call type)
                        1 ---- 0..1 vehicle_accident, wound_care, obstetrics, chart_patient_info, assessments
                        1 ---- 0..* vitals, medications_given, procedures_performed, fluid_intake_output,
                                    physical_exam, chart_crew, chart_forms, notes, attachments
users 1 ---- * charts (created_by)      users 1 ---- * notes, attachments, chart_crew, sessions, user_tokens, audit_log
trauma_causes 1 ---- * charts (trauma_cause_id)
chart_forms ---> attachments  (signature and witness signature are stored as attachment rows)
```

**The core design idea ("PA3 design").** Fields every chart shares live in `charts`. Clinic-only and ambulance-only fields live in their **own tables**. Every other part (vitals, medications, wound care...) is its **own table keyed by `chart_id`**, and which tables a chart uses depends on its call type and nature. Why: a clinic B/P check is not burdened with ambulance dispatch columns, nothing wide and mostly-empty is stored (NFR12), and the schema mirrors the code (one table, one section, one writer function). Child tables use `ON DELETE CASCADE`, but no code path ever deletes a chart.

### 6.2 Tables by group

**People and access**

| Table | Holds | Key details |
|---|---|---|
| `users` | Staff accounts | `email` required + unique; `role` enum (`admin, provider, board, trainee`); `language_preferred` (`en/es`); `is_active`; `password_hash` (only `AuthRepository` ever reads it); `password_set_at` (null until setup finished); `invited_by`; `last_login_at`; `failed_login_attempts`, `locked_until` (lockout). An **invited** user has only email + role until they finish setup (`username`, `name`, `password_hash` are nullable since migration 0004) |
| `user_tokens` | Single-use setup/reset links | stores the **SHA-256 hash** of the token, never the token; `purpose` (`setup`/`reset`), `expires_at`, `used_at` |
| `sessions` | Login sessions | `token_hash` (SHA-256 of the cookie value, unique), `created_at`, `expires_at`, `last_used_at`; cascade-deleted with the user; index on `expires_at` for cleanup |
| `audit_log` | Who did what, when, from where | `user_id` (nullable: failed login with unknown user), `action`, `entity`, `entity_id`, `ip_address`, `user_agent`, `details` JSON, `created_at`; three indexes |

**Patients and charts**

| Table | Holds | Key details |
|---|---|---|
| `patients` | A person receiving care | all identity fields nullable; `estimated_age` with a CHECK 0..130; `birth_date`; phone, email, home address (these are **never** returned by repository reads) |
| `charts` | What every chart shares | `chart_uuid` (public id), `incident_number` (**unique**), `patient_id`, `created_by`, `nature_of_call` (code string), `call_type`, `encounter_date` (DATETIME), `narrative` (TEXT), `trauma_cause_id`, `is_completed`, `needs_review` (for future offline sync), `submitted_at`, `form_version`, `legacy_chart_id` (unique), `created_at` |
| `clinic_visits`, `ambulance_calls`, `transports` | Call-type blocks and transport | PK is `chart_id` itself (one row per chart) |
| `vehicle_accident`, `wound_care`, `obstetrics`, `chart_patient_info`, `assessments` | One-row-per-chart sections | PK `chart_id` |
| `vitals`, `medications_given`, `procedures_performed`, `fluid_intake_output`, `physical_exam`, `chart_crew`, `chart_forms` | Many-row sections | own id + `chart_id`. `fluid_intake_output` is unique on (chart, kind, phase); `physical_exam` unique on (chart, region, side, finding) |
| `notes` | Addendum notes | `chart_id`, `user_id`, `note`, `reason` (why it was added), `date_added` (DB-set) |
| `attachments` | **Metadata only** for files | `attachment_uuid` (the public, unguessable id), `storage_key` (file name on disk; never sent to the client), `file_type`, `original_name`, `size_bytes`, `uploaded_by`, `time_captured`, `uploaded_at` |

**Lookups and migration safety net**

| Table | Holds |
|---|---|
| `trauma_causes` | 20 causes with `code`, `name_en`, `name_es`, `is_active` (a retired cause stays on old charts but is no longer offered) |
| `procedure_catalog` | Searchable procedure list with a FULLTEXT index on both languages. **Currently empty.** |
| `charts_v1_archive` | Untouched JSON copy of legacy rows (entity + legacy_id unique) so a data migration can never lose anything (FR10). No code currently writes to it in production; the repository exists for the future migration tool |

### 6.3 Migrations, one by one (run in order on an empty DB)

| # | File | What it does and why |
|---|---|---|
| 0001 | `0001_init.sql` | Creates `patients` and `charts` (the prototype's two tables) |
| 0002 | `0002_chart_details_tables.sql` | `users`, both call blocks, every section table, `trauma_causes`, `charts_v1_archive`. The big schema |
| 0003 | `0003_schema_additions.sql` | Relaxes patient contact fields (unconscious/children), adds `chart_uuid`, `incident_number`, `trauma_cause_id`, `created_by`, `needs_review`, `created_at`, `submitted_at`, FKs, ambulance incident location/address |
| 0004 | `0004_user_auth.sql` | Invite-based accounts: username/password/name become optional until setup, email required, adds `invited_by`, `password_set_at`, `last_login_at`; creates `user_tokens` |
| 0005 | `0005_post_call_changes.sql` | Everything learned on the 11/17 sponsor call: anonymous patients, `charts.narrative`, **drops `is_practice`** (practice charts are never stored), `notes.reason`, `procedure_catalog`, crew re-pointed from `ambulance_calls` to `charts` (so clinic charts can have crew), transport start time and receiving doctor, infusion columns, vitals additions (AVPU, RASS, MAP, methods, ECG), alcohol/drug use and airway indications, incident location type, consent **witness** columns |
| 0006 | `0006_age_glucose_audit.sql` | `patients.estimated_age` (+ CHECK), drops per-visit age, `vitals.blood_glucose`, crew identity CHECK (user id or a name), creates `audit_log` |
| 0007 | `0007_trauma_causes.sql` | Inserts the 20 trauma causes with Spanish names (uses `SET NAMES utf8mb4`) |
| 0008 | `0008_unique_incident_number.sql` | Unique key on `charts.incident_number` (MySQL allows many NULLs, so old charts without a number are fine) |
| 0009 | `0009_edit_attachments.sql` | `original_name`, `size_bytes`, `uploaded_at` on attachments |
| 0010 | `0010_sessions.sql` | `sessions` table; `failed_login_attempts`, `locked_until` on users |
| 0011 | `0011_chart_search_indexes.sql` | Index on `charts(encounter_date, chart_id)` and `patients(last_name, first_name)` for the View Charts search/sort |

**Rule:** never edit a migration that has been shared; add a new numbered file. Migrations are not idempotent and have no automated "down"; reset the whole DB in dev.

### 6.4 Seeds

- `001_prototype_seed.sql`: **empties `charts` and `patients`** (with foreign key checks off), then inserts 4 patients and 16 charts. Those charts were written for the prototype and store **labels** like `"B/P check"` in `nature_of_call` rather than codes (they predate the "store the code" decision), and they have no `submitted_at`, so the Notes & attachments panel says "can be added once submitted" for them. It also contains real-looking names/emails of team members (flagged in memory as something to replace with fake data).
- `002_demo_insights_seed.sql` (2,500+ lines, script-generated): 48 fictional patients (emails end in `@demo.rescate.test`) and **460 charts** (386 clinic, 74 ambulance with 53 transports) with incident numbers `DEMO-0001`..., dated **relative to when the file runs** (about 60 days back up to "now") so the default "last 7 days" dashboard is always full. Safe to re-run: it deletes only its own rows first, and cleans orphan child rows left by 001's truncate. Run it the morning of the demo.

### 6.5 Conventions in code (`db/types.ts`)

`types.ts` gives Kysely a TypeScript type per table. It documents how **mysql2** delivers values and the repositories convert them: `BOOLEAN` arrives as `0/1`; `DECIMAL` as a **string**; `SET` columns as comma-separated strings (impact, safety equipment, history-given-by); `JSON` columns arrive parsed but must be **stringified on write** (mysql2 won't convert an object). Nullable yes/no columns must keep "not answered" as `NULL`, not `0` (`boolToDb` helper).

### 6.6 Time handling (important caveat)

`DATETIME` has **no time zone**. The form sends local wall-clock text (`2026-11-28T10:15`), the parser makes a `Date` in the API machine's zone, mysql2 writes it as local time, and the API answers with ISO-UTC text which the browser shows in its zone. This is consistent when the API host and the users share a zone (true for a single site, but not for a cloud server in another zone). The reports use **UTC day boundaries**, which can shift a range by the zone offset. Documented as an unresolved decision (store UTC, or store the zone), see section 15.

---

## 7. Backend deep dive (`apps/api`)

### 7.1 `src/main.ts`: the composition root

Order of events at startup:

1. `createDb(config.db)` makes the Kysely instance over a mysql2 pool.
2. Builds **mail** (nodemailer transport + `MailService`), **users** repo, **accounts** service (setup link valid 24 h = `SETUP_LINK_MINUTES = 1440`).
3. Builds **audit** repo, **sessions** repo, and **auth** service with options idle/absolute from config, `maxFailedAttempts: 5`, `lockMinutes: 15`.
4. Builds **charts** repo, **report** service, **patients** repo, **trauma causes** repo, local **storage** (folder from config), **chart** service, **addendum** repo/service, **attachment** service.
5. `buildApp(repositories, services, formRouteDeps)` assembles the Fastify app.
6. `app.register(reportRoutes, { prefix: "/reports", reportService })` adds the dashboard route.
7. Deletes expired sessions once now and then **hourly** (`setInterval(...).unref()` so the timer never keeps the process alive).
8. Listens on `127.0.0.1` (loopback only; not exposed on the network). On a listen failure: logs, closes the DB pool, exits 1.

### 7.2 `config/index.ts` and `db/index.ts`

`config` has a `required()` helper that **throws naming the missing variable** if a DB variable is absent, which is why the API "exits naming a missing env variable" in troubleshooting. It is the only file that touches `process.env`. `createDb` returns a Kysely over a `MysqlDialect` with a mysql2 pool.

### 7.3 `http/app.ts`: building the Fastify app

`buildApp` takes repositories (`charts`, `patients`) and an object of **optional** services (`accounts`, `addenda`, `attachments`, `auth`) plus the optional chart-form dependencies. They're optional so that tests can build a minimal app with fakes and only the routes under test.

Registration order matters:

1. **CORS** with `origin: config.corsOrigin, credentials: true`.
2. **Cookie** plugin.
3. **Guard** (only when an `auth` service is supplied).
4. Prototype read routes (all `chart.view`): `GET /charts` (everything, a leftover from the prototype; the web no longer uses it), `GET /charts/search`, `GET /charts/:id`, `GET /patients/search`, `GET /patients/:id`, `GET /patients/:id/charts`.
5. Feature route groups: addenda, attachments, accounts, auth, chart form.

Fastify's **JSON schema** on routes does validation *and coercion*: path ids are `integer >= 1` (so `/charts/abc` or `/charts/0` is a 400 before any code runs and the handler receives a real number); the search route's query is schema-validated (`q` max 100 chars, `from/to` must be `YYYY-MM-DD`, `sort` enum with default, `limit` 1 to 100 default 25, `offset` >= 0). The handler then rejects `from > to` with 400 and splits `q` into **up to 8 whitespace tokens**.

### 7.4 `http/permissions.ts` and `http/guard.ts`: default-deny security

**permissions.ts** is one table: role → list of permissions. Permissions: `chart.create, chart.view, chart.append, insights.view, user.invite, settings.manage`.

| Role | Permissions |
|---|---|
| admin | all six |
| provider | create, view, append, insights |
| board | insights |
| trainee | create |

`can(role, permission)` is the only check function.

**guard.ts** does two things:

1. **At route registration (`onRoute` hook):** every route must declare `config: { public: true }` **or** `config: { permission: "..." }`. A route with neither makes **the app refuse to start**. A forgotten route can therefore never be accidentally open. (`HEAD`/`OPTIONS`-only routes are exempt.)
2. **On every request (`onRequest` hook):**
   - skips 404s and `OPTIONS` preflights;
   - for `POST/PUT/PATCH/DELETE`: if an `Origin` header **exists** and is not exactly the configured origin → `403 forbidden` (CSRF defense in depth on top of `SameSite=Lax`);
   - public route → allowed;
   - reads the session cookie; none → `401 unauthenticated`;
   - `auth.authenticate(token)`; invalid/expired → clears the cookie and `401`;
   - permission missing for the role → `403 forbidden`;
   - otherwise attaches `request.currentUser` (the decorated request property) for handlers to use.

Handlers never trust a client-supplied identity: `created_by`, note author and uploader come from `request.currentUser`. The chart parser even **rejects** a `created_by` field with `not_allowed`.

### 7.5 Route table (every endpoint)

| Method + path | Permission | Purpose |
|---|---|---|
| `POST /auth/login` | public (rate-limited 10/min) | start a session |
| `POST /auth/logout` | public | end a session, always 204 |
| `GET /auth/me` | public | who is logged in + their permissions, or 401 |
| `POST /auth/setup` | public | finish an invited account with the emailed token |
| `POST /users/invite` | `user.invite` | admin invites by email |
| `GET /form/natures` | `chart.create` | the 21 natures with labels, short-form flag, allowed call types |
| `GET /form/definition` | `chart.create` | which sections are required/allowed for a selection |
| `GET /form/fields` | `chart.create` | description of every field |
| `GET /form/trauma-causes` | `chart.create` | active trauma causes |
| `GET /form/incident-number` | `chart.create` | a fresh incident number |
| `GET /form/staff?role=` | `chart.create` | active staff for the crew list |
| `POST /charts` | `chart.create` | submit a chart (JSON, or multipart with files) |
| `GET /charts` | `chart.view` | all charts (legacy prototype list) |
| `GET /charts/search` | `chart.view` | search, filter, sort, page |
| `GET /charts/:id` | `chart.view` | one chart summary row |
| `GET /charts/:id/detail` | `chart.view` | whole chart with every section |
| `GET /patients/search?q=` | `chart.view` | find an existing patient (max 10) |
| `GET /patients/:id`, `GET /patients/:id/charts` | `chart.view` | patient / that patient's charts |
| `POST /charts/:id/notes` | `chart.append` | add an addendum note |
| `GET /charts/:id/notes` | `chart.view` | list notes (oldest first) |
| `POST /charts/:id/attachments` | `chart.append` | upload a file |
| `GET /charts/:id/attachments` | `chart.view` | list attachment metadata |
| `GET /attachments/:uuid` | `chart.view` | download a file |
| `GET /reports/dashboard` | `insights.view` | the four insights reports |

**Status code conventions:** 400 schema/shape problems; 401 not signed in; 403 not allowed (or foreign Origin); 404 unknown id; 409 conflict (email taken; chart not submitted); 413 file too large; 415 unsupported file type; 422 `validation_failed` with an `issues` list; 429 rate limit; 500 `internal_error`. Domain errors use **short codes** (`chart_not_submitted`), not English sentences, so the web app can show them in either language.

### 7.6 Authentication and sessions (the most security-relevant part)

**Files:** `routes/auth.ts`, `services/AuthService.ts`, `repositories/AuthRepository.ts`, `SessionRepository.ts`, `AuditRepository.ts`.

**Login (`POST /auth/login`)**

1. Route schema: email (format, max 255) and password (1 to 200 chars) required. Rate limit: **10 requests per minute per client** (`@fastify/rate-limit` registered in an encapsulated scope with `global: false`, only the login route opts in).
2. If the browser already sent a session cookie, the old session is **logged out first** (prevents leaving old sessions behind / session fixation).
3. `AuthService.login`:
   - lowercases and trims the email; loads the account via `AuthRepository.findForLogin`;
   - decides whether the account is **usable**: exists, has a `password_hash`, `password_set_at` set, and `is_active = 1`;
   - **always runs one bcrypt comparison**, against the real hash if usable or against a lazily created **dummy hash** if not. That equalizes response time so an attacker cannot tell "no such account" from "wrong password" by timing;
   - unusable → audit `auth.login_failed` (reason `unusable_account`) and return `invalid_credentials`;
   - **locked** (`locked_until` in the future) → audit (`locked`) and fail, even if the password was right;
   - wrong password → increments the DB counter; at **5 failures** sets `locked_until = now + 15 min`, resets the counter, and audits `auth.account_locked`; always audits `auth.login_failed` (`bad_password`);
   - success → generates a **32-byte random token** (`base64url`), stores only its **SHA-256 hash** in `sessions` with `expires_at = now + 12 h`, resets failure counters and sets `last_login_at`, audits `auth.login`.
4. Every failure returns the same `401 { error: "invalid_credentials" }`, so the response never reveals which condition occurred.
5. The route sets the cookie `rescate_session`: `httpOnly` (JavaScript can't read it, so XSS can't steal it), `sameSite: lax`, `path: /`, `secure` in production, `expires` = absolute expiry. Response has `Cache-Control: no-store`. Body: `{ user, permissions }`, where permissions come straight from `ROLE_PERMISSIONS`, so the client never keeps its own copy.

**Per-request check (`AuthService.authenticate`)** looks up the session joined to its user in **one query**, and treats it as dead if: the user was deactivated, `now >= expires_at` (absolute 12 h), or `now - last_used_at > 120 min` (idle). Dead sessions are deleted. Live sessions get `last_used_at` refreshed ("sliding" idle window, capped by the absolute limit). Because the user row is joined every time, **deactivating a user kills their session immediately**; with a stateless JWT (the legacy system) you could not do that.

**Logout** deletes the session row and audits `auth.logout`; the route always clears the cookie and returns 204. **`GET /auth/me`** is how the web app finds out on page load whether someone is signed in.

**Why server-side sessions instead of JWT:** instant revocation, deactivation takes effect immediately, idle timeout is enforceable, and nothing sensitive lives in the browser (only an opaque random id). Even a database leak exposes only token **hashes**, which can't be replayed as cookies.

**Cleanup:** `deleteExpired` at startup and hourly.

### 7.7 Account invitations and setup (`AccountService`, `accounts.ts`, `UserRepository`, `MailService`)

1. **Admin invites** (`POST /users/invite`, `user.invite`): body `{ email, role, language }`. `AccountService.invite(invitedBy, request)`:
   - normalizes the email; looks up an existing user;
   - existing **with** a password already set → `409 email_taken`;
   - existing **without** (invited earlier, never finished) → sends a **fresh link**, response `200 { resent: true }`;
   - new → creates the user (email, role, language, `invited_by`), sends link, `201 { resent: false }`.
2. **The link:** a random 32-byte token; only its SHA-256 hash is saved in `user_tokens` (purpose `setup`, expires in 24 h); the emailed URL is `APP_URL/setup?token=...`. The email is sent in the language the admin chose (EN or ES), through nodemailer.
3. **User completes setup** (`POST /auth/setup`, public): token, name (required), optional username/phone, password. Rules: **at least 12 characters and at most 72 bytes** (bcrypt only uses the first 72 bytes, so more would be silently ignored). The token is **consumed atomically**: a single `UPDATE ... SET used_at = now WHERE token_hash = ? AND purpose = 'setup' AND used_at IS NULL AND expires_at > now`; exactly one affected row means valid, anything else means `invalid_or_expired_link`. That makes tokens single-use even with two simultaneous clicks. Then bcrypt (cost 12) hashes the password and the user row is completed (`password_set_at` set, which is what makes the account "usable" for login).
4. **First admin** has no inviter, so the script `scripts/create-admin.ts` reuses the same invite flow with `invitedBy = null`. It refuses if a login-capable admin already exists unless `--force`. No password is ever typed or stored by the script.
5. **MailService** is the only code that sends email. It has `sendSetup` and `sendReset` (reset is built but no route uses it yet), with EN/ES subject/body, and a `formatDuration` helper that turns 1440 minutes into "24 hours"/"24 horas".

### 7.8 The chart form lookups and the section registry

`routes/chartForm.ts` registers the lookups, each guarded by `chart.create`:

- `GET /form/natures` → `chartService.listNatures()` (code, `label_en`, `label_es`, `has_short_form`, `call_types`).
- `GET /form/definition?call_type=&nature=&full_chart=&transport=&vehicle_accident=&ama=` → validates each query value (`true`/`false` flags, known nature, known call type; bad input → `400 invalid_request` with `issues`), then `chartService.describeForm(...)` returns `{ uses_full_chart, has_short_form, required_sections, allowed_sections, requires_trauma_cause }`. The web re-asks this **every time a checkbox or the nature changes**.
- `GET /form/fields` → `describeFields()`.
- `GET /form/trauma-causes`, `GET /form/incident-number`, `GET /form/staff` (active users, optionally one role).

### 7.9 `http/submissionParser.ts`: shape-checking the JSON

Purpose: turn "whatever JSON the browser sent" into a **typed `ChartSubmission`**, or a precise list of issues. It checks **shape**, not business rules.

- A declarative **field spec** table defines every field of the clinic block, ambulance block, new patient, options, and each section: `kind` (`string, int, uint, number, boolean, datetime, date, json`, or an enum/list of allowed values), `required`, `min`, `max`, `maxLength`. Helper builders (`str`, `uint`, `dec`, `dt`, `oneOf`, `listOf`) keep it compact. Unsigned ints max at 4,294,967,295 (MySQL's INT UNSIGNED).
- **The same table feeds `describeFields()`**, which is what `GET /form/fields` returns. So parser and form can never disagree. A test (`formFieldsFixture.test.ts`) also verifies the web's saved copy of that description is identical to the real one.
- `Parser.object(raw, fields, path)` enforces: it is an object; **unknown keys are errors** (`unknown_field`); required fields present; each present value the right kind; `null`, empty and missing all mean "no answer". Errors carry a **dotted path** (`sections.vitals.0.heart_rate`) so the form can highlight the exact input.
- **Dates:** a date-only string like `2026-11-28` becomes **noon local time** (so no time zone can move it to the day before/after). Date-times like `2026-11-28T10:15` (with or without seconds/zone) become `Date`s; impossible dates like Feb 31 are rejected.
- `parseSubmission(body)` rejects `created_by` explicitly, rejects unknown top-level keys, requires `call_type`, `nature_of_call`, `encounter_date`, accepts `narrative` (max 60,000), `trauma_cause_id`, `incident_number`, parses `patient` (**either** `{patient_id}` **or** `{new_patient: {...}}`), the call block, each section (list for "many" sections, object otherwise), and `options`.

### 7.10 `services/ChartService.ts`: every business rule

`submit(actor, submission, extras)` flow:

1. **Role gate:** `board` (and any unknown role) → `ForbiddenError` (403). Only `admin`, `provider`, `trainee` pass.
2. **Validate** (collects *all* issues, doesn't stop at the first, so the form can show everything at once). Issue = `{ field (dotted path), code (stable), message (English) }`:
   - nature must be known; call type must be `clinic`/`ambulance`; a clinic-only nature on an ambulance chart → `not_allowed_for_call_type`;
   - `incident_number`, if present, must match the exact server pattern (`INCIDENT_NUMBER_PATTERN`); a person can't invent one;
   - `encounter_date` valid; `narrative` not blank (**required on every chart**);
   - the call block exists (clinic block, or ambulance block with `call_category` `scene`/`transfer`);
   - **patient:** exactly one of existing/new; an existing id must exist; **birth date or estimated age required**; birth date must not be in the future; estimated age an integer 0..130;
   - **sections not allowed** for this call type (for example `vehicle_accident` on a clinic chart) → `not_allowed`;
   - **required sections** per the registry must be present and non-empty → `required`;
   - **consent/AMA forms:** signer name, signed_at, language `en/es`, text_version ≥ 1; an **AMA needs a witness name** (`witness_required`); if AMA, care sections (meds, procedures, wound care, fluids) → `not_allowed_with_ama`;
   - **transport ticked:** five fields required (destination, in-transport, arrive, transfer-of-care, transferred-to-doctor);
   - **medications:** each needs a name and an administration time;
   - **crew:** every user id must exist (`not_found`) and be active (`inactive`) so a made-up id is caught here as an issue, not as a database error; a **clinic chart with a crew must include at least one provider or admin** (`provider_required`; an admin counts as a provider); AMA needs no crew;
   - **trauma cause:** required when nature is `trauma`; if given it must exist and be active;
   - **notes/files written with the chart:** max 20 notes of 5,000 chars; max 10 files; each non-empty, ≤ 10 MB, and a real JPEG/PNG/HEIC/PDF by magic bytes.
3. Any issue → `ValidationError` → route returns `422 { error: "validation_failed", issues }`.
4. **Trainee** → returns `{ status: "practice_discarded" }` here (200). Nothing stored, no files touched.
5. **Save for admin/provider:**
   - files go to **storage first** (a database can't hold them), each under a server-made `<uuid>.<ext>` name;
   - notes get the fixed reason `"Entered with the chart"`;
   - `toNewChart` removes the `options` checkboxes, sets `created_by` from the logged-in actor (the old empty-string workaround for `history_of_present_illness` is gone; migration 0012 made the column nullable);
   - `charts.insertSubmitted(...)` in a **retry loop**: if MySQL reports a duplicate key (error 1062) the number is regenerated and the whole transaction retried, up to 5 attempts;
   - if saving fails for any reason, the already-stored files are **removed** (`Promise.allSettled`), so no orphan files remain.
6. Returns `{ status: "saved", chart_id, chart_uuid }` (201).

Other methods: `newIncidentNumber()`, `listNatures()`, `describeForm()` (the last two are thin wrappers over the registry).

**Route-level error handling** (`chartForm.ts`): `ValidationError` → 422, `ForbiddenError` → 403, specific MySQL errnos (NULL violation 1048, out-of-range 1264/1265, bad value 1292/1366/1406, FK 1452, check constraint 3819) → `422 database_rejected_value` with a logged warning (means a check the service missed); anything else → logged, `500 internal_error` with a generic message (**no internals or patient data leak**).

**Multipart submit.** `POST /charts` is registered in its own scope with `@fastify/multipart` (file size cap 10 MB, max 10 files, max 2 non-file fields). If the request is multipart, the route streams parts: file parts become buffers, and a field named `chart` carries the chart JSON (parsed with try/catch, bad JSON → 400). An optional top-level `notes` array of strings is pulled out before parsing (so the strict parser doesn't see it) and checked to be a list of text. Too-large files → 413 `file_too_large`; too many → 413 `too_many_files`.

### 7.11 Persistence: `repositories/chart/*`

**`insertSubmitted.ts`: saving a whole chart.**
- `assertWritable` double-checks no section is disallowed for the call type (defense in depth behind the service).
- Generates `chart_uuid` in the app (random UUID, so the id is known before commit).
- Opens **one transaction** (`db.transaction().execute`): creates the new patient if needed, inserts the `charts` row (`is_completed = 1`, `submitted_at = now`), then **in a fixed order** writes the call block, then crew, vehicle accident, patient info, vitals, medications, wound care, obstetrics, transport, procedures, fluids, physical exam, assessments, consent forms, then notes, then attachments. The chart row must exist first because every child table has a foreign key to it.
- Any failure at any step **rolls back everything**: no half-saved charts, no orphan patient row. Integration tests prove this against real MySQL.

**`sectionWriters.ts`: one small writer per section.** Rules every writer follows: missing optional field → written as `NULL` (`?? null`); nullable yes/no keeps "not answered" as NULL (`boolToDb`); many-row writers **return early on an empty list** (Kysely rejects an insert with zero rows); required-by-DB-but-optional-in-domain fields throw a clear error before any SQL; SET columns are joined with commas; JSON `details` is stringified. `writeConsentForms` also creates `attachments` rows for the patient and witness **signature images** (PNG) when signature keys are supplied, then links the form to them; the file itself was put in storage by the service before this runs. (The current web form doesn't send signature images; consent is a typed name. The plumbing is ready.)

**`readChart.ts`: reading a chart back (`ChartDetail`).** One "head" query joins `charts` + `patients` + `users` (creator name) + `trauma_causes`; then **15 section queries run in parallel** (`Promise.all`) for speed. `fromRow` shapes each row: **drops nulls** (a field nobody filled in is simply absent, never `null`), converts DECIMAL strings to numbers, 0/1 to booleans, SET strings to arrays. Crew includes the user's name; consent forms expose their signatures only as **attachment uuids**, never storage keys. Returns `undefined` if not found (route turns that into 404).

**`ChartRepository.ts`** exposes: `listCharts`, `searchCharts`, `getChartById`, `listChartsByPatientId`, `insertSubmitted`, `findById`, `findByUuid`, plus the three **report queries** used by the dashboard.

### 7.12 Chart search (`ChartRepository.searchCharts`, `app.ts` route)

Goal: let staff find a chart by whatever they remember. The request is split into **tokens** (max 8); a chart must satisfy **all tokens (AND)**. Each token is interpreted like this:

| Token looks like | Matches |
|---|---|
| 1 to 3 digits (`34`) | patient **age** equal to it: `COALESCE(TIMESTAMPDIFF(YEAR, birth_date, CURDATE()), estimated_age)`, so a real birth date wins over the estimate |
| anything else | first name or last name `LIKE %token%`, or `nature_of_call LIKE`, or `incident_number LIKE`, **or** the token appears in a nature's English or Spanish label (accent-insensitive, via Unicode normalization) and the chart's nature code is in that set, **or** (token ≥ 3 chars) `SOUNDEX` of first/last name equals SOUNDEX of the token (phonetic: "Jon" finds "John") |

`LIKE` wildcards (`%`, `_`, `\`) in user input are **escaped** so a search for `100%` is literal. Dates: `from` ≥ midnight; `to` is **inclusive** (`< to + 1 day`). Sort: date asc/desc or name asc/desc, always tie-broken by `chart_id desc` for stable paging. Paging: `limit`/`offset`; a second `COUNT(*)` query with the same filters runs **in parallel** so the UI can say "Showing 25 of 140". Indexes from migration 0011 support the date and name sorts.

Returns `{ items: ChartSummary[], total }`; each item has `patient_name` (`TRIM(CONCAT_WS(' ', first, last))`, empty for anonymous), birth date, estimated age, incident number, nature code.

### 7.13 Patients (`PatientRepository`, `patientWriter`)

Read methods return only **public columns** (id, names, birth date, estimated age, gender): never phone, email, or home address. `searchByName(tokens)` powers the "existing patient" picker: same token rules as chart search (age tokens, `LIKE`, SOUNDEX), only patients with at least one name, ordered, **max 10**. `insertPatient` (the one place a patient row is inserted) works on any Kysely handle, so it runs standalone or inside the chart transaction. `create` and `findCandidates` exist but are not wired to any route yet.

### 7.14 Addenda: notes and attachments

**Notes** (`addenda.ts` → `AddendumService` → `AddendumRepository`): `POST /charts/:id/notes` body `{ note (1 to 5000, must contain non-whitespace), reason (1 to 255) }`. Service: chart must **exist** (404 `chart_not_found`) and be **submitted** (409 `chart_not_submitted`, because an unsubmitted chart might still be edited); trims text; author = logged-in user; `date_added` set by MySQL. List is oldest first. There is **no edit or delete anywhere**.

**Attachments** (`attachments.ts` → `AttachmentService` → `AttachmentRepository` + `StorageService`):
- Upload: single multipart file in field `file`, optional `?time_captured=` ISO date-time (when a photo was taken). Checks in order: chart exists, chart submitted, ≤ 10 MB, non-empty, **real type**.
- **File type is detected from the first bytes ("magic numbers")**, not the file name or the browser's claim: JPEG `FF D8 FF`, PNG 8-byte signature, PDF `%PDF-`, HEIC via the `ftyp` box brand (`heic`, `heix`, `mif1`). A renamed `.exe` is refused with 415.
- The stored file name is **server-made** `<random-uuid>.<ext>`; the table row has a **different** uuid (the one the web uses). So guessing a download URL requires guessing a random UUID, and the file name leaks nothing.
- **Order of operations:** write file to storage → insert DB row; if the insert fails, **delete the file**. Never a file without a row.
- The list route strips `storage_key` and `attachment_id`; the client only ever sees the uuid.
- Download (`GET /attachments/:uuid`, requires `chart.view`): uuid format-validated; reads via storage; sends `Content-Type` from the DB, `Content-Disposition: inline` with the **stored** name (not the user's upload name), `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.

**StorageService** is an interface (`save`, `read`, `remove`) with a local-folder implementation. The key must match a strict UUID+extension regex or it throws, so a request can never read or write outside the folder (no `../.env`). Files are written with the `wx` flag (never overwrite). **Swapping to cloud storage later means writing one new implementation; nothing else changes.**

### 7.15 Insights / reports (`ReportService`, `reportRoutes`)

Endpoint: `GET /reports/dashboard?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` (`insights.view`; unknown query params rejected; dates must be date-only). Default: **last 7 days including today**. Max range 366 days. A reversed range, over-long range, or impossible date (Feb 31) → `400 { message }` (`InvalidDateRangeError`).

`ReportService.getDashboard` runs four builders in parallel from three read-only repository queries (the service never touches the DB itself):

| Report | Source query | Calculation |
|---|---|---|
| **Nature of call** | `charts.nature_of_call` where `encounter_date` in range | count per nature (blank → "Unspecified"), sorted by count desc then name; `total` |
| **Ambulance average times** | `ambulance_calls` joined to charts in range | four phases: Dispatched→Enroute, Enroute→Arrive, Arrive→Patient contact, Patient contact→Depart. Average **minutes** (1 decimal) per phase, ignoring runs where either timestamp is missing or out of order; also `sampleSizes` per phase and `totalRuns` |
| **Average patient (visit) time** | `clinic_visits` with `intake_time` in range | for visits with both intake and discharge, minutes between them, averaged **per day** (days with none are `null`, drawn as gaps, not zeros); `overallAverageMinutes`, `completedVisits` |
| **Patient traffic** | `clinic_visits` in range | count of clinic intakes per day, plus total |

Days are enumerated so a day with no data still appears. Ranges to repositories are **half-open `[from, to)`**. All day boundaries are **UTC** (see the time-zone caveat in 6.6). The file's top half is a large **commented-out earlier version** of the same service (the live code follows it); don't be thrown by it.

### 7.16 Audit log

`AuditRepository.record` → `insertAuditEvent` (validates action/entity/entity_id lengths, truncates IP and user agent to column size so a long header can't make the audit write fail, stringifies `details`). The header warns: **never put patient information in `details`**. **Recorded events:** auth (`auth.login`, `auth.login_failed`, `auth.account_locked`, `auth.logout`) and chart actions (`chart.submit`, `chart.note_added`, `chart.attachment_added`, `chart.attachment_downloaded`). Chart actions use `entity = chart` and `entity_id = the chart id`, so one filter gives a chart's whole history; the details hold only ids and counts (a note id, an attachment uuid, how many notes a chart came with), never chart text. Submit, note and upload write their audit row **inside the same database transaction** as the action (the route passes the request's IP and browser down as an `AuditOrigin`), so one never exists without the other, and a rolled-back attempt (an incident-number clash) leaves no row. A **download** is not a database write, so `AttachmentService.download` records the event first and does not catch a failure: if the audit write fails, the file is not sent. Trainee practice charts are discarded and so are not audited. **Reading** (chart detail, lists) is deliberately not audited. **Reading the log:** `GET /audit` (`routes/audit.ts`) needs the `audit.view` permission, which only the admin role has, and `AuditService` checks the role again. It takes the filters `user_id`, `action`, `entity`, `entity_id`, `from` (inclusive), `to` (exclusive) and `limit` (max 200) / `offset`. The web page is `audit/AuditPage.tsx`, opened from the menu for admins only. The comment says the production DB user should have INSERT and SELECT only on this table, so the log is tamper-evident.

### 7.17 Scripts and unused-but-built code

- `scripts/create-admin.ts`: described in 7.7.
- `scripts/write-form-fields-fixture.ts`: regenerates `apps/web/test/fixtures/formFields.json` from `describeFields()`.
- **Built ahead of need, not wired in `main.ts`:** `LegacyArchiveRepository` (for the data migration), `UserRepository.listProviders`, `PatientRepository.create/findCandidates`, `MailService.sendReset`, `SessionRepository.deleteAllForUser`, `AuthRepository.hasLoginAdmin` (used only by the script). They have their own tests.

---

## 8. Frontend deep dive (`apps/web`)

### 8.1 Boot and routing (there is no router library)

- `index.html` has one `<div id="root">`. `src/main.tsx` reads `window.location.pathname` once: **`/setup`** renders `SetupPage` (wrapped in `ThemeBridge`, with the `?token=` from the email link); anything else renders `<App />`. Everything else is **view state**, not URLs.
- **`App.tsx`** has two layers:
  - **`App`** (the wrapper) holds `language` (default English, a switch in the nav bar), the theme preference, and the **session**: `undefined` (still asking), `null` (nobody), or a `Session`. On mount it calls `fetchSession()` (`GET /api/auth/me`). While waiting it shows a spinner; with no session, `LoginPage`; with one, `AppContent`. It also: deletes an unfinished chart draft belonging to a **different user** (`dropDraftOfOtherUser`); subscribes to `onUnauthorized` so **any 401 anywhere** wipes local patient data and returns to the login page with the message "Your session ended"; handles login (on success, resets the URL to `/` unless on `/invite`) and logout (`POST /auth/logout`, clear local data).
  - **`AppContent`** (the signed-in shell) holds `view`: `'lookup' | 'chart' | 'invite' | 'insights' | 'none'`, plus which chart is open in the detail dialog. The **initial view** is `/invite` if admin, else `?view=` if the user has that permission, else the first page their role allows (create → New Chart, view → View Charts, insights → Insights, else a "no pages for your role" notice). It renders the `NavBar`, the page, and `ChartDetailDialog`. It is given `key={user_id}` so a different user always starts with a clean page and never inherits the last user's search state.
- **Lazy loading:** `InvitePage` and `DashboardPage` are loaded with `React.lazy` + `Suspense` (the chart library is large; only loaded when opened).
- The browser only ever calls `/api/...`; Vite's proxy strips `/api`.

### 8.2 Permissions on the client

`auth/api.ts` defines `Role`, `Permission`, `Session` and three functions: `login` (maps 401/400 → `invalid_credentials`, 429 → `rate_limited`, network failure → `network_error`, validates the response shape with `isSession`), `fetchSession`, `logout`. The **permission list comes from the server** inside the session, and `useAppMenus` (`AppMenus.tsx`) shows only menu items the list allows: New Chart (`chart.create`), View Charts (`chart.view`), Insights (`insights.view`), Invite people (`user.invite`), Settings (always, but it only scrolls to the preferences area; no settings page exists). **This is cosmetic.** The server enforces everything; a client that edits its own permissions still gets 403s.

`auth/unauthorized.ts` is a tiny publish/subscribe (`onUnauthorized`, `reportUnauthorized`) so deep code (`api.ts`, `ChartBrowser`) can say "I got a 401" without knowing about the App. `auth/localData.ts` removes the cached last-search key (`rescate:last-record`) on sign-out or session end so the next person on a shared tablet never sees the previous person's patients. (An unfinished chart draft is deliberately **not** wiped on sign-out so a timed-out session doesn't destroy real work; drafts are tied to a user id instead.)

### 8.3 Shell UI: `NavBar`, `AppMenus`, `LoginPage`, layout

- **`NavBar`**: sticky top bar with the navigation menu button, logo, brand name, a **language switch** (EN/ES `Switch`), a **theme toggle** (Auto/Light/Dark `ToggleButtonGroup`), and the account menu. Reused by the login page and the setup page (without menus). 
- **`AppMenus.tsx`**: `useAppMenus` returns the `navigation` and `account` dropdown nodes. Custom accessible dropdowns: `aria-expanded`, `aria-controls`, close on outside pointer-down and on Escape, a small open/closing animation state. The account menu shows the user's name/email, Settings and Logout.
- **`LoginPage.tsx`**: email + password form; one generic error for wrong credentials, a different message for rate limiting, one for network failure; shows "Your session ended. Please sign in again" when redirected after a 401; "Forgot password" and "Register" are placeholders that explain reset isn't available and accounts are by invitation. Bilingual.
- **`layout/PageHeader.tsx`** (org name, the page's single `h1`, subtitle, optional actions) and **`layout/pageWidth.ts`** (the standard widths so every page lines up) keep pages consistent.
- **`components/DateField.tsx`**: the one date / date-time input, wrapping the browser's **native** picker (iOS wheel, Android dialog, desktop popup), no picker library; clicking anywhere in the box opens it (`showPicker`). Supports min/max and an end adornment (the Now button).

### 8.4 Theme system (`theme/`)

- **`tokens.ts`**: the palette (blues, one red) and, per mode (`light`/`dark`), semantic **roles**: `bg, surface, border, text, textMuted, primary, primaryHover, onPrimary, focus, danger`. Colors are defined **once**.
- **`muiTheme.ts`**: `createAppTheme(mode)` builds a MUI theme from those roles; **44 px minimum touch targets** for buttons/toggles (tablets, gloves); `textTransform: none`; 16 px base font; paper without gradient overlay.
- **`useThemePreference`**: `'system' | 'light' | 'dark'`, stored in `localStorage` key `rescate:theme`; sets or removes the `data-theme` attribute on `<html>`. Garbage saved values fall back to system.
- **`useResolvedMode`**: works out light vs dark *right now* from that attribute or `prefers-color-scheme`, listening via `MutationObserver` and `matchMedia` so it updates live.
- **`ThemeBridge`**: wraps children in MUI `ThemeProvider` + `CssBaseline`.

### 8.5 The New Chart form (`chartForm/`): the biggest piece

**State model (`chartState.ts`).** One `DraftState` object holds everything: `callType`, `nature`, the checkboxes (`fullChart`, `transport`, `vehicleAccident`, `ama`), `traumaCauseId`, `encounterDate` (local `YYYY-MM-DDTHH:mm`), `incidentNumber`, `narrative`, `patient` (mode new/existing, patientId, values), `clinic`, `ambulance`, `sections` (a dictionary keyed by section), `extraSections`, `notes`. `emptyDraft()` starts a chart with now as the encounter time. `buildSubmission(state, definition)` turns the draft into the API request: removes empty values (blank strings, NaN, empty arrays), trims text, includes only the sections that apply (`includedSections`), drops the estimated age if a birth date is given, forces each consent form's `form_type` to `ama` or `consent`, sends `options` (transport, vehicle_accident; **`full_chart` is always sent false** since "full chart" only changes which optional sections the form *shows*, the server's required list doesn't depend on it from this form), and adds notes, incident number and trauma cause when relevant.

**`ChartFormPage.tsx`** (721 lines) is the controller. On mount it loads, in parallel, natures + field descriptions + trauma causes (`Promise.all`; a failure shows an error with Retry), the staff list for the crew, and **requests an incident number** as soon as the chart is started. Whenever the call type, nature, transport, vehicle accident or AMA choice changes it asks `GET /form/definition` again; the answer decides the steps. **Steps** (shown as tabs with a progress bar, "Step 3 of 8"):

| Step | Content |
|---|---|
| `type` (pre-step) | two big buttons: Clinic / Ambulance (no tabs yet) |
| `call` | nature-of-call buttons (filtered to the call type), encounter date/time with a **Now** button, read-only incident number, checkboxes (Show all sections, Transport, Vehicle accident (ambulance only), AMA), trauma cause dropdown when required, and a readout "What this chart needs: ..." plus optional **extra-section chips** you can toggle on |
| `patient` | New vs Existing toggle. New: the patient fields drawn from `GET /form/fields`, birth date before age; with a birth date the age is **computed and read-only**, otherwise the estimated age box. Existing: `PatientSearch` (debounced 300 ms, picks a patient number, shows ≤10 matches) |
| `visit` | the clinic or ambulance block fields + the **crew** checklist of active staff (board members excluded) |
| `section:<key>` | one step per required/chosen section (vitals, medications, ...), each drawn by `SectionForm` |
| `narrative` | required free-text narrative with a character count |
| `consent` | the consent form (typed name); AMA adds witness fields |
| `extras` | notes and files to save with the chart (`ChartExtras`) |
| `review` | summary, list of server problems each with a **Fix** button that jumps to the right step, and Submit |

For an **AMA** chart the section/visit steps disappear (server requires only the consent form). Tabs with unresolved issues turn **red**. Back/Next buttons walk the list.

**How an error finds its screen.** The server returns issues with dotted paths. `issues.ts` maps a path to a step (`narrative` → narrative step; `patient.*` → patient; `sections.vitals.0.heart_rate` → the vitals step; `sections.crew` → visit; `sections.consent_forms.*` → consent; anything unknown → review) and translates the stable **code** into EN/ES text via `copy.ts` (falling back to the server's English message). `messagesByPath` feeds inline messages under each input.

**Generic field rendering (`FieldInput.tsx`, `SectionForm.tsx`).** `FieldInput` draws any field from its description: `boolean` → checkbox; `choices` (SET) → checkbox group; `choice` → native select with translated option labels; `int/uint/number` → numeric input with min/max/step from the description; `date`/`datetime` → `DateField` (+ **Now** button for empty date-times); strings → text input with `maxLength`, multiline above 255 chars. `SectionForm` draws either one object or a **list of cards** (Add/Remove rows) for many-row sections. This is why adding a field on the server needs no new UI.

**Labels (`labels.ts`, `copy.ts`).** `labels.ts` maps every field, section, row noun and choice value to `{en, es}`, with a `humanize` fallback; a **test fails if the server describes a field/section/choice that has no EN or ES label**. `copy.ts` (575 lines) holds all form text, step names, error codes, buttons. **Option labels are looked up by code**, never stored as display strings (a PR-template rule), so translation never changes data.

**Sidebar (`SummarySidebar.tsx`).** A live summary beside the form (below it on small screens): call type, nature, patient, encounter/arrival times, transport times, AMA badge. Each line is **click-to-edit** (Enter/Escape closes) and writes into the **same draft state** as the tabs, so the two always agree. Time lines get a one-tap Now button.

**Drafts (`draft.ts`).** Once the user touches anything, the draft is saved to `localStorage` (`rescate:chart-draft`) on every change, with a timestamp and the **owner's user id**. It expires after **48 hours**, junk/corrupt data is discarded (`isDraftState` shape check), a different user's draft is deleted, and on load the page offers **Resume / Discard**. Attached files are **not** kept in the draft (memory only); the draft is cleared after a successful submit.

**Result (`ResultView.tsx`).** After submit: a **saved** result (fetches `GET /charts/:id/detail` and shows the chart read back from the server, proof it persisted) or the **practice** message for trainees ("checked and discarded"). `ChartDetailView` is also reused by the detail dialog: it renders any chart generically (headline facts, patient with computed age, visit block, narrative, then every section as cards, with translated labels and locale-formatted dates).

**Other pieces:** `age.ts` (age and months from birth date as of the call date, handles leap days/birthdays; "yrs/años", "mo/meses"), `NowButton.tsx`, `PatientSearch.tsx`, `ChartExtras.tsx` + `extras.ts` (client-side pre-checks of type/size; the server re-checks real bytes), `types.ts` (API shapes), `api.ts` (below).

**`chartForm/api.ts`**: one `request()` helper for every call: prefixes `/api`, sends JSON or `FormData` (the browser sets the multipart header), parses the body, **reports 401 to the whole app**, and throws an `ApiError` carrying `status`, `code`, `message` and `issues`. Then an `api` object with `natures`, `fields`, `incidentNumber`, `traumaCauses`, `definition`, `staff`, `submit` (JSON, or multipart with a `chart` field + `files`), `searchPatients`, `detail`. The browser attaches the cookie itself.

### 8.6 View Charts (`ChartBrowser.tsx`, `chartBrowse.ts`)

A search box, From/To dates, a sort dropdown, a Clear button, and a list of 25 per page with "Load more". Behavior worth knowing:

- Typing is **debounced 300 ms**; changing dates or sort applies immediately.
- Every request uses an **`AbortController`**; a newer search cancels the older one so a slow old answer can't overwrite a newer one.
- `searchUrl` builds `/api/charts/search?...`; `isChartPage` validates the response shape; offset 0 **replaces** the list, later offsets **append**.
- **Start date after end date** is caught on the client (warning, no request) and also on the server (400).
- Nature codes are shown as titles in the chosen language by fetching `/form/natures` (falls back to the code if that fails).
- Rows show patient name (or "Unnamed patient"), age (computed from birth date, else estimate), nature chip, date, incident number; clicking opens `ChartDetailDialog`.
- Status line "Showing 25 of 140 charts" with `role="status"`; busy bar; empty vs no-match messages.

### 8.7 Chart detail dialog and addenda (`ChartDetailDialog.tsx`, `addenda/`)

The dialog loads `GET /charts/:id/detail`, shows `ChartDetailView`, and under it `ChartAddenda`, the **Notes & attachments panel** (by Isabel): lists notes (text, reason, when) and attachments (name, size, date, a **View** link to `/api/attachments/<uuid>`); a form to add a note (note + required reason) and a file picker/upload. It shows an info message if the chart isn't submitted, and translated error messages for each error code (too large, unsupported type, etc.). `addenda/api.ts` wraps the four calls and maps error codes to a small result type; `copy.ts` has EN/ES text. Nothing in the panel can edit or delete.

### 8.8 Insights dashboard (`insights/`)

`DashboardPage` holds a date range (default **today minus 6 days to today**), a Reset button, client-side range validity (start ≤ end, ≤ 366 days), and loads `GET /api/reports/dashboard` with an `AbortController`, showing loading bars, an error alert with Retry, and four cards in a responsive grid, all built on `ChartCard` (title, description, loading bar, empty state). The cards use **MUI X Charts**:

| Card | Chart | Data |
|---|---|---|
| `NatureOfCall` | vertical bar, angled labels | counts per nature; codes translated to titles (via `/form/natures`); "Unspecified" translated |
| `AmbulanceAverageTime` | bar | average minutes for the four response phases |
| `PatientAverageTime` | line | average clinic visit minutes per day (null = gap) + overall average |
| `TotalTraffic` | big number + bar | clinic intakes per day |

`insights/api.ts` mirrors the server's report types and maps HTTP 400 to an `invalid-range` error kind; `insights/copy.ts` is EN/ES. Inside the app shell the page follows the shell's language (its own language picker only appears standalone).

### 8.9 Account pages (`account/`)

- **`InvitePage`** (admin only, narrow layout): email (regex-checked), role dropdown, **email language** dropdown (Spanish by default); calls `POST /api/users/invite`; success messages differ for "sent" vs "resent"; errors: email taken, not signed in, not allowed, invalid email.
- **`SetupPage`** (opened from the email link, outside the signed-in shell): name (required), optional username and phone, password (≥ 12 chars) + confirm; client-side checks mirror the server's; maps server errors (`invalid_or_expired_link`, `weak_password`) to messages; success shows a "Sign in" button. Chooses its starting language from the browser's language.

### 8.10 Local storage keys used

| Key | Purpose | Cleared when |
|---|---|---|
| `rescate:theme` | light/dark choice | choosing Auto |
| `rescate:chart-draft` | unfinished chart | submit succeeds, Discard, 48 h expiry, another user signs in |
| `rescate:last-record` | cached last search from the old prototype page | sign-out / session end (only cleared now; the current ChartBrowser doesn't write it) |

---

## 9. Security model, summarized

| Concern | What's in place | Where |
|---|---|---|
| Authentication | Email + password, bcrypt cost 12, ≥ 12-char passwords, server-side sessions | `AuthService`, `AccountService` |
| Credential stuffing / brute force | 10 logins/min rate limit; 5-failure, 15-minute lockout; identical error for every failure; constant-ish timing via dummy hash | `routes/auth.ts`, `AuthService` |
| Session theft | HttpOnly + SameSite=Lax cookie (Secure in production); only the **hash** of the token stored; idle + absolute timeout; deactivation kills sessions; old session ended on new login | `routes/auth.ts`, `SessionRepository` |
| Authorization | Default-deny guard: app won't start if a route lacks a declared permission; one permission table | `guard.ts`, `permissions.ts` |
| CSRF | SameSite=Lax cookie + `Origin` allow-list check on all data-changing requests + CORS limited to one origin | `guard.ts`, `app.ts` |
| Invitations | Random 32-byte single-use tokens, stored hashed, 24 h expiry, atomic consume | `AccountService`, `UserRepository` |
| Input validation | JSON schema on routes; strict typed parser that rejects unknown fields; business rules in the service; DB CHECK constraints | `submissionParser.ts`, `ChartService`, migrations |
| Identity spoofing | `created_by`/author/uploader always from the session; parser refuses `created_by` | `guard.ts`, `submissionParser.ts` |
| SQL injection | Kysely parameterizes; LIKE wildcards escaped | repositories |
| File uploads | Magic-byte type detection, 10 MB cap, server-made random names, path-traversal-proof storage keys, download headers (`nosniff`, no-store), behind login | `AttachmentService`, `StorageService` |
| Data minimization | Patient reads omit phone/email/address; storage keys and internal ids never sent; `audit_log.details` must not hold patient data; 500s return generic text | repositories, routes |
| Data integrity | Charts immutable (no update/delete code); one transaction per chart; files cleaned up on failure; unique incident numbers | `insertSubmitted`, services |
| Network exposure | API and DB and Mailpit bound to `127.0.0.1` | `main.ts`, `docker-compose.yml` |
| Shared devices | Sign-out wipes cached search; drafts keyed to the user | `localData.ts`, `draft.ts` |
| Traceability | Audit log of login, failure, lockout, logout, chart submit, note added, file added, file downloaded; admin-only viewer | `AuthService`, `AuditRepository`, `AuditService` |

---

## 10. End-to-end flows

### 10.1 Page load and login

1. Browser loads `index.html`, `main.tsx` mounts `App`. `App` calls `GET /api/auth/me`.
2. No cookie → server returns 401 → `fetchSession` returns `null` → `LoginPage`.
3. User submits → `POST /api/auth/login` → Vite proxy → Fastify → rate limit → `AuthService.login` (lookup, bcrypt, lockout logic, create session, audit) → `Set-Cookie` + `{ user, permissions }`.
4. `App` stores the session, `AppContent` picks the first allowed page, menus show only what the permissions allow.
5. Every later request carries the cookie; the guard authenticates, refreshes `last_used_at`, and checks the permission.

### 10.2 Creating and saving a chart (clinic B/P check, as a provider)

1. **New Chart** → `ChartFormPage` loads natures, fields, trauma causes, staff; fetches an incident number.
2. User picks **Clinic**, then **B/P check**. The page calls `GET /form/definition` → `required_sections: [clinic, crew, vitals, consent_forms]` → steps are Call, Patient, Visit (+ crew), Vital signs, Narrative, Consent, Notes & attachments, Review.
3. Patient: new patient, birth date entered → age computed and shown. Crew: provider ticked. Vitals row added. Narrative typed. Consent: typed signer name (a row is auto-created on entering the step with the encounter time as `signed_at`).
4. Throughout, every keystroke is saved to the local draft.
5. **Submit** → `buildSubmission` → `POST /api/charts` (JSON) → guard (session, `chart.create`, Origin) → route → `parseSubmission` (shape) → `ChartService.submit` (role, all rules) → `insertSubmittedChart` (transaction: patient, chart, clinic block, crew, vitals, consent form) → `201 { status: saved, chart_id, chart_uuid }`.
6. `ResultView` calls `GET /charts/:id/detail` (`readChart`: head query + 15 parallel queries) and displays the saved chart. The draft is cleared.
7. If a rule fails: `422` with issues → page jumps to Review → each issue has a **Fix** button to the right tab; fields show inline translated messages.

### 10.3 Trainee practice

Same screens. The Review step shows a "practice" notice. On submit the service runs the entire validation and returns `practice_discarded`; **no patient, chart, file or note is stored**. The result page says it was checked and discarded.

### 10.4 AMA

User ticks AMA on the Call step. The definition changes to `required_sections: [consent_forms]`; Visit and section steps vanish; the consent step shows witness fields; on submit the form is typed `ama`. The server enforces: AMA form needs a witness, and no care sections.

### 10.5 Searching and opening a chart, then adding to it

1. **View Charts** → `GET /api/charts/search?sort=date-desc&limit=25&offset=0`.
2. Typing "jon 34" → after 300 ms → tokens `jon`, `34`: first name/last name `LIKE`, SOUNDEX, nature/incident `LIKE`; AND age = 34.
3. Click a row → dialog → `GET /charts/:id/detail` plus `GET /charts/:id/notes` and `/attachments`.
4. Provider adds a note (reason required): `POST /charts/:id/notes` → service verifies chart exists and is submitted → insert with author = session user → the panel reloads the list.
5. Upload a photo: multipart `POST /charts/:id/attachments` → magic-byte check → file to disk under a random name → DB row; on DB failure file removed. **View** opens `/api/attachments/<uuid>`.

### 10.6 Inviting a person

Admin → **Invite people** → `POST /users/invite` → user row (email + role, no password) + hashed token row + email through Mailpit (in dev, read it at `localhost:8025`) → invitee opens `/setup?token=...` → `POST /auth/setup` → token consumed atomically, password hashed, `password_set_at` set → "Sign in" → normal login.

### 10.7 Insights

Admin/provider/board opens **Insights** → default last 7 days → `GET /api/reports/dashboard?startDate&endDate` → `ReportService` runs three DB queries and builds four reports → four charts render. Changing the dates re-fetches (older request aborted).

---

## 11. Testing and CI

**Numbers (measured by running them on this branch):** API **658 passed, 99 skipped** (44 files; 31 run by default, 13 are database "integration" files that run only with `npm run test:db`). Web **197 passed** (13 files). Both apps **fail CI under 70%** coverage (lines, functions, branches, statements). Lint (oxlint) and typecheck must be clean.

### 11.1 API test kinds

| Kind | Examples | Idea |
|---|---|---|
| Rules | `sections.test.ts`, `chartService.test.ts` (the biggest), `natureLabels.test.ts` | Pure logic with fake repositories; every sponsor rule has a case |
| Parser | `submissionParser.test.ts` | every type/limit/choice/unknown key/error path |
| Routes | `http.test.ts`, `chartFormRoutes.test.ts`, `authRoutes.test.ts`, `accountRoutes.test.ts`, `addendumRoutes.test.ts`, `attachmentRoutes.test.ts` | Fastify `inject` (no network) with fakes: status codes and JSON |
| Security | `guard.test.ts`, `permissions.test.ts`, `authService.test.ts` | no cookie/dead session refused, each role reaches only its routes, foreign Origin refused, route without a declaration can't start, lockout and timeouts using a **clock the test moves by hand** |
| Repositories with fake DB | `chartInsert.test.ts`, `sectionWriters.test.ts`, `writerColumns.test.ts`, `sessionRepository.test.ts`, ... | `test/support/fakeDb.ts` runs Kysely with a **dummy driver** that records compiled SQL; `rowsOf` turns an insert into `{column: value}` so a test can say "the column `in_transport_at` got this value" |
| Real database | `*.integration.test.ts` | Same code against real MySQL: whole-chart save and read-back, **rollback leaves nothing**, unique incident number, no NULLs in a read-back chart. Each file tags its rows with a random marker and deletes only its own |
| Fixture sync | `formFieldsFixture.test.ts` | the web's saved `/form/fields` equals the real one |

### 11.2 Web test kinds

`chartForm.test.tsx` (the whole New Chart page against a **fake server**: `fetch` replaced with a route table; a simulated user walks screens: clinic chart to saved, ambulance trauma, AMA, trainee/board behavior, each error answer, drafts, sidebar sync, Now buttons, labels exist in both languages), `auth.test.tsx` (sign-in page, per-role access, 401 handling, wipe on sign-out, drafts per user), `app.test.tsx` (menus, language switch, theme, opening charts, browsing/paging/sort/date range), `chartState.test.ts`, `chartBrowse.test.ts`, `summarySidebar.test.tsx`, `chartAddenda.test.tsx`, `dashboardPage.test.tsx`, `natureOfCall.test.tsx`, `invitePage.test.tsx`, `setupPage.test.tsx`, `age.test.ts`, `theme.test.tsx`. Queries are by role and visible text (how a person experiences the page), not class names.

### 11.3 Testing principles (stated in `docs/testing.md`)

1. **A test must be able to fail.** After writing it, break the code on purpose ("mutation check") and confirm it goes red. This found real weak tests.
2. Test behavior, not wording. 3. Name the rule in the test name. 4. One reason to fail. 5. Use real shapes (example charts came from running the real API). 6. Keep DB tests independent (marker + delete own rows). 7. If a test and a doc disagree, find out which is wrong.

**Gaps:** no browser end-to-end tests (Playwright), no accessibility audit beyond roles/labels, migrations are not tested against an old database.

### 11.4 CI (`.github/workflows/main.yml`)

Runs on every push and pull request, cancels superseded runs. **API job:** MySQL 8.4 service container; `npm ci`; `tsc --noEmit`; lint; applies **every migration in file-name order**, then seed `001` only; runs all tests with `RUN_DB_TESTS=1` and the coverage gate; uploads the coverage report. **Web job:** `npm ci`; lint; `npm run build` (which typechecks, then bundles); tests with the coverage gate. **Dependabot** opens weekly grouped dependency PRs targeting `active_development` for npm (api and web) and GitHub Actions. The **PR template** enforces a checklist: requirement IDs, tests, reviewer other than the author (NFR15), migration reversible/backed up, translations (EN and ES, option codes not strings), accessibility (keyboard, 4.5:1 contrast, tablet width), security (new routes declare a permission and are in the role-matrix test, audit events, no patient data in logs/URLs).

---

## 12. The legacy system and what changed

`legacy/` holds the previous system, untouched, for reference: an **Express 4** backend (a `router/controller/repository` trio per entity: charts, notes, patients, users), **JWT** auth (`jsonwebtoken`, cookie-parser), `bcrypt`, `helmet`, `express-fileupload`, `pdfkit` PDF generation with EN/ES locale files, `moment`, raw `mysql`; and a **Create React App** frontend (class/JS components such as `AddCall`, `AddPatient`, `ChartForm`, `SummaryReport`, `TrendCall`, `Statistics`) with `i18next` English/Spanish. Nothing in the new code imports from it (the logo was copied out so the app doesn't depend on a frozen folder).

| Area | Legacy | Now |
|---|---|---|
| Language | JavaScript | TypeScript, strict |
| Structure | per-entity router/controller/repository | routes → services → repositories + a pure `domain/` |
| Auth | stateless JWT | server-side sessions, hashed ids, lockout, timeouts, audit |
| Chart form | one long form | tiered: required sections depend on call type, nature, checkboxes; server-driven |
| Chart editing | (editable) | immutable + append-only addenda |
| Practice | `is_practice` flag | trainee role: validate and discard, never stored |
| Data | one wide chart table | `charts` + per-section tables, nature codes |
| UI | CRA, custom CSS | Vite, MUI, light/dark, 44 px targets |
| Quality | minimal | ~850 automated tests, CI with real MySQL, coverage gates |
| Data safety | n/a | `charts_v1_archive` for a safe future data migration |

**Not yet recreated from legacy:** PDF export of a chart (the sponsor hasn't specified the layout, open question Q8), password reset/change, admin user management, the legacy statistics beyond the four new cards.

---

## 13. Design decisions and "why" answers

**Architecture**

1. **Why three layers (routes/services/repositories)?** Separation of concerns: HTTP details, business rules and SQL change for different reasons. It also makes testing cheap: services are tested with fake repositories, routes with fake services, repositories with a fake database driver.
2. **Why factory functions and passing dependencies in?** So a test can hand in a fake. `main.ts` is the single place that builds real objects. No hidden global state.
3. **Why Kysely and not an ORM (Prisma/Sequelize)?** The schema is wide and hand-designed; we wanted explicit SQL-shaped queries (joins, `TIMESTAMPDIFF`, `SOUNDEX`, transactions) with compile-time column checking, and no magic or generated schema.
4. **Why Fastify over Express?** Built-in JSON-schema validation/coercion, encapsulated plugins (we scope multipart and rate limiting to specific routes), hooks that let the guard run on every route, and first-class TypeScript. (Legacy used Express.)
5. **Why a domain folder?** Chart types, the section registry, labels and incident numbers have no HTTP or SQL in them, so they're reusable and unit-testable in isolation.
6. **Why does the server drive the form?** The sponsor's rules (which sections for which nature) are complex and will change. Keeping them in one registry on the server means the web can't disagree with the validator, and a new field needs no new screen.

**Data**

7. **Why a table per section instead of one wide chart table?** Clinic charts shouldn't carry ambulance columns; nothing is wide and mostly NULL (NFR12); one table = one section class = one writer.
8. **Why store nature as a code, not text?** Counting for insights, translation without data changes, no typos. (The old seed rows store labels; the app tolerates them.)
9. **Why are charts never updated or deleted?** FR12 and medical-legal integrity. Corrections are addenda (author, time, reason). There is simply no code path that mutates a saved chart.
10. **Why a transaction for a chart?** ~15 tables must succeed or fail together; a half-saved medical record is worse than none.
11. **Why UUIDs for attachments and charts?** Public identifiers that can't be enumerated by counting.
12. **Why is trauma cause a foreign key?** So the board can count it, and so it's translated.
13. **Why is transport its own section?** Crews often decide to transport partway through a call, and clinic patients can be sent to a hospital too.
14. **Why DB CHECK constraints (age 0..130, rass -5..4, crew identity)?** The database is the last line of defense if a bug slips past the service.

**Security**

15. **Why sessions instead of JWT?** Revocation and idle timeout; deactivated users lose access immediately; the browser holds only an opaque random value.
16. **Why hash session and invite tokens?** A DB leak shouldn't hand out working credentials.
17. **Why one generic login error and a dummy bcrypt?** Prevents account enumeration by message or by timing.
18. **Why default-deny with a startup failure?** Forgetting to protect a new route is the classic mistake; we made it impossible to boot with one.
19. **Why check magic bytes for uploads?** File names and browser-reported types are attacker-controlled.
20. **Why a 12-character minimum and 72-byte maximum password?** Length is the best cheap strength rule; bcrypt ignores bytes past 72, so we reject longer ones instead of silently truncating.

**Frontend**

21. **Why no router library?** The app has a handful of views driven by permissions; state is simpler. (Trade-off: no deep links beyond `?view=` and `/invite`, `/setup`.)
22. **Why Vite proxy / same origin?** Cookies and CORS "just work" in development; production would put web and API behind one origin too.
23. **Why MUI and 44 px targets?** Accessible, keyboard-friendly components; the users are on tablets, sometimes wearing gloves.
24. **Why drafts in localStorage, and why 48 h?** Field connectivity is unreliable and tabs get closed; losing a half-written medical chart is costly. 48 h bounds how long patient data lingers on a device, and drafts are per user.
25. **Why do the sidebar and tabs share one state object?** One source of truth: edits in either place show up in both instantly.
26. **Why native date pickers?** Each platform's own picker is the one people already know; no extra library, fewer bugs.
27. **Why lazy-load the dashboard and invite page?** The chart library is large; most users never open them in a session.

**Process**

28. **Why `docs/` is gitignored?** (It is. Only `append_to_chart.md` was force-added.) Honest answer: a leftover ignore rule; docs live on this computer unless added with `git add -f`. Don't claim they're versioned.

---

## 14. Who built what (from file header comments)

| Person | Main areas |
|---|---|
| **Kaitlyn Clevidence** | Chart domain and section registry, `ChartService`, submission parser, chart repositories and section writers, auth/sessions/guard/permissions/audit, search, seeds 001/002 and migrations 0006 to 0008/0010/0011, CI, test infrastructure, the chart form UI, View Charts page, theme system, layout |
| **Isabel Sullivan** | Database schema (migrations 0001 to 0005, 0009), accounts/invite/setup flow, mail and storage services, addenda and attachments (API and the web panel), invite and setup pages |
| **Sophia Koshy** | Insights: `ReportService`, report routes and repository queries, the dashboard page and four chart cards; early API/repository work |
| **Aidan Madonna** | Web shell and early lookup page, login page |

(Attributions come from the `Author(s)` lines in file headers. Confirm roles with the team before presenting them as fact.)

---

## 15. Known gaps, quirks and stale docs (read this!)
**Product gaps (not built)**
- Password reset and change (mail and token plumbing exists, no route or page; the login page says to contact an administrator), 
- password expiry, 
- 2FA,
- a settings page (`settings.manage` permission exists, no routes), 
- PDF/CSV export, 
- offline sync, 
- procedure picker (`procedure_catalog` empty), 
- signature drawing (typed name only; the API/DB support signature images already).

**Behavior quirks**
- **Time zones:** DATETIMEs have no zone; reports use UTC day boundaries while stored times are local. Fine if server and users share one zone; can shift ranges otherwise (open question Q13).
- In `ChartAddenda`, Spanish dates are formatted with the English locale, the file picker's `accept` says `image/jpg` (not a real MIME type; HEIC/PNG/PDF still listed), and notes show "System user" instead of the author's name (the API returns `user_id` only).
- `GET /charts` (list everything) and a few repository methods are prototype leftovers or built ahead (section 7.17).
- The guard allows data-changing requests that have **no `Origin` header** (non-browser clients like curl). That's intentional (the session cookie is still required) but worth knowing if asked about CSRF.

**Stale or wrong documentation (don't quote these blindly)**
- `docs/` is **gitignored**; only `docs/append_to_chart.md` is tracked. `README.md` links to `docs/README.md` which doesn't exist; several docs link to `todo.md`, `backend.md`, `decisions.md`, `frontend.md` which don't exist.
- `README.md` "Current Status" is out of date: it describes the first prototype (lookup by patient/chart number, a 30-minute cache). The current View Charts page replaced that.
- `repo-map.md` says insights routes and pages are not built (they are), mentions a seed `002_demo_users_seed.sql` (deleted) and has the tree as of 2026-12-01.
- `docs/data-model.md` stops at migration 0008 and says nothing writes to `audit_log` (auth does now). `docs/testing.md` quotes old test counts and says "no tests for login" (there are). `docs/append_to_chart.md` says the attachments migration is `0006_edit_attachments.sql` (it is `0009_edit_attachments.sql`) and "user ids are null until login exists" (login exists, ids are set). `db/types.ts`'s header says it covers migrations 0001 to 0009 (it includes 0010's tables).
- `docs/getting-started.md` says CI loads "the first seed file" (true: only `001`).
- `docs/open-questions.md` lists unresolved sponsor questions (Q1 to Q18): procedure/fluid/exam requirements, wound-care field sharing, trauma cause auto-ticking vehicle accident, typed vs drawn signature, PDF layout, insights details, retention period, who reviews Spanish text, offline scope, time-zone rule. Know that these are officially open.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| ePCR | electronic Patient Care Report |
| RdSC | Rescate de San Carlos |
| Chart | one patient encounter record |
| Nature of call (NoC) | type of problem, stored as a code |
| Short form | reduced clinic form for 10 natures |
| Section | one table-backed part of a chart (vitals, meds...) |
| Registry | `domain/sections.ts`, the rules for which sections are required |
| AMA | against medical advice (refused care) |
| Addendum | note/attachment added after submission |
| Trainee / practice | validate-and-discard role |
| Incident number | server-made unique id `RSC-YYYYMMDD-XXXXXX` |
| Aggregate | one object (`Chart`) holding a whole chart |
| Repository | class/closure containing the SQL for one entity |
| Service | business rules between routes and repositories |
| Guard | Fastify hook that authenticates and authorizes every request |
| Permission | a named capability (`chart.view`...) |
| Session | server-side login record, identified by a hashed cookie value |
| Magic bytes | the first bytes of a file that reveal its true type |
| Kysely | typed SQL query builder |
| Mailpit | local fake SMTP inbox |
| AVPU | Alert/Verbal/Pain/Unresponsive scale |
| RASS | Richmond Agitation-Sedation Scale (-5 to +4) |
| MAP | mean arterial pressure |
| GCS | Glasgow Coma Scale |
| APGAR | newborn score at 1, 5, 10 minutes |
| Braslow color | color-coded pediatric size/weight classification |
| SOUNDEX | phonetic algorithm: names that sound alike match |

---

## 17. Demo cheat sheet

**Before the demo:** start Docker, run all migrations and both seeds (re-run `002` the same day so "last 7 days" is full), start the API and web, make sure you have one admin and invite/setup a provider, a board member and a trainee (use Mailpit to grab links) so you can show every role. Optionally keep a small JPEG and PDF ready.

**Suggested walkthrough (about 10 minutes)**

1. **Login** as admin. Point out: one generic error on a bad password; mention lockout and sessions.
2. **Menu per role:** open as board (only Insights) and trainee (only New Chart) in another browser profile: "the server enforces it; the menu just reflects it."
3. **Invite** someone (Invite people → Mailpit → setup link → password rules → sign in).
4. **New chart, clinic B/P check:** show the server-driven steps; Now button; birth date → age computed; sidebar edits sync with tabs; submit; see it read back. Then show a validation failure (skip the narrative) and the **Fix** buttons.
5. **Ambulance trauma with transport + vehicle accident:** more sections appear; trauma cause required; the five transport fields become required.
6. **AMA:** steps collapse to consent + witness.
7. **Trainee:** submit → "checked and discarded."
8. **View Charts:** search a misspelled name (SOUNDEX), an age, a nature in Spanish after switching language, a date range, sort, Load more. Open a chart.
9. **Addendum:** add a note with a reason; upload a photo/PDF; try a renamed `.exe` to show magic-byte rejection (415 message).
10. **Insights:** the four charts, change the range, point out empty states.
11. **Language and theme switch** (EN/ES, Auto/Light/Dark), plus the draft banner (start a chart, refresh, Resume).

**Files to know cold (if asked "show me the code")**

| Topic | File |
|---|---|
| Wiring / dependency injection | `apps/api/src/main.ts` |
| Who can do what | `apps/api/src/http/permissions.ts` |
| Default-deny and CSRF origin check | `apps/api/src/http/guard.ts` |
| Login, lockout, sessions | `apps/api/src/services/AuthService.ts` |
| Which sections a chart needs | `apps/api/src/domain/sections.ts` |
| Every chart rule | `apps/api/src/services/ChartService.ts` |
| Field definitions and shape validation | `apps/api/src/http/submissionParser.ts` |
| Save a chart atomically | `apps/api/src/repositories/chart/insertSubmitted.ts` |
| Read a chart back | `apps/api/src/repositories/chart/readChart.ts` |
| Search | `searchCharts` in `apps/api/src/repositories/ChartRepository.ts` |
| Upload safety | `AttachmentService.ts` (`detectFileType`), `StorageService.ts` |
| Dashboard math | `apps/api/src/services/ReportService.ts` |
| Form controller | `apps/web/src/chartForm/ChartFormPage.tsx` |
| Draft to request | `apps/web/src/chartForm/chartState.ts` |
| Generic input | `apps/web/src/chartForm/FieldInput.tsx` |
| Session/401 handling | `apps/web/src/App.tsx`, `auth/unauthorized.ts` |

**Three sentences to open with:** "Rescate ePCR 2.0 replaces the legacy patient-chart system with a TypeScript Fastify API on MySQL and a React/MUI web app. The core ideas are that the server owns every business rule and describes the form to the client, that saved charts are immutable with append-only addenda, and that every route is default-deny behind server-side sessions and a single permission table. It is bilingual, tablet-friendly, covered by about 850 automated tests, and runs in CI against a real MySQL."
