-- Task completion timestamps required for trustworthy cycle-time analytics.
-- Apply after migrations 001, 002 and 003.
BEGIN;

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- Existing completed tasks did not have an explicit completion timestamp.
-- updated_at is the best available historical approximation; document this caveat.
UPDATE tasks
   SET completed_at = updated_at
 WHERE status = 'done' AND completed_at IS NULL;

CREATE INDEX IF NOT EXISTS tasks_org_completed_at_idx
  ON tasks (org_id, completed_at DESC)
  WHERE completed_at IS NOT NULL;

COMMIT;
