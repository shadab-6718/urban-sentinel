# API DOCUMENTATION — URBAN SENTINEL (`/api/v1`)

Interactive OpenAPI 3.0 Swagger UI is served at `http://localhost:4000/api/docs` (and JSON at `/api/openapi.json`).

## Authentication
Include `Authorization: Bearer <jwt_token>` in all protected requests.

| Method | Endpoint | Description | Required Permission |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Email/password login | Public |
| POST | `/api/v1/auth/logout` | Audit-logged logout | Authenticated |
| POST | `/api/v1/auth/recover` | Password recovery request | Public |
| GET | `/api/v1/auth/me` | Current user & permissions | Authenticated |
| PATCH | `/api/v1/auth/me` | Update profile & theme | Authenticated |

## Dashboard
- `GET /api/v1/dashboard/overview?district=ALL&days=30`
- `GET /api/v1/dashboard/crime-trends?district=ALL&days=20`
- `GET /api/v1/dashboard/severity-distribution`
- `GET /api/v1/dashboard/district-summary`
- `GET /api/v1/dashboard/recent-incidents`
- `GET /api/v1/dashboard/risk-summary`

## Incidents
- `GET /api/v1/incidents` (supports `search`, `district`, `category`, `severity`, `status`, `from`, `to`, `page`, `limit`, `sortBy`, `sortOrder`)
- `GET /api/v1/incidents/export` (CSV download)
- `GET /api/v1/incidents/:id`
- `GET /api/v1/incidents/:id/history`
- `POST /api/v1/incidents` (`incidents:create`)
- `PATCH /api/v1/incidents/:id` (`incidents:update`)
- `DELETE /api/v1/incidents/:id` (`incidents:delete`)

## Geographic Intelligence (PostGIS / GeoJSON)
- `GET /api/v1/geo/incidents` (GeoJSON FeatureCollection; generalizes sensitive coordinates for `READ_ONLY_VIEWER`)
- `GET /api/v1/geo/heatmap`
- `GET /api/v1/geo/risk-zones`
- `GET /api/v1/geo/district-boundaries`
- `GET /api/v1/geo/area-summary`

## Analytics, News, Alerts, Verification, Official Statistics & System
- **Analytics**: `/analytics/crime-trends`, `/analytics/category-distribution`, `/analytics/district-comparison`, `/analytics/time-analysis`, `/analytics/hotspots`, `/analytics/seasonal-patterns`, `/analytics/crime-growth`
- **News**: `GET /news` and `GET /news/events` support `page` (default `1`) and `limit` (default `50`, maximum `100`); `GET /news/sources`, `GET /news/:id`, `POST /news/sync`, `POST /news/:id/corroborate`
- **Alerts**: `GET /alerts`, `GET /alerts/risk-assessment`, `GET /alerts/:id`, `POST /alerts`, `PATCH /alerts/:id/status`
- **Verification**: `GET /verification/queue`, `GET /verification/history`, `POST /verification/:id/review`, `PATCH /verification/:id/status`
- **Statistics**: `GET /statistics`, `GET /statistics/districts`, `GET /statistics/categories`, `GET /statistics/sources`, `POST /statistics/import`
- **System**: `/notifications`, `/users`, `/settings`, `/audit-logs`
