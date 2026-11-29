# URBAN SENTINEL — Telangana Urban Crime Intelligence & Early Warning Platform

URBAN SENTINEL is an end-to-end urban crime intelligence, geospatial visualization, and deterministic early-warning platform focused on **Telangana, India**.

> **Data Integrity Notice**: All pre-seeded incidents, news articles, and alerts in the demonstration dataset are explicitly labelled `DEMO_DATA` (`SYNTHETIC DEMONSTRATION DATA — NOT OFFICIAL CRIME STATISTICS`).

## Architecture
- **Frontend (`client/`)**: React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Axios, Socket.IO Client, Leaflet (OpenStreetMap / CARTO), Chart.js.
- **Backend (`server/`)**: Node.js, TypeScript, Express.js, Zod, Prisma ORM (PostgreSQL + PostGIS), Socket.IO, Helmet, Swagger/OpenAPI.
- **Database (`server/prisma/`)**: Normalized PostgreSQL + PostGIS schema with GIST spatial indexing, import provenance, and a reproducible Telangana seed script.

## Quick Start (Local Development)
1. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
2. Start Backend API (`http://localhost:4000`, Swagger at `/api/docs`):
   ```bash
   npm run dev:server
   ```
3. Start Frontend (`http://localhost:5173`):
   ```bash
   npm run dev:client
   ```
4. Sign in using any of the 5 demo RBAC accounts (password: `Sentinel@2026`):
   - `admin@urbansentinel.ts.demo` (Super Admin)
   - `police@urbansentinel.ts.demo` (Police Admin)
   - `analyst@urbansentinel.ts.demo` (Intelligence Analyst)
   - `verifier@urbansentinel.ts.demo` (Verification Officer)
   - `viewer@urbansentinel.ts.demo` (Read-Only Viewer)

## Tests & Production Build
```bash
npm run test
npm run build
```

## PostgreSQL and cleaned-data import

- Prepare the local databases and roles from PowerShell with `.\scripts\setup-postgres.ps1`. The script checks PostgreSQL 14, protects `server/.env` from Git, and prompts for administrator and role passwords without echoing them; enter credentials only in the terminal. It never overwrites an existing database or `.env`. If PostGIS is available, it installs the extension only in databases created by that run. If it is unavailable, an administrator must provision it before applying Prisma migrations.
- Keep local connection strings in `server/.env`; `.env` files are ignored by Git. The application uses `DATABASE_URL` for the development database. Staging credentials are separate and are not selected by the application by default.
- Validate the Prisma client and schema with `npm --prefix server run prisma:generate` and `npm --prefix server run prisma:validate`.
- The existing `server/prisma/migrations/0001_postgis_spatial.sql` is a standalone SQL file, not a versioned Prisma migration. It has not been run or converted. Have a PostgreSQL administrator review and provision PostGIS before applying any migration that creates the `geometry` column; the application and migration roles must not be granted superuser privileges.
- Preview the cleaned CSV bundle without connecting to PostgreSQL using `npm --prefix server run datasets:preview`. The preview records source-file hashes, checks required fields, retains non-Telangana rows as out of scope, and flags incomplete articles rather than inventing missing text.
- Persist a reviewed bundle only after the development schema has been migrated and database writes are approved: `npm --prefix server run datasets:import`. This command is restricted to a `DATABASE_URL` whose database name is `urban_sentinel_dev`. It does not run migrations. Imports retain raw source rows and provenance and are idempotent for an identical four-file bundle.
