-- Required before deploying the revision-based /workspace contract.
-- Run once against the already-migrated live database; do not re-run schema.sql.
CREATE TABLE IF NOT EXISTS app.workspaces (
 owner_id uuid PRIMARY KEY REFERENCES app.users (id),
 workspace jsonb NOT NULL,
 revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);
