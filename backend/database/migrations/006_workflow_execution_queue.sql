BEGIN;

-- Durable execution history and retry queue for the existing workflow_rules table.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workflow_rules_id_org_unique'
  ) THEN
    ALTER TABLE workflow_rules ADD CONSTRAINT workflow_rules_id_org_unique UNIQUE (id, org_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS workflow_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL,
  trigger_event VARCHAR(100) NOT NULL,
  event_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  CONSTRAINT workflow_execution_rule_org_fk FOREIGN KEY (rule_id, org_id) REFERENCES workflow_rules(id, org_id) ON DELETE CASCADE,
  CONSTRAINT workflow_execution_status_valid CHECK (status IN ('queued', 'running', 'retry', 'succeeded', 'failed', 'cancelled')),
  CONSTRAINT workflow_execution_attempts_valid CHECK (attempts >= 0 AND max_attempts BETWEEN 1 AND 10),
  UNIQUE (org_id, rule_id, event_key)
);

CREATE INDEX IF NOT EXISTS workflow_executions_queue_idx
  ON workflow_executions(status, run_after, created_at)
  WHERE status IN ('queued', 'retry', 'running');
CREATE INDEX IF NOT EXISTS workflow_executions_rule_idx
  ON workflow_executions(org_id, rule_id, created_at DESC);

COMMIT;
