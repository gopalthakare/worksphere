-- WorkSphere Assessment 08: email recovery, object storage metadata and webhook idempotency.
-- Apply after migrations 001-004.
BEGIN;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS password_reset_tokens_one_unused_per_user_idx
  ON password_reset_tokens(user_id) WHERE used_at IS NULL;
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_created_idx
  ON password_reset_tokens(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS password_reset_tokens_expiry_idx
  ON password_reset_tokens(expires_at) WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS stored_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID,
  task_id UUID,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_provider VARCHAR(40) NOT NULL DEFAULT 'supabase',
  storage_path TEXT NOT NULL UNIQUE,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(255) NOT NULL,
  byte_size BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE RESTRICT,
  FOREIGN KEY (task_id, org_id) REFERENCES tasks(id, org_id) ON DELETE RESTRICT,
  CONSTRAINT stored_files_scope_required CHECK (project_id IS NOT NULL OR task_id IS NOT NULL),
  CONSTRAINT stored_files_name_not_blank CHECK (length(btrim(file_name)) BETWEEN 1 AND 255),
  CONSTRAINT stored_files_size_positive CHECK (byte_size > 0)
);
CREATE INDEX IF NOT EXISTS stored_files_org_created_idx ON stored_files(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stored_files_project_idx ON stored_files(project_id, org_id);
CREATE INDEX IF NOT EXISTS stored_files_task_idx ON stored_files(task_id, org_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(80) NOT NULL,
  event_id VARCHAR(200) NOT NULL,
  event_type VARCHAR(160) NOT NULL,
  payload JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, event_id)
);
CREATE INDEX IF NOT EXISTS webhook_events_received_idx ON webhook_events(received_at DESC);

COMMIT;
