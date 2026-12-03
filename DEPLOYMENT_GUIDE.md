# URBAN SENTINEL — DEPLOYMENT GUIDE

## Database prerequisites

Urban Sentinel production requires persistent PostgreSQL/PostGIS. The production environment must explicitly set:

- `DATABASE_URL` — a valid PostgreSQL connection string for the deployment database.
- `USE_LOCAL_STORE=false` — startup rejects production configuration that could select the synthetic in-memory store.
- `JWT_SECRET` — unique, random, at least 32 characters, and stored only in the hosting platform's secret manager. Known development and example placeholders are rejected.

Optional values include `GNEWS_API_KEY`, `SUPABASE_*` (only for configured Supabase features), and `OPEN_METEO_BASE_URL`. `NEWSAPI_KEY` is not currently consumed by the application. Do not expose server variables through `VITE_*`.

Provision PostgreSQL and install/enable the PostGIS extension in the target database **before** running migrations. The versioned initial migration declares a `geometry(Point, 4326)` column. The standalone `server/prisma/migrations/0001_postgis_spatial.sql` is not automatically applied by Prisma and overlaps the versioned trigger migration; do not execute it blindly.

Before any migration against an existing database:

1. Authenticate and inspect the database identity, existing tables, and `_prisma_migrations`.
2. Verify PostGIS is available and enabled in that exact database.
3. Back up the database and review migration status/schema drift.
4. Run `prisma migrate deploy` with a restricted, dedicated migration-role URL. Do not use the runtime application role if it lacks DDL permission; do not grant superuser.
5. Verify the migration result and health endpoint before allowing application traffic.

Never run `prisma migrate reset` on production or a database containing user data. Do not seed the synthetic dataset into production.

## Windows PostgreSQL 14 development

1. In Windows Stack Builder, select the existing PostgreSQL 14 installation and install its matching PostGIS spatial extension package. Verify `postgis.control` exists under that installation's `share\extension` directory.
2. From the project root, run:
   ```powershell
   .\scripts\setup-postgres.ps1 -ProjectRoot (Get-Location).Path
   ```
   Enter administrator and application/migration role passwords only at the script's hidden prompts. The script refuses existing `urban_sentinel_dev` databases, role-name collisions, and existing `server/.env` files; it does not overwrite these resources.
3. The script provisions PostGIS on databases it creates when the extension package is installed. It writes the application-role `DATABASE_URL` to an ignored `server/.env`; it does not store the migration-role password or set `JWT_SECRET`.
4. Run Prisma validation/generation, inspect migration status, back up if needed, and apply reviewed migrations using the migration role. Keep the migration URL separate from the runtime app URL.
5. Preview cleaned datasets first. Run the persistence importer only after database identity, migration status, PostGIS, and backup checks are confirmed. The importer refuses non-loopback hosts and databases other than `urban_sentinel_dev`.

If `urban_sentinel_dev` already exists, the setup script stops without modifying it. Ask the database administrator to inspect and provision it; do not reset it to make setup pass.

## Dataset behavior

- `npm --prefix server run datasets:preview` reads and validates the cleaned CSV bundle without connecting to a database.
- `npm --prefix server run datasets:import` writes to the guarded local development database only. It preserves source rows and provenance and deduplicates by source-bundle hash and record natural keys.
- News articles remain unverified. Event clusters represent grouped reporting coverage, not verified incidents.
- The database import and second-run idempotency have not been verified until run against an authenticated local PostGIS database.

## Build and run

```powershell
npm --prefix server run prisma:validate
npm --prefix server run prisma:generate
npm run build
```

For a traditional Node deployment, start `server/dist/server.js` with production secrets supplied through the host environment and serve `client/dist/` behind the same-origin API/socket proxy. The health endpoint performs a database readiness query in persistent mode and returns `503` if the database is unavailable.

## Vercel

`vercel.json` builds the server and client, serves `client/dist`, and routes `/api/*` to `api/index.ts`. Set the required production variables in Vercel Project Settings, provision PostGIS and apply reviewed migrations before deployment, and verify `/health` plus authenticated API requests after deployment. A local build alone does not verify a Vercel deployment. Do not deploy without database readiness and an actual deployment result.

## Optional integrations

- **GNews:** Set `GNEWS_API_KEY` server-side. Article records require publisher, title, summary, URL, and publication date; geographical/category fields remain unresolved unless known from a reliable source.
- **Weather context:** Uses Open-Meteo and is clearly labelled as contextual, not causal evidence.
- **Password recovery:** Not configured. The API reports this explicitly; configure a real recovery provider before advertising the feature.
