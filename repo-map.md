# Repo map: where everything lives


## 1. The top level

```
.env.example          copy to .env; database, API, mail and session settings (.env is gitignored)
.github/              CI (workflows/main.yml), the PR template, dependabot
apps/api/             the Fastify API (TypeScript, Kysely, MySQL)
apps/web/             the React app (TypeScript, Vite, MUI)
docs/                 these documents (see the warning in section 8)
docker-compose.yml    MySQL 8.4 and Mailpit (the fake inbox) for development
legacy/               the old system, read-only; do not edit
packages/shared/      empty placeholder folders (forms, options, types); nothing uses it yet
forms/                empty
README.md             the short version of setup and layout
```

## 2. How a request travels

**Opening the web app.** The browser loads `apps/web/src/main.tsx`, which shows `App.tsx`. `App.tsx` first asks `GET /api/auth/me` who is logged in. Nobody: it shows `LoginPage.tsx`. Somebody: it shows the app (`AppContent`).

**Logging in.** `LoginPage.tsx` calls `auth/api.ts`, which sends `POST /api/auth/login`. Vite's proxy strips `/api` and forwards to the API on port 3000. In the API: `routes/auth.ts` receives it, `services/AuthService.ts` checks the password and the lockout, `repositories/AuthRepository.ts` and `SessionRepository.ts` talk to MySQL, and `repositories/AuditRepository.ts` records what happened. The API answers with the user, the list of things they may do, and a session cookie the browser keeps.

**Every other request.** The browser sends the cookie on its own. `http/guard.ts` runs before every route: it reads the cookie, asks `AuthService.authenticate`, checks the user's role against `http/permissions.ts`, and refuses with 401 (not signed in) or 403 (not allowed). Only then does the route run: `routes/*.ts` (translate HTTP) then `services/*.ts` (the rules) then `repositories/*.ts` (the SQL).

**Saving a chart.** `ChartFormPage.tsx` builds the request in `chartState.ts` and sends `POST /api/charts`. `routes/chartForm.ts` parses it with `submissionParser.ts`, `ChartService.ts` applies the rules (and discards a trainee's chart), and `repositories/chart/insertSubmitted.ts` writes every table in one transaction.

## 3. `apps/api/`

### Entry and wiring
| File | What it is |
|---|---|
| `src/main.ts` | **(changed 2026-12-01)** starts the server. Builds every repository and service, creates the auth service, and deletes expired sessions at startup and every hour. |
| `src/config/index.ts` | **(changed 2026-12-01)** the only file that reads environment variables. Has the session timeouts (2 hours idle, 12 hours total) and `cookieSecure`. `DEMO_MODE` is gone. |
| `src/db/index.ts` | opens the MySQL connection (Kysely). |
| `src/db/types.ts` | **(changed 2026-12-01)** TypeScript types for every table. Now includes `sessions` and the `users` login columns. |

### `src/http/`: the web layer
| File | What it is |
|---|---|
| `app.ts` | **(changed 2026-12-01)** builds the Fastify app: CORS (with credentials), the cookie plugin, the guard, then every route. |
| `guard.ts` | **(new)** default-deny. Every route must say `public` or name a permission, or the app will not start. Checks the session, the role, and the `Origin` header on requests that change data. |
| `permissions.ts` | **(new)** the one table of who may do what. admin: everything (including `audit.view`, which only admins have). provider: create, view, append, insights. board: insights. trainee: create (practice only). |
| `submissionParser.ts` | turns the JSON of a submitted chart into typed data and describes every field. |
| `origin.ts` | **(new)** reads the request's IP address and browser, which the routes hand to the services for the audit log. |
| `routes/auth.ts` | **(new)** `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`. Sets the cookie, rate-limits login to 10 a minute. |
| `routes/accounts.ts` | **(changed)** `POST /users/invite` (admin only, records who invited) and `POST /auth/setup` (public, uses the emailed link). |
| `routes/chartForm.ts` | **(changed)** the form lookups, `POST /charts` (uses the logged-in user), and `GET /charts/:id/detail`. Demo mode removed. |
| `routes/addenda.ts` | **(changed)** notes on a saved chart. Records the logged-in author. |
| `routes/attachments.ts` | **(changed)** photos and files on a saved chart. Records the logged-in uploader, and audits every upload and download. |
| `routes/audit.ts` | **(new)** `GET /audit`: the audit log with filters and paging. Admin only (`audit.view`). |

### `src/services/`: the rules
| File | What it is |
|---|---|
| `AuthService.ts` | **(new)** login (same answer for every kind of failure, lock after 5 wrong tries for 15 minutes), session checks (2 hours idle, 12 hours total, ends when a user is deactivated), logout. Every step is audited. |
| `AccountService.ts` | **(changed)** invites and account setup. Now exports `BCRYPT_COST`. |
| `ChartService.ts` | **(changed)** the chart rules. An admin now counts as a provider on a clinic chart's crew. |
| `AddendumService.ts`, `AttachmentService.ts` | rules for adding notes and files to a saved chart. Notes and uploads write their audit row in the same transaction; a download writes its audit row before the file is sent. |
| `AuditService.ts` | **(new)** reading the audit log. Throws unless the reader is an admin. |
| `MailService.ts` | the only code that sends email. |
| `StorageService.ts` | the only code that reads and writes attachment files. |
| `errors.ts` | the errors the services throw. |

### `src/repositories/`: the SQL
| File | What it is |
|---|---|
| `AuthRepository.ts` | **(new)** the only code that reads `password_hash`. Finds an account for login, counts failed attempts, locks, records a login, says whether a usable admin exists. |
| `SessionRepository.ts` | **(new)** create, find (joined to the user), refresh, and delete sessions. Only a hash of the session id is stored. |
| `UserRepository.ts` | users, invite tokens, and staff lookups. Never selects a password. |
| `AuditRepository.ts`, `auditWriter.ts` | the append-only audit log. Chart submits, notes and uploads call `insertAuditEvent` inside their own transaction. |
| `ChartRepository.ts` and `chart/insertSubmitted.ts`, `chart/readChart.ts`, `chart/sectionWriters.ts` | saving and reading whole charts. |
| `PatientRepository.ts`, `patientWriter.ts` | patients. |
| `AddendumRepository.ts`, `AttachmentRepository.ts`, `attachmentWriter.ts` | notes and attachments. |
| `TraumaCauseRepository.ts`, `LegacyArchiveRepository.ts`, `helpers.ts` | the trauma-cause list, the old-chart archive, shared helpers. |

### `src/domain/`: plain data and rules with no database
`Chart.ts` (a whole chart as one object), `sections.ts` (which sections exist and which a chart needs), `natureLabels.ts` (names of the 21 natures in both languages), `incidentNumber.ts` (making unique incident numbers).

### `migrations/`: run in number order
| File | What it does |
|---|---|
| `0001_init.sql` | patients and charts |
| `0002_chart_details_tables.sql` | users and the remaining chart tables |
| `0003_schema_additions.sql` | the rest of the patient and chart columns |
| `0004_user_auth.sql` | invites: nullable name and password, `user_tokens` |
| `0005_post_call_changes.sql` | changes after the 11/17 call with the sponsor |
| `0006_age_glucose_audit.sql` | estimated age, blood glucose, the audit log |
| `0007_trauma_causes.sql` | the trauma-cause list |
| `0008_unique_incident_number.sql` | no two charts share an incident number |
| `0009_edit_attachments.sql` | attachment upload details |
| `0010_sessions.sql` | **(new 2026-12-01)** `sessions` table; `failed_login_attempts` and `locked_until` on `users` |
| `0011_chart_search_indexes.sql` | indexes for the View Charts search: `charts.encounter_date`, `patients(last_name, first_name)` |

Run `0010` by itself on a database that already has the earlier ones; running a migration twice fails.

### `seeds/` and `scripts/`
| File | What it is |
|---|---|
| `seeds/001_prototype_seed.sql` | 4 sample patients and 16 charts. The fake demo users seed (`002_demo_users_seed.sql`) was **deleted 2026-12-01**. |
| `scripts/create-admin.ts` | **(new)** creates the first admin and emails the setup link: `npm run create-admin -- you@example.com`. Add `--force` to make another admin when one already exists. |
| `scripts/write-form-fields-fixture.ts` | refreshes the web app's saved copy of `GET /form/fields`. |

### `test/`: one test file per piece
- **Login (new 2026-12-01):** `authRepository.test.ts`, `sessionRepository.test.ts`, `authService.test.ts`, `authRoutes.test.ts`, `permissions.test.ts`, `guard.test.ts`.
- **Changed 2026-12-01:** `chartFormRoutes.test.ts` (logs in with a fake session instead of a header), `chartService.test.ts` (admin counts as a provider), `config.test.ts` (demo-mode tests removed).
- **Everything else:** `account.test.ts`, `accountRoutes.test.ts`, `addendum*.test.ts`, `attachment*.test.ts`, `chartInsert*.test.ts`, `http.test.ts`, `mail.test.ts`, `natureLabels.test.ts`, `sections.test.ts`, `submissionParser.test.ts`, `userRepository*.test.ts`, and so on. Files ending `.integration.test.ts` need a real database (`npm run test:db`).
- `support/fakeDb.ts` is the fake database the repository tests use.

Other files: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.oxlintrc.json`. `pdf/` and `coverage/` are empty or generated.

## 4. `apps/web/`

### `src/`
| File | What it is |
|---|---|
| `main.tsx` | picks the page: `/setup`, `/invite`, or the app. |
| `App.tsx` | **(changed)** a wrapper that asks who is logged in and shows the spinner, the sign-in page, or `AppContent` (the navigation bar, the look-up page and the chart form). Menus follow the user's permissions. A 401 anywhere sends the user back to sign in. |
| `LoginPage.tsx` | **(changed)** the real sign-in page (email and password, error messages in both languages). |
| `App.css` | styles for the navigation bar and the login page. |
| `audit/AuditPage.tsx`, `api.ts`, `copy.ts` | **(new)** the admin-only Audit log page: a table of who did what and when, with action, chart number and date filters and "Load more". Opened from the menu. |
| `auth/api.ts` | **(new)** `login`, `fetchSession`, `logout`. The browser keeps the cookie; this code never sees it. |
| `auth/unauthorized.ts` | **(new)** lets any code say "the server answered 401" so the app shows the sign-in page once. |
| `auth/localData.ts` | **(new)** wipes the cached last search when signing out or when a session ends. |
| `assets/Rescate-Logo.jpg` | **(new)** the logo, copied here from `legacy/` so the app does not import from the frozen folder. |
| `account/InvitePage.tsx`, `SetupPage.tsx`, `api.ts`, `copy.ts` | **(changed)** the admin invite page and the page an invited user opens. The invite page now says "sign in as an admin" on a 401 or 403; setup ends with a sign-in link. |
| `chartForm/ChartFormPage.tsx` | **(changed)** the New chart page. Takes the user's role and id as props; the "Who is filling this out?" picker is gone. |
| `chartForm/api.ts` | **(changed)** the form's calls to the API. No demo header. A 401 signs the user out. |
| `chartForm/draft.ts` | **(changed)** keeps an unfinished chart on the device for 48 hours. Each draft belongs to the user who typed it. |
| `chartForm/copy.ts` | **(changed)** all form text in English and Spanish. |
| `chartForm/chartState.ts`, `issues.ts`, `labels.ts`, `types.ts`, `age.ts` | the draft, the problem messages, field names, shared types, age maths. |
| `chartForm/FieldInput.tsx`, `SectionForm.tsx`, `SummarySidebar.tsx`, `NowButton.tsx`, `ResultView.tsx`, `ChartDetailDialog.tsx` | the form's building blocks. |
| `theme/` | colors, fonts, and light/dark mode. |

### `test/`
- **New:** `auth.test.tsx` (signing in and out, roles, the unfinished-chart rules).
- **Changed:** `app.test.tsx`, `chartForm.test.tsx`, `chartState.test.ts`, `invitePage.test.tsx`, `setupPage.test.tsx`.
- **Unchanged:** `age.test.ts`, `summarySidebar.test.tsx`, `theme.test.tsx`, `setup.ts`, `fixtures/formFields.json`.

Other files: `index.html`, `vite.config.ts` (the dev proxy sends `/api` to port 3000), `package.json`, the `tsconfig.*.json` files, `.oxlintrc.json`. `dist/` and `coverage/` are generated; `e2e/` is empty.

## 5. Other folders

| Folder | What it is |
|---|---|
| `.github/workflows/main.yml` | CI. API: typecheck, lint, load migrations and seeds into MySQL, test with coverage. Web: lint, build, test with coverage. |
| `legacy/backend`, `legacy/frontend` | the old Node and React system, kept for reference. Its JWT login (`legacy/backend/middleware/auth.js`) is **not** used by the new code. |
| `.codex/` | a local tool setting; not part of the project and not tracked. |

## 6. Where do I look when...

| I want to... | Go to |
|---|---|
| change who can do what | `apps/api/src/http/permissions.ts`, then its test |
| change how long a session lasts | `SESSION_IDLE_MINUTES` and `SESSION_ABSOLUTE_HOURS` in `.env`, or the defaults in `apps/api/src/config/index.ts` |
| change the lockout (5 tries, 15 minutes) | the numbers passed to `createAuthService` in `apps/api/src/main.ts` |
| add a new route | add it in `routes/`, and give it `config: { permission: "..." }` or `config: { public: true }`, or the app will not start |
| make the first admin | `npm run create-admin -- you@example.com` in `apps/api` |
| change the sign-in page text | `apps/web/src/LoginPage.tsx` |
| change what each role sees in the menu | `AppContent` in `apps/web/src/App.tsx`; the permissions themselves come from the API |
| change the chart rules | `apps/api/src/services/ChartService.ts` |
| add a database change | a new numbered file in `apps/api/migrations/`, then the matching type in `src/db/types.ts` |

## 7. Settings (in `.env`)
`DB_*` (database), `API_PORT`, `CORS_ORIGIN` (must match the address you open the web app at, normally `http://localhost:5173`; the API rejects changes from any other address), `APP_URL` (used in invite links), `SMTP_*` and `MAIL_FROM` (email), `SESSION_IDLE_MINUTES` and `SESSION_ABSOLUTE_HOURS` (optional, default 120 and 12). `NODE_ENV=production` turns on the Secure flag for the session cookie.

## 8. Things to know about this repo
- **`docs/` is gitignored** (see line 10 of `.gitignore`); only `docs/append_to_chart.md` was added by force. Edits to the other documents, including this one, stay on this computer unless the ignore rule is changed or the files are added with `git add -f`.
- **`README.md` no longer links to untracked docs.** The local files in `docs/` have had their links to the missing `todo.md`, `backend.md`, `decisions.md` and `frontend.md` removed.
- **`apps/api/src/db/types.ts`** still says in its header that it covers migrations 0001 to 0009; it also has the `0010` tables.
- **Not built yet:** password reset, the 90-day password expiry, two-factor sign-in, and the insights and settings pages (their permissions exist, but no routes do).

## 9. The literal map: every folder, every file

This is the real file tree as of 2026-12-01, generated from the disk. It leaves out `node_modules/`, `.git/`, `coverage/`, `dist/` and `.DS_Store` files, which are generated or hidden. Each folder lists its sub-folders first, then its files, in alphabetical order. The text after `#` says what the file is for.

- **`[new]`** means the file did not exist at the start of this day's work (commit `3210c84`). **`[changed]`** means it was edited since then. Both include work merged from the `navigation_bar` branch (for example `App.css`, `LoginPage.tsx` and `theme/muiTheme.ts`) as well as the login work.
- **`(empty)`** is a folder with nothing in it. Several in `apps/api/src/` and `apps/web/src/` are placeholders for planned code.
- The `legacy/` folder is the old system and is listed without notes.
- `.env` holds your own settings and passwords. It is listed so you know it exists; never commit or share it.

```
rescate_senior_project/
├── .codex/
│   └── config.toml [new]  # a local tool setting; not part of the project
├── .github/
│   ├── workflows/
│   │   └── main.yml  # CI: API typecheck, lint, tests; web lint, build, tests
│   ├── dependabot.yml  # automatic dependency update PRs
│   └── pull_request_template.md  # the text a new pull request starts with
├── apps/
│   ├── api/
│   │   ├── migrations/
│   │   │   ├── 0001_init.sql  # initial migration for the api database; creates tables and constraints for patients...
│   │   │   ├── 0002_chart_details_tables.sql  # users and the remaining chart tables
│   │   │   ├── 0003_schema_additions.sql  # the rest of the patient and chart columns
│   │   │   ├── 0004_user_auth.sql  # invites: nullable name and password, user_tokens table
│   │   │   ├── 0005_post_call_changes.sql  # schema changes needed after the call with Bryan on 11/17
│   │   │   ├── 0006_age_glucose_audit.sql  # the schema gaps left after 0005: estimated age on the patient, blood glucose in...
│   │   │   ├── 0007_trauma_causes.sql  # fills the trauma_causes dropdown (NoC = Trauma)
│   │   │   ├── 0008_unique_incident_number.sql  # no two charts may have the same incident number
│   │   │   ├── 0009_edit_attachments.sql  # attachment upload time, size and original file name
│   │   │   └── 0010_sessions.sql [new]  # sessions table; failed_login_attempts and locked_until on users
│   │   ├── pdf/  # (empty)
│   │   ├── scripts/
│   │   │   ├── create-admin.ts [new]  # creates the first admin: npm run create-admin -- <email>
│   │   │   └── write-form-fields-fixture.ts  # refreshes the web app's saved copy of GET /form/fields
│   │   ├── seeds/
│   │   │   └── 001_prototype_seed.sql  # 4 sample patients and 16 charts
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   └── index.ts [changed]  # the only file that reads env settings; session limits live here
│   │   │   ├── db/
│   │   │   │   ├── index.ts  # create a Kysely database connection to the MySQL database
│   │   │   │   └── types.ts [changed]  # TypeScript types for every table, including sessions
│   │   │   ├── domain/
│   │   │   │   ├── Chart.ts  # a whole chart as one object
│   │   │   │   ├── incidentNumber.ts  # makes unique incident numbers
│   │   │   │   ├── natureLabels.ts  # names of the 21 natures of call in English and Spanish
│   │   │   │   └── sections.ts  # which chart sections exist and which a chart needs
│   │   │   ├── http/
│   │   │   │   ├── middleware/  # (empty)
│   │   │   │   ├── routes/
│   │   │   │   │   ├── accounts.ts [changed]  # POST /users/invite (admin only) and POST /auth/setup (public)
│   │   │   │   │   ├── addenda.ts [changed]  # notes on a saved chart
│   │   │   │   │   ├── attachments.ts [changed]  # photos and files on a saved chart
│   │   │   │   │   ├── audit.ts [new]  # GET /audit: the audit log, admin only
│   │   │   │   │   ├── auth.ts [new]  # POST /auth/login, POST /auth/logout, GET /auth/me
│   │   │   │   │   └── chartForm.ts [changed]  # form lookups, POST /charts, GET /charts/:id/detail
│   │   │   │   ├── app.ts [changed]  # builds the Fastify app: CORS, cookies, guard, routes
│   │   │   │   ├── guard.ts [new]  # default-deny check run before every route
│   │   │   │   ├── origin.ts [new]  # reads the request's IP and browser for the audit log
│   │   │   │   ├── permissions.ts [new]  # the one table of who may do what
│   │   │   │   └── submissionParser.ts  # turns a submitted chart's JSON into typed data and describes every field
│   │   │   ├── infrastructure/  # (empty)
│   │   │   ├── jobs/  # (empty)
│   │   │   ├── repositories/
│   │   │   │   ├── chart/
│   │   │   │   │   ├── insertSubmitted.ts  # saves a whole submitted chart in one transaction
│   │   │   │   │   ├── readChart.ts  # reads a saved chart back from all its tables
│   │   │   │   │   └── sectionWriters.ts  # one small writer per chart section
│   │   │   │   ├── AddendumRepository.ts  # saves and lists notes added after a chart is submitted
│   │   │   │   ├── AttachmentRepository.ts  # the attachments table (signatures, photos)
│   │   │   │   ├── attachmentWriter.ts  # the one place an attachment row is inserted
│   │   │   │   ├── AuditRepository.ts  # the append-only audit log: record and read
│   │   │   │   ├── auditWriter.ts  # the one place an audit row is inserted
│   │   │   │   ├── AuthRepository.ts [new]  # login lookups and lockout counters; the only reader of password_hash
│   │   │   │   ├── ChartRepository.ts  # charts: list, find, and save
│   │   │   │   ├── helpers.ts  # small shared helpers for the chart writers
│   │   │   │   ├── LegacyArchiveRepository.ts  # the archive of charts from the old system
│   │   │   │   ├── PatientRepository.ts  # patients: look up and create
│   │   │   │   ├── patientWriter.ts  # the one place a patient row is inserted
│   │   │   │   ├── SessionRepository.ts [new]  # create, find, refresh and delete login sessions
│   │   │   │   ├── TraumaCauseRepository.ts  # the trauma-cause pick list
│   │   │   │   └── UserRepository.ts [changed]  # users, invite tokens, staff lookups; never selects a password
│   │   │   ├── security/  # (empty)
│   │   │   ├── services/
│   │   │   │   ├── AccountService.ts [changed]  # invites and account setup; exports BCRYPT_COST
│   │   │   │   ├── AddendumService.ts  # rules for adding notes to a saved chart
│   │   │   │   ├── AttachmentService.ts  # rules for adding files to a saved chart
│   │   │   │   ├── AuditService.ts [new]  # reading the audit log, admin only
│   │   │   │   ├── AuthService.ts [new]  # login, lockout, session checks and logout, all audited
│   │   │   │   ├── ChartService.ts [changed]  # the chart-submit rules (an admin counts as a provider)
│   │   │   │   ├── errors.ts  # the errors the services throw
│   │   │   │   ├── MailService.ts  # the only code that sends email
│   │   │   │   └── StorageService.ts  # the only code that reads and writes attachment files
│   │   │   └── main.ts [changed]  # starts the server; builds every repository and service
│   │   ├── test/
│   │   │   ├── support/
│   │   │   │   └── fakeDb.ts  # the fake database the repository tests use
│   │   │   ├── account.test.ts  # tests AccountService with an in-memory user store and a fake mail service, so no...
│   │   │   ├── accountRoutes.test.ts  # tests the account invite and setup routes with a fake AccountService, checking...
│   │   │   ├── addendum.integration.test.ts  # tests AddendumRepository against a real MySQL database for append to chart requires...
│   │   │   ├── addendum.test.ts  # tests AddendumService rules with a fake repository and AddendumRepository's SQL with...
│   │   │   ├── addendumRoutes.test.ts  # tests the append-to-chart note routes with a fake AddendumService, checking status...
│   │   │   ├── attachment.integration.test.ts  # tests AttachmentRepository against a real MySQL database requires RUN_DB_TESTS to be...
│   │   │   ├── attachment.test.ts  # tests file type detection, AttachmentService rules with fakes, and local file...
│   │   │   ├── attachmentRoutes.test.ts  # tests the attachment routes with a fake AttachmentService, sending real multipart...
│   │   │   ├── auditEvents.test.ts [new]  # tests that chart submits, notes, uploads and downloads write an audit row (ids only), with fakes
│   │   │   ├── auditEvents.integration.test.ts [new]  # the same against MySQL: one row per saved chart, none for a rolled-back one
│   │   │   ├── auditRoutes.test.ts [new]  # tests AuditService and GET /audit through the real guard: admin only
│   │   │   ├── authRepository.test.ts [new]  # tests AuthRepository with a fake database: the SQL it sends, that the failed-login...
│   │   │   ├── authRoutes.test.ts [new]  # tests the login routes with a fake AuthService: the cookie that is set (and its...
│   │   │   ├── authService.test.ts [new]  # tests AuthService with in-memory repositories, a fake audit log and a clock the...
│   │   │   ├── chartFormRoutes.test.ts [changed]  # tests the chart form's HTTP routes end to end through Fastify, with the real parser...
│   │   │   ├── chartInsert.integration.test.ts  # tests ChartRepository.insertSubmitted against a real MySQL database, including that...
│   │   │   ├── chartInsert.test.ts  # tests the guards in ChartRepository.insertSubmitted using a fake database
│   │   │   ├── chartService.test.ts [changed]  # tests the rules in ChartService: who may submit, what makes a chart invalid, and...
│   │   │   ├── config.test.ts [changed]  # tests the config module that reads environment variables
│   │   │   ├── db.integration.test.ts  # tests the database repositories against a real MySQL database; requires the...
│   │   │   ├── formFieldsFixture.test.ts  # the web app's tests use a saved copy of GET /form/fields...
│   │   │   ├── guard.test.ts [new]  # tests the guard on the whole app, built with fakes: no cookie and dead sessions are...
│   │   │   ├── http.test.ts  # tests the HTTP routes of the API app using a fake in-memory repository
│   │   │   ├── insertSubmittedSections.integration.test.ts  # tests that ChartRepository.insertSubmitted saves every section of a chart, for both...
│   │   │   ├── legacyAudit.integration.test.ts  # tests LegacyArchiveRepository and AuditRepository against a real MySQL database
│   │   │   ├── legacyAudit.test.ts  # tests LegacyArchiveRepository, AuditRepository and the duplicate-key helper with a...
│   │   │   ├── mail.test.ts  # tests MailService with a fake mail server, so no real email is sent
│   │   │   ├── natureLabels.test.ts  # every nature of call must have an English and a Spanish label (everything is...
│   │   │   ├── noteAttachment.integration.test.ts  # tests AttachmentRepository against a real MySQL database
│   │   │   ├── noteAttachment.test.ts  # tests AttachmentRepository with a fake database
│   │   │   ├── patient.integration.test.ts  # tests PatientRepository.create and findCandidates against a real MySQL database
│   │   │   ├── patientRepository.test.ts  # tests PatientRepository.findCandidates with a fake database
│   │   │   ├── permissions.test.ts [new]  # pins down who may do what. This is the role policy in one table, so a change to...
│   │   │   ├── readChart.integration.test.ts  # tests reading a saved chart back (ChartRepository.findById and findByUuid) against a...
│   │   │   ├── respositories.test.ts  # tests the data layer repositories for the API app using a fake in-memory database
│   │   │   ├── sections.test.ts  # tests the section registry, which decides which chart sections are required for each...
│   │   │   ├── sectionWriters.test.ts  # tests the chart section writers with a fake database
│   │   │   ├── sessionRepository.test.ts [new]  # tests SessionRepository with a fake database: the SQL it sends, that the session...
│   │   │   ├── submissionParser.test.ts  # tests the parser that turns the JSON a form sends into a typed chart: that valid...
│   │   │   ├── traumaCause.integration.test.ts  # tests TraumaCauseRepository against a real MySQL database
│   │   │   ├── traumaCause.test.ts  # tests TraumaCauseRepository with a fake database: the SQL it sends and how it...
│   │   │   ├── userRepository.integration.test.ts  # tests UserRepository against a real MySQL database
│   │   │   ├── userRepository.test.ts  # tests UserRepository with a fake database: the SQL it sends, the guard for an empty...
│   │   │   ├── users.integration.test.ts  # tests UserRepository against a real MySQL database (issue #12) requires RUN_DB_TESTS...
│   │   │   └── writerColumns.test.ts  # checks that each section writer puts every field into the right column, and that a...
│   │   ├── .oxlintrc.json  # lint rules
│   │   ├── package-lock.json [changed]  # exact dependency versions (generated)
│   │   ├── package.json [changed]  # API dependencies and npm scripts (dev, test, create-admin, ...)
│   │   ├── tsconfig.json  # TypeScript settings; checks src, test and scripts
│   │   └── vitest.config.ts  # test runner settings
│   └── web/
│       ├── e2e/  # (empty)
│       ├── src/
│       │   ├── account/
│       │   │   ├── api.ts [changed]  # calls for setup and invite
│       │   │   ├── copy.ts [changed]  # invite and setup text in English and Spanish
│       │   │   ├── InvitePage.tsx [changed]  # admin page to invite someone by email
│       │   │   └── SetupPage.tsx [changed]  # page an invited user opens to set a password
│       │   ├── api/  # (empty)
│       │   ├── app/  # (empty)
│       │   ├── assets/
│       │   │   └── Rescate-Logo.jpg [new]  # the logo shown on the login page
│       │   ├── audit/
│       │   │   ├── api.ts [new]  # builds the /audit address, checks the answer, writes an entry's details as text
│       │   │   ├── AuditPage.tsx [new]  # the admin-only Audit log page
│       │   │   └── copy.ts [new]  # the page's text and action names in English and Spanish
│       │   ├── auth/
│       │   │   ├── api.ts [new]  # login, fetchSession, logout
│       │   │   ├── localData.ts [new]  # wipes the cached last search on sign-out or session end
│       │   │   └── unauthorized.ts [new]  # lets any code report a 401 so the app shows the sign-in page
│       │   ├── chartForm/
│       │   │   ├── docs/  # (empty)
│       │   │   ├── age.ts  # works out age from a date of birth
│       │   │   ├── api.ts [changed]  # the form's calls to the API; a 401 signs the user out
│       │   │   ├── ChartDetailDialog.tsx  # window showing everything in one saved chart
│       │   │   ├── ChartFormPage.tsx [changed]  # the New chart page (takes the user's role and id)
│       │   │   ├── chartState.ts  # the draft, and turning it into the request
│       │   │   ├── copy.ts [changed]  # form text in English and Spanish
│       │   │   ├── draft.ts [changed]  # keeps an unfinished chart on the device (48 hours, per user)
│       │   │   ├── FieldInput.tsx  # one input drawn from a field description
│       │   │   ├── issues.ts  # turns server problems into messages and the tab to fix them
│       │   │   ├── labels.ts  # English and Spanish names of every field, section and choice
│       │   │   ├── NowButton.tsx  # the small Now button in date-time boxes
│       │   │   ├── ResultView.tsx  # what the user sees after submitting
│       │   │   ├── SectionForm.tsx  # one chart section (a single set of fields or many rows)
│       │   │   ├── SummarySidebar.tsx  # side panel with the chart's key facts
│       │   │   └── types.ts  # shapes of what the form sends and receives
│       │   ├── components/  # (empty)
│       │   ├── features/
│       │   │   ├── admin/  # (empty)
│       │   │   ├── auth/  # (empty)
│       │   │   ├── chart-entry/  # (empty)
│       │   │   ├── charts/  # (empty)
│       │   │   ├── dashboard/  # (empty)
│       │   │   └── settings/  # (empty)
│       │   ├── i18n/  # (empty)
│       │   ├── offline/  # (empty)
│       │   ├── theme/
│       │   │   ├── muiTheme.ts [changed]  # builds the light and dark MUI themes
│       │   │   ├── ThemeBridge.tsx  # gives everything inside it the MUI theme
│       │   │   ├── tokens.ts  # the app's colors and font
│       │   │   └── useResolvedMode.ts  # whether light or dark is on screen now
│       │   ├── App.css [new]  # styles for the navigation bar and the login page
│       │   ├── App.tsx [changed]  # session wrapper (spinner, sign-in page or app) and the main app
│       │   ├── LoginPage.tsx [new]  # the sign-in page (email and password)
│       │   └── main.tsx  # picks the page: /setup, /invite, or the app
│       ├── test/
│       │   ├── fixtures/
│       │   │   └── formFields.json  # saved copy of GET /form/fields (refresh with scripts/write-form-fields-fixture.ts)
│       │   ├── age.test.ts  # tests the age worked out from a date of birth
│       │   ├── app.test.tsx [changed]  # tests the web app using a fake API and localStorage
│       │   ├── auth.test.tsx [new]  # tests signing in and out against a fake server: the sign-in page when nobody is...
│       │   ├── chartForm.test.tsx [changed]  # tests the New chart page against a fake server: it walks the real screens, checks...
│       │   ├── chartState.test.ts [changed]  # tests how a filled-in draft becomes the request, how server problems map to screens...
│       │   ├── invitePage.test.tsx [changed]  # tests the invite page with a fake fetch what it sends, each answer, and the email...
│       │   ├── setup.ts  # test setup: clears localStorage between tests
│       │   ├── setupPage.test.tsx [changed]  # tests the account setup page with a fake fetch what it checks before sending, what...
│       │   ├── summarySidebar.test.tsx  # tests the side panel: it shows what was entered on the tabs, and what is typed into...
│       │   └── theme.test.tsx  # the colors and font in tokens.ts, the MUI theme built from them, and the page-wide...
│       ├── .gitignore  # files git ignores in the web app
│       ├── .oxlintrc.json  # lint rules
│       ├── index.html  # the one HTML page the React app mounts into
│       ├── package-lock.json  # exact dependency versions (generated)
│       ├── package.json  # web dependencies and npm scripts
│       ├── README.md  # leftover Vite template readme
│       ├── tsconfig.app.json  # TypeScript settings for src and test
│       ├── tsconfig.json  # TypeScript settings (references the two below)
│       ├── tsconfig.node.json  # TypeScript settings for vite.config.ts
│       └── vite.config.ts  # dev server; proxies /api to the API on port 3000
├── docs/
│   ├── api-reference.md  # every route, with real example requests
│   ├── append_to_chart.md  # design notes for adding notes and attachments to a chart
│   ├── data-model.md  # the database tables and the decisions behind them
│   ├── getting-started.md  # setup, running, logging in, tests
│   ├── open-questions.md  # questions waiting on the sponsor or team
│   ├── repo-map.md [new]  # this file
│   └── testing.md  # what is tested, how, and how to add tests
├── forms/  # (empty)
├── legacy/
│   ├── backend/
│   │   ├── middleware/
│   │   │   ├── auth.js
│   │   │   └── rate_limiter.js
│   │   ├── pdf/
│   │   │   ├── img/
│   │   │   │   ├── gray.jpg
│   │   │   │   └── lightgray.jpg
│   │   │   ├── locales/
│   │   │   │   ├── EN.json
│   │   │   │   └── ES.json
│   │   │   └── index.js
│   │   ├── routes/
│   │   │   ├── charts/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   └── router.js
│   │   │   ├── notes/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   └── router.js
│   │   │   ├── patients/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   └── router.js
│   │   │   ├── users/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   └── router.js
│   │   │   ├── controller.js
│   │   │   ├── repository.js
│   │   │   └── router.js
│   │   ├── sql/
│   │   │   └── database.js
│   │   ├── .gitignore
│   │   ├── app.js
│   │   ├── package-lock.json
│   │   ├── package.json
│   │   └── README.md
│   ├── frontend/
│   │   ├── epcr-system/
│   │   │   ├── public/
│   │   │   │   ├── assessmentIcon.png
│   │   │   │   ├── callIcon.png
│   │   │   │   ├── confirmIcon.png
│   │   │   │   ├── hamburger.svg
│   │   │   │   ├── index.html
│   │   │   │   ├── interventionsIcon.png
│   │   │   │   ├── manifest.json
│   │   │   │   ├── noPreview.jpg
│   │   │   │   ├── patientIcon.png
│   │   │   │   ├── profile.png
│   │   │   │   ├── Rescate-Logo.jpg
│   │   │   │   ├── robots.txt
│   │   │   │   └── search.svg
│   │   │   ├── src/
│   │   │   │   ├── components/
│   │   │   │   │   ├── .gitkeep
│   │   │   │   │   ├── AddCall.js
│   │   │   │   │   ├── AddInterventions.js
│   │   │   │   │   ├── AddPatient.js
│   │   │   │   │   ├── AdminSettings.js
│   │   │   │   │   ├── Attachments.js
│   │   │   │   │   ├── CallChart.js
│   │   │   │   │   ├── ChangePassword.js
│   │   │   │   │   ├── Chart.js
│   │   │   │   │   ├── ChartForm.js
│   │   │   │   │   ├── ChartPreview.js
│   │   │   │   │   ├── Confirm.js
│   │   │   │   │   ├── MainNav.js
│   │   │   │   │   ├── Notes.js
│   │   │   │   │   ├── PatientRow.js
│   │   │   │   │   ├── PhysicalAssessment.js
│   │   │   │   │   ├── Popup.js
│   │   │   │   │   ├── Register.js
│   │   │   │   │   ├── ShowMed.js
│   │   │   │   │   ├── ShowProc.js
│   │   │   │   │   ├── ShowUser.js
│   │   │   │   │   ├── ShowVital.js
│   │   │   │   │   ├── SummaryReport.js
│   │   │   │   │   ├── TrendCall.js
│   │   │   │   │   ├── UserDetails.js
│   │   │   │   │   ├── UserDropdown.js
│   │   │   │   │   ├── UserSettings.js
│   │   │   │   │   ├── ViewChart.js
│   │   │   │   │   └── ViewCharts.js
│   │   │   │   ├── locales/
│   │   │   │   │   ├── en/
│   │   │   │   │   │   └── translation.json
│   │   │   │   │   └── es/
│   │   │   │   │       └── translation.json
│   │   │   │   ├── styles/
│   │   │   │   │   └── PhysicalAssessment.css
│   │   │   │   ├── views/
│   │   │   │   │   ├── Dashboard.js
│   │   │   │   │   ├── Login.js
│   │   │   │   │   ├── Reset.js
│   │   │   │   │   ├── Settings.js
│   │   │   │   │   └── Statistics.js
│   │   │   │   ├── App.css
│   │   │   │   ├── App.js
│   │   │   │   ├── App.test.js
│   │   │   │   ├── Auth.js
│   │   │   │   ├── i18nextConf.js
│   │   │   │   ├── index.css
│   │   │   │   ├── index.js
│   │   │   │   ├── Print.css
│   │   │   │   ├── reportWebVitals.js
│   │   │   │   ├── Routes.js
│   │   │   │   ├── setupTests.js
│   │   │   │   └── Sidebar.css
│   │   │   ├── debug.log
│   │   │   ├── package-lock.json
│   │   │   ├── package.json
│   │   │   └── README.md
│   │   ├── .gitignore
│   │   └── package-lock.json
│   └── legacy_README.md
├── packages/
│   └── shared/
│       └── src/
│           ├── forms/  # (empty)
│           ├── options/  # (empty)
│           └── types/  # (empty)
├── .env  # YOUR local settings and passwords. Gitignored. Never commit or share it.
├── .env.example [changed]  # template for .env: database, API, mail and session settings
├── .gitignore  # files git ignores (note: docs/ is ignored)
├── docker-compose.yml  # MySQL 8.4 and Mailpit (fake inbox) for development
└── README.md [changed]  # short setup guide and layout
```

**Deleted since the start of the day:**
- `apps/api/seeds/002_demo_users_seed.sql`

To rebuild this section later, list the folders again and re-check each file's header comment (the `Purpose:` line near the top of each source file is where most of the notes come from).
