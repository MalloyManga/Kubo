-- Required before deploying the revision-based /state contract.
-- Run once against the already-migrated live database; do not re-run schema.sql.
ALTER TABLE app.agent_state
 ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0;
