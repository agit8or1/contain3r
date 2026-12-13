-- Contain3r platform schema — DRAFT for F2 (2026-12-13). Not applied anywhere yet.
-- Mirrors docs/design/DATA-MODELS.md and the Zod schemas in packages/catalog.
-- PostgreSQL 17 + PostGIS. Money: integer cents. Times: timestamptz. Ids: text (app-generated, stable).
--
-- Stable relationship rules (S10):
--   * A design entity's id (opening, wall, room…) never changes across revisions; every link from
--     the chain below to the design uses (project_id, entity_id), never array positions.
--   * Design revisions are immutable; quantity records are keyed by the revision they came from.
--   * Price observations, verification events, import batches and ledger entries are append-only.
--   * A PO line points at the exact price observation and quantity records it was built from.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------- helpers
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME;
END $$;

-- ---------------------------------------------------------------- accounts and projects
CREATE TABLE app_user (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  display_name  text NOT NULL,
  password_hash text NOT NULL,                -- Argon2id
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE project (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  site_zip     text CHECK (site_zip ~ '^\d{5}$'),
  site_geom    geometry(Point, 4326),
  permit_application_date date,               -- selects the code edition (BUILDING-CODES.md)
  created_by   text NOT NULL REFERENCES app_user(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE project_member (
  project_id text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  user_id    text NOT NULL REFERENCES app_user(id),
  role       text NOT NULL CHECK (role IN ('owner','designer','estimator','purchaser','viewer')),
  PRIMARY KEY (project_id, user_id)
);

-- ---------------------------------------------------------------- geometry (design revisions)
CREATE TABLE design_revision (
  project_id  text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  rev         integer NOT NULL CHECK (rev > 0),
  parent_rev  integer,
  doc         jsonb NOT NULL,                 -- model v4 Design, validated by the shared schema
  doc_sha256  text NOT NULL,
  created_by  text NOT NULL REFERENCES app_user(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, rev)
);
CREATE TRIGGER design_revision_immutable BEFORE UPDATE OR DELETE ON design_revision
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Registry of architectural components (design entities) so other tables can reference them.
-- Maintained from each revision: created_rev when an id first appears, deleted_rev when it disappears.
CREATE TABLE component (
  project_id  text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  entity_id   text NOT NULL,
  kind        text NOT NULL,                  -- container | opening | wall | stair | room | fixture …
  type        text,                           -- e.g. slidingDoor, partition
  level_id    text,
  created_rev integer NOT NULL,
  deleted_rev integer,
  PRIMARY KEY (project_id, entity_id)
);

CREATE TABLE scenario (
  id          text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  name        text NOT NULL,
  base_rev    integer NOT NULL,
  is_primary  boolean NOT NULL DEFAULT false,
  notes       text,
  FOREIGN KEY (project_id, base_rev) REFERENCES design_revision(project_id, rev)
);
CREATE UNIQUE INDEX scenario_one_primary ON scenario(project_id) WHERE is_primary;

-- ---------------------------------------------------------------- assemblies
CREATE TABLE assembly (
  id          text NOT NULL,
  version     integer NOT NULL,
  name        text NOT NULL,
  category    text NOT NULL,                  -- wall, roof, floor, opening-install, bathroom …
  definition  jsonb NOT NULL,                 -- layers / items with quantity rules and requirements
  source      jsonb NOT NULL,                 -- where the build-up comes from (designer, engineer, manufacturer)
  status      text NOT NULL CHECK (status IN ('draft','active','retired')),
  engineering text NOT NULL DEFAULT 'none' CHECK (engineering IN ('none','preliminary-engineering','engineer-specified')),
  PRIMARY KEY (id, version)
);

CREATE TABLE assembly_binding (
  project_id       text NOT NULL,
  scenario_id      text NOT NULL REFERENCES scenario(id) ON DELETE CASCADE,
  entity_id        text NOT NULL,
  facet            text NOT NULL DEFAULT '',  -- e.g. wall face 'N', 'interior'
  assembly_id      text NOT NULL,
  assembly_version integer NOT NULL,
  PRIMARY KEY (scenario_id, entity_id, facet),
  FOREIGN KEY (project_id, entity_id) REFERENCES component(project_id, entity_id),
  FOREIGN KEY (assembly_id, assembly_version) REFERENCES assembly(id, version)
);

-- ---------------------------------------------------------------- products (catalog)
CREATE TABLE product (
  id                text PRIMARY KEY,
  category          text NOT NULL,            -- 'top/leaf' from packages/catalog categories
  manufacturer      text NOT NULL,
  manufacturer_norm text NOT NULL,
  brand             text,
  name              text NOT NULL,
  model             text,
  model_norm        text,
  model_is_family   boolean NOT NULL DEFAULT false,   -- wildcard listing (ADR 0017)
  description       text,
  status            text NOT NULL CHECK (status IN ('active','discontinued','unverified')),
  verification      jsonb NOT NULL,           -- { level, source, verifiedBy?, lastVerifiedAt? }
  level             text NOT NULL CHECK (level IN ('verified-manufacturer','verified-supplier','imported','user','ai-suggested','unverified')),
  import_batch_id   text,
  synthetic         boolean NOT NULL DEFAULT false,
  search            tsvector,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT (level IN ('verified-manufacturer','verified-supplier') AND verification->'source'->>'kind' = 'ai'))
);
CREATE INDEX product_identity ON product(manufacturer_norm, model_norm);
CREATE INDEX product_search ON product USING gin(search);
CREATE INDEX product_name_trgm ON product USING gin(name gin_trgm_ops);

CREATE TABLE product_gtin (
  gtin14     text PRIMARY KEY CHECK (gtin14 ~ '^\d{14}$'),
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE
);

CREATE TABLE spec_claim (
  id          bigserial PRIMARY KEY,
  product_id  text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  key         text NOT NULL,
  num_value   numeric,
  text_value  text,
  bool_value  boolean,
  unit        text,
  value_base  numeric,                        -- num_value in the dimension's base unit, for range filters
  note        text,
  verification jsonb NOT NULL,
  level       text NOT NULL,
  CHECK (num_nonnulls(num_value, text_value, bool_value) = 1)
);
CREATE INDEX spec_claim_range ON spec_claim(key, value_base);

CREATE TABLE certification_claim (
  id          bigserial PRIMARY KEY,
  product_id  text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  scheme      text NOT NULL,                  -- fl-product-approval, miami-dade-noa, energy-star, ahri-certified …
  identifier  text,
  attributes  jsonb NOT NULL DEFAULT '[]',    -- spec claims (design pressure …)
  valid_from  date,
  valid_to    date,
  verification jsonb NOT NULL,
  level       text NOT NULL
);

CREATE TABLE stored_file (
  id          text PRIMARY KEY,
  project_id  text REFERENCES project(id),
  name        text NOT NULL,
  media_type  text NOT NULL,
  sha256      text NOT NULL,
  bytes       bigint NOT NULL,
  uploaded_by text NOT NULL REFERENCES app_user(id),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_document (
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('datasheet','installation','approval','warranty','sds','other')),
  title      text NOT NULL,
  url        text CHECK (url ~ '^https?://'),
  file_id    text REFERENCES stored_file(id)
);

CREATE TABLE product_image (
  product_id text NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  url        text CHECK (url ~ '^https?://'),
  file_id    text REFERENCES stored_file(id),
  licence    text NOT NULL,                   -- no image without licence terms
  verification jsonb NOT NULL
);

CREATE TABLE verification_event (
  id         bigserial PRIMARY KEY,
  subject    text NOT NULL,                   -- 'product:<id>' | 'spec_claim:<id>' | 'certification_claim:<id>'
  level_from text,
  level_to   text NOT NULL,
  source     jsonb NOT NULL,
  by_user    text REFERENCES app_user(id),
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER verification_event_append_only BEFORE UPDATE OR DELETE ON verification_event
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE identity_review (                -- possible matches and conflicts (ADR 0017)
  product_a  text NOT NULL REFERENCES product(id),
  product_b  text NOT NULL REFERENCES product(id),
  result     jsonb NOT NULL,
  decision   text CHECK (decision IN ('same','different')),
  decided_by text REFERENCES app_user(id),
  decided_at timestamptz,
  PRIMARY KEY (product_a, product_b)
);

-- ---------------------------------------------------------------- suppliers and prices
CREATE TABLE supplier (
  id    text PRIMARY KEY,
  name  text NOT NULL,
  kind  text NOT NULL CHECK (kind IN ('retail','distributor','manufacturer','dealer','service')),
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE supplier_location (
  id          text PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES supplier(id),
  name        text NOT NULL,
  address     text,
  zip         text CHECK (zip ~ '^\d{5}$'),
  geom        geometry(Point, 4326),
  branch_code text                            -- ABC / SRS price per branch
);
CREATE INDEX supplier_location_geom ON supplier_location USING gist(geom);

CREATE TABLE adapter_config (                 -- authorised integrations only (SUPPLIER-SOURCES §3)
  id             text PRIMARY KEY,
  supplier_id    text REFERENCES supplier(id),
  adapter        text NOT NULL,               -- 'abc-single-customer', 'energystar-soda', …
  enabled        boolean NOT NULL DEFAULT false,
  secret_ref     text,                        -- reference to the secret store, never the secret
  terms_version  text,
  terms_accepted_by text REFERENCES app_user(id),
  terms_accepted_at timestamptz,
  permitted_uses text[] NOT NULL DEFAULT '{}',-- e.g. {'own-purchasing'}; 'price-comparison' only if allowed
  CHECK (NOT enabled OR (terms_accepted_by IS NOT NULL AND terms_accepted_at IS NOT NULL))
);

CREATE TABLE import_batch (
  id          text PRIMARY KEY,
  supplier_id text REFERENCES supplier(id),
  source_name text NOT NULL,
  file_id     text REFERENCES stored_file(id),
  file_sha256 text NOT NULL,
  imported_by text NOT NULL REFERENCES app_user(id),
  imported_at timestamptz NOT NULL DEFAULT now(),
  rows        integer NOT NULL,
  accepted    integer NOT NULL,
  errors      jsonb NOT NULL DEFAULT '[]'
);
CREATE TRIGGER import_batch_append_only BEFORE UPDATE OR DELETE ON import_batch
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE offer (
  id                 text PRIMARY KEY,
  product_id         text NOT NULL REFERENCES product(id),
  supplier_id        text NOT NULL REFERENCES supplier(id),
  supplier_sku       text,
  url                text CHECK (url ~ '^https?://'),
  sell_unit          jsonb NOT NULL,          -- { unit, contains?, coverage?, verification? }
  min_order_packs    integer CHECK (min_order_packs > 0),
  order_increment    integer CHECK (order_increment > 0),
  delivery_restrictions text,
  synthetic          boolean NOT NULL DEFAULT false,
  UNIQUE (supplier_id, supplier_sku)
);

CREATE TABLE price_observation (
  id               text PRIMARY KEY,
  offer_id         text NOT NULL REFERENCES offer(id),
  basis            text NOT NULL CHECK (basis IN ('live','quote','catalog','user','invoice','reference','allowance')),
  pack_price_cents bigint NOT NULL CHECK (pack_price_cents >= 0),
  breaks           jsonb NOT NULL DEFAULT '[]',
  zip              text,
  location_id      text REFERENCES supplier_location(id),
  observed_at      timestamptz NOT NULL,
  expires_at       timestamptz CHECK (expires_at > observed_at),
  source           jsonb NOT NULL,
  adapter_id       text REFERENCES adapter_config(id),
  import_batch_id  text REFERENCES import_batch(id),
  document_id      text REFERENCES stored_file(id),
  availability     jsonb,
  entered_by       text REFERENCES app_user(id),
  synthetic        boolean NOT NULL DEFAULT false,
  recorded_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (basis <> 'live'    OR (adapter_id IS NOT NULL AND expires_at IS NOT NULL AND (zip IS NOT NULL OR location_id IS NOT NULL))),
  CHECK (basis <> 'quote'   OR expires_at IS NOT NULL),
  CHECK (basis <> 'catalog' OR import_batch_id IS NOT NULL),
  CHECK (basis <> 'user'    OR entered_by IS NOT NULL),
  CHECK (basis <> 'invoice' OR document_id IS NOT NULL),
  CHECK (basis = 'allowance' OR pack_price_cents > 0 OR basis = 'invoice')  -- $0 supplier prices rejected
);
CREATE INDEX price_observation_latest ON price_observation(offer_id, basis, observed_at DESC);
CREATE TRIGGER price_observation_append_only BEFORE UPDATE OR DELETE ON price_observation
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE tax_rate (
  id                  text PRIMARY KEY,
  jurisdiction        text NOT NULL,
  zip                 text,
  rate_basis_points   integer NOT NULL CHECK (rate_basis_points BETWEEN 0 AND 5000),
  effective_from      date NOT NULL,
  effective_to        date,
  source              jsonb NOT NULL,         -- e.g. Florida DOR DR-15DSS for the year
  notes               text
);

CREATE TABLE delivery_quote (
  id              text PRIMARY KEY,
  supplier_id     text NOT NULL REFERENCES supplier(id),
  zip             text,
  fee_cents       bigint NOT NULL CHECK (fee_cents >= 0),
  free_over_cents bigint,
  min_order_cents bigint,
  lead_time_days  integer,
  basis           text NOT NULL CHECK (basis IN ('quote','catalog','user','live')),
  observed_at     timestamptz NOT NULL,
  expires_at      timestamptz,
  source          jsonb NOT NULL
);

-- ---------------------------------------------------------------- product selection (S2, S3)
CREATE TABLE product_selection (
  id               text PRIMARY KEY,
  project_id       text NOT NULL,
  scenario_id      text NOT NULL REFERENCES scenario(id) ON DELETE CASCADE,
  entity_id        text NOT NULL,
  slot             text NOT NULL DEFAULT 'main', -- e.g. 'unit', 'hardware', or an assembly item key
  product_id       text NOT NULL REFERENCES product(id),
  offer_id         text REFERENCES offer(id),
  fit              jsonb,                     -- last FitResult; recomputed on every entity change
  fit_rev          integer,                   -- design revision the fit was computed for
  status           text NOT NULL CHECK (status IN ('proposed','approved','orphaned')),
  substitution_of  text REFERENCES product(id),  -- set only by a user-approved replacement
  selected_by      text NOT NULL REFERENCES app_user(id),
  selected_at      timestamptz NOT NULL DEFAULT now(),
  approved_by      text REFERENCES app_user(id),
  approved_at      timestamptz,
  FOREIGN KEY (project_id, entity_id) REFERENCES component(project_id, entity_id),
  UNIQUE (scenario_id, entity_id, slot),
  CHECK (status <> 'approved' OR approved_by IS NOT NULL)
);

-- ---------------------------------------------------------------- takeoff (S5)
CREATE TABLE quantity_record (
  project_id    text NOT NULL,
  scenario_id   text NOT NULL REFERENCES scenario(id) ON DELETE CASCADE,
  design_rev    integer NOT NULL,
  record_key    text NOT NULL,                -- stable: assembly + source entity/facet + item
  item_key      text NOT NULL,
  unit          text NOT NULL,
  required      numeric NOT NULL CHECK (required >= 0),
  confidence    text NOT NULL CHECK (confidence IN ('measured','derived','preliminary-engineering','engineer-specified','allowance')),
  data          jsonb NOT NULL,               -- formula, inputs, sources, waste, rounding, assembly ref
  computed_at   timestamptz NOT NULL,
  PRIMARY KEY (scenario_id, design_rev, record_key),
  FOREIGN KEY (project_id, design_rev) REFERENCES design_revision(project_id, rev)
);
CREATE TABLE quantity_source (                -- source geometry, queryable
  scenario_id text NOT NULL,
  design_rev  integer NOT NULL,
  record_key  text NOT NULL,
  project_id  text NOT NULL,
  entity_id   text NOT NULL,
  facet       text NOT NULL DEFAULT '',
  FOREIGN KEY (scenario_id, design_rev, record_key) REFERENCES quantity_record(scenario_id, design_rev, record_key) ON DELETE CASCADE,
  FOREIGN KEY (project_id, entity_id) REFERENCES component(project_id, entity_id)
);

-- ---------------------------------------------------------------- procurement (S6)
CREATE TABLE purchase_order (
  id            text PRIMARY KEY,
  project_id    text NOT NULL REFERENCES project(id),
  scenario_id   text NOT NULL REFERENCES scenario(id),
  supplier_id   text NOT NULL REFERENCES supplier(id),
  number        text,
  status        text NOT NULL CHECK (status IN ('draft','sent','confirmed','partially-received','received','cancelled')),
  delivery_quote_id text REFERENCES delivery_quote(id),
  tax_rate_id   text REFERENCES tax_rate(id),
  tax_delivery  boolean NOT NULL DEFAULT false,
  created_by    text NOT NULL REFERENCES app_user(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE po_line (
  id                   text PRIMARY KEY,
  po_id                text NOT NULL REFERENCES purchase_order(id) ON DELETE CASCADE,
  offer_id             text NOT NULL REFERENCES offer(id),
  price_observation_id text NOT NULL REFERENCES price_observation(id),  -- the exact price used
  packs                integer NOT NULL CHECK (packs > 0),
  pack_price_cents     bigint NOT NULL CHECK (pack_price_cents >= 0),
  extended_cents       bigint NOT NULL CHECK (extended_cents = packs * pack_price_cents),
  design_rev           integer NOT NULL,
  quantity_record_keys text[] NOT NULL,       -- which takeoff lines this buys
  selection_ids        text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE po_status_event (
  id      bigserial PRIMARY KEY,
  po_id   text NOT NULL REFERENCES purchase_order(id),
  status  text NOT NULL,
  by_user text NOT NULL REFERENCES app_user(id),
  at      timestamptz NOT NULL DEFAULT now(),
  note    text
);
CREATE TRIGGER po_status_event_append_only BEFORE UPDATE OR DELETE ON po_status_event
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE receipt (
  id          text PRIMARY KEY,
  po_id       text REFERENCES purchase_order(id),
  supplier_id text NOT NULL REFERENCES supplier(id),
  received_at timestamptz NOT NULL,
  document_id text REFERENCES stored_file(id),
  lines       jsonb NOT NULL                  -- [{ po_line_id, packs_received, condition }]
);

CREATE TABLE invoice (
  id             text PRIMARY KEY,
  po_id          text REFERENCES purchase_order(id),
  supplier_id    text NOT NULL REFERENCES supplier(id),
  number         text,
  invoice_date   date NOT NULL,
  document_id    text NOT NULL REFERENCES stored_file(id),
  subtotal_cents bigint NOT NULL,
  tax_cents      bigint NOT NULL,
  delivery_cents bigint NOT NULL,
  total_cents    bigint NOT NULL CHECK (total_cents = subtotal_cents + tax_cents + delivery_cents)
);
CREATE TABLE invoice_line (
  id           text PRIMARY KEY,
  invoice_id   text NOT NULL REFERENCES invoice(id) ON DELETE CASCADE,
  po_line_id   text REFERENCES po_line(id),
  offer_id     text REFERENCES offer(id),
  description  text NOT NULL,
  qty          numeric NOT NULL,
  amount_cents bigint NOT NULL,
  price_observation_id text REFERENCES price_observation(id)   -- the 'invoice' observation it created
);

-- ---------------------------------------------------------------- costs (S7)
CREATE TABLE cost_item (
  id           text PRIMARY KEY,
  project_id   text NOT NULL REFERENCES project(id),
  scenario_id  text REFERENCES scenario(id),
  category     text NOT NULL,                 -- CostCategory (DATA-MODELS §7b)
  description  text NOT NULL,
  basis        text NOT NULL CHECK (basis IN ('quantity-priced','quote','allowance','user')),
  amount_cents bigint,                        -- NULL = unknown, never 0 by default
  source_refs  jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE budget (
  id          text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES project(id),
  scenario_id text NOT NULL REFERENCES scenario(id),
  frozen_at   timestamptz NOT NULL DEFAULT now(),
  frozen_by   text NOT NULL REFERENCES app_user(id),
  snapshot    jsonb NOT NULL                  -- estimate with basis mix and gaps at freeze time
);
CREATE TRIGGER budget_immutable BEFORE UPDATE OR DELETE ON budget
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE TABLE ledger_entry (
  id           bigserial PRIMARY KEY,
  project_id   text NOT NULL REFERENCES project(id),
  at           timestamptz NOT NULL DEFAULT now(),
  kind         text NOT NULL CHECK (kind IN ('commitment','invoice','payment','reversal')),
  category     text NOT NULL,
  amount_cents bigint NOT NULL,
  po_id        text REFERENCES purchase_order(id),
  invoice_id   text REFERENCES invoice(id),
  reverses     bigint REFERENCES ledger_entry(id),
  by_user      text NOT NULL REFERENCES app_user(id),
  CHECK (kind <> 'reversal' OR reverses IS NOT NULL)
);
CREATE TRIGGER ledger_entry_append_only BEFORE UPDATE OR DELETE ON ledger_entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- ---------------------------------------------------------------- audit
CREATE TABLE audit_log (
  id         bigserial PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  user_id    text REFERENCES app_user(id),
  project_id text,
  action     text NOT NULL,
  subject    text NOT NULL,
  detail     jsonb
);
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
