-- WorkSphere Task 04: membership administration, invitations and role governance.
-- Apply after 001_init.sql and 002_api_auth_and_ui_fields.sql.
BEGIN;

ALTER TABLE memberships
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE invitations
  ADD COLUMN IF NOT EXISTS accepted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Expire stale invitations before enforcing one active invitation per workspace/email.
UPDATE invitations
   SET status = 'expired'
 WHERE status = 'pending' AND expires_at <= NOW();

-- Keep the newest still-pending invitation if earlier data contains duplicates.
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY org_id, lower(email) ORDER BY created_at DESC, id DESC) AS rn
    FROM invitations
   WHERE status = 'pending' AND expires_at > NOW()
)
UPDATE invitations i
   SET status = 'revoked', revoked_at = NOW()
  FROM ranked r
 WHERE i.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS invitations_one_pending_per_email_idx
  ON invitations (org_id, lower(email))
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS memberships_org_updated_idx
  ON memberships (org_id, updated_at DESC);

DROP TRIGGER IF EXISTS memberships_set_updated_at ON memberships;
CREATE TRIGGER memberships_set_updated_at
  BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
