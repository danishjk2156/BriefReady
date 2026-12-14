-- Ensure brief_versions has a unique index on (project_id, version) for ON CONFLICT upserts
CREATE UNIQUE INDEX IF NOT EXISTS idx_brief_versions_project_version_unique
  ON brief_versions (project_id, version);
