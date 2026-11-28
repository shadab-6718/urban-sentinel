# API INTEGRATION PLAN — URBAN SENTINEL

## 1. Base URL & Conventions
- **Base URL**: `/api/v1`
- **Response Envelope**:
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 150, "datasetLabel": "DEMO_DATA" }
  }
  ```
- **Error Envelope**:
  ```json
  {
    "success": false,
    "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] }
  }
  ```

## 2. Endpoint Groups
- **Auth (`/auth`)**: `POST /login`, `POST /logout`, `POST /recover`, `GET /me`, `PATCH /me`
- **Dashboard (`/dashboard`)**: `GET /overview`, `GET /crime-trends`, `GET /severity-distribution`, `GET /district-summary`, `GET /recent-incidents`, `GET /risk-summary`
- **Incidents (`/incidents`)**: `GET /`, `GET /export`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `GET /:id/history`
- **Geo (`/geo`)**: `GET /incidents`, `GET /heatmap`, `GET /risk-zones`, `GET /district-boundaries`, `GET /area-summary`
- **Analytics (`/analytics`)**: `GET /crime-trends`, `GET /category-distribution`, `GET /district-comparison`, `GET /time-analysis`, `GET /hotspots`, `GET /seasonal-patterns`, `GET /crime-growth`
- **News (`/news`)**: `GET /`, `GET /sources`, `GET /:id`, `POST /sync`
- **Early Warnings (`/alerts`)**: `GET /`, `GET /risk-assessment`, `GET /:id`, `POST /`, `PATCH /:id/status`
- **Verification (`/verification`)**: `GET /queue`, `GET /history`, `POST /:id/review`, `PATCH /:id/status`
- **Official Statistics (`/statistics`)**: `GET /`, `GET /districts`, `GET /categories`, `GET /sources`, `POST /import`
- **Notifications (`/notifications`)**: `GET /`, `PATCH /:id/read`, `PATCH /read-all`
- **Users (`/users`)**: `GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/role`, `GET /roles`
- **Settings (`/settings`)**: `GET /`, `PATCH /`, `GET /saved-filters`, `POST /saved-filters`, `DELETE /saved-filters/:id`

## 3. Frontend Integration Architecture
- **HTTP Client**: Centralized Axios instance (`client/src/lib/api.ts`) injecting `Authorization: Bearer <token>` and handling `401` session expiry cleanly.
- **Server State**: `@tanstack/react-query` for caching, background refetch, and query invalidation on mutations or Socket.IO events.
- **Real-Time Sync**: Socket.IO client (`client/src/lib/socket.ts`) listening for `incident:created`, `incident:updated`, `incident:verified`, `alert:generated`, `notification:created`, and `risk:updated` with deduplication and React Query cache invalidation.
- **UI States**: Every page implements explicit loading skeletons, error banners with retry, empty states, and `SYNTHETIC DEMONSTRATION DATA` provenance badges.
