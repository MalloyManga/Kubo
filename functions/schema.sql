CREATE TABLE app.users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.auth_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL UNIQUE,
 code_hash text NOT NULL,
 expires_at timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 version integer NOT NULL DEFAULT 0,
 consumed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.auth_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES app.users (id),
 token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);

CREATE TABLE app.auth_refresh_tokens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES app.users (id),
 token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);

CREATE TABLE app.agent_state (
 owner_id uuid PRIMARY KEY REFERENCES app.users (id),
 state jsonb NOT NULL,
 revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.workspaces (
 owner_id uuid PRIMARY KEY REFERENCES app.users (id),
 workspace jsonb NOT NULL,
 revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.notification_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 channel text NOT NULL,
 device_key text NOT NULL,
 subscription jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (owner_id, channel, device_key)
);

CREATE TABLE app.scan_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 source_id text,
 trigger_type text NOT NULL,
 status text NOT NULL,
 started_at timestamptz NOT NULL,
 finished_at timestamptz,
 content_hash text,
 error_code text
);

CREATE INDEX auth_sessions_user_created_at_idx ON app.auth_sessions (user_id, created_at);
CREATE INDEX auth_sessions_expires_at_idx ON app.auth_sessions (expires_at);
CREATE INDEX auth_refresh_tokens_user_created_at_idx ON app.auth_refresh_tokens (user_id, created_at);
CREATE INDEX auth_refresh_tokens_expires_at_idx ON app.auth_refresh_tokens (expires_at);
CREATE INDEX notification_subscriptions_owner_channel_idx ON app.notification_subscriptions (owner_id, channel);
CREATE INDEX scan_runs_owner_started_at_idx ON app.scan_runs (owner_id, started_at);
CREATE INDEX scan_runs_source_id_idx ON app.scan_runs (source_id);
