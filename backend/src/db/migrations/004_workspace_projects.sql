-- Milestone v2.0: Projects + Unlimited Chats + Messages + Project-linked Clarity Links

CREATE TABLE IF NOT EXISTS projects (
    id              TEXT PRIMARY KEY,
    session_id      TEXT NOT NULL,
    title           TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'locked')),
    version         INTEGER NOT NULL DEFAULT 1,
    output_language TEXT NOT NULL DEFAULT 'en'
                    CHECK (output_language IN ('en', 'ta', 'hi')),
    raw_message     TEXT NOT NULL DEFAULT '',
    brief_data      JSONB NOT NULL,
    locked_snapshot JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_session_id ON projects(session_id);

CREATE TABLE IF NOT EXISTS chats (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chats_project_id ON chats(project_id);

CREATE TABLE IF NOT EXISTS messages (
    id            TEXT PRIMARY KEY,
    chat_id       TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role          TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content       TEXT NOT NULL,
    source_type   TEXT NOT NULL DEFAULT 'paste'
                  CHECK (source_type IN ('paste', 'dictate', 'ocr', 'instruction', 'clarity_sync')),
    artifact_meta JSONB,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id);

ALTER TABLE clarity_links
  ALTER COLUMN brief_id DROP NOT NULL;

ALTER TABLE clarity_links
  ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_clarity_links_project_id ON clarity_links(project_id);

ALTER TABLE provenance_logs
  ALTER COLUMN brief_id DROP NOT NULL;

ALTER TABLE provenance_logs
  ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_provenance_project_id ON provenance_logs(project_id);
