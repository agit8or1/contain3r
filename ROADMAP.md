# Contain3r Product Roadmap

Status: **Approved by the owner 2026-12-13** (development sequence §3; backend TypeScript/Node per
ADR 0018; PostgreSQL per ADR 0021). Progress is computed from `docs/status/acceptance.json`
(About → Development status, or `npm run status`).
This roadmap implements the *Contain3r Master Development Directive* and its *Additional
Master Requirements* (product intelligence, pricing, takeoffs, procurement), both 2026-12-13.
It replaces the earlier roadmap; that roadmap's phase numbers still appear in older reports
(mapping in §5).

Effort figures are rough ranges for **one experienced full-stack developer working with AI
assistance**, in focused weeks. They are re-estimated at the end of each phase.

## 1. Ground rules for every phase

Each phase:

1. starts from a local Git checkpoint tag (`checkpoint/pre-<phase>-YYYYMMDD`);
2. delivers one coherent feature group, with automated tests;
3. re-runs every existing suite (lint, types, unit, E2E, perf, audit) and builds the app;
4. is checked in the browser (screenshots in `docs/screenshots/<phase>/`);
5. updates the docs, CHANGELOG and this roadmap;
6. ends with a report: completion %, features, tests run/passed/failed, known issues,
   performance, checkpoint, next phase.

A feature that is mocked or shows placeholder data is reported as **not done**. No product,
specification, price, availability, tax rate or engineering value is invented, in code, test
fixtures shown to users, or demo data. Test fixtures that are not real are marked
`synthetic: true` and the app refuses to display them outside tests.

The GitHub repository is public. Releases are published only with the owner's approval. There is no
connection to the original Oasis repository (its remote was removed on 2026-12-13; the import point is tag `oasis-original-import`).

## 2. Where we started (baseline, 2026-12-13)

This table is the starting point, not today's state: `npm run status` prints it, and the [README](README.md) shows it.

See [docs/BASELINE-2026-12-13.md](docs/BASELINE-2026-12-13.md).

| Area | State |
|---|---|
| 2D/3D designer | **Strong.** Editor with 2D plan, interactive 3D, split view, levels, rooms, wall-hosted openings, stairs, snapping, undo, IndexedDB projects, vector SVG/PDF plans; tested to 1,000 containers |
| Component library | **Thin.** Containers, 6 opening types, walls, 32 furniture pieces, decks/patios/stairs/roofs. No railings, balconies, garage doors, cabinets, fixtures, appliances, MEP devices, ceilings, flooring as objects |
| Product catalog | **None.** First domain slice (this phase) in `packages/catalog` |
| Pricing | **None real.** Legacy "unsourced placeholder allowances" only (ADR 0002) |
| Takeoff | **Counts only** (containers, openings, wall length, areas) with an incremental engine |
| Assemblies, MEP, codes, structure, costing, procurement, construction mgmt, AI | **None** (structure: geometric screening overlay only) |
| Backend, database, auth | **None.** Browser-only app. No PostgreSQL or Docker on the dev host |

## 3. Proposed development sequence

Dependencies first, so each phase builds on tested foundations. Directive phase numbers are in
brackets (D = master directive, S = additional requirements).

```
F1 Domain foundation ─┬─► F2 Platform backend ─┬─► C1 Catalog & data quality ─► C2 Product-to-design ─┐
                      │                         │                                                     │
                      └─► T1 Takeoff v2 & assemblies ─► T2 Building systems (MEP) ─────────────────────┤
                                                                                                       ▼
                                 P1 Supplier pricing ─► P2 Procurement & cost model ─► M1 Construction mgmt
                                                                                                       ▲
                      D1 Designer completion (component library, versions, measure) ───────────────────┤
                      E1 Structural coordination ─► R1 Codes, zoning, permits ─────────────────────────┤
                                                                                     A1 AI assistant ◄─┘
Cross-cutting in every phase: security, performance, UX (D10, D11), testing (D12)
```

### F1 — Domain foundation for catalog, pricing and quantities · **domain package built 2026-12-13, awaiting owner review** · 2–3 weeks
[D2, D3, D4 data models; S1, S2, S3, S4, S8, S10]

Framework-free TypeScript package `packages/catalog`, usable in the browser, in tests and on a
server. Design: [docs/design/DATA-MODELS.md](docs/design/DATA-MODELS.md).

- Units with exact definitional conversions; sell units with sourced coverage.
- Product, spec claims, certifications, identity/equivalence (ADR 0017), data-quality levels (ADR 0019).
- Offers, price observations with seven bases and derived *historical* state (ADR 0016),
  `describePrice`, tax and delivery records.
- Purchase calculation (waste → sell units → package rounding → minimums → breaks).
- Requirement checks, supplier comparison, alternatives classification, opening fit check.
- Deterministic search with a plain-language query parser.
- CSV price/catalog import with column mapping and per-row errors.

**Acceptance:** schema tests reject a price without its basis evidence, a quote without
validity, an AI-suggested claim marked verified; purchase maths matches hand-worked examples;
a cheaper product that fails or cannot prove a requirement is never ranked eligible; `-0`/float
edge cases and missing data yield explicit gaps, never zero; ≥ 95 % line coverage of the package.

**Result (2026-12-13):** all acceptance points covered by 59 tests in `packages/catalog/test`
(~99 % lines, ~95 % branches), including property tests for unit round-trips and pack rounding.
Not in F1: UI, persistence, real data — those are C1/C2/P1 and need F2 and authorised sources.

### Owner restatement (2026-12-13)

The Product Intelligence, Supplier Pricing, Material Takeoffs and Procurement requirements
(S1–S10) are mandatory. They are cross-referenced in
[docs/design/REQUIREMENTS-TRACE.md](docs/design/REQUIREMENTS-TRACE.md). Supplier and data
sources are in [docs/design/SUPPLIER-SOURCES.md](docs/design/SUPPLIER-SOURCES.md),
verification rules in [docs/design/VERIFICATION.md](docs/design/VERIFICATION.md) and the
database draft in [docs/design/schema.sql](docs/design/schema.sql). These findings moved into
the plan:
- C1 starts with public certification datasets. The ENERGY STAR mapper and snapshot script are
  done; manual entry of FL Product Approval and NOA data follows.
- P1 adapters are limited to own-account APIs (ABC Supply single-customer, Beacon, Ferguson),
  quotes and price files. Big-box retail has no legitimate self-serve API and will not be scraped.
- Supplier terms are part of each adapter's configuration (ABC's aggregator terms forbid price
  comparison).

### F2 — Platform backend, database and accounts · 4–6 weeks · **built and installed 2026-12-13 (0.5.0-dev, Build 5)**
[D0 architecture, D10 security; S10 schema]

API service, PostgreSQL schema for the whole chain (projects → revisions → components →
assemblies → products → suppliers → prices → quantities → purchase orders → actual costs),
migrations, accounts (Argon2id), project roles, audit log, design version history, file storage,
background jobs, import batches, backups, rate limiting. The browser app keeps working offline
and syncs when a server is configured.

**Decisions needed:** backend language (ADR 0018 proposes reconsidering ADR 0001) and how
PostgreSQL is provided on the host (it needs root to install).

**Acceptance:** route × role authorisation matrix test, deny by default; restore from backup
reproduces projects and files (hash check); migrations up/down tested; OWASP ASVS L2 items for
auth/session/access control documented.

### C1 — Product catalog and data quality · 4–6 weeks · **in progress (0.6.0-dev)**
[D2, D11 "Product Catalog"; S1, S8]

Built 2026-12-13 (0.6.0-dev):
- Six real ENERGY STAR datasets mapped and tested on recorded real records: heat pumps, water
  heaters, dehumidifiers, ventilating/bath fans, ceiling fans, storm windows. A live rehearsal of
  the full recommended import read 14,349 records with no errors in about 33 s.
- Administrator preset that records who accepted the terms, with a weekly refresh.
- Search by name, UPC/GTIN, manufacturer + model, SKU and category, plus spec ranges with unit
  conversion and fit to an opening.
- Finding: no authorised open dataset of primary windows or doors exists. ENERGY STAR lists only
  storm windows; NFRC data is copyrighted; Florida Product Approval is lookup-only. Real door and
  window records therefore come from data sheets (user level, with source) or supplier files.

Remaining: specification documents on products (cat-7), a comparison screen, browser forms for
quotes and price files (sup-4).

Catalog service and UI (search, filters, compare, product page with sources and verification
level), imports (CSV/XLSX catalogs, manufacturer data sheets entered with their document,
authorised feeds), verification workflow and staleness, category tree covering every category
in both directives, PostgreSQL full-text and range search.

**Started 2026-12-13:** mapper for public ENERGY STAR heat-pump and water-heater datasets, a
snapshot script, and sourced acceptance tests. Next: DOE CCD and WaterSense datasets, manual
FL Product Approval and NOA entry with second-person verification.

**Real data:** the catalog starts empty. Records come only from sources the owner authorises
(supplier price files and quotes, manufacturer documents, licensed or partner feeds). A
"reference project" product set is built from those sources for acceptance tests.

**Acceptance:** search for the directive's example ("impact-rated sliding glass door, about
72 × 80 in, Florida coastal") returns only products with sourced impact and approval claims,
with source links; AI-suggested data never shows as verified (test); stale and discontinued
flags appear.

### C2 — Product-to-design integration · 4–6 weeks · **first slice built 2026-12-13**
[S2, S3; D1 components]

Select a real product for windows and doors (then fixtures, appliances, cabinets, HVAC, lights
as they enter the component library); fit validation against the opening (no silent resizing);
window/door schedules; alternatives (exact, equivalent, approximate, ineligible) with approval;
the selection drives quantities, shopping list and budget.

**Acceptance:** S9 tests 1, 2, 5 (selection, dimension match, substitution recalculates).

**First slice (2026-12-13):**
- Selections in the design file, keyed by stable entity id, with a product snapshot.
- Select, replace and clear commands, all undoable; replacement is explicit.
- Live fit re-check and warnings; orphaned selections.
- Door and window schedule.
- "Enter product from data sheet" in the editor (user-entered level).

Covered by the unit and browser tests. **Catalog picker built (0.6.0-dev):** choose a door or window from
the shared catalog, filtered to what fits the opening; data-sheet entries can be added to the
shared catalog. Remaining: alternatives UI with approval, product-driven quantities (T1).

**Acceptance (2026-12-13 detail):**
- A selection on an opening survives move, resize, undo/redo and save/open.
- Fit is re-validated on every change, and a mismatch raises a warning with the three choices.
- Deleting the entity orphans the selection visibly.
- A replacement happens only through an explicit, undoable command, and only for an eligible
  alternative.
- Door, window and equipment schedules list the product, its source and verification level,
  and "No price" where no price exists.

### T1 — Takeoff engine v2 and assemblies · 6–8 weeks · **first slice built 2026-12-14 (0.8.0-dev)**
[D4, D5; S5]

Facts from geometry (wall faces net of openings, room floors/ceilings, roof surfaces with pitch
and overhang, opening perimeters), assembly library and editor (exterior/interior walls,
container floor/roof, window and door installation, roofs, decks, foundations, bathrooms),
`QuantityRecord` with formula, sources, units, waste, rounding, confidence, revision;
dependency-tracked incremental recompute; engineering-dependent items separated.

**Acceptance:** ≥ 25 golden fixtures worked by hand and independently checked (wall drywall,
studs/track, insulation, window install, door, roof area with pitch, bathroom); design edit
changes exactly the affected records (S9 test 3); incremental = full recompute.

Built (0.8.0-dev): facts, 17 assemblies, `QuantityRecord`, the formula language, dependency-
tracked incremental recompute, 32 independently checked golden fixtures and the takeoff view
in the editor (MATERIAL-ESTIMATING.md §5–§8). Open: an editor for assembly parameters and
assemblies (overrides exist in the engine), tile setting materials and adhesives, rooms and
ceilings outside containers, kitchens and cabinets, MEP (T2), connection to the purchase step
and estimates (P2).

### T2 — Building systems: electrical, plumbing, HVAC · 6–8 weeks
[D1 components, D4; S5 bathroom]

Device/fixture/equipment components bound to products, circuits and runs, fixture units, HVAC
zones and equipment, screening-only load estimates ("not Manual J", "not a load calculation").

### P1 — Supplier pricing · 5–7 weeks · **manual workflow in the browser built 2026-12-14 (0.7.0-dev)**
[D3; S4]

Adapters: manual quote, catalog/CSV upload, invoice capture, licensed reference data (owner
choice), retailer/distributor partner APIs **only when authorised**. Scheduled refresh where
allowed, price history, previous/current price, alerts, staleness, availability, tax by
jurisdiction from a cited source, delivery quotes, minimums, bulk/contractor breaks, ZIP-based
supplier comparison for Northeast Florida.

**Acceptance:** S9 tests 4, 6, 8, 9; adapter contract tests offline on recorded fixtures; no UI
path shows a price without basis, date and source (crawl test).

Built (0.7.0-dev): quotes, user prices, price files with dry-run check, price history, import
history, ZIP-specific prices and the side-by-side comparison, in the browser
(SUPPLIER-INTEGRATIONS.md §1a). Every priced cell of the comparison is checked for basis, date
and source in `tests/e2e/server.spec.ts`. Open: delivered-cost basket screen (proc-1), prices
flowing into estimates (S9 test 4, needs T1 quantities), tax rates from a cited source, alerts.

### P2 — Procurement and project cost model · 5–7 weeks
[D8; S6, S7]

Shopping lists grouped by supplier, category, phase, system, level and location; single-supplier
versus split comparison on delivered cost; purchase orders, statuses, order numbers,
deliveries, receipts, invoices; project estimate with all cost categories (labour, contractors,
engineering, architecture, permits, inspections, crane, delivery, tax, contingency);
scenarios; budget versus actual; CSV, XLSX and PDF exports.

**Acceptance:** S9 tests 6, 7, 10; ledger append-only (constraint test); export round-trip keeps
product, quantity and pricing details.

### D1 — Designer completion · 4–6 weeks (can run alongside F2–C2)
[D1]

Component library with real dimensions (railings, balconies, garage doors, cabinets,
countertops, kitchens, bathrooms, closets, appliances, lighting, plumbing fixtures, HVAC and
electrical devices, ceilings, flooring), measurement tools, camera presets, interior/exterior
views, version history UI, irregular footprints, commercial/garage/accessory building types,
remaining Phase 3 items (elevations/sections, DXF, stair openings, custom floor heights).

### E1 — Structural and engineering coordination · 4–6 weeks
[D6]

Castings, stacking, joins, openings, reinforcement, beams/headers, columns, roof and floor
loads as *inputs*, foundations, connections, load paths. Four labelled levels: geometric,
preliminary check, verified calculation (engineer-entered), professional approval
(document attached). Engineering review checklist with missing inputs.

### R1 — Building codes, zoning and permits (Florida, Jacksonville first) · 6–10 weeks + upkeep
[D7]

Rule packs with jurisdiction, edition, source URL, section, effective date, applicability,
required inputs, result, explanation, professional-review flag; FBC 8th/9th edition by
application date; zoning (setbacks, coverage, height) kept separate from building code; FEMA
flood and wind lookups with source and date; permit checklists.

### M1 — Construction management · 5–7 weeks
[D8]

Timelines, sequencing, contractor assignments, inspections, deliveries, progress, change orders
from design diffs, document library.

### A1 — AI assistant · 4–6 weeks
[D9]

Provider-neutral gateway (local or cloud); tools over the real project model, catalog and
prices; proposals that need confirmation before any design or product change; never a source of
prices, specs, code requirements or engineering values.

## 4. Acceptance test project (S9)

A reference project grows with the phases: a large multi-container, multi-level residence with
several bathrooms and kitchens, several door/window types, two roofing systems, two HVAC systems,
electrical and plumbing, interior and exterior finishes. Its geometry fixture is built in C2 (`tests/support/`);
products and prices are attached only from authorised sources. The ten S9 checks are tracked
here:

| S9 check | Phase | Status |
|---|---|---|
| 1 Real catalog products selectable | C1, C2 | six ENERGY STAR datasets import; doors and windows chosen from the shared catalog by fit (0.6.0-dev) |
| 2 Product dimensions validated against openings | C2 (fit logic in F1) | logic in F1 |
| 3 Quantities update after design changes | T1 | met: an edit changes exactly the affected quantity records (0.8.0-dev) |
| 4 Supplier prices update estimates | P1 | not started |
| 5 Substitutions recalculate quantities | C2, T1 | met for doors and windows: the product's rough opening drives its quantities (0.8.0-dev) |
| 6 Delivery and tax included | P1, P2 (maths in F1) | logic in F1 |
| 7 Shopping lists accurate | P2 | not started |
| 8 Missing supplier data clearly identified | F1 → P1 | logic in F1 |
| 9 Unverified prices never shown as verified quotes | F1 → P1 | logic in F1 |
| 10 Exports keep product, quantity and pricing details | P2 | not started |

## 5. Earlier roadmap (history)

| Earlier phase | Content | Status | Now part of |
|---|---|---|---|
| 0 Audit | Legacy audit, harness, docs | done | — |
| 1 Stabilise | Legacy fixes, monorepo, rebrand | done (`phase-1-complete`) | — |
| 2 Editor core | Model v4, store, 2D editor | done, approved (`phase-2-complete`) | D1 |
| 3 3D editor | Interactive 3D, rooms, vector plans | part 1 done (`phase-3-3d-editor`) | D1 |
| 4 Backend | FastAPI, PostgreSQL | not started | F2 |
| 5 Takeoff | Assemblies | not started | T1 |
| 6 Pricing | Suppliers | not started | P1 |
| 7 Building systems | MEP | not started | T2 |
| 8 Code screening | FL rules | not started | R1 |
| 9 Construction mgmt | CM | not started | P2, M1 |
| 10 AI | Assistant | not started | A1 |
| 11 Drawing sets | Sheets | vector plans done | D1 |

Totals for the remaining sequence: roughly **60–90 developer-weeks**. F1 → C2 → T1 → P1 → P2
(the product-to-purchase core) is roughly **30–45 weeks**.
