# Documentation, interior design and provider access directive, 2026-12-14

The owner's "additional mandatory development requirements" (24 sections). Mandatory product
features, added to the roadmap; each is tracked in [acceptance.json](../status/acceptance.json)
under the areas `reports`, `interior`, `furniture`, `models`, `providers`, `credentials`,
`provider-access` and `usage` (source "Docs/interior/access directive §n"). Existing
functionality is preserved.

## Documents and exports (§1–7)

- Reports and Documentation workspace. Formats: PDF, editable DOCX (real text and tables), XLSX,
  CSV, SVG, PNG, JSON backup, ZIP packages. Openly licensed libraries.
- Complete project report: cover (project, address, owner, designer, id, revision, date, app
  version, logo, exterior rendering, status); table of contents with page numbers, PDF bookmarks
  and links; project summary (containers, floors, gross / usable / conditioned / unconditioned
  area, rooms by type, outdoor areas, cost, cost per sf, estimate completeness, open engineering
  items); architectural drawings (site, placement, floor, dimensioned, elevations, sections, roof,
  foundation, MEP, furniture, reflected ceiling, door/window schedules, renderings), missing
  drawings identified; vector where possible; scales, paper sizes (Letter, Legal, Tabloid, A4,
  A3, ARCH C/D/E), orientation, title blocks, revisions.
- Bill of materials from geometry and selected products, with the full field list (item, phase,
  floor, room, location, product identity incl. MPN/SKU/GTIN, dimensions, specs, quantities with
  waste/installation allowance/pack/purchase/leftover, unit/pack/extended price, discount, tax,
  shipping, delivery, delivered total, supplier and contact, purchase URL, image, documents,
  warranty, price date/source/confidence, availability, lead time, purchase and installation
  status, notes). Condensed and detailed forms; summary tables plus product sheets; grouping by
  supplier, phase, system, category, floor, room, container, location; subtotals; missing
  quantities and missing prices listed separately; unpriced items never dropped.
- Procurement documents per supplier (with QR codes, purchased/received checkboxes), complete and
  per-supplier shopping lists, purchase orders, RFQs (optionally without prices), contractor lists,
  delivery schedules, outstanding / backordered / purchased / remaining materials, supplier
  comparison. Nothing is sent or ordered without explicit approval.
- Financial reports: budget, estimate, actual, remaining, variance; cost per sf / container /
  room / phase / supplier / system; materials, labour, contractors, engineering, architecture,
  permits, inspections, transport, crane, equipment, tax, delivery, contingency, unpriced items,
  pending quotes; charts; scenario comparison; history and price changes; assumptions, methods,
  coverage and dates; quotes vs estimates vs allowances clearly distinguished.
- Installation package (specs, manuals, approvals, certifications, warranties, maintenance,
  drawings, safety, tools, supplies, contacts) as a ZIP organised by phase, trade, category,
  supplier or room; only redistributable documents included, links otherwise; homeowner
  maintenance and warranty binder.
- Report builder: sections (select, reorder), rooms/floors, include/exclude prices, suppliers,
  images, labour, engineering items, unfinished items; units, currency, branding, headers and
  footers, notes; saved templates; preview. Ten preset templates (complete, homeowner, contractor,
  engineering review, permit preparation, supplier RFQ, shopping list, budget, investor, binder).
  Revision history of generated reports; reports built from one consistent project snapshot.

## Interior design studio (§8–15)

- Workspace modes: site, exterior, interior, structural, electrical, plumbing, HVAC, materials,
  estimating. Views: 2D plan, 2D interior elevation, 3D exterior, 3D interior, first-person,
  split 2D/3D, construction layers, cutaway, exploded. Switching keeps selection, camera and
  context; one synchronised model, 2D ↔ 3D immediately.
- Interior 2D editor: walls, partitions, room types (hallway, bedroom, bathroom, kitchen, living,
  dining, office, laundry, closet, pantry, utility, mechanical, garage, storage, stairs, open
  plan); custom shapes, wall thickness/height/material/assembly, insulation and finish thickness,
  ceiling heights, floor build-up, labels, automatic dimensions and areas, clearances, guides,
  snapping, rotate, mirror, multi-select, group, duplicate, copy/paste, undo/redo. Net usable space
  after insulation, framing, flooring and finishes (never exterior container sizes); gross and net
  shown separately; rooms spanning joined containers.
- 3D interior editing: first-person walkthrough (mouse look, WASD, touch, eye height, speed,
  collision), fly-through, room-to-room, floor selection, click-to-enter, saved cameras,
  perspective and orthographic interior views, automatic roof/ceiling hiding, cutaways, wall
  transparency, section planes, layer visibility. Direct manipulation (select, move, rotate,
  duplicate, delete, align, snap to wall/floor/ceiling, mounting height, properties, replace
  product, finish); resizing only where supported; manufacturer dimensions kept; return-to-
  exterior control; collision and clearance warnings.
- Furniture and fixture library (living, bedroom, kitchen, bathroom, utility/mechanical, other,
  custom) of dimensioned generic planning objects, clearly distinguished from real products and
  replaceable with compatible catalog products.
- Real product 3D models: GLB/glTF, OBJ, IFC (investigate STEP/BIM); keep dimensions,
  orientation, mounting and connection points, materials, product and supplier identity; LOD,
  texture compression, simplification, instancing, lazy loading, authorised caching; accurate
  simplified stand-ins never presented as manufacturer models; user uploads linked to products.
- Materials and rendering: finish library (hardwood … leather) per surface with real-world scale
  and orientation; interior, daylight and artificial lighting, shadows, AO, roughness,
  reflections, day/night, colour temperature and intensity; fast / balanced / presentation
  quality; high-resolution image export; good performance on normal desktops.
- Clearance and design checks (furniture vs walls/objects, door swings, blocked windows and exits,
  hallway, appliance/refrigerator/cabinet/drawer, toilet, shower, stair headroom, ceiling, service
  access, electrical panel working space, HVAC and plumbing access) shown in 2D and 3D with
  navigation to the location, classified as geometric conflict, manufacturer clearance,
  recommendation, jurisdiction requirement or engineering review; regulated values only with
  verified references.
- Interior changes update the takeoff and cost model (walls → framing, drywall, insulation,
  fasteners, compound, tape, paint, base, trim, labour; kitchens; bathrooms); furnishings in an
  optional separate budget, included or excluded from the construction budget.

## Providers, credentials and access (§16–22)

- Web-based credential management for every provider (API key, client id/secret, OAuth, account
  number, store/branch, endpoint), only the fields each provider uses; test, enable/disable,
  replace, remove; allowed users, groups and roles; usage and spending limits; schedules; audit.
- Provider classes: public free (anonymous where terms allow, rate limited), free account
  required, private administrator provider (denied unless granted), personal (owner only, shared
  only through an authorised group), organisation (members only; never across organisations).
- Roles: anonymous, registered user, designer, contractor, project manager, organisation
  administrator, system administrator, custom roles. Permissions: discover, search, view
  specifications, view standard price, view negotiated price, live lookup, refresh prices, run
  sync, import, export, use AI, manage credentials, manage access, view usage, configure limits;
  assigned by user, group, role, organisation or project. Enforced on the server for API calls,
  modified requests, background jobs, shared links, reports, exports, caches, search, comparisons,
  price history, subscriptions and error messages; no leakage through derived totals.
- Bring your own key: personal integrations for pricing, AI, retail, manufacturer, contractor
  and barcode accounts; isolated; visible credential-source indicator (public / personal /
  organisation / administrator); never a silent fallback to administrator-funded credentials;
  test, replace, delete, own usage statistics.
- Credential storage: authenticated encryption (AES-256-GCM) with a maintained library; master
  keys outside the database, Git and web directories; key rotation and encrypted backup recovery;
  never plaintext in browser storage, Git, logs, audit logs, error reports, reports, API
  responses, exports or unencrypted backups; masked identifiers only; HTTPS for remote entry;
  optional re-authentication for sensitive changes; audit without secret values.
- Usage and financial protection: global, provider, per-user and per-organisation spending
  limits; daily, monthly and concurrent request limits; rate limiting; warnings; hard cut-off;
  automatic suspension; emergency "disable all paid services"; paid services off until
  configured; limits atomic across concurrent requests and workers; expected cost reserved
  before a paid request; no uncontrolled retries; dashboard (today, month, provider, user,
  expenses, remaining quotas, failed, blocked, rate-limited, history charts); caching and
  de-duplication; provider storage terms respected; no charges during development.
- Public experience: anonymous visitors can design (2D, 3D, interior, generic furniture), use
  public product records, quantities, manual prices, free searches, local saving and basic
  PDF/DOCX export, but never administrator-funded APIs, private supplier or contractor pricing,
  private AI, other users' projects, private catalogs, admin controls, purchase history or
  credentials. Administrators choose the public feature set. Public reports and searches are
  protected against resource exhaustion. The development server is not exposed publicly without
  explicit authorisation.

## Acceptance and development (§23–24)

- Automated tests for every item listed in §23, including credential isolation, anonymous and
  restricted access, spending limits, unauthorised export prevention, restricted price
  disclosure, encryption, deletion, backup restore and simultaneous users.
- A synthetic multi-container home with at least 16 containers, multiple floors, bedrooms and
  bathrooms, two kitchens, furniture, appliances, electrical, plumbing and HVAC systems, interior
  and exterior finishes, and a complete sample documentation package. Synthetic test prices are
  labelled and never presented as commercial data.
- Separate progress indicators: interior design, furniture library, real product models,
  document generation, PDF, DOCX, Excel, provider management, credential security, provider
  permissions, API usage monitoring. Development, testing and release readiness stay separate.
