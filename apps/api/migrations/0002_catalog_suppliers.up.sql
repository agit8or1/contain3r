-- 0002 catalog and suppliers: products with sourced claims, suppliers, integrations with
-- encrypted credentials, sync runs, imports, offers and append-only price observations.
-- Mirrors docs/design/schema.sql and packages/catalog. No PostGIS yet (ADR 0021): lat/lon.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE supplier (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('retail','distributor','manufacturer','dealer','service','data-source')),
  website    text CHECK (website ~ '^https?://'),
  notes      text,
  synthetic  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE supplier_location (
  id          text PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES supplier(id) ON DELETE CASCADE,
  name        text NOT NULL,
  address     text,
  zip         text CHECK (zip ~ '^\d{5}$'),
  lat         numeric(9,6) CHECK (lat BETWEEN -90 AND 90),
  lon         numeric(9,6) CHECK (lon BETWEEN -180 AND 180),
  branch_code text
);
CREATE INDEX supplier_location_zip ON supplier_location(zip);

-- An integration = one adapter for one supplier. Enabled only with accepted terms (SUPPLIER-SOURCES §3).
CREATE TABLE integration (
  id                text PRIMARY KEY,
  supplier_id       text NOT NULL REFERENCES supplier(id) ON DELETE CASCADE,
  adapter           text NOT NULL,                   -- registry key in apps/api/src/suppliers
  enabled           boolean NOT NULL DEFAULT false,
  settings          jsonb NOT NULL DEFAULT '{}',     -- non-secret settings (account number, branch, ZIPs)
  terms_version     text,
  terms_accepted_by text REFERENCES app_user(id),
  terms_accepted_at timestamptz,
  permitted_uses    text[] NOT NULL DEFAULT '{}',
  refresh_interval_hours integer CHECK (refresh_interval_hours IS NULL OR refresh_interval_hours >= 1),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, adapter),
  CHECK (NOT enabled OR (terms_accepted_by IS NOT NULL AND terms_accepted_at IS NOT NULL))
);

-- Secrets are AES-256-GCM ciphertext; the key is a file outside the database and web directory.
CREATE TABLE integration_credential (
  integration_id text NOT NULL REFERENCES integration(id) ON DELETE CASCADE,
  name           text NOT NULL,                      -- 'apiKey', 'clientSecret' …
  ciphertext     bytea NOT NULL,
  iv             bytea NOT NULL CHECK (length(iv) = 12),
  tag            bytea NOT NULL CHECK (length(tag) = 16),
  key_id         text NOT NULL,
  updated_by     text REFERENCES app_user(id),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (integration_id, name)
);

CREATE TABLE sync_run (
  id             text PRIMARY KEY,
  integration_id text NOT NULL REFERENCES integration(id) ON DELETE CASCADE,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  status         text NOT NULL CHECK (status IN ('running','ok','partial','failed','skipped')),
  products_seen  integer NOT NULL DEFAULT 0,
  prices_recorded integer NOT NULL DEFAULT 0,
  errors         jsonb NOT NULL DEFAULT '[]',
  message        text
);
CREATE INDEX sync_run_latest ON sync_run(integration_id, started_at DESC);

CREATE TABLE import_batch (
  id          text PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('price-file','product-file','spec-document','dataset','adapter')),
  supplier_id text REFERENCES supplier(id),
  source_name text NOT NULL,
  file_id     text REFERENCES stored_file(id),
  file_sha256 text NOT NULL,
  imported_by text REFERENCES app_user(id),
  imported_at timestamptz NOT NULL DEFAULT now(),
  rows        integer NOT NULL,
  accepted    integer NOT NULL,
  errors      jsonb NOT NULL DEFAULT '[]'
);
CREATE TRIGGER import_batch_append_only BEFORE UPDATE OR DELETE ON import_batch
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE product (
  id                text PRIMARY KEY,
  category          text NOT NULL,
  manufacturer      text NOT NULL,
  manufacturer_norm text NOT NULL,
  brand             text,
  name              text NOT NULL,
  model             text,
  model_norm        text,
  model_is_family   boolean NOT NULL DEFAULT false,
  description       text,
  status            text NOT NULL CHECK (status IN ('active','discontinued','unverified')),
  level             text NOT NULL CHECK (level IN ('verified-manufacturer','verified-supplier','imported','user','ai-suggested','unverified')),
  record            jsonb NOT NULL,                  -- the full packages/catalog Product (claims with sources)
  import_batch_id   text REFERENCES import_batch(id) DEFERRABLE INITIALLY DEFERRED,
  synthetic         boolean NOT NULL DEFAULT false,
  created_by        text REFERENCES app_user(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  search            tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(manufacturer,'') || ' ' || coalesce(brand,'') || ' ' || name || ' ' || coalesce(model,'') || ' ' || category)) STORED,
  CHECK (NOT (level IN ('verified-manufacturer','verified-supplier') AND record->'verification'->'source'->>'kind' = 'ai'))
);
CREATE UNIQUE INDEX product_identity ON product(manufacturer_norm, model_norm) WHERE model_norm IS NOT NULL AND NOT model_is_family;
CREATE INDEX product_search ON product USING gin(search);
CREATE INDEX product_name_trgm ON product USING gin(name gin_trgm_ops);

CREATE TABLE product_gtin (
  gtin14     text PRIMARY KEY CHECK (gtin14 ~ '^\d{14}$'),
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE
);

CREATE TABLE product_document (
  id         text PRIMARY KEY,
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('datasheet','installation','approval','warranty','sds','other')),
  title      text NOT NULL,
  url        text CHECK (url ~ '^https?://'),
  file_id    text REFERENCES stored_file(id),
  CHECK (url IS NOT NULL OR file_id IS NOT NULL)
);

CREATE TABLE verification_event (
  id         bigserial PRIMARY KEY,
  subject    text NOT NULL,
  level_from text,
  level_to   text NOT NULL,
  source     jsonb NOT NULL,
  by_user    text REFERENCES app_user(id),
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER verification_event_append_only BEFORE UPDATE OR DELETE ON verification_event
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE offer (
  id              text PRIMARY KEY,
  product_id      text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  supplier_id     text NOT NULL REFERENCES supplier(id) ON DELETE CASCADE,
  supplier_sku    text,
  url             text CHECK (url ~ '^https?://'),
  sell_unit       jsonb NOT NULL,
  min_order_packs integer CHECK (min_order_packs > 0),
  order_increment integer CHECK (order_increment > 0),
  synthetic       boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, supplier_sku)
);
CREATE INDEX offer_product ON offer(product_id);

CREATE TABLE price_observation (
  id               text PRIMARY KEY,
  offer_id         text NOT NULL REFERENCES offer(id) ON DELETE CASCADE,
  basis            text NOT NULL CHECK (basis IN ('live','quote','catalog','user','invoice','reference','allowance')),
  pack_price_cents bigint NOT NULL CHECK (pack_price_cents >= 0),
  breaks           jsonb NOT NULL DEFAULT '[]',
  zip              text CHECK (zip ~ '^\d{5}$'),
  location_id      text REFERENCES supplier_location(id),
  observed_at      timestamptz NOT NULL,
  expires_at       timestamptz CHECK (expires_at > observed_at),
  source           jsonb NOT NULL,
  integration_id   text REFERENCES integration(id),
  import_batch_id  text REFERENCES import_batch(id) DEFERRABLE INITIALLY DEFERRED,
  document_id      text REFERENCES stored_file(id),
  availability     jsonb,
  delivery         jsonb,
  entered_by       text REFERENCES app_user(id),
  synthetic        boolean NOT NULL DEFAULT false,
  recorded_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (basis <> 'live'    OR (integration_id IS NOT NULL AND expires_at IS NOT NULL AND (zip IS NOT NULL OR location_id IS NOT NULL))),
  CHECK (basis <> 'quote'   OR (expires_at IS NOT NULL AND source ? 'ref')),
  CHECK (basis <> 'catalog' OR import_batch_id IS NOT NULL),
  CHECK (basis <> 'user'    OR entered_by IS NOT NULL),
  CHECK (basis <> 'invoice' OR document_id IS NOT NULL),
  CHECK (basis IN ('allowance','invoice') OR pack_price_cents > 0)
);
CREATE INDEX price_observation_latest ON price_observation(offer_id, basis, observed_at DESC);
-- Append-only, except that deleting the offer (or product) removes its history.
CREATE FUNCTION forbid_price_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'price observations are append-only' USING ERRCODE = 'integrity_constraint_violation';
END $$;
CREATE TRIGGER price_observation_append_only BEFORE UPDATE ON price_observation
  FOR EACH ROW EXECUTE FUNCTION forbid_price_update();

CREATE TABLE tax_rate (
  id                text PRIMARY KEY,
  jurisdiction      text NOT NULL,
  zip               text CHECK (zip ~ '^\d{5}$'),
  rate_basis_points integer NOT NULL CHECK (rate_basis_points BETWEEN 0 AND 5000),
  effective_from    date NOT NULL,
  effective_to      date,
  source            jsonb NOT NULL,
  notes             text
);
