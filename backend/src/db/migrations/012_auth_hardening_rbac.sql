-- Phase 20: Auth hardening (token_version + auth_sessions) and RBAC roles ('owner' | 'editor' | 'viewer')

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_expires
  ON auth_sessions (user_id, expires_at);

ALTER TABLE project_collaborators
  DROP CONSTRAINT IF EXISTS project_collaborators_role_check;

ALTER TABLE project_collaborators
  ADD CONSTRAINT project_collaborators_role_check
  CHECK (role IN ('owner', 'editor', 'viewer'));

ALTER TABLE project_invites
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'editor';

ALTER TABLE project_invites
  DROP CONSTRAINT IF EXISTS project_invites_role_check;

ALTER TABLE project_invites
  ADD CONSTRAINT project_invites_role_check
  CHECK (role IN ('editor', 'viewer'));
