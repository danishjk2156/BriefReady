CREATE TABLE IF NOT EXISTS url_reference_cache (
  url_hash TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_url_reference_cache_expires_at
  ON url_reference_cache (expires_at);
