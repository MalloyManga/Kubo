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
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.agent_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 url text NOT NULL,
 title text NOT NULL,
 keywords jsonb NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 last_checked_at timestamptz,
 content_hash text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (owner_id, url)
);

CREATE TABLE app.agent_goals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 title text NOT NULL,
 status text NOT NULL DEFAULT 'active',
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.agent_memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 content text NOT NULL,
 source text NOT NULL DEFAULT 'user',
 confirmed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.agent_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 title text NOT NULL,
 due_at timestamptz,
 status text NOT NULL DEFAULT 'open',
 source_id uuid REFERENCES app.agent_sources (id),
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES app.users (id),
 title text NOT NULL,
 body text NOT NULL,
 source_url text,
 is_read boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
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
 source_id uuid REFERENCES app.agent_sources (id),
 trigger_type text NOT NULL,
 status text NOT NULL,
 started_at timestamptz NOT NULL,
 finished_at timestamptz,
 content_hash text,
 error_code text
);

CREATE INDEX auth_sessions_user_created_at_idx ON app.auth_sessions (user_id, created_at);
CREATE INDEX auth_sessions_expires_at_idx ON app.auth_sessions (expires_at);
CREATE INDEX agent_sources_owner_enabled_checked_idx ON app.agent_sources (owner_id, enabled, last_checked_at);
CREATE INDEX agent_goals_owner_status_idx ON app.agent_goals (owner_id, status);
CREATE INDEX agent_memories_owner_created_at_idx ON app.agent_memories (owner_id, created_at);
CREATE INDEX agent_tasks_owner_status_idx ON app.agent_tasks (owner_id, status);
CREATE INDEX notifications_owner_created_at_idx ON app.notifications (owner_id, created_at);
CREATE INDEX notification_subscriptions_owner_channel_idx ON app.notification_subscriptions (owner_id, channel);
CREATE INDEX scan_runs_owner_started_at_idx ON app.scan_runs (owner_id, started_at);
CREATE INDEX scan_runs_source_id_idx ON app.scan_runs (source_id);
