-- Data sources and integrations (data sources directive 2026-12-14): one settings record for
-- location, units and pricing priorities; per-integration request and spending limits; a usage
-- ledger for every outbound request to a provider; a lookup cache that prevents duplicate paid
-- lookups; and provider keys so an integration can be a specific provider (not just an adapter).

CREATE TABLE datasource_settings (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),   -- exactly one row
  settings    jsonb NOT NULL,
  updated_by  text REFERENCES app_user(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE integration
  ADD COLUMN provider              text,                -- provider catalog key (apps/api/src/suppliers/providers.ts)
  ADD COLUMN paid                  boolean NOT NULL DEFAULT false,
  ADD COLUMN daily_request_limit   integer CHECK (daily_request_limit IS NULL OR daily_request_limit >= 0),
  ADD COLUMN monthly_request_limit integer CHECK (monthly_request_limit IS NULL OR monthly_request_limit >= 0),
  ADD COLUMN monthly_budget_cents  bigint  CHECK (monthly_budget_cents IS NULL OR monthly_budget_cents >= 0),
  ADD COLUMN cost_per_request_micro bigint NOT NULL DEFAULT 0 CHECK (cost_per_request_micro >= 0),  -- millionths of a dollar
  ADD COLUMN last_test_at          timestamptz,
  ADD COLUMN last_test_ok          boolean,
  ADD COLUMN last_test_message     text,
  ADD COLUMN categories            text[] NOT NULL DEFAULT '{}',
  -- who may use it (directive 2026-12-14 §17): public-free | free-account | private-admin | personal | organization
  ADD COLUMN access_class          text NOT NULL DEFAULT 'private-admin'
    CHECK (access_class IN ('public-free','free-account','private-admin','personal','organization')),
  ADD COLUMN owner_user_id         text REFERENCES app_user(id) ON DELETE CASCADE,
  ADD CONSTRAINT integration_personal_owner CHECK (access_class <> 'personal' OR owner_user_id IS NOT NULL);

-- explicit permissions on private integrations; administrator-funded ones default to denied
CREATE TABLE integration_grant (
  integration_id text NOT NULL REFERENCES integration(id) ON DELETE CASCADE,
  subject_kind   text NOT NULL CHECK (subject_kind IN ('user','role','signed-in')),
  subject        text NOT NULL,                     -- user id, role name, or '*' for signed-in
  permissions    text[] NOT NULL,
  granted_by     text REFERENCES app_user(id),
  granted_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (integration_id, subject_kind, subject)
);

-- every outbound request to a provider, success or not (no request content, no credentials)
CREATE TABLE provider_request (
  id             bigserial PRIMARY KEY,
  integration_id text REFERENCES integration(id) ON DELETE SET NULL,
  provider       text NOT NULL,
  purpose        text NOT NULL CHECK (purpose IN ('test','search','sync','lookup','import-url')),
  at             timestamptz NOT NULL DEFAULT now(),
  ok             boolean NOT NULL,
  cached         boolean NOT NULL DEFAULT false,
  cost_micro     bigint NOT NULL DEFAULT 0,
  status         integer,
  user_id        text REFERENCES app_user(id) ON DELETE SET NULL,
  blocked        text,                             -- set when a limit refused the request (it was not sent)
  note           text
);
CREATE INDEX provider_request_by_time ON provider_request (provider, at);
CREATE INDEX provider_request_by_integration ON provider_request (integration_id, at);

-- responses kept to avoid repeating the same (possibly paid) lookup
CREATE TABLE provider_cache (
  provider    text NOT NULL,
  key         text NOT NULL,                       -- sha256 of the normalised request
  response    jsonb NOT NULL,
  fetched_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  PRIMARY KEY (provider, key)
);
