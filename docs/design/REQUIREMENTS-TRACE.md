# Requirements trace — product intelligence, pricing, takeoffs and procurement

Source: the owner's *Additional Master Requirements* (S1–S10, 2026-12-13), restated as mandatory
on 2026-12-13, with the matching parts of the Master Development Directive (D2, D3, D4, D5, D8).
This table is the cross-reference that keeps work from being duplicated.

Column meanings:
- **Exists**: built before 2026-12-13.
- **Built**: in `packages/catalog` (F1, plus the start of C1).
- **Phase**: where the remaining work sits in ROADMAP.md.

"Logic" means tested domain code with no UI or persistence yet.

## S1 — Real product database

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Every home category (containers to tools) | Generic opening, wall and furniture types in `model/v4/catalog.ts` (design symbols, not products) | Category tree (16 top-level, 80+ leaves) with key specs per leaf | C1 for UI | — |
| Standardised fields (manufacturer, brand, model, GTIN, specs, dimensions, certifications, documents, warranty, installation, images) | — | Product schema with per-claim sources; GTIN check digits; spec registry with units | C1 storage and editing | F2 database |
| Real records, no fake entries | — | **ENERGY STAR mapper (heat pumps, water heaters) with sourced snapshots**; synthetic test data flagged and excluded | C1: scheduled import, more datasets (DOE, WaterSense), manual entry of FL approval or NOA data | F2 jobs; owner choice of sources |
| Multi-supplier per product | — | Offer = product × supplier × sell unit | P1 | F2 |

## S2 — Product-to-design integration

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Select an actual product for a component (window, door …) | Openings with type, size and sill; wall-hosted (ADR 0014) | **C2 first slice**: selections in the design file, commands, editor entry from data sheet | C2: catalog picker | C1 service (F2) |
| Validate product dimensions against the opening; never silently resize | — | `checkFit`; live re-check on every change; `product-fit` warning with choices; editor shows the fit | — | — |
| Schedules (door, window, fixture, appliance) auto-populate | Takeoff v1 counts openings by type | Door and window schedule (`openingSchedule`, Quantities panel) | C2/T1: fixtures and appliances; exports | — |
| Framing and installation quantities from the selected product | Takeoff v1 (allowance-labelled) | Purchase maths | T1 | C2 |
| Shopping list and budget update | — | Purchase and order totals | P2 | T1, P1 |

## S3 — Alternatives engine

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Exact replacement vs approximate alternative | — | `findAlternatives`: exact, equivalent, approximate, ineligible with listed differences | C2 UI | — |
| Never recommend a cheaper product that fails requirements | — | Requirement gate first; unknown = ineligible | — | — |
| User approval before replacing; recalculate after | — | — (proposal only) | C2 (undoable command), T1 (recompute) | — |

## S4 — Supplier pricing

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Current and previous price, history | Legacy allowances only ("unsourced placeholder") | Observations, `currentPrice`, `priceHistory`, `priceChange` | P1 UI and alerts | F2 |
| Availability, delivery, tax, minimums, bulk discounts, verification timestamp | — | Availability on observations; `DeliveryQuote`, `TaxRate`; min order and increments; price breaks; `observedAt` and expiry | P1 | F2 |
| Auto-refresh only where authorised | — | Live basis requires adapter and expiry | P1 adapters | Owner accounts and terms (SUPPLIER-SOURCES.md) |
| Manual quotes, uploads, CSV, overrides | — | Quote, user and catalog bases; CSV import | P1 UI; F2 file storage | F2 |
| Never invent prices, stock or specs | Enforced by "No price" in the editor | Schema evidence rules; gaps instead of zero | — | — |

## S5 — Geometry-driven takeoffs

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Windows, doors, walls, bathrooms, roofs with formula, units, source geometry and assumptions | Takeoff v1: container shells, openings, walls, floor areas, with formulas, but no full provenance | Purchase step (waste → packs) | **T1** `QuantityRecord` + assemblies | C2 for product-specific quantities |
| Dependency tracking, design revision, confidence | Store change stream; `preliminary-engineering` class | — | T1 | — |

## S6 — Procurement

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Shopping lists grouped by supplier, category, phase, system, floor, location | — | — | P2 | T1, P1 |
| POs, statuses, receipts, invoices | — | Data model designed (DATA-MODELS §7b, schema.sql) | P2 | F2 |
| Single-supplier vs split purchasing on delivered cost | — | `compareBaskets` | P2 UI | P1 data |

## S7 — Cost model

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| All cost categories, labour, permits, contingency | Legacy allowance categories | `CostCategory` list designed | P2 | F2 |
| Budget vs actual, scenarios | — | Designed (Budget, LedgerEntry, Scenario) | P2 | F2 |

## S8 — Data quality

| Requirement | Exists | Built | Phase | Dependencies |
|---|---|---|---|---|
| Levels: verified manufacturer, verified supplier, imported, user, AI-suggested, unverified | — | `verificationSchema`; weakest-level rule | C1 UI badges | — |
| AI data never silently verified | — | Schema forbids it (ADR 0019) | A1 | — |
| Stale prices and unavailable products flagged | — | `isStale`, price state, availability status, product status | C1, P1 UI | — |

## S9 — Acceptance test project and 10 checks

Tracked in ROADMAP.md §4. Sourced records plus a synthetic project now drive
`packages/catalog/test/acceptance-sourced.test.ts`.

## S10 — Schema chain and order of work

| Link | Model | Built |
|---|---|---|
| Project → Geometry | `Design` (model v4), revisions in the store | ✔ (client); server revisions F2 |
| Geometry → Architectural components | Entities (openings, walls, stairs, rooms) with stable ids | ✔ |
| Components → Assemblies | `AssemblyBinding` (DATA-MODELS §2b.4) | T1 |
| Assemblies → Products | `ProductSelection` per component or assembly slot | C2 |
| Products → Suppliers → Prices | Offer, PriceObservation | ✔ logic |
| → Material takeoffs | `QuantityRecord` | T1 |
| → Purchase orders → Actual costs | PO, POLine, Receipt, Invoice, LedgerEntry | P2 |

## Gaps and architectural changes found by this cross-reference

1. **Product identity needed two rules** that the first design lacked, both found in real data:
   - systems certified as outdoor + indoor combinations;
   - model-family listings with wildcards.

   Both are implemented; ADR 0017 is amended.
2. **Component ↔ product link must survive edits**: selections key on the entity's stable id
   and are re-validated (fit) on every change to that entity. A deleted entity orphans its
   selection visibly (DATA-MODELS §2b.1).
3. **Supplier terms constrain features**: ABC Supply's aggregator terms forbid price-comparison
   tools, so comparisons may use only data the owner is entitled to (own-account APIs, quotes,
   files). Every adapter therefore records the terms accepted.
4. **Backend is the main dependency** for S4, S6 and S7 persistence, files, jobs and multi-user
   use: F2 needs ADR 0018 decided and PostgreSQL installed.
