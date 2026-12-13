-- Shared chat attribution: track sender user ID and display name on messages

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS sender_name TEXT;
