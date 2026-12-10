# Rescate de San Carlos: ePCR 2.0

Rewrite of the Rescate patient care report (ePCR) system for Rescate de San Carlos. Staff log in, fill in clinic or ambulance charts in English or Spanish, search saved charts, add notes and attachments to them, and see insights. Saved charts can never be edited; corrections are added as notes.

```
Browser (React + Vite)  →  Fastify routes  →  Services  →  Repositories (Kysely)  →  MySQL 8 (Docker)
```

For a file-by-file map of the repo, see [`repo-map.md`](repo-map.md).

## Current Status

- **Database:** MySQL 8.4 in Docker. The SQL files in `apps/api/migrations/` (`0001` to `0012`) create all 26 tables, and the seed files in `apps/api/seeds/` add sample data: 4 patients and 16 charts from `001`, plus 48 demo patients and about 460 charts from `002` for the insights dashboard. Setup runs every migration and then every seed file, in order (see step 4 below).
- **API (`apps/api`):** Fastify with Kysely. Routes call services (the rules), which call repositories (the SQL).
  - Login with server-side sessions, account invites and setup (`/auth/*`, `/users/invite`)
  - The chart form: `/form/*` lookups and `POST /charts` (JSON, or multipart with files)
  - Reading charts: `/charts/search`, `/charts/:id`, `/charts/:id/detail`, `/patients/*`
  - Notes and attachments on saved charts: `/charts/:id/notes`, `/charts/:id/attachments`, `/attachments/:uuid`
  - Insights: `/reports/dashboard`
  - Audit log (admins): `/audit`
  - Every route declares a permission or is public; the app will not start otherwise.
- **Web (`apps/web`):** React + Vite + TypeScript + MUI.
  - Login, New Chart (a step-by-step form drawn from what the API describes), View Charts (search, date range, sort, paging), chart detail with notes and attachments, Insights dashboard, Audit log, Invite people
  - English/Spanish switch and Light / Dark / Auto theme. Colors and fonts are defined once in `apps/web/src/theme/tokens.ts`.
  - An unfinished chart is kept on the device for 48 hours (per user).

Not built yet: password reset, offline mode, drawn signatures, CSV/PDF export, a settings page.

## How to Run

Requires Docker Desktop (running) and Node 24 or newer.

**One-time setup**

1. Create your env file, and set a dev password inside it:
   ```bash
   cp .env.example .env
   ```
   **Windows PowerShell:**
   ```powershell
   Copy-Item .env.example .env
   ```
2. Install dependencies:
   ```bash
   (cd apps/api && npm install)
   ```
   ```bash
   (cd apps/web && npm install)
   ```
   **Windows PowerShell:**
   ```powershell
   npm --prefix .\apps\api install
   npm --prefix .\apps\web install
   ```
3. Start the database and wait until `db` shows `healthy`:
   ```bash
   docker compose up -d
   docker compose ps
   ```
4. Create the tables and load sample data. This runs **every migration** in `apps/api/migrations/` in number order, then **every seed file** in `apps/api/seeds/` in number order. Use the loops below instead of naming files one by one, so a new migration or seed file is picked up without changing this README:
   ```bash
   for f in apps/api/migrations/*.sql; do
     docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --default-character-set=utf8mb4 rescate' < "$f" || break
   done
   ```
   ```bash
   for f in apps/api/seeds/*.sql; do
     docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --default-character-set=utf8mb4 rescate' < "$f" || break
   done
   ```
   **Windows PowerShell:** 
   ```powershell
   $OutputEncoding = [System.Text.UTF8Encoding]::new()
   Get-ChildItem .\apps\api\migrations\*.sql | Sort-Object Name | ForEach-Object {
     Get-Content -Raw $_.FullName | docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --default-character-set=utf8mb4 rescate'
   }
   Get-ChildItem .\apps\api\seeds\*.sql | Sort-Object Name | ForEach-Object {
     Get-Content -Raw $_.FullName | docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --default-character-set=utf8mb4 rescate'
   }
   ```

   **Important:** this is for a **new, empty database**. The migrations add and drop columns, so running them again on a database that already has the tables fails with errors like `Duplicate column name`. To start over cleanly, wipe the data first (`docker compose down -v`, then `docker compose up -d`, wait for `healthy`) and repeat this step. If you already have a database and a new migration arrives, run only that one file, or wipe and redo this step.

   **Accented letters (Spanish text):** every load command includes `--default-character-set=utf8mb4`. Without it the MySQL client inside Docker reads the file as latin1 and stores `aviÃ³n` instead of `avión`. In Windows PowerShell the `$OutputEncoding` line makes the pipe send UTF-8 (the default can turn accented letters into `?`). Do not remove either.

   The files are run in file-name order, so migration names must keep the zero-padded number (`0001_`, `0002_`, ...). The loop runs whatever is in the folder, so a new migration is picked up without changing this README.

   **Seed files work the same way.** Every `.sql` file in `apps/api/seeds/` runs in file-name order (`001_`, `002_`, ...), after all the migrations, so adding a seed file needs no change here. Keep the zero-padded number. Two rules for seed files:
   - Each file should stand on its own. The current `001_prototype_seed.sql` starts by emptying `charts` and `patients`, so a later file must not empty those tables again or it would erase what an earlier file loaded.
   - Unlike migrations, seed files are safe to run again on an existing database as long as they empty the tables they fill. If a seed file fails, the loop stops there and the files after it do not run.

**Every time (two terminals)**

```bash
cd apps/api && npm run dev     # API on http://127.0.0.1:3000
```
```bash
cd apps/web && npm run dev     # web on http://localhost:5173
```
**Windows PowerShell:** Run these in separate terminals:
```powershell
Set-Location .\apps\api
npm run dev
```
```powershell
Set-Location .\apps\web
npm run dev
```

Open **http://localhost:5173**. The web app sends `/api/...` requests to the API through Vite's proxy, which strips the `/api` prefix.

**Quick checks:** the API requires a login, so `http://127.0.0.1:3000/charts` answers `{"error":"unauthenticated"}` until you are signed in. That answer means the API is up. Mailpit (the fake inbox) is at `http://localhost:8025`.

## Encryption (HTTPS and database TLS)

### Before you start
Install Caddy (only needed for the HTTPS demo):
- Windows: open a terminal and run `winget install CaddyServer.Caddy`
- Mac: open a terminal and run `brew install caddy`

Then close VS Code completely and reopen it. To check that it worked, run
`caddy version`. You should see a version number.
If it says "not recognized", restart your computer.

### Database TLS (required)
MySQL refuses unencrypted connections (`--require-secure-transport=ON` in
`docker-compose.yml`). After `docker compose up -d`, copy MySQL's certificate once:

    mkdir certs
    docker compose cp db:/var/lib/mysql/ca.pem ./certs/ca.pem

Then add to `.env`:

    DB_SSL_CA_PATH=../../certs/ca.pem

`certs/` is gitignored. If you reset the database (`docker compose down -v`),
MySQL makes a new certificate, so copy it again.

### HTTPS (optional, for demos)
1. Install Caddy: `winget install CaddyServer.Caddy` (Windows) or `brew install caddy` (Mac)
2. In `.env` set `CORS_ORIGIN=https://localhost`, `APP_URL=https://localhost`, `NODE_ENV=production`
3. Build the web app: `cd apps/web && npm run build`
4. Start the API as usual, then from the repo root: `caddy run --config Caddyfile`
5. Open `https://localhost` (accept the certificate prompt the first time)

Switch `.env` back to the `http://localhost:5173` values for normal `npm run dev`.
Rebuild the web app after frontend changes.

### At rest
Run the database and attachments on an encrypted disk. Example: Windows device encryption settings: Set to ON.

## Logging in

Every route except login, account setup, and password-reset needs a logged-in user.

1. Make sure every migration has run (setup step 4), including `0010_sessions.sql` (sessions) and `0006_age_glucose_audit.sql` (audit log).
2. Create the first admin. From `apps/api`, with your own email:
   ```bash
   npm run create-admin -- you@example.com
   ```
   This sends a single-use setup link. It refuses if an admin who can log in already exists (add `--force` to override), and running it again for an unfinished invite sends a fresh link.
3. In development the email goes to Mailpit: open **http://localhost:8025** and click the link. Choose a password of at least 12 characters.
4. Log in with that email and password. Sessions end after 2 hours idle or 12 hours in total.
5. Once logged in, an admin invites everyone else at `/invite`.
6. Users who forget their password can select **Forgot Password?** on the login page, request a reset email, and choose a new password from its single-use link. Reset links expire after 60 minutes.

What each role can do:

| Role | Can do |
|---|---|
| admin | everything: charts, notes and attachments, insights, inviting people, and the audit log |
| provider | create, search and view charts; add notes or attachments; see insights |
| board | see insights only |
| trainee | fill in the chart form for practice: it is fully checked, then thrown away |

Who may do what lives in one table, `apps/api/src/http/permissions.ts`. The server enforces it; the menus in the web app only reflect it. Every route must name a permission (or be public), or the API will not start.

Session length is set in `.env` with `SESSION_IDLE_MINUTES` (default 120) and `SESSION_ABSOLUTE_HOURS` (default 12). Account setup links last 24 hours.

## Tests, lint and typecheck

Run these before opening a PR. CI runs the same checks on every push and pull request, and fails if coverage drops under 70% in either app.

**Web** (`apps/web`)
```bash
cd apps/web && npm run lint
```
This runs oxlint with the rules in `.oxlintrc.json` (React hooks rules and the React/TypeScript plugins). It must report no errors (a few existing warnings are expected).
```bash
cd apps/web && npx tsc -b
```
This typechecks the app. `npm run build` also runs it before building.
```bash
cd apps/web && npm test
```
Runs the web tests (Vitest + Testing Library, no server needed). `npm run test:coverage` adds the 70% coverage gate.

**Windows PowerShell:**
```powershell
Set-Location .\apps\web
npm run lint
npx tsc -b
npm test
```

**API** (`apps/api`)
```bash
cd apps/api && npx tsc --noEmit
```
This reports type errors and doesn't write any files.
```bash
cd apps/api && npm run lint
```
Runs oxlint on the API.
```bash
cd apps/api && npm test
```
Runs the fast API tests, which use fakes and need no database. To also run the tests that talk to the real MySQL (the database must be running and migrated, and the root `.env` is loaded for you):
```bash
cd apps/api && npm run test:db
```
`npm run test:coverage` runs with the 70% coverage gate.

**Windows PowerShell:**
```powershell
Set-Location .\apps\api
npx tsc --noEmit
npm run lint
npm test
```
`npm run test:db` sets `RUN_DB_TESTS=1` in a way PowerShell does not understand; use Git Bash for that one.

Imports of files must end in `.js` (for example `./http/app.js`), even though the files are `.ts`. The TypeScript settings require it, and a missing extension is the most common typecheck error.

## Troubleshooting

| Problem | Fix |
|---|---|
| API exits naming a missing env variable | Check that `.env` exists in the repo root and has every value from `.env.example` |
| `ECONNREFUSED ::1` | Set `DB_HOST=127.0.0.1` in `.env` |
| `/charts` says "Unknown column" | Tables are missing or old (a migration did not run). Run `docker compose down -v`, start again, and redo step 4 |
| Step 4 prints `Duplicate column name` or `Can't DROP` | The migrations were already applied to this database. Wipe it (`docker compose down -v`, then `docker compose up -d`) and redo step 4 |
| Web page shows old state after switching users or databases | Sign out, then clear the site's Local Storage (it holds the theme and an unfinished chart draft) |
| Every page shows the sign-in screen, or `/auth/me` answers 401 | You are not logged in, or the session ended (idle or 12 hours). Sign in again. If no account exists yet, run `npm run create-admin` (see Logging in) |
| No setup email arrives | Open Mailpit at `http://localhost:8025`; check `docker compose ps` shows `mail` running |
| `npm run test:db` fails with "Access denied" | The database is not running, or `.env` is missing or has the wrong `DB_PASSWORD` |
| `.env` changed after the first start | The password inside the database won't update. Wipe with `docker compose down -v` first |

Other database commands: `docker compose down` stops the database and keeps the data. `docker compose down -v` deletes the data.

## Layout

```
apps/api/    Fastify API  (src/config, src/db, src/domain, src/http, src/repositories, src/services,
             migrations/, seeds/, scripts/, test/)
apps/web/    React app    (src/account, addenda, audit, auth, chartForm, insights, theme, test/)
legacy/      read-only copy of the old system
```

Routes handle HTTP, services hold the rules, repositories hold the SQL (see `src/main.ts` for how they are wired together).
## Tech Stack

| Layer | Technology |
|---|---|
| Language and runtime | TypeScript 7 (strict, ES modules), Node 24 |
| API | Fastify 5 with `@fastify/cookie`, `@fastify/cors`, `@fastify/multipart` and `@fastify/rate-limit` |
| Database access | Kysely (typed SQL builder) over mysql2 |
| Database | MySQL 8.4 in Docker |
| Passwords and sessions | bcryptjs (cost 12), server-side sessions in an HttpOnly cookie |
| Email | nodemailer, with Mailpit as the fake inbox in development |
| Web | React 19, Vite 8, MUI 9, MUI X Charts, dayjs |
| Tests | Vitest 5, Testing Library, jsdom |
| Lint | oxlint |
| CI | GitHub Actions (typecheck, lint, migrations on real MySQL, tests with a 70% coverage gate) |

## Architecture

### System overview

```mermaid
flowchart TB
    subgraph browser["🖥️ Browser"]
        ui["<b>React + MUI app</b><br/>Vite · localhost:5173"]
    end

    proxy["<b>Vite dev proxy</b><br/>removes <code>/api</code>"]

    subgraph api["⚙️ Fastify API · 127.0.0.1:3000"]
        direction TB
        guard["🛡️ <b>Guard</b><br/>session · role permission · Origin"]
        routes["<b>Routes</b><br/>HTTP in and out"]
        services["<b>Services</b><br/>business rules"]
        repos["<b>Repositories</b><br/>Kysely SQL"]
        domain["<b>Domain</b><br/>chart types · section rules · labels"]
        guard --> routes --> services --> repos
        services -.-> domain
    end

    db[("🗄️ <b>MySQL 8.4</b><br/>26 tables · Docker")]
    mail["✉️ <b>Mailpit</b><br/>fake inbox · :8025"]
    files["📎 <b>Attachment files</b><br/>local disk"]

    ui -- "fetch /api/... + session cookie" --> proxy --> guard
    repos --> db
    services -- "invite emails" --> mail
    services -- "uploads" --> files

    classDef client fill:#d0dcea,stroke:#395c81,color:#1a2a3a,stroke-width:2px
    classDef layer fill:#395c81,stroke:#20354a,color:#ffffff,stroke-width:2px
    classDef secure fill:#b3261e,stroke:#7a1812,color:#ffffff,stroke-width:2px
    classDef pure fill:#658fbb,stroke:#395c81,color:#ffffff,stroke-width:2px
    classDef store fill:#20354a,stroke:#1a2a3a,color:#ffffff,stroke-width:2px
    classDef side fill:#f3f6f9,stroke:#658fbb,color:#1a2a3a,stroke-width:2px

    class ui,proxy client
    class routes,services,repos layer
    class guard secure
    class domain pure
    class db store
    class mail,files side
```

Routes know HTTP, services know the rules, repositories know SQL, and the domain knows neither. Each layer only calls the one below it, and `src/main.ts` is the only file that builds the real objects and wires them together.

### What happens on every request

```mermaid
sequenceDiagram
    autonumber
    actor U as Browser
    participant G as 🛡️ Guard
    participant A as AuthService
    participant R as Route
    participant S as Service
    participant DB as 🗄️ MySQL

    U->>G: GET or POST /api/... (session cookie)
    Note over G: data-changing request? the Origin header must match
    G->>A: authenticate(cookie)
    A->>DB: find session + user (one query)
    DB-->>A: session row
    alt no session, expired, idle too long, or user deactivated
        A-->>G: nobody
        G-->>U: 401 unauthenticated
    else role lacks the route's permission
        G-->>U: 403 forbidden
    else allowed
        A->>DB: refresh last_used_at
        G->>R: request.currentUser set
        R->>S: call with the logged-in user, never one from the body
        S->>DB: rules, then SQL through repositories
        DB-->>S: rows
        S-->>R: result
        R-->>U: JSON (200, 201, 404, 409, 422 ...)
    end
```

### Submitting a chart

```mermaid
sequenceDiagram
    autonumber
    actor U as Provider or trainee
    participant W as New Chart form
    participant API as POST /charts
    participant CS as ChartService
    participant ST as File storage
    participant TX as 🗄️ One DB transaction

    U->>W: fill in the steps, then Submit
    W->>API: chart JSON (multipart if there are files)
    API->>API: parser checks the shape, rejects unknown fields
    API->>CS: submit(actor, chart)
    CS->>CS: check every rule and collect all issues
    alt any issue
        CS-->>W: 422 validation_failed + issues
        W-->>U: jump to Review, Fix buttons per issue
    else trainee
        CS-->>W: practice_discarded (nothing is stored)
    else admin or provider
        CS->>ST: save files under random names
        CS->>TX: patient, chart, call block, sections, notes, attachments
        TX->>TX: audit row chart.submit (same transaction)
        alt save fails (for example a duplicate incident number)
            TX-->>CS: rolled back, nothing saved
            CS->>ST: remove the files again
            Note over CS: a duplicate number gets a new one, up to 5 tries
        else saved
            TX-->>CS: chart_id + chart_uuid
            CS-->>W: 201 saved
            W->>API: GET /charts/:id/detail (read it back)
        end
    end
```

### Web app structure

```mermaid
flowchart TB
    main["<b>main.tsx</b>"] -- "path is /setup" --> setup["SetupPage<br/>(from the invite email)"]
    main --> app["<b>App</b><br/>language · theme · session"]

    app -- "asking GET /auth/me" --> spin["⏳ spinner"]
    app -- "no session" --> login["LoginPage"]
    app -- "session" --> content["<b>AppContent</b><br/>keyed by user id"]

    content --> nav["NavBar + menus<br/>(items follow permissions)"]
    content --> chart["New Chart<br/><i>chart.create</i>"]
    content --> browse["View Charts<br/><i>chart.view</i>"]
    content --> insights["Insights<br/><i>insights.view</i>"]
    content --> audit["Audit log<br/><i>audit.view</i>"]
    content --> invite["Invite people<br/><i>user.invite</i>"]

    browse --> dialog["Chart detail dialog"] --> addenda["Notes and attachments"]

    unauth(["401 from any request"]) -. "wipes local data" .-> app

    classDef entry fill:#d0dcea,stroke:#395c81,color:#1a2a3a,stroke-width:2px
    classDef page fill:#395c81,stroke:#20354a,color:#ffffff,stroke-width:2px
    classDef warn fill:#b3261e,stroke:#7a1812,color:#ffffff,stroke-width:2px
    class main,setup,app,spin,login,content,nav entry
    class chart,browse,insights,audit,invite,dialog,addenda page
    class unauth warn
```

### Database (core tables)

```mermaid
erDiagram
    patients ||--o{ charts : "has"
    users ||--o{ charts : "created_by"
    trauma_causes ||--o{ charts : "trauma_cause_id"
    charts ||--o| clinic_visits : "clinic call"
    charts ||--o| ambulance_calls : "ambulance call"
    charts ||--o| transports : "if transport"
    charts ||--o{ vitals : "many"
    charts ||--o{ medications_given : "many"
    charts ||--o{ chart_crew : "many"
    charts ||--o{ chart_forms : "consent or AMA"
    charts ||--o{ notes : "addenda"
    charts ||--o{ attachments : "addenda"
    users ||--o{ notes : "author"
    users ||--o{ sessions : "logins"
    users ||--o{ user_tokens : "setup links"
    users ||--o{ audit_log : "actions"

    charts {
        int chart_id PK
        string chart_uuid
        string incident_number UK
        string nature_of_call "a code, not a label"
        string call_type "clinic or ambulance"
        datetime encounter_date
        datetime submitted_at
    }
    users {
        int user_id PK
        string email UK
        string role "admin provider board trainee"
        string password_hash
    }
    patients {
        int patient_id PK
        date birth_date
        int estimated_age
    }
```

Besides the tables above, a chart can also have `vehicle_accident`, `wound_care`, `obstetrics`, `chart_patient_info`, `assessments`, `procedures_performed`, `fluid_intake_output` and `physical_exam` rows, depending on its call type and nature. Saved charts are never updated or deleted; `notes` and `attachments` are how they grow.
