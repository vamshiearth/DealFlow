-- Optimistic locking: an update only succeeds if the row is unchanged since it was read.
ALTER TABLE deals ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE approval_requests ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE exceptions ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;

-- Who created the deal, so that person cannot also approve it.
ALTER TABLE deals ADD COLUMN IF NOT EXISTS created_by BIGINT NULL REFERENCES users(id);

-- Fill in the owner of existing deals from the audit trail.
UPDATE deals d
SET created_by = a.actor_user_id
FROM audit_events a
WHERE a.deal_id = d.id
  AND a.event_type = 'DEAL_CREATED'
  AND a.actor_user_id IS NOT NULL
  AND d.created_by IS NULL;
