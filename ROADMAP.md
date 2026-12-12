# Contain3r Roadmap

Status: **Proposed. Awaiting owner approval.** Phase 0 is complete.
Effort figures are rough estimates for **one experienced full-stack developer
working with AI assistance**, in focused weeks. They are planning ranges, not
commitments, and will be re-estimated at the end of each phase.

Priority: **P0** = required before anything else ships · **P1** = core product ·
**P2** = important · **P3** = later.

## Dependency graph

```
P0 Audit ✔
  └─► P1 Stabilize & Foundation
        ├─► P2 Editor Core (2D + model) ─┬─► P3 3D Editor
        │                                 ├─► P5 Takeoff Engine ─► P6 Pricing ─► P9 Construction Mgmt
        │                                 ├─► P7 Building Systems (E/P/M) ─┘
        │                                 └─► P8 Code Screening (needs P4 for GIS)
        └─► P4 Backend & Persistence ─────────┘
P10 AI-Assisted Design (needs P2, P5, P8) · P11 Drawing Sets & Reports (needs P2, P5, P8)
```

---

## Phase 0 — Audit ✔ (complete, 2026-12-12)

- Deliverables: [docs/AUDIT-PHASE1.md](docs/AUDIT-PHASE1.md), the audit harness in `tests/audit/`, and the documentation set.
- Exit criteria met: every feature tested, findings recorded with evidence.

## Phase 1 — Stabilise and foundation ✔ (complete, 2026-12-12) · **P0** · 2–3 weeks · Complexity: Medium

> Delivered on branch `phase-1-stabilize`; see [docs/CHANGELOG.md](docs/CHANGELOG.md).
> Owner decisions (2026-12-12, "accept recs"): Python/FastAPI backend (ADR 0001),
> legacy prices relabelled as editable placeholder allowances (ADR 0002), rebrand with
> attribution and Oasis CTAs replaced by an About dialog (ADR 0003), licensed cost data
> deferred to Phase 6.
> Deviations: npm workspaces instead of pnpm (ADR 0004); Vite deferred to Phase 2 because there
> is no `apps/web` yet; baseline tag is `checkpoint/legacy-baseline-20261212`, not
> `legacy-v2-baseline`.

**Goal:** fix the critical defects in the legacy app without changing what it
does, and lay down the tooling every later phase depends on.

| # | Task |
|---|---|
| 1.1 | Git checkpoint tag `legacy-v2-baseline`; move the app to `legacy/` and keep serving it at `/` until Phase 2 parity |
| 1.2 | Fix vendored script paths to relative URLs (restores file:// use); self-host the Inter font; delete unused html2canvas |
| 1.3 | Fix the security issues: escape all `innerHTML` interpolation (or build DOM nodes); validate loaded and autosaved JSON with a schema; on invalid autosave, keep a backup copy and start clean instead of crashing |
| 1.4 | Fix the data bugs: recompute floor elevations on every change; clamp openings to their host side; commit property edits to history and autosave; push no history on a click without movement; dispose 3D resources; fix grid bounds; stop PDF export from changing the user's zoom; fix the PDF BOM so its lines add up to the total |
| 1.5 | Monorepo scaffold (npm workspaces — ADR 0004, TypeScript strict, Vite, Vitest, Playwright, ESLint/Prettier, GitHub Actions or a self-hosted CI script) |
| 1.6 | **Price policy (owner decision):** (a) relabel the legacy prices as *"Unsourced placeholder allowances (from original tool)"*, make them editable and exclude them from any "estimate" wording; or (b) remove them and show "No price". Recommendation: (a), because it preserves existing functionality and complies with the price rule |
| 1.7 | `packages/model` v0: Zod schema for the legacy v2 file format, plus an importer with property tests |
| 1.8 | Rebrand to Contain3r with an attribution notice (owner decision on Oasis CTA links); correct the README licence statement |

**Acceptance tests**

- All 14 failing audit checks in `tests/audit/audit.js` pass, and the 7 passing checks still pass.
- New Playwright E2E tests cover every row of the feature inventory (AUDIT §2).
- Loading the `evil.json` fixture does not execute script; a corrupt autosave loads an empty project and shows a recovery notice.
  *As delivered:* an autosave whose root cannot be read loads an empty project. An autosave with some
  invalid items keeps the valid ones. In both cases a backup copy is kept and a notice is shown
  (audit checks `bug.unknown-type-autosave-bricks-app` and `sec.unreadable-autosave-recovers`).
- The app works from `file://` and with the network fully blocked.

**Done when:** CI is green on main; `docs/CHANGELOG.md` updated; the tag
`phase-1-complete` exists.

## Phase 2 — Editor core: model, commands, 2D · **P1** · 6–9 weeks · Complexity: High

> **Status (2026-12-12): implemented locally on branch `phase-2-editor-core`, awaiting owner review.**
> All acceptance criteria below are met and tested; see docs/PHASE2-REPORT.md for the feature
> report, deviations (docking panels, polar snap, vector PDF, walls splitting spaces) and known issues.

**Depends on:** P1.

| Work item | Notes |
|---|---|
| Parametric container specs | 10/20/40/45, std/HC, ISO 668 external dimensions, custom dimensions, per-spec interior data with source |
| Command system | Zustand + Immer patches, undo/redo, autosave to IndexedDB with multiple projects |
| Canvas 2D renderer | Display list, R-tree spatial index, culling, dirty redraw |
| Snapping | Corners, castings, faces, grid, ortho/polar |
| Editing | Multi-select, groups, align, typed dimensions |
| Container operations | Combine (wall removal), stack, offset, collision and support validation |
| Levels | With underlay of the level below |
| Spaces | Room detection, use types, net areas |
| Professional UI shell | Docking panels, light/dark themes, SVG icons, status bar |
| Legacy v2 import | 100% of legacy features reachable in the new editor (parity checklist) |

**Acceptance tests and measurable criteria**

- **Performance budgets** (reference machine documented in TESTING.md, CI perf job):
  - Drag at 250 containers: p95 frame ≤ 16 ms.
  - Drag at 1,000 containers: p95 ≤ 33 ms.
  - Open a 1,000-container project in ≤ 2 s.
- **Geometry:** property-based tests show adjacency, support and collision symmetric and translation/rotation-invariant (≥ 10,000 generated cases per CI run).
- **Accuracy:** a 10 × 20' end-to-end row measures 198'-9" (ISO length), to within 1/16".
- **Parity:** every legacy demo and fixture file imports, renders, and gives identical container, opening and wall counts.
- **Accessibility:** axe-core reports zero serious or critical violations on all panels.

## Phase 3 — 3D editor · **P1** · 4–6 weeks · Complexity: High

**Status (2026-12-12):** approved by the owner and in progress on `phase-3-3d-editor`. Done:
interactive 3D editing, split view, levels, section box, walk mode, structure overlay, rooms,
wall-hosted openings, stairs, wall snapping, vector SVG/PDF sheets, 3D perf suite. See
`docs/PHASE3-REPORT.md` for evidence and what remains.

**Depends on:** P2.

Work: Three.js ES-module upgrade, instanced container shells, per-container
merged geometry with dirty rebuild, explicit resource disposal, BVH picking,
move/rotate gizmos with snaps, section box, level isolation, walk mode, and
camera and shadow bounds derived from the scene.

**Acceptance tests**

- 500 containers: ≥ 30 fps orbit on the reference machine; draw calls ≤ 300.
- GPU geometry count stays constant (±1%) after 1,000 random edits.
- Selecting in 3D selects the same entity in 2D and in the inspector (E2E).
- 2D/3D consistency suite: for every element type, 3D bounding boxes match the 2D footprint within 1 mm.

## Phase 4 — Backend and persistence · **P1** · 4–6 weeks · Complexity: Medium-High

**Depends on:** P1 (can run in parallel with P2/P3).

Work: FastAPI service, PostgreSQL+PostGIS, Alembic migrations, OpenAPI and a
generated TS client, accounts and sessions, project roles, design version
history, file storage, Procrastinate worker, Docker Compose, backup and restore
scripts, sync between offline (IndexedDB) and server.

**Acceptance tests**

- `docker compose up` on a clean Linux host gives a working instance in ≤ 10 minutes, following DEVELOPMENT.md only.
- An authorisation matrix test (every route × every role) passes, with deny by default.
- Restoring from backup on a fresh host reproduces projects and files byte-for-byte (hash check).
- OWASP ASVS L2 checklist items for authentication, sessions and access control are documented as met.

## Phase 5 — Takeoff engine · **P1** · 5–7 weeks · Complexity: High

**Depends on:** P2; P7 for the MEP lines.

Work: the facts document, assembly DSL and evaluator, an assembly library for
the categories in MATERIAL-ESTIMATING.md §4.1–4.10 and §4.14–4.16, incremental
recompute in a Web Worker, confidence classes, and an engineering-required
issue list.

**Acceptance tests**

- ≥ 25 golden fixtures with hand-calculated expected quantities, independently reviewed. The engine must match exactly after rounding.
- Incremental recompute equals full recompute for 1,000 random edit sequences.
- A single edit at 250 containers recomputes in ≤ 50 ms (worker-side).
- 100% of lines carry formula, inputs, assembly version and class (schema-enforced).

## Phase 6 — Pricing and suppliers · **P1** · 4–6 weeks · Complexity: Medium-High

**Depends on:** P4, P5.

Work: the supplier data model, the manual-quote, price-file and invoice
adapters, one licensed `reference` adapter (owner choice), SKU matching, price
history, taxes from a cited table, local comparison and purchase-split
optimiser, and status badges everywhere.

**Acceptance tests**

- No UI path or export shows a price without an observation record (property test over the estimate API plus an E2E crawl).
- Expired observations are excluded from current totals.
- The adapter contract test suite runs offline on recorded fixtures.
- Each total shows its status mix, and the percentages sum to 100%.

## Phase 7 — Building systems: electrical, plumbing, HVAC · **P2** · 6–8 weeks · Complexity: High

**Depends on:** P2 (P3 for 3D routing views).

Work: device and fixture libraries, the panel and circuit schedule, routed run
estimates, fixture units, HVAC zones and equipment, and a block-load *screening
estimate* labelled "not Manual J".

**Acceptance:** golden fixtures for wire, pipe and duct lengths on reference
plans; screening labels present on every HVAC load figure (snapshot test).

## Phase 8 — Code screening (Florida / Jacksonville) · **P1** · 5–8 weeks plus ongoing rule maintenance · Complexity: High (domain-heavy)

**Depends on:** P2, P4 (GIS lookups), P5 (facts).

Work: the rule schema and evaluator, a CI validator (citation fields, tests,
draft/verified status), the FBC 9th Edition residential starter pack (egress,
room size and heights, stairs and guards, smoke alarms, energy prescriptive),
FEMA NFHL and ASCE Hazard Tool lookups with caching and source display, the
Jacksonville zoning and floodplain pack, screening report and permit checklist
generation.

**Acceptance tests**

- 100% of active rules have a source, edition, jurisdiction, effective date, verifier and ≥ 2 fixtures (CI-enforced).
- The disclaimer appears in the UI and on every report page (E2E and PDF text check).
- Edition selection by application date: a fixture dated 2026-12-30 runs against the 8th Edition pack, and one dated 2026-12-31 against the 9th.
- Lookups record their source URL and retrieval timestamp. Without network access, rules degrade to `insufficient-data` and never pass.

## Phase 9 — Construction management · **P2** · 5–7 weeks · Complexity: Medium

**Depends on:** P4, P5, P6 (P8 for permit items).

Work: checklist and sequence templates, permit and inspection schedules,
purchasing workflow, deliveries, contractors, the append-only budget-vs-actual
ledger, receipt and invoice upload, change orders driven by design diffs, and
the document library.

**Acceptance:** a change order between two design versions gives the exact
takeoff delta (golden test); ledger entries cannot be edited or deleted (DB
constraint test); the receipt-to-invoiced-price flow works end to end.

## Phase 10 — AI-assisted design · **P3** · 4–6 weeks · Complexity: Medium-High

**Depends on:** P2, P5, P8.

Work: the AI gateway (Claude by default, local model optional), natural-language
to command proposals with preview and accept, layout variant generation, design
review explanations, and supplier match suggestions.

**Acceptance:** AI never mutates the model without accepting a preview (E2E);
AI-mentioned numbers are re-derived or marked unverified; the prompt-injection
test corpus passes; every feature works with AI disabled.

## Phase 11 — Drawing sets and reports · **P2** · 4–6 weeks · Complexity: Medium-High

**Depends on:** P2, P5, P8.

Work: a sheet layout with title block, vector PDF and SVG from the display
list, floor plans per level, elevations, sections, schedules (openings,
containers, rooms), the takeoff and estimate report with status columns, and
the screening report.

**Acceptance:** vector PDFs (no raster plan images) under 2 MB for the
reference project; printed scale accuracy within ±0.5% at 1/4"=1'-0".

---

## Totals and recommendation

| | Estimate |
|---|---|
| Phases 1–6 (usable professional designer and estimator) | ≈ 25–37 developer-weeks |
| All phases | ≈ 49–72 developer-weeks |

**Recommended first implementation phase:** **Phase 1 (Stabilise and
foundation).** It is low-risk, it removes the security issue and the data-loss
bugs that affect today's users, it turns the audit harness into a CI
regression suite, and it builds the schema and importer that every later phase
uses to bring legacy designs forward.
