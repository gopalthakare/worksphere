# FastAPI analytics API examples

All analytics/report endpoints below require `X-Service-Token`. The token is internal to backend services; do not place it in browser JavaScript or expose it in the frontend `.env` variables.

## Health and readiness

```bash
curl http://127.0.0.1:8000/api/v1/health
curl http://127.0.0.1:8000/api/v1/ready
```

## Analytics JSON request

Use the same normalized task snapshot fields produced by the Express API. The organization ID on every task must match `org_id` in the request. When `project_id` is supplied, all tasks must belong to that project.

```json
{
  "org_id": "replace-with-organization-uuid",
  "project_id": "replace-with-project-uuid",
  "as_of_date": "2026-12-05",
  "tasks": [
    {
      "task_id": "task-001",
      "org_id": "replace-with-organization-uuid",
      "project_id": "replace-with-project-uuid",
      "title": "Complete authentication tests",
      "status": "done",
      "priority": "high",
      "assignee_id": "replace-with-user-uuid",
      "due_date": "2026-12-04",
      "created_at": "2026-12-01T09:00:00Z",
      "completed_at": "2026-12-03T09:00:00Z"
    }
  ]
}
```

Example call:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/analytics/summary \
  -H "Content-Type: application/json" \
  -H "X-Service-Token: YOUR_INTERNAL_SERVICE_TOKEN" \
  --data-binary @analytics-request.json
```

The same request shape is accepted by `/project-health`, `/workload`, `/cycle-time` and `/delivery`.

## Streaming file report

The report endpoint accepts CSV or JSONL as a multipart file upload. It reads the spooled file incrementally and returns a report ID and artifact URLs.

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/reports?input_format=csv&as_of_date=2026-12-05" \
  -H "X-Service-Token: YOUR_INTERNAL_SERVICE_TOKEN" \
  -F "file=@samples/task-export.csv"
```

The response includes `download_urls.summary`, `download_urls.assignees_csv`, `download_urls.projects_csv` and `download_urls.overdue_csv`. Use the same service-token header when downloading each artifact.

## Express browser-facing routes

The browser never sends the internal service token. After user authentication, Express checks organization membership/project visibility, queries only authorized tasks, and forwards the data server-to-server:

```text
GET /api/v1/organizations/{orgId}/analytics/summary
GET /api/v1/organizations/{orgId}/analytics/workload
GET /api/v1/organizations/{orgId}/analytics/cycle-time
GET /api/v1/organizations/{orgId}/analytics/delivery
GET /api/v1/organizations/{orgId}/analytics/projects/{projectId}/health
```
