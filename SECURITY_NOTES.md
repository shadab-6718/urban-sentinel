# Security Notes — Urban Sentinel

## Authentication and access control

- Protected API routes require a valid Bearer JWT; login and the password-recovery status route are public. Socket.IO validates the JWT during handshake.
- Route permissions are enforced server-side for user, incident, verification, alert, and settings operations. Do not rely on frontend visibility as authorization.
- Production startup requires PostgreSQL, `USE_LOCAL_STORE=false`, and a unique `JWT_SECRET` of at least 32 characters. The known development secret and example placeholders are rejected.
- New user creation requires a password supplied by an authorized administrator; the API does not return password hashes. Password recovery is not configured and the endpoint states that honestly.
- Demo users and the synthetic seed are development-only. Do not run `npm --prefix server run seed` against production.

## Application and integration safeguards

- Helmet headers, configured CORS origins, JSON body-size limits, Zod request validation, and an API rate limit are enabled. The current global rate limit is configurable; deployments should review proxy/IP behavior and tune it for their traffic.
- Server-only credentials (`JWT_SECRET`, `GNEWS_API_KEY`, Supabase service-role credentials) must never be exposed through `VITE_*` variables.
- GNews requests use a timeout and error responses avoid returning API-key-bearing request URLs. NewsAPI synchronization is not implemented.
- Dataset persistence is restricted to the loopback `urban_sentinel_dev` database. Review the parsed target and database migration state before running it; never bypass the guard for production imports.
- `OfficialStatistic`, `NewsArticle`, `CrimeEventCluster`, verified `Incident`, and synthetic demo records remain separate data classifications. A news article or cluster is not a verified incident.
- Import provenance retains source rows, source-file metadata, validation status, and outcome details. Geography is linked only to a matching Telangana district; unresolved labels remain text, and imported aggregate statistics retain their jurisdiction level.

## Data handling and operational limitations

- Sensitive coordinates are generalized for read-only viewers by the existing API policy. Verify that every new geographic endpoint applies the same policy before exposing new location fields.
- Password recovery, production database readiness, and real dataset persistence require external configuration and have not been verified without valid local database credentials and PostGIS.
- `localStorage` is used for browser-side auth/theme preferences where available. It is not a secure boundary against script execution; deploy with a reviewed Content Security Policy and prevent cross-site scripting.
- The standalone `server/prisma/migrations/0001_postgis_spatial.sql` is not automatically run by Prisma. PostGIS must exist before versioned migrations are applied; inspect migration status and take a backup before changing any existing database.
