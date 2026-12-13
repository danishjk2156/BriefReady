-- Align provenance_logs.source_tag CHECK constraint with backend sourceTagSchema

ALTER TABLE provenance_logs
  DROP CONSTRAINT IF EXISTS provenance_logs_source_tag_check;

ALTER TABLE provenance_logs
  ADD CONSTRAINT provenance_logs_source_tag_check
  CHECK (source_tag IN (
    'Original Request',
    'Clarity Link',
    'Manual Edit',
    'Freelancer Draft',
    'Change Order',
    'Manual Waiver',
    'Superseded via Clarity Link',
    'Chat Reply Sync',
    'References Mentioned'
  ));
