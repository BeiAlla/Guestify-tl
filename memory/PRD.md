# EventOps — Event Organizer Console

## Original Problem Statement
> "I want to build website for even Organizer
> Main page with logo and event name and qr code scaner
> Second page seat dasbor
> Third page guest database and status"

## User Choices Captured
- QR Code: Generate per-guest QR + scan for check-in
- Seat Dashboard: All three views (visual grid, round table layout, list)
- Guest DB: Basic (name, contact, status)
- Auth: JWT-based custom (email + password) via httpOnly cookies
- Scope: Multiple events per organizer

## Architecture
- Backend: FastAPI + MongoDB (motor). JWT (PyJWT) + bcrypt. Cookies: access_token (24h), refresh_token (7d).
- Frontend: React + react-router v7, axios (withCredentials), html5-qrcode (scanner), react-qr-code (generator), @phosphor-icons/react, Tailwind.
- Design: Swiss / High-contrast — rounded-none, Outfit + IBM Plex Sans, light theme, sharp borders.

## User Personas
- **Event Organizer** (primary): creates events, manages guest list & seating, checks in attendees via QR.

## Core Requirements (static)
1. Auth: register/login/logout/me with httpOnly cookies + admin seed.
2. Event CRUD per organizer.
3. Guest CRUD per event with status: invited / confirmed / checked_in / absent + QR token.
4. Table CRUD with capacity + seat assignment per guest.
5. QR check-in endpoint, per-guest QR code download.
6. Stats per event (total, checked-in, confirmed, invited, tables).

## Implemented (✅ as of 2026-05-15)
- ✅ Backend: 13/13 pytest cases passing — auth, events, guests, tables, check-in, stats, ownership isolation, cascade delete.
- ✅ Frontend pages: Login, Events list (+ create modal), Event Main (logo, name, QR scanner, stats, nav cards), Seats Dashboard (3 view modes + assign/unassign), Guest Database (CRUD + QR pass + filter + search + status dropdown).
- ✅ Design system + data-testid coverage on all interactive elements.
- ✅ Admin user seeded: `admin@example.com` / `admin123`.
- ✅ **Import / Export (2026-05-15)**: CSV + Excel import (skip dupes by name+contact, auto-create tables), CSV template download, PDF export (A4 8-up), ZIP-of-PNG export. Disabled wildcard CORS to fix browser preflight.
- ✅ **Role-based access (2026-05-15)**: Private team system. Admins have full CRUD + user management at `/admin/users`. Users see all events, can scan QR, update guest status, assign/unassign seats. Public self-registration disabled.
- ✅ **One-click upload + QR (2026-05-15)**: After import, modal shows 4 download options filtered to the newly imported guests (`?ids=...`). Filenames include table & seat. NEW formats: **PDF Cards** (1 branded badge per A4 page) & **WhatsApp Cards ZIP** (1080×1080 PNG ready-to-send per guest).
- ✅ **Bluetooth print + Split seating + Partner + Attendance (2026-05-15)**:
   - **Bluetooth ESC/POS printing** from Scanner modal — auto-print QR + seat number after check-in (Web Bluetooth API, Chrome only). Auto-print toggle persists in localStorage.
   - **Seat Dashboard tabs**: "With Tables" (round/grid/list views) & "No Tables / Open" (Theater rows A1..Bn + free Open Zones).
   - **Section types**: `table` (existing), `row` (theater rows × seats), `open` (zone tagging, no seat #).
   - **Partner** field on Guest — 1 invitation = 2 people, displayed as "Name + Partner". Seat field accepts `S1+S2` (multi-seat); assign modal auto-allocates adjacent seat for duo guests.
   - **Attendance PDF**: 3 modes — combined / attended only / not_attended.
   - Backwards-compatible: legacy tables backfill `type="table"`.

## Implemented (✅ as of 2026-05-17)
- ✅ **3-Tier Per-Event RBAC**: Global admin / Event sub-admin / Event user (scanner). Permissions evaluated via `effective_role` per event.
- ✅ **Floor Plan (drag & drop)** — `position_x` / `position_y` per table, persisted in MongoDB; FloorPlan.jsx component embedded in Seats Dashboard.
- ✅ **Public Live Board** at `/events/:id/live` (frontend) → `GET /api/events/{id}/live` (public endpoint) — TV-friendly display with stats + recent check-ins, auto-refresh.
- ✅ **Attendance PDF exports** — 3 modes (all / attended / not_attended) for admin & sub-admin via `GET /api/events/{id}/guests/export-attendance-pdf?status=...`.
- ✅ **Welcome Hero animation** on EventMain with event photo fallback + minimized scanner button.

## Known Minor Issues (LOW priority)
- Modals close on backdrop click + X button. No Escape-key handler yet — purely cosmetic UX nit.
- `/app/backend/server.py` is >1300 lines — refactor into `/app/backend/routes/*` recommended before adding more business logic.

## Prioritized Backlog
- **P1**: Send guest QR via Email (Resend/SendGrid) and/or WhatsApp (Twilio) on import — automated guest invitation flow.
- **P2**: Public RSVP link per event (guest self-confirm). Per-event branding (cover image upload).
- **P3**: Backend modular refactor (split server.py into routes/services/models). Escape-key + breadcrumb nav. Mobile-first scanner-only view for door staff. Export CSV of attendance.
