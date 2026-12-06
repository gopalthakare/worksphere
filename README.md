# WorkSphere (frontend, core delivery)

Multi-tenant project management frontend built on **Next.js 15 App Router**, TypeScript and Tailwind CSS 4.
It runs entirely in the browser against a **simulated API** (`src/mock`) and is structured so the real
Node.js/Express and Python/FastAPI backends can be plugged in without touching the UI.

> This is delivery pass 1 (core). Workflows, analytics, reports, audit logs, files, settings, integrations,
> calendar, milestones and the organizations/invitations screens are **not built yet**; they appear as disabled
> "Soon" items in the sidebar. See [Status](#status).

## Quick start

```bash
npm install
cp .env.example .env.local     # safe defaults, mock mode on
npm run dev                    # http://localhost:3000
```

Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test` (Jest + React Testing Library), `test:e2e` (Playwright).

Demo accounts (password `demo1234`) are one click away on the login screen. You can also use the **Demo role**
switcher in the top bar (in the account menu on narrow screens).

| Role | Account |
| --- | --- |
| Platform Administrator | priya@worksphere.demo |
| Organization Owner | marcus@worksphere.demo |
| Project Manager | elena@worksphere.demo |
| Team Member | dev@worksphere.demo |
| Auditor | sofia@worksphere.demo |

Three seeded workspaces (Northwind Logistics, Helio Health Systems, Quarry Studio) can be switched from the sidebar.
Registering creates a new, empty workspace. In the account menu, *Simulate API failures* and *Simulate session expiry*
exercise the error and session-expired states. Inside a task, **Simulate edit by a teammate** triggers the conflict flow.
Try `/reset-password?token=expired` and `/accept-invitation?token=expired` for the expired-link states.

## Stack and why each dependency exists

| Package | Purpose |
| --- | --- |
| next, react, react-dom | App Router; Server Components for route shells, Client Components where interaction needs them |
| tailwindcss, @tailwindcss/postcss | Styling with CSS-variable design tokens (light and dark) |
| @tanstack/react-query | Server state: caching, invalidation, optimistic task moves |
| react-hook-form, zod, @hookform/resolvers | Forms and validation |
| lucide-react | Icons |
| recharts | Dashboard charts |
| @dnd-kit/core, sortable, utilities | Kanban drag and drop (pointer and keyboard) |
| axios | Centralised HTTP client (token header, refresh, 409 conflict mapping) |
| geist | Self-hosted font, no network fetch at build time |
| clsx, tailwind-merge | Class composition |
| jest, jest-environment-jsdom, @testing-library/*, @playwright/test | Unit/component and end-to-end tests |

No Vite, Create React App, TanStack Router/Start or React Router is used.

## Architecture

```
src/
  app/                 Routes only: (auth) and (dashboard) groups, providers, layout, 404
  components/          ui/ (primitives), layout/, navigation/, forms/, feedback/
  features/            auth, projects, tasks, team, notifications, activity, dashboard (components + hooks per domain)
  services/            Typed API services; api/ holds config, axios client and endpoint table
  mock/                Simulated backend: data/seed.ts, db.ts (localStorage), handlers/ (server-like rules)
  lib/                 permissions, validations (zod), constants, utils
  store/session.tsx    Demo session (role, workspace, actor)
  config/              Role-aware navigation definition
  types/               Domain types, filter types, error classes
tests/                 unit/ (Jest + RTL), e2e/ (Playwright)
```

### Mock vs. real backends

- Each service in `src/services/*.service.ts` branches on `NEXT_PUBLIC_USE_MOCK`. `true` calls `src/mock`;
  `false` uses axios against `NEXT_PUBLIC_API_URL` (Express) or `NEXT_PUBLIC_ANALYTICS_API_URL` (FastAPI).
  Routes are listed in `src/services/api/endpoints.ts`. The real-mode request shapes are a proposed contract
  and have not been run against an actual backend.
- Mock code lives in `src/mock`, plus the demo session in `store/session.tsx`. Removing the mock means deleting that
  folder and the `useMock` branches, and replacing the demo session with token auth.
- `services/api/client.ts` already contains the access-token header, 401 to refresh-token rotation attempt,
  session-expired hook and 409 to `ConflictError` mapping. None of it is exercised in mock mode.
- Optimistic concurrency: tasks carry a `version`. Updates send it (`If-Match` header in real mode). A stale write is
  rejected and the UI shows a three-way compare (original / your edit / latest) instead of overwriting.

### Authorization

Role checks in the UI (`lib/permissions.ts`, route guard in `AppShell`) and in the mock handlers are **for demonstration only**.
Real authorization and tenant isolation must be enforced by the backend.

## Status

**Completed (working and tested)**
- App shell: collapsible sidebar, workspace switcher, role-aware navigation, top bar, breadcrumbs, global search (Ctrl/Cmd+K),
  notification center (unread count, categories, mark read / all), account menu, dark mode, mobile drawer, skip link, route guard.
- Auth screens: login, register, forgot password, reset password, accept invitation, session expired (all simulated and labelled).
- Five role dashboards.
- Projects: grid and table, search, filters, sort, pagination, create / edit / archive / restore / delete with confirmation,
  detail page (overview, tasks, team, activity).
- Tasks: Kanban (DnD Kit, keyboard accessible), list and table views (sort, pagination), filters, create, detail panel
  (edit, subtasks, assignment, labels, comments with replies and @mentions, activity timeline), concurrency conflict handling.
- Team directory.

**Simulated (no real service behind them)**
- All authentication, data, latency, notifications, activity and the "teammate edit". Data persists in `localStorage`
  (clear site data to reset).
- Pending invitations, organization growth, system health and recent registrations on dashboards are synthetic and badged.

**Not built yet (second pass)**
Organizations and members/invitations screens, milestones, workflows, files and attachments, analytics and reports (CSV export),
audit log screens (filters, detail view), activity timeline page, calendar page and task calendar view, settings and integrations,
comment editing.

**Known limitations**
- Mock modules are bundled even when `NEXT_PUBLIC_USE_MOCK=false` (tree-shaking is not guaranteed).
- Within-column drag reordering is paused while filters are active (cross-column moves still work).
- The route guard and dashboards are client-side only; there is no server-side session.
- Dashboard charts were checked visually on desktop only.

## Testing

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:e2e        # builds, serves on :3100 and runs Playwright
```

If Playwright's browser download is unavailable, point to an installed Chromium:
`PW_CHROMIUM_PATH=/path/to/chrome npm run test:e2e`.

## Backend progress

Task 01 adds a standalone PostgreSQL 16 database foundation under `backend/database`.
It is independent of hosted authentication platforms and is intended for the required Express backend.
See `backend/database/README.md` and `backend/database/docs/erd.md`.

Start the local database with `docker compose up -d postgres`.
The first migration runs automatically when the PostgreSQL volume is initialized.
The database is not connected to the frontend yet; API integration is a later milestone.

## Backend progress — Task 02

The Express + TypeScript API foundation now lives in `backend/api`. It includes PostgreSQL connectivity, environment validation, liveness/readiness endpoints, security middleware, request IDs, structured logs, centralized error handling, request-body validation, graceful shutdown, and API smoke tests. See `backend/api/README.md`.

The frontend remains independently runnable with `npm run dev`. The API can be run separately with `npm run api:dev` after configuring `.env`.


## End-to-end backend slice (Task 03)

The Express API now includes real registration/login, JWT access tokens, rotating refresh cookies, organization membership checks, project/task APIs, task comments, activity/audit events, assignment notifications, team listing and global search. See `TASK-03-END-TO-END-SLICE.md` for setup and limitations.

## Task 04 — organization membership and access control

Apply the next database migration after Task 03:

In **pgAdmin**, select the `worksphere` database, open Query Tool, open
`backend/database/migrations/003_membership_invitations_rbac.sql`, and execute the full file.

With the `psql` command-line client, you can instead run:

```sql
\i backend/database/migrations/003_membership_invitations_rbac.sql
```

Task 04 adds organization invitation governance, membership role changes/removal, invitation acceptance, workspace selection, and role-aware team management. Invitation delivery is manual for now: the API returns a single-use link because no email provider is configured. See `TASK-04-MEMBERSHIPS-RBAC.md` for the local verification checklist.

## Current connected-mode status (Task 03 and Task 04)

The earlier frontend status above describes the original demo-only baseline. It is superseded for the modules delivered in Tasks 03–04:

- Real Express-backed registration, login, refresh/logout, workspace selection, projects, tasks, task comments, team directory, organization invitations, invitation acceptance, member-role changes and member removal are implemented in connected mode.
- These modules use PostgreSQL when `NEXT_PUBLIC_USE_MOCK=false`; the remaining screens listed as second-pass work still use demo data or are not implemented.
- Task 04 invitation URLs are generated for manual sharing. SMTP delivery and ownership transfer are not implemented.
- Local runtime verification is required after applying migration 003; source inspection alone is not proof of a running database/API.

## Tasks 05 and 06 — Python processing and analytics

A reusable streaming Python package and an independently deployable FastAPI analytics service are included in `backend/python`. See `backend/python/README.md`, `TASK-05-06-DELIVERY.md` and `TASK-05-06-VERIFICATION.md`. Apply migration 004 before using the authenticated Express analytics proxy routes.


## Assessment 08 integrations

See [ASSESSMENT-08-INTEGRATIONS.md](./ASSESSMENT-08-INTEGRATIONS.md) for Resend email, Supabase Storage, signed webhooks, migration, environment setup and verification steps.

## Assessment 09 — Docker & Containerization

Dockerfiles, the multi-service Compose stack, environment notes and verification steps are documented in [ASSESSMENT-09-DOCKER.md](./ASSESSMENT-09-DOCKER.md). The Compose stack currently packages the web app, Express API, FastAPI analytics service, PostgreSQL and Redis. See the source-version gap in that document: this archive does not include an actual queue worker entry point, so a worker service must be added when the Assessment 07 worker implementation is brought into this source snapshot.
