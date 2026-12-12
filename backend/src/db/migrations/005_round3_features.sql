-- Round 3 Features: Lightweight Accounts, Brief Version Snapshots & Change-Order Links

CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name          TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

CREATE TABLE IF NOT EXISTS brief_versions (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version     INTEGER NOT NULL,
    brief_data  JSONB NOT NULL,
    summary     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brief_versions_project ON brief_versions(project_id, version DESC);

ALTER TABLE clarity_links
  ADD COLUMN IF NOT EXISTS link_type TEXT NOT NULL DEFAULT 'clarity'
  CHECK (link_type IN ('clarity', 'change_order'));

ALTER TABLE clarity_links
  ADD COLUMN IF NOT EXISTS change_order_payload JSONB;
