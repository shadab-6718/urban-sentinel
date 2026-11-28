# DEPLOYMENT GUIDE — URBAN SENTINEL

## 1. Supabase PostgreSQL + PostGIS Setup
1. Create a Supabase project and enable the `postgis` extension in SQL Editor:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```
2. Copy `server/.env.example` to `server/.env`, set `USE_LOCAL_STORE=false`, and configure `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, and `JWT_SECRET`.
3. Run Prisma migrations and apply the PostGIS spatial migration:
   ```bash
   npm --prefix server run prisma:generate
   npm --prefix server run prisma:migrate
   psql "$DATABASE_URL" -f server/prisma/migrations/0001_postgis_spatial.sql
   ```
4. Seed the Telangana demonstration dataset:
   ```bash
   npm run seed
   ```

## 2. External Integrations (Optional)
- **News**: Set `GNEWS_API_KEY` or `NEWSAPI_KEY` in `server/.env`. Without keys, `/api/v1/news/sync` reports a `DEMO_FALLBACK` status without fabricating a live connection.
- **Weather Context**: Uses Open-Meteo (`https://api.open-meteo.com/v1/forecast`) with graceful offline fallback.

## 3. Production Build & Startup
```bash
npm run build
NODE_ENV=production node server/dist/server.js
```
Serve `client/dist/` via Nginx, Vercel, or Cloudflare Pages with `/api` and `/socket.io` proxied to the Node.js backend.
