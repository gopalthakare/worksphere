-- WorkSphere PostgreSQL foundation
-- PostgreSQL 16+
-- Migration: 001_init.sql
-- This migration is intentionally independent of hosted builder-specific services.
-- Authentication is owned by the future Express API; user IDs are local UUIDs.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE platform_role AS ENUM ('platform_admin');
CREATE TYPE organization_role AS ENUM ('owner', 'project_manager', 'team_member', 'auditor');
CREATE TYPE organization_status AS ENUM ('active', 'suspended', 'archived');
CREATE TYPE project_status AS ENUM ('planning', 'active', 'on_hold', 'completed', 'archived');
CREATE TYPE milestone_status AS ENUM ('upcoming', 'active', 'completed');
CREATE TYPE task_status AS ENUM ('todo', 'in_progress', 'in_review', 'done');
CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE invitation_status AS ENUM ('pending', 'accepted', 'expired', 'revoked');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(320) NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_not_blank CHECK (length(btrim(email)) >= 3)
);
CREATE UNIQUE INDEX users_email_lower_unique_idx ON users (lower(email));

CREATE TABLE profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(120) NOT NULL DEFAULT '',
  avatar_url TEXT,
  timezone VARCHAR(80) NOT NULL DEFAULT 'UTC',
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role platform_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  status organization_status NOT NULL DEFAULT 'active',
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT organizations_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  CONSTRAINT organizations_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  UNIQUE (slug),
  UNIQUE (id, created_by)
);
CREATE INDEX organizations_created_by_idx ON organizations(created_by);
CREATE INDEX organizations_status_idx ON organizations(status);

CREATE TABLE memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role organization_role NOT NULL DEFAULT 'team_member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  invited_by UUID REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (org_id, user_id),
  UNIQUE (id, org_id)
);
CREATE INDEX memberships_user_org_idx ON memberships(user_id, org_id);
CREATE INDEX memberships_org_role_idx ON memberships(org_id, role);

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  project_key VARCHAR(16) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status project_status NOT NULL DEFAULT 'active',
  start_date DATE,
  due_date DATE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT projects_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  CONSTRAINT projects_key_not_blank CHECK (length(btrim(project_key)) BETWEEN 1 AND 16),
  CONSTRAINT projects_date_order CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date),
  UNIQUE (org_id, project_key),
  UNIQUE (id, org_id)
);
CREATE INDEX projects_org_status_idx ON projects(org_id, status);
CREATE INDEX projects_created_by_idx ON projects(created_by);

CREATE TABLE project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  project_id UUID NOT NULL,
  user_id UUID NOT NULL,
  project_role VARCHAR(40) NOT NULL DEFAULT 'member',
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, user_id) REFERENCES memberships(org_id, user_id) ON DELETE CASCADE,
  UNIQUE (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON project_members(user_id, org_id);

CREATE TABLE milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status milestone_status NOT NULL DEFAULT 'upcoming',
  due_date DATE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  CONSTRAINT milestones_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  UNIQUE (id, org_id),
  UNIQUE (project_id, name)
);
CREATE INDEX milestones_org_project_idx ON milestones(org_id, project_id);
CREATE INDEX milestones_due_date_idx ON milestones(org_id, due_date);

CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  milestone_id UUID,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status task_status NOT NULL DEFAULT 'todo',
  priority task_priority NOT NULL DEFAULT 'medium',
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  due_date DATE,
  version INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (milestone_id, org_id) REFERENCES milestones(id, org_id) ON DELETE SET NULL (milestone_id),
  CONSTRAINT tasks_title_not_blank CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT tasks_version_positive CHECK (version > 0),
  UNIQUE (id, org_id)
);
CREATE INDEX tasks_org_status_idx ON tasks(org_id, status);
CREATE INDEX tasks_project_org_idx ON tasks(project_id, org_id);
CREATE INDEX tasks_milestone_org_idx ON tasks(milestone_id, org_id);
CREATE INDEX tasks_assignee_idx ON tasks(assignee_id);
CREATE INDEX tasks_org_due_date_idx ON tasks(org_id, due_date);
CREATE INDEX tasks_org_priority_idx ON tasks(org_id, priority);

CREATE TABLE subtasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  task_id UUID NOT NULL,
  title VARCHAR(200) NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  due_date DATE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (task_id, org_id) REFERENCES tasks(id, org_id) ON DELETE CASCADE,
  CONSTRAINT subtasks_title_not_blank CHECK (length(btrim(title)) BETWEEN 1 AND 200)
);
CREATE INDEX subtasks_task_org_idx ON subtasks(task_id, org_id);
CREATE INDEX subtasks_assignee_idx ON subtasks(assignee_id);

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  task_id UUID NOT NULL,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  parent_comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (task_id, org_id) REFERENCES tasks(id, org_id) ON DELETE CASCADE,
  CONSTRAINT comments_body_not_blank CHECK (length(btrim(body)) BETWEEN 1 AND 10000)
);
CREATE INDEX comments_task_created_idx ON comments(task_id, created_at);
CREATE INDEX comments_author_idx ON comments(author_id);

CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  task_id UUID NOT NULL,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_provider VARCHAR(40) NOT NULL DEFAULT 'local',
  storage_path TEXT NOT NULL UNIQUE,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(255) NOT NULL,
  byte_size BIGINT NOT NULL,
  checksum_sha256 CHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (task_id, org_id) REFERENCES tasks(id, org_id) ON DELETE CASCADE,
  CONSTRAINT attachments_file_name_not_blank CHECK (length(btrim(file_name)) BETWEEN 1 AND 255),
  CONSTRAINT attachments_size_positive CHECK (byte_size > 0)
);
CREATE INDEX attachments_task_org_idx ON attachments(task_id, org_id);
CREATE INDEX attachments_uploader_idx ON attachments(uploader_id);

CREATE TABLE activity_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  project_id UUID,
  task_id UUID,
  event_type VARCHAR(100) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, org_id) REFERENCES tasks(id, org_id) ON DELETE CASCADE,
  CONSTRAINT activity_event_type_not_blank CHECK (length(btrim(event_type)) BETWEEN 1 AND 100)
);
CREATE INDEX activity_events_org_created_idx ON activity_events(org_id, created_at DESC);
CREATE INDEX activity_events_task_idx ON activity_events(task_id, org_id);
CREATE INDEX activity_events_project_idx ON activity_events(project_id, org_id);

CREATE TABLE workflow_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  trigger_event VARCHAR(100) NOT NULL,
  conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
  actions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT workflow_rule_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  UNIQUE (org_id, name)
);
CREATE INDEX workflow_rules_org_idx ON workflow_rules(org_id, is_enabled);

CREATE TABLE invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email VARCHAR(320) NOT NULL,
  role organization_role NOT NULL DEFAULT 'team_member',
  token_hash TEXT NOT NULL UNIQUE,
  status invitation_status NOT NULL DEFAULT 'pending',
  invited_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT invitation_email_not_blank CHECK (length(btrim(email)) BETWEEN 3 AND 320)
);
CREATE INDEX invitations_org_created_idx ON invitations(org_id, created_at DESC);
CREATE INDEX invitations_email_lower_idx ON invitations(lower(email));
CREATE INDEX invitations_pending_expiry_idx ON invitations(expires_at) WHERE status = 'pending';

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  target_path TEXT,
  read_at TIMESTAMPTZ,
  dedupe_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notification_title_not_blank CHECK (length(btrim(title)) BETWEEN 1 AND 180),
  UNIQUE (org_id, user_id, dedupe_key)
);
CREATE INDEX notifications_user_created_idx ON notifications(user_id, created_at DESC);
CREATE INDEX notifications_org_unread_idx ON notifications(org_id, user_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id UUID,
  before_state JSONB,
  after_state JSONB,
  request_id VARCHAR(100),
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_action_not_blank CHECK (length(btrim(action)) > 0),
  CONSTRAINT audit_entity_type_not_blank CHECK (length(btrim(entity_type)) > 0)
);
CREATE INDEX audit_logs_org_created_idx ON audit_logs(org_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs(entity_type, entity_id);
CREATE INDEX audit_logs_actor_idx ON audit_logs(org_id, actor_id, created_at DESC);

-- Generic updated_at trigger for mutable records.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER organizations_set_updated_at BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER milestones_set_updated_at BEFORE UPDATE ON milestones FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tasks_set_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER subtasks_set_updated_at BEFORE UPDATE ON subtasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER workflow_rules_set_updated_at BEFORE UPDATE ON workflow_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
