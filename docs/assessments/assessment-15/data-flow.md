# WorkSphere data flow — Assessment 15

## Task update and concurrency control

```mermaid
sequenceDiagram
  participant A as User A / Browser
  participant B as User B / Browser
  participant API as Express API
  participant DB as PostgreSQL
  A->>API: PATCH task (If-Match: 4)
  B->>API: PATCH task (If-Match: 4)
  API->>DB: BEGIN; SELECT task FOR UPDATE
  DB-->>API: Current row, version 4
  API->>DB: UPDATE task; version = 5
  API->>DB: INSERT activity + audit rows
  API->>DB: COMMIT
  API-->>A: 200, version 5
  API->>DB: Second SELECT waits, then returns version 5
  API-->>B: 409 TASK_VERSION_CONFLICT + current task
```

The order of the two users is nondeterministic. Exactly one update using version 4 can commit. The losing client must fetch the current task and reconcile changes. Activity/audit rows are written in the same transaction as the successful task change.

## Workflow event and retry flow

```mermaid
sequenceDiagram
  participant Route as Task API route
  participant DB as PostgreSQL
  participant W1 as Worker 1
  participant W2 as Worker 2
  Route->>DB: Insert event with stable entity/revision key
  DB-->>Route: Unique constraint ignores duplicate enqueue
  par Worker 1
    W1->>DB: SELECT queued row FOR UPDATE SKIP LOCKED
  and Worker 2
    W2->>DB: SELECT queued row FOR UPDATE SKIP LOCKED
  end
  DB-->>W1: One row + new claim token
  DB-->>W2: No eligible row
  W1->>DB: Insert notification only while claim token is current
  DB-->>W1: Unique notification key prevents duplicate
  W1->>DB: Mark succeeded WHERE claim token still matches
```

If a worker stops after inserting the notification but before marking the execution succeeded, the lease can be reclaimed after five minutes. The new worker has a different claim token; the notification's stable dedupe key prevents a second notification.

## External email delivery

```mermaid
flowchart TD
  Request[Invitation or password reset request] --> Send[Resend request with 10s timeout]
  Send -->|2xx| Sent[Delivery reported sent]
  Send -->|Provider error / timeout / network failure| Fail[Return failed result]
  Fail --> Invite{Invitation?}
  Invite -->|Yes| Link[Return manual acceptance URL to authorized inviter]
  Invite -->|No, password reset| Invalidate[Invalidate the undelivered reset token]
  Invalidate --> Generic[Keep generic 202 response; do not disclose account existence]
```

The application does not automatically retry ambiguous email sends. This avoids silently duplicating a message when a provider may have accepted a request but the response was lost. An administrator can use the invitation's manual acceptance URL; a password-reset requester must submit a fresh request after provider recovery.

## Tenant boundary

Every organization-scoped request is authenticated, then checks the `(org_id, user_id)` membership pair before route logic executes. Resource reads and writes use both the resource ID and the organization ID. A user without membership receives `403 ORG_ACCESS_DENIED` before resource data is returned.
