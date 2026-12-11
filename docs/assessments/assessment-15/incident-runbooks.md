# Incident response runbooks — Assessment 15

All drills must run against a local or dedicated test database. Do not stop production services, hold production locks, or send test email to real recipients during assessment exercises.

## 1. PostgreSQL latency / lock contention

**Detection:** task/project requests slow down or return `DATABASE_QUERY_TIMEOUT` / `DATABASE_LOCK_TIMEOUT`; `/api/v1/ready` may become unhealthy if PostgreSQL cannot answer.

**Expected behavior:** the pool applies the configured connection timeout, PostgreSQL applies `statement_timeout` and `lock_timeout`, and the API returns a generic retryable `503` with `Retry-After: 1`. No SQL, connection string, host, or stack trace is sent to the client. The client must not blindly retry a stale mutation; it should reload current state first.

**Drill:** `npm run api:test` runs the database integration test that holds an exclusive lock on the test `tasks` table and submits a task update. The expected result is `503 DATABASE_LOCK_TIMEOUT`, followed by a successful rollback of the test lock.

**Response:** capture request ID and timestamp; inspect PostgreSQL active queries, lock waits and pool saturation; identify the blocking transaction; cancel only the confirmed offending test/non-production query or resolve its owner; verify readiness and a normal task read/update after the lock clears.

**Recovery evidence:** API response status/code/request ID, relevant redacted `pg_stat_activity`/lock-wait snapshot, and a successful post-recovery request.

## 2. Redis outage

**Detection:** Redis container health check fails or Redis connection errors appear in infrastructure monitoring.

**Impact assessment:** the current WorkSphere API does not connect to Redis and the durable workflow queue is stored in PostgreSQL. Redis is not a runtime dependency of the web or API services in the current Compose file. Do not add Redis as a prerequisite just to make this drill pass.

**Drill (local Compose only):** run `./scripts/assessment-15-redis-outage.ps1`. It stops the Redis sidecar, checks API liveness and readiness, then starts Redis again even if a check fails.

**Expected behavior:** API health and readiness stay available, task/queue processing continues through PostgreSQL, and the API container does not restart due to Redis being unavailable.

**Recovery:** start Redis, confirm its health check is healthy, and verify that no Redis-dependent application workload was silently assumed. If Redis is added to application code in a future assessment, document and test its fallback separately.

## 3. Duplicate background jobs / worker crash

**Detection:** repeated workflow events, duplicate notifications, executions left in `running`, or attempts approaching `max_attempts`.

**Prevention and expected behavior:** enqueue uses a stable trigger/entity/revision key and the unique `(org_id, rule_id, event_key)` constraint. Workers claim one execution with `FOR UPDATE SKIP LOCKED`. Each claim receives a new UUID `claim_token`; only the current token may write a notification or finish the job. Notifications use a unique dedupe key scoped by organization and recipient.

**Drill:** the database integration test starts two queue batches concurrently, then simulates a worker crash after notification insertion by aging a still-running execution beyond the five-minute lease. A subsequent worker reclaims it.

**Expected behavior:** one notification exists, the recovered execution reaches `succeeded`, its attempt count increases, and its claim token is cleared. A worker with an old token cannot perform a new side effect after takeover.

**Response:** inspect queue status, attempts, `last_error`, `started_at`, `completed_at` and claim token. Do not manually reset all `running` rows. Requeue only a confirmed recoverable execution; terminal failures require investigation before replay.

## 4. External email provider failure

**Detection:** the Resend request times out, fails at the network layer, or returns a non-2xx status. API logs record a sanitized event and provider status, not the response body or credential.

**Expected behavior:** invitation requests return `delivery: failed` plus a manual acceptance URL to the authorized inviter. Password-reset requests retain a generic response and invalidate a token that could not be delivered. Provider failure does not expose whether an account exists.

**Drill:** `email.test.ts` injects provider `503` and network failures, and asserts a safe `failed` result without logging provider response text or secrets.

**Recovery:** verify the configured provider key/sender using the provider's dashboard; do not paste credentials into tickets or logs. After service is restored, the inviter can share the still-pending invitation URL through an approved channel. A password-reset user requests a new reset link; never reuse or manually disclose an invalidated token.

**Retry policy:** email delivery is not automatically retried because a lost provider response is ambiguous: the provider may already have accepted the message. A future durable email outbox must use a provider-supported idempotency key before automatic retries are enabled.

## 5. Stale task updates

**Detection:** the API returns `428 VERSION_REQUIRED` when `If-Match` is missing or `409 TASK_VERSION_CONFLICT` when a task's version has advanced.

**Expected behavior:** row locking serializes writers. The first writer with a current version commits. A second writer with the same old version gets the latest task in the `current` property. The losing request must not overwrite the winning value. Task, activity and audit updates are atomic.

**Drill:** database integration test sends two concurrent PATCH requests with the same version and asserts one `200`, one `409`, version incremented once, and exactly one activity and audit row.

**Recovery:** the user reloads the latest task, compares fields and reapplies only intended changes against the new version. Never retry the old PATCH body with a new version without reconciling user intent.

## 6. Attempted cross-tenant access

**Detection:** a validly authenticated user requests an organization ID for which they have no membership.

**Expected behavior:** `requireOrgMembership` denies the request with `403 ORG_ACCESS_DENIED` before the route returns organization resources. Resource queries also include the organization ID to prevent cross-tenant identifier substitution.

**Drill:** database integration test creates two organizations, authenticates a member of organization A, and requests organization B's project list. The expected response is `403 ORG_ACCESS_DENIED`.

**Response:** preserve request ID, timestamp, actor and target organization in an access-security record; do not log bearer tokens. If any cross-tenant data was returned, treat it as a security incident: restrict access, preserve logs, establish affected resource scope and notify the security owner.

## Required incident record

For each execution, record: date/time and timezone; environment; scenario; trigger/symptom; expected result; actual result; request ID or job ID; evidence file names; recovery action; post-recovery check; operator; and any deviation. Redact tokens, email addresses where unnecessary, connection strings, provider credentials and personal data.
