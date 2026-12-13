-- Support multi-round Clarity Link history, labels, and explicit revocation timestamps

ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS label TEXT;
ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;
