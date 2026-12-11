# WorkSphere architecture — Assessment 15

## Component boundaries

```mermaid
flowchart TB
  Browser[Browser] --> Next[Next.js App Router]
  Next -->|HTTPS / JSON + bearer token| API[Express API]
  API --> CORS[CORS, request ID, logging, validation]
  CORS --> Auth[Authentication + organization membership]
  Auth --> Routes[Domain routes: tasks, projects, teams, files, workflows]
  Routes --> Tx[Transaction boundary / PostgreSQL pool]
  Tx --> PG[(PostgreSQL 16)]
  PG --> Queue[(workflow_executions durable queue)]
  Worker[In-process workflow worker] -->|FOR UPDATE SKIP LOCKED + lease token| Queue
  Worker -->|org-scoped deduplicated inserts| PG
  Routes --> Email[Resend email integration]
  Routes --> Storage[Supabase Storage integration]
  Routes --> Analytics[FastAPI analytics service]
  Redis[(Redis 7 sidecar)] -. "no API dependency" .-> API
```

- **Web:** Next.js is the browser-facing application. It calls the Express API when live API mode is enabled.
- **API:** Express owns authentication, role checks, tenant checks, validation, domain routes and safe error responses.
- **Persistence:** PostgreSQL is the authoritative store for users, organizations, memberships, projects, tasks, audit/activity history, notifications and the durable workflow queue.
- **Workflow execution:** the API process polls PostgreSQL. Claims are serialized with row locks and `SKIP LOCKED`; a per-attempt UUID lease token fences off workers whose claims were superseded.
- **Integrations:** Resend, Supabase Storage and the analytics service are external boundaries. Their failures must not expose credentials or raw provider diagnostics to clients.
- **Redis:** Redis is present in the Compose topology but is not used by the current API or workflow implementation. An outage should therefore not affect core task or queue behavior.

## Transaction and concurrency decisions

1. Task updates require `If-Match` with the client's observed task version.
2. A task row is locked with `SELECT ... FOR UPDATE`; the submitted version is compared after the lock is acquired.
3. The task update, activity event and audit record commit in one PostgreSQL transaction. A failed write rolls all three back.
4. A stale writer receives `409 TASK_VERSION_CONFLICT` with the latest task in the `current` response property; it must reload and reconcile rather than retry the stale payload blindly.
5. Workflow event uniqueness is `(org_id, rule_id, event_key)`. Notification uniqueness is `(org_id, user_id, dedupe_key)`.
6. Each worker claim gets a new `claim_token`. A worker may insert a notification or update queue state only while its token is still current.
7. API database statement and lock timeouts are configured centrally. Timeout and availability failures return safe, retryable `503` responses.

## Data-flow summary

See [data-flow.md](data-flow.md) for task-update, queue and email paths.
