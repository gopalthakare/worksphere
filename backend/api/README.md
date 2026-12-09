# WorkSphere Express API

## Runtime

- Node.js 20+
- Express 5
- TypeScript
- PostgreSQL through `pg` connection pooling
- Zod request validation

## Configure

Copy the project-root `.env.example` to `.env`, keep your working `DATABASE_URL`, and set a unique `JWT_ACCESS_SECRET` of at least 32 random characters. Ensure `CORS_ORIGINS` includes the URL used by the Next.js frontend. Set `NEXT_PUBLIC_USE_MOCK=false` to route the supported frontend modules to this API.

Apply `backend/database/migrations/002_api_auth_and_ui_fields.sql` after the original database migration before using registration or project/task endpoints.

## Run

```powershell
npm run api:dev
```

The API listens on `http://127.0.0.1:4000` by default.

## Main endpoints

| Method | Endpoint | Authentication |
|---|---|---|
| GET | `/api/v1/health` | Public |
| GET | `/api/v1/ready` | Public; checks PostgreSQL |
| POST | `/api/v1/auth/register` | Public |
| POST | `/api/v1/auth/login` | Public |
| POST | `/api/v1/auth/refresh` | HttpOnly refresh cookie |
| POST | `/api/v1/auth/logout` | HttpOnly refresh cookie |
| GET | `/api/v1/auth/me` | Bearer access token |
| GET | `/api/v1/organizations` | Bearer access token |
| GET | `/api/v1/organizations/:orgId/members` | Member of organization |
| GET/POST | `/api/v1/organizations/:orgId/projects` | Member; writes require owner/manager |
| GET/PATCH/DELETE | `/api/v1/organizations/:orgId/projects/:projectId` | Member; writes require owner/manager |
| POST | `/api/v1/organizations/:orgId/projects/:projectId/archive` | Owner/manager |
| GET/POST | `/api/v1/organizations/:orgId/tasks` | Member; writes disallow auditor |
| GET/PATCH/DELETE | `/api/v1/organizations/:orgId/tasks/:taskId` | Member; writes are role/assignment checked |
| POST | `/api/v1/organizations/:orgId/tasks/:taskId/move` | Member; task assignment rule applies |
| POST | `/api/v1/organizations/:orgId/tasks/:taskId/comments` | Non-auditor member |
| GET | `/api/v1/organizations/:orgId/activity` | Member |
| GET | `/api/v1/organizations/:orgId/notifications` | Member; only own notifications returned |
| POST | `/api/v1/organizations/:orgId/notifications/:notificationId/read` | Member; only own notification |
| POST | `/api/v1/organizations/:orgId/notifications/read-all` | Member; only own notifications |
| GET | `/api/v1/organizations/:orgId/search` | Member |
| GET/POST | `/api/v1/organizations/:orgId/workflows` | Owner/project manager |
| PATCH/DELETE | `/api/v1/organizations/:orgId/workflows/:ruleId` | Owner/project manager |
| GET | `/api/v1/organizations/:orgId/workflows/:ruleId/runs` | Owner/project manager |

## Authentication design

- Passwords use Node.js `scrypt` with a per-password random salt.
- Access tokens are short-lived HS256 JWTs signed with `JWT_ACCESS_SECRET`.
- Refresh tokens are opaque random values; only SHA-256 hashes are stored in `auth_refresh_tokens`.
- Refresh tokens are rotated and set in an HttpOnly cookie scoped to `/api/v1/auth`.
- Organization access is rechecked against `memberships` for every organization-scoped request. The organization ID in a URL is never trusted without this check.

## Error format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "requestId": "..."
  }
}
```

A task version conflict returns HTTP 409 and includes the latest task at the top-level `current` property.

## Limitations in this milestone

Password recovery and invitation email delivery require the configured email provider. Workflow rules use the existing `workflow_rules` table plus migration 006 for durable execution history, retries and the in-process queue worker. The worker supports task-created, task-completed, overdue-task and upcoming-project events with in-app notification actions. Redis/BullMQ, WebSockets and platform-admin APIs are not part of this workflow implementation.

## Assessment 08 integrations

See the repository-level `ASSESSMENT-08-INTEGRATIONS.md` for Resend invitation/password-reset email, Supabase Storage file uploads, signed inbound webhook verification, idempotency behavior, migration 005, environment variables and verification steps.
