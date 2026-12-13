-- Wave 1 Hardening: Shared Rate Limit Buckets, Idempotency Keys & Normalized Change Orders

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    bucket_key   TEXT PRIMARY KEY,
    window_start TIMESTAMPTZ NOT NULL,
    hit_count    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_window ON rate_limit_buckets(window_start);

CREATE TABLE IF NOT EXISTS idempotency_keys (
    idempotency_key TEXT NOT NULL,
    scope           TEXT NOT NULL,
    request_hash    TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    response_code   INTEGER,
    response_body   JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    PRIMARY KEY (idempotency_key, scope)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON idempotency_keys(expires_at);

CREATE TABLE IF NOT EXISTS change_orders (
    id              TEXT PRIMARY KEY,
    project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    co_number       INTEGER NOT NULL,
    code            TEXT NOT NULL,
    title           TEXT NOT NULL,
    scope_items     JSONB NOT NULL DEFAULT '[]'::jsonb,
    cost_delta      TEXT NOT NULL DEFAULT '',
    timeline_delta  TEXT NOT NULL DEFAULT '',
    decision        TEXT NOT NULL DEFAULT 'approved' CHECK (decision IN ('approved', 'deferred')),
    signer_name     TEXT NOT NULL DEFAULT 'Client',
    signer_role     TEXT NOT NULL DEFAULT 'Client',
    signed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    scope_check_id  TEXT,
    UNIQUE (project_id, co_number)
);

CREATE INDEX IF NOT EXISTS idx_change_orders_project ON change_orders(project_id, co_number);
