# WorkSphere Tasks 05 and 06 delivery

This milestone adds the advanced Python processing package and the independently deployable FastAPI analytics service while preserving the existing Next.js, Express and PostgreSQL work.

## Delivered

### Assessment 05 — Advanced Python processing
- Reusable `worksphere_processing` Python package.
- CSV and JSONL row-by-row streaming input.
- Pydantic row validation and safe validation error summaries.
- Tolerant mode (skip and count invalid rows) and strict mode (fail fast).
- Completion, status, priority, overdue, unassigned, assignee workload, project workload, on-time completion and cycle-time metrics.
- JSON summary, assignee CSV, project CSV and overdue-task CSV outputs.
- CLI, synthetic sample files, expected sample summary, pytest suite and performance benchmark.
- Bounded median approximation (quarter-day bins) while retaining an exact accumulated average.

### Assessment 06 — FastAPI analytics service
- Separate `worksphere_analytics` ASGI application.
- Service-token authentication with constant-time comparison and minimum secret length.
- Project health, workload, cycle-time, delivery and summary endpoints.
- Health/readiness endpoints.
- Validated request models, tenant/project consistency checks and a 10,000-row API payload cap.
- Multipart streaming report upload with a 50 MiB default limit and protected artifact downloads.
- OpenAPI/Swagger and HTTPX tests.

### Express and frontend integration
- Express organization-scoped analytics proxy routes authenticate the user and check organization/project access before querying task data.
- Express sends only the caller's authorized tasks to FastAPI using a server-only shared token.
- Frontend analytics summary service now uses the Express API rather than attempting to call FastAPI directly from the browser.
- New migration 004 adds `tasks.completed_at` for real cycle-time calculations. Existing completed rows are backfilled with `updated_at` as an approximation because the earlier schema did not retain a true completion timestamp.

## Not claimed as complete
- The Analytics/Reports page UI is not yet fully implemented; this milestone delivers the processing package and authenticated analytics APIs.
- Redis/BullMQ and queued large-export processing are Assessment 07 work. The report upload service processes a file in a worker thread synchronously and has a 50 MiB upload cap.
- Local report artifacts require a production retention policy and persistent object storage before deployment.
- Express and Next.js full TypeScript/build verification still needs to run in the user's Windows environment. The npm install attempt in the build environment timed out due registry access.
- Migration 004 needs to be applied locally before using the analytics proxy endpoints.

## Windows setup

1. Apply `backend/database/migrations/004_task_completion_timestamps.sql` in pgAdmin after migration 003.
2. Set `ANALYTICS_SERVICE_TOKEN` to one random value of at least 32 characters in the root `.env`. FastAPI reads the same variable automatically.
3. Follow `backend/python/README.md` to create a Python virtual environment and install the package.
4. Run `pytest -q` in `backend/python`.
5. Start FastAPI with `uvicorn worksphere_analytics.main:app --reload --host 127.0.0.1 --port 8000` from `backend/python`.
6. Start the Express API (`npm run api:dev`) and Next.js (`npm run dev`) in separate terminals.
7. Test `/api/v1/organizations/{orgId}/analytics/summary` using a signed-in user, then check the direct FastAPI docs at `http://127.0.0.1:8000/docs`.

See `TASK-05-06-VERIFICATION.md` for the test and benchmark evidence captured during development.
