CREATE TABLE IF NOT EXISTS briefs (
    id                TEXT PRIMARY KEY,
    session_id        TEXT NOT NULL,
    title             TEXT NOT NULL,
    raw_message       TEXT NOT NULL,
    detected_language TEXT NOT NULL DEFAULT 'en',
    output_language   TEXT NOT NULL DEFAULT 'en'
                      CHECK (output_language IN ('en', 'ta', 'hi')),
    audit_payload     JSONB NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_briefs_session_id ON briefs(session_id);

CREATE TABLE IF NOT EXISTS clarity_links (
    token             TEXT PRIMARY KEY,
    brief_id          TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    status            TEXT NOT NULL DEFAULT 'ACTIVE'
                      CHECK (status IN ('ACTIVE', 'SUBMITTED', 'EXPIRED', 'REVOKED')),
    scoped_questions  JSONB NOT NULL,
    client_answers    JSONB,
    expires_at        TIMESTAMPTZ NOT NULL,
    submitted_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clarity_links_brief_id ON clarity_links(brief_id);

CREATE TABLE IF NOT EXISTS provenance_logs (
    id                BIGSERIAL PRIMARY KEY,
    brief_id          TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    item_id           TEXT NOT NULL,
    source_tag        TEXT NOT NULL
                      CHECK (source_tag IN ('Original Request', 'Clarity Link', 'Manual Edit')),
    previous_value    TEXT,
    new_value         TEXT NOT NULL,
    english_gloss     TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_provenance_brief_id ON provenance_logs(brief_id);
