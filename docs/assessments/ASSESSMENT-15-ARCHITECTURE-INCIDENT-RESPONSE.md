# Assessment 15 — Architecture and incident response

## Objective

Document WorkSphere architecture and data flow, then demonstrate safe behavior and recovery for database latency, Redis outage, duplicate background jobs, external email failure, stale task updates and attempted cross-tenant access.

## Implementation included

- PostgreSQL pool statement/lock timeout configuration, with safe retryable `503` responses for database timeout and availability conditions.
- Workflow-worker lease fencing through `claim_token`, preserving the existing PostgreSQL queue, `SKIP LOCKED` claims and notification deduplication.
- A schedule-scan failure no longer prevents the worker from processing executions already queued in PostgreSQL.
- Sanitized email-provider failure logs and an injectable email sender for provider/network failure tests. Existing invitation manual-link and password-reset token invalidation behavior is preserved.
- PostgreSQL-backed API integration tests for simultaneous task updates, activity/audit atomicity, lock contention, cross-tenant denial and queue crash/retry deduplication.
- Focused unit tests for database error mapping, email failure handling and stable workflow event keys.

## Assessment evidence map

| Scenario | Automated evidence | Expected outcome |
|---|---|---|
| Database latency / lock contention | `database.integration.test.ts` | `503 DATABASE_LOCK_TIMEOUT`; no sensitive DB details returned |
| Redis outage | `scripts/assessment-15-redis-outage.ps1` | API liveness/readiness remain healthy while unused Redis sidecar is stopped |
| Duplicate jobs | `database.integration.test.ts` | Concurrent workers and stale-lease recovery produce one notification |
| External email failure | `email.test.ts` | Provider/network failure is handled; logs do not contain response body or secret |
| Stale task updates | `database.integration.test.ts` | One concurrent writer commits; the other gets `409`; one activity/audit record |
| Cross-tenant access | `database.integration.test.ts` | Non-member receives `403 ORG_ACCESS_DENIED` |

## Apply migration and run tests

Apply migration 007 before deploying the updated API code. Your existing Assessment 14 database already has migrations 001–006, so **do not rerun those non-idempotent base migrations**. For that database, run only:

```powershell
$env:DATABASE_URL = "postgresql://worksphere:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/worksphere"
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f backend/database/migrations/007_assessment15_worker_fencing.sql
```

For a completely fresh test database, apply all migrations once in filename order:

```powershell
Get-ChildItem backend/database/migrations/*.sql | Sort-Object Name | ForEach-Object {
    psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f $_.FullName
}
```

Then run:

```powershell
npm run api:typecheck
npm run api:test
npm run api:build
```

The database integration suite intentionally refuses remote hosts, production mode and database names other than `worksphere` / `worksphere_test`. For CI, use its dedicated PostgreSQL service database. The integration suite needs a migrated database and a running local PostgreSQL instance.

## Redis outage drill

Run the local-only script after the API service is healthy:

```powershell
./scripts/assessment-15-redis-outage.ps1
```

The script restores Redis in a `finally` block. Do not run it against production Compose services.

## Evidence status

Test source and repeatable drill instructions are committed in this assessment. Actual execution output, screenshots and incident timestamps must be captured from the local/test environment. Do not mark a drill complete until its actual command output and recovery check have been saved under `evidence/assessment-15/`.

See:
- [Architecture](assessment-15/architecture.md)
- [Data flow](assessment-15/data-flow.md)
- [Incident runbooks](assessment-15/incident-runbooks.md)
- [Evidence register](../../evidence/assessment-15/README.md)
