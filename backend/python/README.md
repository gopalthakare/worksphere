# WorkSphere Python services — Assessments 05 and 06

This directory contains two deliberately separate deliverables:

- `worksphere_processing`: reusable Python package for streaming task-export processing (Assessment 05).
- `worksphere_analytics`: independently deployable FastAPI service that exposes analytics and report processing (Assessment 06).

The FastAPI service does not connect directly to PostgreSQL. PostgreSQL remains the system of record and Express remains the primary business API. Express authenticates the browser user, checks organization/project membership, scopes database rows to that user's authorized workspace/projects, then calls FastAPI using a private service token. This keeps the analytics service bounded and prevents it from becoming a second owner of business data.

## Requirements

- Python 3.11 or newer (Python 3.13 is supported by the dependency constraints).
- Windows PowerShell, macOS Terminal or Linux shell.
- Existing WorkSphere PostgreSQL database and Express API for the Express-to-FastAPI integration routes.

## Install on Windows PowerShell

From the repository root:

```powershell
cd backend\python
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -e ".[dev]"
```

If PowerShell blocks activation, use this for the current terminal only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## Configure the shared internal service token

The root `.env` is shared by Express and FastAPI during local development. Set `ANALYTICS_SERVICE_TOKEN` to one random secret of at least 32 characters. FastAPI reads that same variable by default; `WORKSPHERE_SERVICE_TOKEN` is optional if you intentionally want a separate override:

```env
ANALYTICS_SERVICE_URL=http://127.0.0.1:8000/api/v1
ANALYTICS_SERVICE_TOKEN=PASTE_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
WORKSPHERE_REPORTS_DIR=./var/reports
WORKSPHERE_MAX_UPLOAD_BYTES=52428800
```

Generate a local secret with Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Do not commit `.env`. In production, use a secret manager/environment configuration and rotate the token as part of operational security.

## Assessment 05 — Run the reusable processing package

Run the sample CSV:

```powershell
worksphere-process-export samples\task-export.csv --format csv --output .\var\sample-reports --as-of 2026-12-05
```

Or use the package module directly:

```powershell
python -m worksphere_processing.cli samples\task-export.jsonl --format jsonl --output .\var\sample-reports
```

The processor reads CSV rows or JSONL records incrementally. It does not call `read()` on the whole export or collect task rows into a list. It keeps aggregate counters keyed by project and assignee, stores only a capped number of validation errors, writes overdue rows directly to CSV, and uses a fixed-size cycle-time histogram for a bounded-memory median approximation (nearest quarter-day). Memory therefore scales with the number of distinct projects/assignees rather than the number of task rows.

Output folder contents:

- `summary.json`: aggregate metrics and validation counts.
- `assignee-metrics.csv`: task totals/completion/overdue metrics per assignee.
- `project-metrics.csv`: task totals/completion/overdue metrics per project.
- `overdue-tasks.csv`: overdue open task rows, written incrementally.

Invalid records are counted and skipped by default; up to 25 validation details are included. Use `--strict` to fail fast on an invalid task record. Malformed JSONL syntax is rejected because a line cannot be interpreted as a record.

## Assessment 06 — Run FastAPI

With the virtual environment activated and root `.env` configured, from `backend\python`:

```powershell
uvicorn worksphere_analytics.main:app --reload --host 127.0.0.1 --port 8000
```

Open interactive docs at `http://127.0.0.1:8000/docs`, ReDoc at `http://127.0.0.1:8000/redoc`, and the OpenAPI JSON at `http://127.0.0.1:8000/openapi.json`. The `X-Service-Token` header is represented as an OpenAPI API-key security scheme. Request examples and validation/error responses are included in the schema. Request/curl examples are in `docs/analytics-api-examples.md`.

Operational endpoints:

- `GET /api/v1/health` — liveness check; no auth required.
- `GET /api/v1/ready` — checks local report storage and service-token configuration.

Analytics endpoints require the `X-Service-Token` header:

- `POST /api/v1/analytics/project-health`
- `POST /api/v1/analytics/workload`
- `POST /api/v1/analytics/cycle-time`
- `POST /api/v1/analytics/delivery`

Report endpoint requires `multipart/form-data` with field `file`, plus `input_format=csv` or `input_format=jsonl`:

- `POST /api/v1/reports?input_format=csv`
- `GET /api/v1/reports/{report_id}/summary`
- `GET /api/v1/reports/{report_id}/assignees.csv`
- `GET /api/v1/reports/{report_id}/projects.csv`
- `GET /api/v1/reports/{report_id}/overdue.csv`

The API upload limit defaults to 50 MiB. The report service stores generated artifacts on local disk under `var/reports`; use persistent storage and a retention policy in production.

## Express integration

Express exposes authenticated, organization-scoped proxy routes. The Express server must be running with `ANALYTICS_SERVICE_URL` and `ANALYTICS_SERVICE_TOKEN` configured, and FastAPI must read the same `ANALYTICS_SERVICE_TOKEN` value (or an explicitly matching `WORKSPHERE_SERVICE_TOKEN` override).

- `GET /api/v1/organizations/{orgId}/analytics/summary`
- `GET /api/v1/organizations/{orgId}/analytics/workload`
- `GET /api/v1/organizations/{orgId}/analytics/cycle-time`
- `GET /api/v1/organizations/{orgId}/analytics/delivery`
- `GET /api/v1/organizations/{orgId}/analytics/projects/{projectId}/health`

Express enforces JWT authentication, membership, and project visibility before it reads task data. It caps the synchronous analytics dataset at 10,000 tasks. Larger exports should use the streaming report API or, in a later milestone, a queued background job rather than sending an unbounded request body to FastAPI.

The existing frontend analytics service now calls the Express summary route. The complete Analytics/Reports UI is still a later frontend milestone; these APIs are the verified service foundation, not a claim that every report screen has been completed.

## Tests and benchmark

From `backend\python` with the environment activated:

```powershell
pytest -q
python scripts\benchmark_streaming.py --rows 100000
```

The test suite covers successful metric calculation, due/overdue rules, invalid rows, strict mode, empty exports, service authentication, request validation, health/readiness, report upload/download, and upload-size enforcement.

## Metric definitions

- `completion_rate`: completed task snapshots divided by all valid task snapshots.
- `overdue_tasks`: non-completed task snapshots whose due date is before the supplied `as_of_date` (or local service date when omitted).
- `on_time_completion_rate`: completed tasks with a due date and a completion timestamp on/before that date, divided by completed tasks with a due date. Completed legacy records without `completed_at` are not counted as on-time.
- `cycle_time_days`: elapsed days between `created_at` and `completed_at` for completed tasks with both timestamps.
- `workload`: counts and completion/overdue rates grouped by assignee. Missing assignees use the `unassigned` group.
- project health: deterministic rules-based signal, marked `at_risk` when at least one task is overdue or there are at least three high/urgent open tasks; otherwise `healthy`. This is a transparent heuristic, not a predictive ML model.

## Known limitations

- The synchronous Express analytics proxy is intentionally capped at 10,000 tasks. Large CSV/JSONL exports are handled by the streaming report path.
- The FastAPI report directory is local filesystem storage, not object storage. A production deployment needs persistent storage, retention cleanup and report ownership metadata.
- The fixed-size streaming median histogram is approximate to the nearest quarter-day; the average cycle time uses the exact accumulated duration.
- Existing tasks completed before migration 004 receive `updated_at` as a historical approximation for `completed_at`, because the earlier schema did not store the true completion time. New status transitions maintain `completed_at`.
- FastAPI service-token auth is service-to-service authentication, not end-user authentication. Browser requests must go through Express.
