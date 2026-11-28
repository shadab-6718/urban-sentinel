# URBAN SENTINEL — Telangana Urban Crime Intelligence & Early Warning Platform

URBAN SENTINEL is an end-to-end urban crime intelligence, geospatial visualization, and deterministic early-warning platform focused on **Telangana, India**.

> **Data Integrity Notice**: All pre-seeded incidents, news articles, and alerts in the demonstration dataset are explicitly labelled `DEMO_DATA` (`SYNTHETIC DEMONSTRATION DATA — NOT OFFICIAL CRIME STATISTICS`).

## Architecture
- **Frontend (`client/`)**: React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Axios, Socket.IO Client, Leaflet (OpenStreetMap / CARTO), Chart.js.
- **Backend (`server/`)**: Node.js, TypeScript, Express.js, Zod, Prisma ORM (PostgreSQL + PostGIS), Socket.IO, Helmet, Swagger/OpenAPI.
- **Database (`server/prisma/`)**: Normalized 20-table PostgreSQL + PostGIS schema with GIST spatial indexing and reproducible Telangana seed script.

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
