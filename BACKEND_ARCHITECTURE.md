# BACKEND ARCHITECTURE — URBAN SENTINEL

## 1. Technology Stack
- **Runtime**: Node.js 22+ with TypeScript 5+
- **Web Framework**: Express.js with Helmet, CORS, Compression, Express Rate Limit, and structured request logging
- **Validation**: Zod schemas for request params, query strings, and JSON bodies
- **ORM & Database**: Prisma ORM targeting Supabase PostgreSQL with PostGIS extension (`geometry(Point, 4326)`)
- **Authentication**: Supabase Auth JWT verification (with local signed JWT fallback for offline/demo environments) + RBAC middleware
- **Real-Time**: Socket.IO server with JWT handshake authentication and role/room-scoped event broadcasting
- **API Documentation**: OpenAPI 3.0 specification served via Swagger UI at `/api/docs`

## 2. Directory Structure
```text
server/
  src/
    config/         # Environment config, logger, OpenAPI spec, RBAC permissions
    controllers/    # HTTP request/response handlers
    services/       # Business logic & orchestration
    repositories/   # Prisma + PostGIS data access (with local store fallback when DB offline)
    middleware/     # Auth, RBAC, Zod validation, error handling, audit logging
    routes/         # Versioned /api/v1 Express routers
    validators/     # Zod schemas per module
    integrations/   # News (GNews/NewsAPI), Weather (Open-Meteo), Official CSV/JSON adapters
    intelligence/   # Deterministic trend, hotspot, risk scoring, pattern, and alert engine
    jobs/           # Scheduled news sync & intelligence refresh runners
    sockets/        # Socket.IO setup & event emitters
    utils/          # Indian date/time (IST), CSV export, pagination, response helpers
    types/          # Shared TypeScript interfaces
    app.ts          # Express app assembly
    server.ts       # HTTP + Socket.IO bootstrap
  prisma/
    schema.prisma   # Normalized 20-entity PostgreSQL + PostGIS schema
    migrations/     # SQL migration including PostGIS extension & GIST indexes
    seed.ts         # Reproducible Telangana demonstration dataset seeder
  tests/            # Vitest unit & integration test suites
```

## 3. Role-Based Access Control (RBAC)
Five server-enforced roles:
1. `SUPER_ADMIN`: Full system access, user/role management, system settings, audit logs, data imports.
2. `POLICE_ADMIN`: Incident CRUD, verification, alert management, analytics, exports, official stats.
3. `INTELLIGENCE_ANALYST`: View incidents/map, full analytics, intelligence engine runs, alert review, news sync, exports.
4. `VERIFICATION_OFFICER`: Review verification queue, approve/reject/flag incidents, add verification notes.
5. `READ_ONLY_VIEWER`: Read-only access to dashboards, generalized map markers, analytics, and official statistics.

## 4. Security & Data Integrity Controls
- Exact incident coordinates are masked/generalized (~500m grid rounding) for `READ_ONLY_VIEWER` on sensitive categories.
- All demonstration records carry `isDemo: true` and `dataSourceType: 'DEMO_DATA'` and are never merged into `OFFICIAL_STATISTICS` without explicit labelling.
- Sensitive mutations (`POST`, `PATCH`, `DELETE`, verification decisions, role changes, exports) are recorded in `AuditLogs`.
