# WorkSphere

A multi-tenant project management and workflow automation platform built with **Next.js 15 App Router**, TypeScript, Tailwind CSS, Express 5, PostgreSQL and a separately deployable FastAPI analytics service.

WorkSphere supports organization workspaces, role-aware access, projects, tasks, team collaboration, analytics and event-driven workflow rules. Connected deployments use the authenticated API and PostgreSQL as the system of record.

## Quick start

```bash
npm install
cp .env.example .env.local
npm run dev                    # http://localhost:3000
```

Set `NEXT_PUBLIC_USE_MOCK=true` only when you intentionally want the local fixture-backed environment. Connected environments should use `NEXT_PUBLIC_USE_MOCK=false` and a configured `NEXT_PUBLIC_API_URL`.

Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test` (Jest + React Testing Library), `test:e2e` (Playwright), `api:dev`, `api:build`, `api:typecheck` and `api:test`.

For local UI testing, Playwright uses isolated seeded fixtures. Do not use fixture credentials or seeded data in production.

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
  mock/                Local fixtures and in-memory handlers for unit/browser tests
  lib/                 permissions, validations (zod), constants, utils
  store/session.tsx    Session bootstrap, workspace context and role state
  config/              Role-aware navigation definition
  types/               Domain types, filter types, error classes
tests/                 unit/ (Jest + RTL), e2e/ (Playwright)
```

### Mock vs. real backends

- Services branch on `NEXT_PUBLIC_USE_MOCK`. Connected deployments use the Express API by default; set
  `NEXT_PUBLIC_USE_MOCK=true` only for local fixture-based testing. Jest and Playwright explicitly use mock mode.
- Mock fixtures remain in `src/mock` for isolated tests. They are not the default runtime data source.
- `services/api/client.ts` contains the access-token header, refresh-token rotation, session-expired hook and
  409 to `ConflictError` mapping.
- Optimistic concurrency: tasks carry a `version`. Updates send it (`If-Match` header in real mode). A stale write is
  rejected and the UI shows a three-way compare (original / your edit / latest) instead of overwriting.

### Authorization

Role checks in the UI (`lib/permissions.ts`, route guard in `AppShell`) are navigation hints. The Express API
independently enforces organization membership, resource access and role permissions.

## Status

**Implemented**
- Responsive application shell, role-aware navigation, workspace switching, global search, notifications and account controls.
- Connected registration/login, refresh-token rotation, logout, workspace membership checks and role-based authorization.
- Organization invitations, invitation acceptance, member-role changes and member removal. Invitation email delivery requires a configured provider.
- Project and task APIs, task comments, activity/audit events, optimistic concurrency and conflict handling.
- FastAPI workload, cycle-time, delivery and project-health analytics through the authenticated Express proxy.
- Workflow rules with persistent storage, event triggers, an execution queue, in-app notification actions, retries and execution history. Apply migration 006 before deploying the workflow API.
- Dockerfiles, Compose configuration and GitHub Actions CI workflows.

**Known limitations**
- Invitation email and password-reset email delivery require valid email-provider configuration.
- Object storage and outgoing webhook integrations require their respective provider credentials.
- Platform-wide administrator reporting is not exposed by the current Express API.
- Within-column drag reordering is paused while task filters are active (cross-column moves still work).
- The route guard is client-side for navigation; all protected data operations are independently checked by the API.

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
The Express API is integrated with the frontend in connected mode. The Python analytics service is called through the authenticated Express proxy.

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

The current connected-mode implementation includes the modules delivered in Tasks 03–04:

- Real Express-backed registration, login, refresh/logout, workspace selection, projects, tasks, task comments, team directory, organization invitations, invitation acceptance, member-role changes and member removal are implemented in connected mode.
- These modules use PostgreSQL when `NEXT_PUBLIC_USE_MOCK=false` (the connected deployment default).
- Task 04 invitation URLs are generated for manual sharing. SMTP delivery and ownership transfer are not implemented.
- Workflow automation uses the existing `workflow_rules` table and the PostgreSQL execution queue added by migration 006. See `WORKFLOW-AUTOMATION.md`.
- Apply all required migrations to each environment before deploying the matching API version.

## Tasks 05 and 06 — Python processing and analytics

A reusable streaming Python package and an independently deployable FastAPI analytics service are included in `backend/python`. See `backend/python/README.md`, `TASK-05-06-DELIVERY.md` and `TASK-05-06-VERIFICATION.md`. Apply migration 004 before using the authenticated Express analytics proxy routes.


## Assessment 08 integrations

See [ASSESSMENT-08-INTEGRATIONS.md](./ASSESSMENT-08-INTEGRATIONS.md) for Resend email, Supabase Storage, signed webhooks, migration, environment setup and verification steps.

## Assessment 09 — Docker & Containerization

Dockerfiles, the multi-service Compose stack, environment notes and verification steps are documented in [ASSESSMENT-09-DOCKER.md](./ASSESSMENT-09-DOCKER.md). The Compose stack packages the web app, Express API, FastAPI analytics service, PostgreSQL and Redis. Workflow execution currently uses a lightweight PostgreSQL-backed worker loop inside the Express API process; it does not require a separate Redis worker service.
