-- WorkSphere API integration migration. Apply after 001_init.sql.
BEGIN;

ALTER TYPE task_status ADD VALUE IF NOT EXISTS 'backlog';

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS priority task_priority NOT NULL DEFAULT 'medium';
UPDATE projects SET owner_id = created_by WHERE owner_id IS NULL;
ALTER TABLE projects ALTER COLUMN owner_id SET NOT NULL;

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS task_key VARCHAR(32),
  ADD COLUMN IF NOT EXISTS labels TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE tasks
SET task_key = 'WS-' || upper(substr(replace(id::text, '-', ''), 1, 8))
WHERE task_key IS NULL;
ALTER TABLE tasks ALTER COLUMN task_key SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS tasks_org_task_key_unique_idx ON tasks(org_id, task_key);

CREATE TABLE IF NOT EXISTS auth_refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  session_days SMALLINT NOT NULL DEFAULT 30 CHECK (session_days BETWEEN 1 AND 90),
  revoked_at TIMESTAMPTZ,
  replaced_by UUID REFERENCES auth_refresh_tokens(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT auth_refresh_token_expiry CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS auth_refresh_tokens_user_org_idx ON auth_refresh_tokens(user_id, org_id);
CREATE INDEX IF NOT EXISTS auth_refresh_tokens_active_idx ON auth_refresh_tokens(token_hash, expires_at) WHERE revoked_at IS NULL;

COMMIT;
