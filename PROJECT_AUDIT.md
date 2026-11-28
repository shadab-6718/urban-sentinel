# PROJECT AUDIT — URBAN SENTINEL

## 1. Repository State Inspection
- **Workspace**: `c:\Users\Titans\urban-sentinel`
- **Existing Files at Audit Time**:
  - `prd.md` (893 lines): Full Product Requirements Document for URBAN SENTINEL v1.0 (Telangana, India).
- **Missing Application Code**: No `client/`, `server/`, `package.json`, or `prisma/schema.prisma` existed in the repository prior to implementation.
- **Connected Design Context (Stitch MCP)**:
  - Project: `Urban Sentinel: Crime Intelligence Platform` (`projects/13240444592522485471`)
  - Design System: `node_9308696333141426418`
  - Designed Screens (7):
    1. `Overview Dashboard` (`node_6897997867407994692`)
    2. `Live Crime Map` (`node_6447147728075582697`)
    3. `Incident Management` (`node_16782949276632748867`)
    4. `Early Warning Center` (`node_17848830234756708818`)
    5. `News Intelligence` (`node_10654561360109307019`)
    6. `Crime Analytics` (`node_1821380152642740992`)
    7. `Verification Center` (`node_15561724485365749207`)

## 2. Extracted Stitch Visual Identity & Design Tokens
- **Theme Modes**: Dual-mode (`dark` default, `light`, `system`) via Tailwind `darkMode: 'class'` persisted under `urban_sentinel_theme`.
- **Color Palette**:
  - Dark: Background `#0D1117`, Sidebar `#101722`, Surface `#151D29`, Surface Secondary `#1B2635`, Border `#293548`, Primary `#3B82F6`, Text `#E6EDF3`, Muted `#9CA3AF`.
  - Light: Background `#F5F7FA`, Sidebar `#FFFFFF`, Surface `#FFFFFF`, Surface Secondary `#F0F3F7`, Border `#E2E8F0`, Primary `#2563EB`, Text `#172033`, Muted `#64748B`.
  - Semantic: Critical `#EF4444`/`#F87171`, High `#F97316`/`#FB923C`, Moderate `#EAB308`, Low `#22C55E`, Verified `#16A34A`/`#4ADE80`, Secondary Accent `#38BDF8`, Info Text `#60A5FA`.
- **Typography**: `Inter` (UI/Headlines), `IBM Plex Sans` (KPI Data), `IBM Plex Mono` (IDs, coordinates, timestamps, badges).
- **Layout Shell**: Collapsible 240px left sidebar (`#sidebar`), synthetic data disclaimer strip (`SYNTHETIC DEMONSTRATION DATA — NOT OFFICIAL CRIME STATISTICS`), sticky 56px top command bar with `⌘K` global search, Telangana district selector, date window selector, theme switcher, notification bell, and RBAC user badge.

## 3. Gaps & Non-Functional Elements Identified in Stitch Prototypes
The Stitch HTML prototypes are static client-side mockups with:
- Hardcoded arrays for incidents, alerts, news articles, and charts.
- Stubbed sidebar links for `Official Statistics`, `Notifications`, `User Management`, and `Settings` (`showModuleToast(...)`).
- No authentication, session persistence, or role-based access control.
- No PostgreSQL/PostGIS persistence, deterministic intelligence engine, or Socket.IO real-time updates.

## 4. Implementation Strategy
1. Build the modular Node.js + TypeScript + Express + Prisma + PostGIS backend in `server/`.
2. Build the React + TypeScript + Vite + Tailwind CSS frontend in `client/` preserving the exact Stitch design tokens, typography, layout shell, and all 7 designed screens plus the 4 additional PRD modules (`Official Statistics`, `Notifications`, `User Management`, `Settings`, and `Login`).
3. Connect every UI control, filter, chart, map layer, drawer, and workflow to live `/api/v1/*` endpoints and Socket.IO events.
