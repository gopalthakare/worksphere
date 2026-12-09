# WorkSphere workflow automation

Workflow rules use the existing `workflow_rules` table. Assessment 12 adds a durable PostgreSQL execution queue so event handling can be retried without adding Redis or a separate worker service.

## Supported triggers

- `task.created` — queued in the same transaction as task creation.
- `task.completed` — queued when a task transitions to `done`.
- `task.overdue` — scheduled scan for open tasks whose due date has passed.
- `project.due_soon` — scheduled scan for non-completed projects due within three days.

## Supported actions

- `notify_owner` — create an in-app notification for the project creator.
- `notify_assignee` — create an in-app notification for the current task assignee.
- `flag_project` — create a project-review notification for the project creator.

Notifications use an execution-based deduplication key. Queue jobs retry up to three times; terminal failures remain visible in execution history. Disabling a rule cancels pending/retry jobs. Scheduled events are deduplicated by rule, entity and due date.

## API

All endpoints require a bearer access token and organization membership. Reading and managing rules is limited to owners and project managers.

- `GET /api/v1/organizations/:orgId/workflows`
- `POST /api/v1/organizations/:orgId/workflows`
- `PATCH /api/v1/organizations/:orgId/workflows/:ruleId`
- `DELETE /api/v1/organizations/:orgId/workflows/:ruleId`
- `GET /api/v1/organizations/:orgId/workflows/:ruleId/runs`

## Apply the migration

Apply this migration once to the production PostgreSQL database before deploying the API version that exposes workflow rules:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/database/migrations/006_workflow_execution_queue.sql
```

The API process starts the queue worker automatically. No additional Railway service or Redis instance is required for this implementation.
