BEGIN;

-- A worker lease token fences out stale workers after another process reclaims
-- an execution whose lease expired. It is cleared when an attempt finishes.
ALTER TABLE workflow_executions
  ADD COLUMN IF NOT EXISTS claim_token UUID;

CREATE INDEX IF NOT EXISTS workflow_executions_stale_lease_idx
  ON workflow_executions(started_at)
  WHERE status = 'running';

COMMIT;
