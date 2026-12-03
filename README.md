# URBAN SENTINEL

Telangana-focused urban crime intelligence and early-warning application. It keeps official aggregate statistics, unverified media reports, news-event clusters, verified incidents, and synthetic demo records in separate representations. News-derived reports are not police-verified incidents.

## Features

- Telangana district incident management, role-based review, and geographic intelligence.
- Analytics and early-warning views over incident data.
- Provenance-aware official-statistics ingestion, news reports, and distinct event clusters.
- Explicit demo-data labels and a local in-memory demo mode.

## Architecture and technology

- **Client:** React, TypeScript, Vite, Tailwind CSS, TanStack Query, Axios, Leaflet, Chart.js.
- **API:** Node.js, TypeScript, Express, Zod, JWT authentication, Socket.IO.
- **Persistence:** Prisma, PostgreSQL, PostGIS.

```text
api/                         Vercel serverless Express entry point
client/                      React application, tests, and Vite configuration
scripts/setup-postgres.ps1   guarded PostgreSQL 14 development setup
server/prisma/               Prisma schema, migrations, and demo-only seed
server/src/                  API, repositories, importer, and background jobs
server/tests/                API and integration-unit tests
urban_sentinel_cleaned_data/ cleaned CSV bundle; source files are not modified by the importer
```

## Prerequisites

- Node.js and npm.
- For persistent local development: PostgreSQL 14 and its matching PostGIS package.
- The demo application can run without a database; in that mode, it uses labelled synthetic in-memory data.

## Windows local development (demo mode)

```powershell
npm --prefix server install
npm --prefix client install

# Terminal 1 — explicitly select the in-memory demo store.
$env:USE_LOCAL_STORE = 'true'
npm run dev:server

# Terminal 2
npm run dev:client
```

Open `http://localhost:5173`. The development login offers demo accounts with password `Sentinel@2026`. They use synthetic records and are not production credentials.

## PostgreSQL 14 and PostGIS

1. Install the PostGIS bundle matching the existing PostgreSQL 14 installation and architecture. In Windows **Stack Builder**, select the installed PostgreSQL 14 instance, then **Spatial Extensions → PostGIS**. Do not install a second PostgreSQL cluster to work around a missing extension. Verify `postgis.control` appears under the installation's `share\extension` directory.
2. From the repository root, run the guarded setup script and enter passwords only at its hidden prompts:
   ```powershell
   .\scripts\setup-postgres.ps1 -ProjectRoot (Get-Location).Path
   ```
   It refuses to modify an existing `urban_sentinel_dev` database, existing role-name collisions, or an existing `server/.env`. If it fails after creating resources, inspect its final resource report before retrying. It installs PostGIS only in databases created during that run when the extension package is available.
3. If the development database already exists, do not use the setup script to change it. Have its administrator inspect database contents and migration history, take a backup, and enable PostGIS only after confirming the target database:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```
   The initial Prisma migration declares a PostGIS geometry column. PostGIS must be enabled before migrations that create/use that column. The legacy `server/prisma/migrations/0001_postgis_spatial.sql` is not a timestamped Prisma migration and is not run by `prisma migrate deploy`; do not apply it blindly because later versioned SQL also defines the geometry trigger.
4. The setup script creates `server/.env` with the application database URL, but it does not store the migration-role password or a production JWT secret. For persistent mode, set `USE_LOCAL_STORE=false`, a valid `DATABASE_URL`, and a unique `JWT_SECRET` of at least 32 characters. `server/.env.example` contains placeholders only. `.env` files are ignored by Git.
5. Before migrating an existing database, inspect Prisma migration status and schema drift, back up the database, and confirm PostGIS is enabled. Run migrations with the dedicated migration-role connection, not the restricted application-role URL written to `server/.env`. Do not reset the database or mark migrations applied without verifying their SQL.
6. Only after schema and backup checks succeed, preview the cleaned bundle:
   ```powershell
   npm --prefix server run datasets:preview
   ```
   The preview performs no writes. The commit importer is restricted to the loopback `urban_sentinel_dev` database, preserves raw rows and provenance, and is idempotent for an identical four-file bundle:
   ```powershell
   npm --prefix server run datasets:import
   ```
   Do not run that command until database access, migration state, backup, and PostGIS are verified. No cleaned datasets are imported by `npm run seed`; the seed command adds labelled demo data and is for isolated development/demo databases only.

## Environment configuration

Copy `server/.env.example` to `server/.env` only after you have valid local credentials. Persistent mode requires `DATABASE_URL` and `USE_LOCAL_STORE=false`. Production startup additionally requires an explicit, unique 32+ character `JWT_SECRET`; it rejects missing/placeholder persistence configuration rather than silently using demo storage. `GNEWS_API_KEY` is optional; NewsAPI sync is not implemented. Never put server secrets in `client/.env`.

The client uses `/api/v1` by default. `client/.env.example` documents the optional `VITE_API_BASE_URL` override.

## First persistent-mode administrator

Do not use `npm run seed` to provision the imported development database: it inserts synthetic demo records and demo users with a shared demo password. Use the one-time local bootstrap only after explicitly approving account creation. It requires `NODE_ENV=development`, `USE_LOCAL_STORE=false`, and a loopback `DATABASE_URL` for `urban_sentinel_dev`; it refuses to proceed if any user already exists.

From the repository root, enter the account identity and password in the current PowerShell session, then run the guarded command:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Administrator email'
$env:BOOTSTRAP_ADMIN_NAME = Read-Host 'Administrator full name'
$securePassword = Read-Host 'Administrator password (12+ characters)' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:BOOTSTRAP_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    npm --prefix server run admin:bootstrap
} finally {
    Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_NAME, Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $securePassword.Dispose()
}
```

The password is hashed with bcrypt; the command never prints it. Sign in through `/api/v1/auth/login`. After creation, use the authenticated user-management API for subsequent accounts.

## Validation and tests

```powershell
npm --prefix server run prisma:validate
npm --prefix server run prisma:generate
npm --prefix server run typecheck
$env:USE_LOCAL_STORE = 'true'
npm --prefix server test
Remove-Item Env:\USE_LOCAL_STORE
npm --prefix client run typecheck
npm --prefix client test
npm run build
git diff --check
```

Database-backed migration and import checks require an authenticated PostgreSQL/PostGIS database. A passing schema validation or dataset preview does not demonstrate a database connection or import.

## Production deployment

`vercel.json` builds the API and client and routes `/api/*` to `api/index.ts`. Configure `DATABASE_URL`, `USE_LOCAL_STORE=false`, and a unique `JWT_SECRET` of at least 32 characters in the deployment platform; provision PostGIS and apply reviewed migrations before serving traffic. Do not seed synthetic demo records into a production database. Deployment is not verified by a local build; Vercel credentials and an actual deployment result are required to claim success.

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md), [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md), and [SECURITY_NOTES.md](./SECURITY_NOTES.md).
