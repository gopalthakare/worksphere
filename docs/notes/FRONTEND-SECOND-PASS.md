# WorkSphere frontend — second delivery pass

This pass completes the remaining sidebar destinations while preserving the existing Next.js App Router, visual tokens, dark/light theme, app shell, project/task UI and motion primitives.

## Screens delivered

| Route | Screen | Data / behavior |
|---|---|---|
| `/calendar` | Workspace calendar | Reads task due dates and project start/due dates through paginated Express services. Month navigation and selected-day agenda are client interactions. |
| `/organizations` | Organizations | Lists authenticated organizations and switches workspace through the existing auth/session endpoint. Creation and editing are not available in the current API. |
| `/milestones` | Milestone planner | Local-only milestone drafts can be created, completed and removed. The UI explicitly says these are not synced to the server. |
| `/workflows` | Workflow automation | Local-only automation rule drafts can be created and removed. Rules cannot execute or send notifications until an automation backend/worker exists. |
| `/files` | Files & attachments | Allows selecting, listing, downloading and removing files within the current browser session. No upload or shared storage is claimed. |
| `/analytics` | Analytics dashboard | Connected mode calls the authenticated Express endpoints for summary, workload, cycle time, delivery and project health. Express scopes tasks to the authenticated organization/project before calling FastAPI. Mock mode labels its browser-derived calculations as demo data. |
| `/reports` | Report center | Exports task and project CSV files using authenticated, paginated Express data. The page does not expose the FastAPI service token or call FastAPI directly. |
| `/activity` | Activity timeline | Reads the latest activity events from the existing Express activity endpoint, with search and category filters. |
| `/audit-logs` | Security activity | Reads `securityOnly=true` from the activity endpoint. It is explicitly not represented as the full immutable `audit_logs` table because the backend does not currently expose that endpoint. |
| `/settings` | Settings | Theme toggle uses existing application theme storage; display and notification preferences are browser-local. Profile and integration cards are read-only readiness context. |

## Analytics API contract used by the UI

The frontend uses these existing authenticated Express routes:

- `GET /api/v1/organizations/:orgId/analytics/summary`
- `GET /api/v1/organizations/:orgId/analytics/workload`
- `GET /api/v1/organizations/:orgId/analytics/cycle-time`
- `GET /api/v1/organizations/:orgId/analytics/delivery`
- `GET /api/v1/organizations/:orgId/analytics/projects/:projectId/health`

The Express summary response now includes `completionRate`, `overdue`, `cycleTimeDays`, `medianCycleTimeDays`, `totalTasks` and `completedTasks`. Analytics service credentials remain server-side.

## Frontend verification on Windows

From the repository root:

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

For connected mode, configure the root `.env` and `.env.local` according to `.env.example`, apply database migrations through `004_task_completion_timestamps.sql`, start PostgreSQL, Express, FastAPI and Next.js, then sign in with an organization member. Set `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1` in the frontend environment. Never place `ANALYTICS_SERVICE_TOKEN` in a `NEXT_PUBLIC_` variable.

### Verification status in the delivery environment

- All 108 TypeScript/TSX source files passed a TypeScript transpilation/syntax check.
- All `@/` path-alias imports in the frontend resolved to existing source files.
- New navigation destinations and role-route access assertions were added to `tests/unit/permissions.test.ts`.
- A full `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` could not be completed here because `npm ci` could not reach `registry.npmjs.org` (DNS/network `EAI_AGAIN`). Run the commands above on the Windows development machine after installing dependencies; do not treat syntax validation as a replacement for the full checks.

Run through the routes above and verify that task, project, member, activity and analytics data changes with the selected organization. Local-only milestones/workflows/files should remain visibly identified as drafts/previews.

## Known backend work still needed for full persistence

- Milestone CRUD and milestone/project relationships.
- Workflow rule CRUD plus worker execution, retries and idempotency.
- File metadata and binary upload/download with object-storage authorization.
- Profile/password/session and notification-preference APIs.
- External integration configuration and callback/webhook verification.
- Read-only audit-log API with filtered event detail and before/after state.
- Express-authenticated proxy for the Python streaming-report service if browser users need to start and download large streaming reports.
