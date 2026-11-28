# SECURITY NOTES — URBAN SENTINEL

1. **Authentication & JWT**: All `/api/v1/*` routes (except `/auth/login` and `/auth/recover`) require a valid Bearer JWT verified on the backend. Socket.IO connections also validate the JWT during handshake.
2. **Server-Enforced RBAC**: Permissions are checked on every route via `requirePermission(...)` for all 5 roles (`SUPER_ADMIN`, `POLICE_ADMIN`, `INTELLIGENCE_ANALYST`, `VERIFICATION_OFFICER`, `READ_ONLY_VIEWER`).
3. **Secrets Isolation**: `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, and `GNEWS_API_KEY` are strictly server-side environment variables and are never exposed to `client/`.
4. **Coordinate Generalization**: Sensitive crime categories (`Women Safety`, `Assault`, `Missing Persons`) have their coordinates generalized to a ~500m grid for `READ_ONLY_VIEWER` accounts.
5. **Audit Logging**: Logins, logouts, incident CRUD, verification decisions, alert status updates, CSV exports, user role changes, and settings updates are recorded in `AuditLogs`.
6. **HTTP Hardening**: Helmet security headers, strict CORS origin allowlist, express-rate-limit, and Zod input validation on all payloads.
7. **Data Provenance**: Synthetic demonstration records carry `isDemo: true` and `dataSourceType: 'DEMO_DATA'` and are never merged into `OfficialStatistics`.
