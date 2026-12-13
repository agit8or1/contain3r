-- 0001 platform: accounts, sessions, projects and immutable revisions, files, audit, jobs, backups.
-- ADR 0021. Ids are application-generated text. Times are timestamptz.

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
END $$;

CREATE TABLE app_user (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+$'),
  display_name  text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 120),
  password_hash text NOT NULL,                       -- Argon2id (PHC string)
  role          text NOT NULL CHECK (role IN ('admin','member')),
  disabled_at   timestamptz,
  failed_logins integer NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  password_changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_session (
  token_sha256  text PRIMARY KEY,                    -- the token itself is never stored
  user_id       text NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  csrf_token    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  ip            text,
  user_agent    text
);
CREATE INDEX app_session_user ON app_session(user_id);

CREATE TABLE project (
  id            text PRIMARY KEY,
  design_id     text NOT NULL,                       -- the model v4 Design.id (browser project id)
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  site_zip      text CHECK (site_zip ~ '^\d{5}$'),
  permit_application_date date,                      -- selects the code edition (BUILDING-CODES.md)
  current_rev   integer NOT NULL DEFAULT 0,
  created_by    text NOT NULL REFERENCES app_user(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz,
  UNIQUE (created_by, design_id)                     -- importing the same browser project twice is detected
);

CREATE TABLE project_member (
  project_id text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  user_id    text NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('owner','designer','estimator','purchaser','viewer')),
  PRIMARY KEY (project_id, user_id)
);

-- Design revisions are immutable. A restore creates a new revision whose doc equals an older one.
CREATE TABLE design_revision (
  project_id    text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  rev           integer NOT NULL CHECK (rev > 0),
  parent_rev    integer,
  doc           jsonb NOT NULL,                      -- model v4 Design, validated by packages/model
  doc_sha256    text NOT NULL CHECK (doc_sha256 ~ '^[0-9a-f]{64}$'),
  bytes         integer NOT NULL,
  source        text NOT NULL CHECK (source IN ('save','browser-import','file-import','restore')),
  restored_from integer,
  message       text,
  created_by    text NOT NULL REFERENCES app_user(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, rev),
  CHECK (parent_rev IS NULL OR parent_rev < rev),
  CHECK ((source = 'restore') = (restored_from IS NOT NULL))
);
-- Immutable, but a project delete (by an owner) may cascade.
CREATE FUNCTION forbid_revision_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'design revisions are immutable' USING ERRCODE = 'integrity_constraint_violation';
END $$;
CREATE TRIGGER design_revision_immutable BEFORE UPDATE ON design_revision
  FOR EACH ROW EXECUTE FUNCTION forbid_revision_update();

CREATE TABLE stored_file (
  id          text PRIMARY KEY,
  project_id  text REFERENCES project(id) ON DELETE CASCADE,
  name        text NOT NULL,
  media_type  text NOT NULL,
  sha256      text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bytes       bigint NOT NULL CHECK (bytes >= 0),
  uploaded_by text NOT NULL REFERENCES app_user(id),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id         bigserial PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  user_id    text,                                   -- no FK: the log outlives accounts
  ip         text,
  action     text NOT NULL,
  subject    text NOT NULL,
  project_id text,
  detail     jsonb
);
CREATE INDEX audit_log_at ON audit_log(at DESC);
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Background jobs, claimed with FOR UPDATE SKIP LOCKED.
CREATE TABLE job (
  id           bigserial PRIMARY KEY,
  kind         text NOT NULL,
  payload      jsonb NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed','cancelled')),
  run_after    timestamptz NOT NULL DEFAULT now(),
  attempts     integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  locked_by    text,
  locked_at    timestamptz,
  result       jsonb,
  last_error   text,
  created_by   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  unique_key   text
);
CREATE INDEX job_ready ON job(run_after) WHERE status = 'queued';
CREATE UNIQUE INDEX job_unique_active ON job(unique_key) WHERE unique_key IS NOT NULL AND status IN ('queued','running');

CREATE TABLE backup_run (
  id           text PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  status       text NOT NULL CHECK (status IN ('running','ok','failed')),
  file_name    text,
  bytes        bigint,
  sha256       text,
  manifest     jsonb,
  verified_at  timestamptz,                          -- restore test passed
  error        text
);
