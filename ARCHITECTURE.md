# Contain3r Architecture

Status (2026-12-13): the client side (§5–§6, §11, §13, §13a) is **built** (Phases 1–3).
The platform for the 2026-12-13 Master Development Directive and Additional Requirements is
described in **§15**. Its domain layer (`packages/catalog`) is being built. The backend (§3
rows Backend, Database, Jobs, Auth) is **not built**: the backend language is reopened in
[ADR 0018](docs/adr/0018-backend-language-reconsidered.md) (accepted 2026-12-13: TypeScript on Node) and [ADR 0021](docs/adr/0021-postgresql-and-backend-stack.md) (PostgreSQL and backend stack).
The original app is audited in [docs/AUDIT-PHASE1.md](docs/AUDIT-PHASE1.md).

## 1. Guiding principles

1. **The design model is the single source of truth.** 2D and 3D views, quantities, code screening, checklists and purchasing are all *derived* from it and recompute when it changes.
2. **Every number has provenance.** Each quantity carries its formula and inputs. Each price carries its supplier, date, location and verification status. Each code rule carries its source, edition and jurisdiction. If there is no provenance, the app shows nothing.
3. **Say what software can't know.** Values that depend on engineering are labelled *engineering-required*. Code screening is never described as permit approval.
4. **Self-hostable by default.** The whole stack runs with `docker compose up` on one machine, with no mandatory cloud service. Every external integration is optional and pluggable.
5. **Keep the legacy app working** until the new editor reaches feature parity (ROADMAP Phase 2 exit). After that it stays importable through file migration.

## 2. Why change the framework at all

The audit measured these limits in the current architecture:

| Problem (measured) | Cause | What fixes it |
|---|---|---|
| Drag is ~22 fps at 100 containers and ~5 fps at 500 | Full SVG rebuild per pointer-move | Retained-mode canvas renderer with viewport culling and dirty regions |
| 3D blank at 500 containers; GPU memory grows 48× after 50 edits | Full scene rebuild, no `dispose()`, fixed camera, shadow and ground limits | Incremental scene sync, instancing, resource ownership, camera derived from scene bounds |
| XSS from design files; app bricked by unknown type | `innerHTML` templating, no schema | Component framework that escapes output by default, plus runtime schema validation |
| Typed edits not saved or undoable; elevations stale | Ad-hoc mutation of global state | Command-based store with change events |
| No tests possible without a browser | Logic, DOM and rendering interleaved in one script | Pure domain packages tested headlessly |

A rewrite in place inside one HTML file cannot reach the required scope: 12
major feature areas with dozens of panels. The change has to be structural.

## 3. Recommended stack

| Layer | Choice | Why this, and what was rejected |
|---|---|---|
| Language | **TypeScript** (strict) for all client and domain code | Geometry and estimating bugs are mostly unit and shape errors; types catch them. Plain JS was rejected |
| UI framework | **React 19** (built with esbuild into one classic script; Vite was replaced, ADR 0006) | Largest ecosystem for complex editors (docking panels, data grids, forms); good Playwright and Vitest support. Svelte is also viable; React wins on library availability and hiring |
| App state | **Framework-free `EditorStore` + Immer patches** (Zustand dropped, ADR 0007) | Undo and redo store inverse *patches* rather than full snapshots (scales to big projects); every patch feeds the change stream that drives incremental recompute |
| 2D plan | **Canvas 2D renderer** over a shared *drawing display list* | Retained scene with spatial index (R-tree via `rbush`), culling and dirty-rect redraw. The same display list renders to **SVG/PDF vector output** for drawing sets. SVG-as-editor was rejected (measured bottleneck). PixiJS/WebGL 2D stays an option if Canvas 2D misses budget |
| 3D | **Three.js (current release, ES modules)**, imperative scene manager in a React host | `InstancedMesh` for container shells, merged per-container wall geometry rebuilt only when dirty, `three-mesh-bvh` for picking, explicit `dispose()`. react-three-fiber was rejected for the main scene: reconciling thousands of objects adds overhead and hides resource lifetimes. It may be used for small preview widgets |
| Domain core | `packages/model`, `packages/geometry`, `packages/engine` — framework-free TS | Runs in the browser for live feedback and in Node for CI, golden tests and server-side recompute |
| Schema | **Zod** schemas exported to **JSON Schema** | One definition validates input on the client, generates server (Pydantic) models, and versions file migrations |
| Backend | **TypeScript on Node.js (Fastify, pg, Zod)** — [ADR 0018](docs/adr/0018-backend-language-reconsidered.md), [ADR 0021](docs/adr/0021-postgresql-and-backend-stack.md) | One implementation of every calculation and schema shared by browser and server, so a browser estimate and a server estimate cannot diverge. Supersedes the Python/FastAPI choice (ADR 0001). A small Python worker may be added later for heavy raster GIS if needed |
| Database | **PostgreSQL 17** (PostGIS added in R1) | Relational data (prices, purchasing, checklists, users). The design document is stored as versioned, immutable JSONB revisions. Geometry columns (parcels, flood polygons) arrive with PostGIS in R1 (ADR 0021) |
| API | **REST (OpenAPI 3.1)** + server-sent events for job progress | REST suits CRUD and caching and generates typed clients (`openapi-typescript`). GraphQL was rejected: no federation need, and it adds complexity |
| Background jobs | **PostgreSQL job table** (`FOR UPDATE SKIP LOCKED`) | Price refresh, imports, backups and AI tasks without Redis or RabbitMQ, so self-hosting has one fewer service |
| File storage | Local filesystem volume behind a storage interface; optional S3-compatible (MinIO) | Receipts, invoices, permits, photos, generated drawings |
| Auth | Local accounts (Argon2id) + secure HTTP-only session cookies; optional OIDC | Project-scoped roles (§9) |
| Packaging | Docker Compose: `web` (static + reverse proxy), `api`, `worker`, `db`; optional `engine-runner` (Node) | Single-machine self-host; backups are `pg_dump` plus the files volume |
| Offline / solo mode | The web app runs standalone with IndexedDB storage when no server is configured | Keeps the original "open and design" use case; server features unlock when connected |

## 4. System overview

```
┌──────────────────────────── Browser (React SPA) ────────────────────────────┐
│  Editor shell (panels, themes)                                               │
│   ├─ 2D Plan (Canvas)   ├─ 3D View (Three.js)   ├─ Systems layers (E/P/M)    │
│   ├─ Properties         ├─ Takeoff & Cost       ├─ Code screening            │
│   └─ Construction mgmt (checklists, purchasing, budget, documents)           │
│                                                                              │
│  Store (Zustand+Immer) ──patches──► Change stream                            │
│        │                                   │                                 │
│        ▼                                   ▼                                 │
│  packages/model ─► packages/geometry ─► packages/engine                      │
│  (schema, commands)  (adjacency, rooms,    (assemblies → quantities,         │
│                       faces, supports)      rule evaluation on facts)        │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ REST + SSE (OpenAPI-typed client)
┌───────────────▼──────────────── Node API (apps/api) ──────────────────────────────┐
│ auth · projects · design versions · files · pricing · suppliers · rules      │
│ GIS (FEMA NFHL, ASCE hazard, parcels) · purchasing · budget · AI gateway     │
└───────┬───────────────────────────┬─────────────────────────┬───────────────┘
        │                           │                         │
  PostgreSQL 17             job worker (pg queue)       File storage (volume/S3)
  (JSONB designs, prices,   (price refresh, PDFs,
   ledger, rules, audit)     GIS lookups, AI jobs)
```

## 5. Domain model (packages/model)

Internal unit: **millimetres** (float64), with display in ft-in (to 1/16") or
metric. Every entity has a ULID `id`, and a `schemaVersion` sits at the document
root.

```
Project
 ├─ Site: parcel polygon (WGS84 + local CRS), true-north angle, elevation datum,
 │        setbacks, flood zone & BFE (looked up, with source), wind speed (looked up)
 ├─ Levels[]: name, elevation, floor-to-floor
 ├─ Containers[]: spec (ref or custom), level, transform (x,y,rotation any°),
 │        grade/condition, supportedBy[] (containers/foundation),
 │        modifications[] (cut-outs, wall removals, end-door handling, reinforcement refs)
 ├─ ContainerSpecs (catalog, user-extensible): nominal size 10/20/40/45, std/HC,
 │        external & internal dims, corner-casting positions, corrugation profile,
 │        tare/payload; values carry a source (ISO 668 for external dims; manufacturer for internal)
 ├─ Openings[]: host (container side or wall), offset, width, height, sill, product ref
 ├─ Walls[]: polyline, assembly ref, height (to ceiling), joins
 ├─ Spaces[] (rooms): derived boundaries + user use-type (bedroom, bath, kitchen…)
 ├─ Structure: foundation elements, connections, reinforcement members
 │        (all with status: preliminary | engineer-specified | as-built)
 ├─ Roofs[], Decks[], Stairs[] (parametric: rise/run computed from levels)
 ├─ Systems: electrical (panel, circuits, devices), plumbing (fixtures, stacks,
 │        supply), HVAC (equipment, zones, ducts/line-sets)
 ├─ Assemblies (wall/floor/roof/insulation build-ups, user-editable library)
 └─ Annotations, dimensions, sheets (drawing set layout)
```

**Commands** (e.g. `PlaceContainer`, `CombineContainers` (wall removal),
`StackContainer`, `AddOpening`) are the only way to mutate the model. Each
command validates its inputs, produces Immer patches, and declares the entities
it dirtied. This one mechanism gives undo and redo, autosave, collaboration
later, and incremental recompute.

## 6. Derived geometry (packages/geometry)

These are pure functions with a property-based test suite:

- **Adjacency graph**: which container faces touch or overlap within tolerance. This drives shared-wall detection, connection counts, seam waterproofing and fire separation.
- **Support graph**: what each container bears on. Unsupported corner castings and cantilevers become *engineering-required* flags.
- **Collision**: overlapping volumes are flagged and never silently allowed.
- **Space detection**: interior regions from container shells, removed walls and partitions, giving room polygons, net area and perimeter.
- **Wall faces**: per-face net areas after openings, used for insulation, drywall, paint and cladding.
- **Facts document**: a flat, serialisable summary (rooms, openings with clear dimensions, stair geometry, heights, adjacencies). The takeoff engine and the code rules engine both consume it.

## 7. Estimating, pricing and code screening

- **Takeoff engine** (`packages/engine`): data-driven *assemblies* turn facts into quantity lines. Details in [MATERIAL-ESTIMATING.md](MATERIAL-ESTIMATING.md).
- **Pricing**: the server-side supplier framework attaches *price observations* to quantity lines. Details in [SUPPLIER-INTEGRATIONS.md](SUPPLIER-INTEGRATIONS.md).
- **Code screening**: versioned jurisdiction rule packs (JSON) evaluated against the facts document, both client-side (live) and server-side (reports). Details in [BUILDING-CODES.md](BUILDING-CODES.md).

**Incremental recompute.** Patches mark entities dirty, the geometry layer
recomputes affected facts, and the engine re-evaluates only the assemblies
bound to them. The target is under 50 ms for a single edit at 250 containers;
it runs in a Web Worker so the UI never blocks.

## 8. Construction management

All of these live server-side and are linked to design versions:

| Module | Behaviour |
|---|---|
| Construction checklist | Generated from the design: e.g. if there are wall removals, add "engineer reinforcement detail" and "welding inspection" tasks. Phases follow a construction sequence template (site → foundation → set → structural mods → dry-in → rough MEP → inspections → insulation → finishes → final) |
| Permit checklist | Generated from the jurisdiction pack: documents required, who must seal them, and fees as a *link to source*, never an invented number |
| Inspection schedule | Inspections the jurisdiction pack requires, ordered by dependency; dates set by the user |
| Purchasing | Quantity lines are grouped into purchase lists by supplier and phase. Status runs: draft → quoted → ordered → delivered → installed |
| Delivery tracking | Expected and actual dates, carrier, crane booking for container sets |
| Contractors | Directory with trade and licence number (user-entered), assigned to tasks and phases |
| Budget vs actual | Budget is a frozen snapshot of the estimate (with each line's verification status). Actuals come from invoices and receipts. Variance is shown per line, phase and trade |
| Documents | Upload, tag (permit, invoice, receipt, drawing, photo, engineering letter) and link to tasks and lines |
| Change orders | A design diff between versions gives a takeoff delta, a cost delta, and approvals, stored with signatures and timestamps |

The ledger tables (budget, commitments, invoices, payments) are append-only,
with corrections made by reversing entries, so audit history is never lost.

## 9. Authentication and permissions

There are two kinds of roles:

- **Instance roles:** `admin`, `user`.
- **Project roles:** `owner`, `designer` (edit design), `estimator` (pricing and quotes), `contractor` (assigned tasks, upload receipts), `viewer`.

Authorisation is enforced server-side on every endpoint through one policy
module, with tests per route × role. Details in [SECURITY.md](SECURITY.md).

## 10. AI integration layer

- An `ai` service on the server behind a provider interface. Default: the Anthropic Claude API; the admin can point it at a local model endpoint. With no key configured, AI features are hidden and nothing else breaks.
- AI **proposes commands** (e.g. a layout variant as a list of `PlaceContainer` commands). The user previews and accepts them. AI never writes the model directly.
- AI outputs are never sources for prices, code rules or engineering values. Any number AI mentions is re-derived by the engine, or shown as unverified.
- Untrusted text (supplier pages, uploaded documents) is passed as data with prompt-injection-aware handling (see SECURITY.md).
- Optimisation (e.g. minimising wall-removal length, maximising south glazing) uses deterministic solvers in the engine where possible. AI handles natural-language intent and explanation.

## 11. User interface architecture

The goal is a professional CAD look: dense, precise, keyboard-first and calm.
It should not look like a dashboard template.

- **Layout:** a top menubar and command bar. A left dock for the project tree (levels, containers, spaces, systems) and the catalog. A central viewport with split 2D/3D, tabs per level, and a section view later. A right dock for the property inspector and context panels. A bottom dock for Takeoff, Cost, Code Screening, Checklist and Issues tables. A status bar shows coordinates, snap modes, units, scale and the save state.
- **Docking:** panels resize, collapse and detach. Layouts are saved per user.
- **2D editor:** object snaps (container corners, corner castings, face midpoints, wall ends, grid), orthogonal and polar tracking, typed coordinates and dimensions, multi-select, marquee, groups, align and distribute, temporary dimensions, persistent dimension objects, layers, lineweights and a plot-style preview. Lower levels are shown as a faint underlay.
- **3D editor:** select and edit in 3D, gizmos for move and rotate with snaps, section box, level isolate, x-ray, and walk mode (first person, collision with walls).
- **Themes:** light and dark via design tokens (CSS variables). The plot output is always on a light theme.
- **Responsive:** full editing from 1280 px up. Tablets (≥ 768 px) get review mode with touch pan, pinch zoom and markup. Phones (< 768 px) get read-only views, checklists and receipt capture.
- **Accessibility:** WCAG 2.2 AA for all panels and forms. The canvas gets keyboard navigation of selection and an accessible object list.
- **Icons:** an SVG icon set (e.g. Lucide, ISC licence), not emoji.

## 12. Decisions

Approved by the owner on 2026-12-12 ("accept recs"). Recorded in `docs/adr/`.

1. Backend: **TypeScript on Node.js** ([ADR 0018](docs/adr/0018-backend-language-reconsidered.md), superseding ADR 0001); PostgreSQL ([ADR 0021](docs/adr/0021-postgresql-and-backend-stack.md)).
2. Legacy prices: **relabelled as editable "unsourced placeholder allowances"**
   ([ADR 0002](docs/adr/0002-legacy-price-placeholders.md)).
3. **Rebranded to Contain3r with attribution.** The Oasis sales CTAs are replaced by an About dialog
   ([ADR 0003](docs/adr/0003-rebrand-attribution.md)).
4. Licensed cost data: **deferred to Phase 6.** Evaluate 1build first. No paid data is used until then.

Phase 2 decisions (built and tested; see docs/PHASE2-REPORT.md):
esbuild IIFE build of the editor, committed and file://-compatible ([ADR 0006](docs/adr/0006-web-build-esbuild-iife.md));
a framework-free store with Immer patches instead of Zustand ([ADR 0007](docs/adr/0007-editor-store-immer-patches.md));
design file v4 in millimetres with ISO 668 sizes, centre positions and quarter turns
([ADR 0008](docs/adr/0008-v4-design-model-millimetres.md)); IndexedDB projects with debounced
autosave ([ADR 0009](docs/adr/0009-browser-persistence-indexeddb.md)); root URL stays on the
classic studio until owner review ([ADR 0010](docs/adr/0010-default-entry-point.md)).

Platform decisions (2026-12-13): seven price bases with historical derived
([ADR 0016](docs/adr/0016-price-bases-and-provenance.md)); product identity by GTIN or
manufacturer + model only ([ADR 0017](docs/adr/0017-product-identity.md)); data-quality levels
with no silent promotion of AI data ([ADR 0019](docs/adr/0019-product-data-quality-and-ai.md)).
Backend language decided 2026-12-13 ([ADR 0018](docs/adr/0018-backend-language-reconsidered.md), accepted).

Phase 1 engineering decisions: npm workspaces instead of npm
([ADR 0004](docs/adr/0004-npm-workspaces.md)), and calculations bundled from
`packages/model` into the legacy app ([ADR 0005](docs/adr/0005-legacy-model-bundle.md)).

## 13. Phase 2 editor as built (2026-12-12)

```
apps/web/src            React UI shell, Editor controller, plan interaction, 3D preview, exports
  editor.ts             owns store + spatial index + takeoff + autosave; exposes a UI snapshot
  plan/interaction.ts   pointer gestures (select, move+snap, marquee, openings, wall ends, pan/pinch/zoom, place, draw walls)
  view3d/               (Phase 3: interactive 3D editor, see §13a; the Phase 2 Preview3D was replaced)
  export.ts             PNG, PDF drawing set (plan per level, 3D, quantities, placeholder allowances)
apps/web/dist           committed build output (npm run build:web), opens from file://
packages/model/src/v4   design schema v4, units/parsing, ISO 668 specs, catalog, legacy importer, file detection
packages/geometry       footprints, R-tree spatial index, snapping, collisions, adjacency, support, spaces
packages/editor-core    EditorStore (patch history, transactions, change stream), commands, repositories, autosave
packages/engine         incremental TakeoffEngine (design quantities vs preliminary-engineering), design warnings
packages/render2d       view transform, Canvas 2D plan renderer (culling, static layer during drags), hit testing
```

Data flow: command → `EditorStore` (Immer patches) → `ChangeEvent{dirty ids}` → spatial index
(every change, including drag previews) → takeoff / warnings / spaces (committed changes;
takeoff recomputes only changed entities) → autosave (debounced) → UI snapshot and canvas
redraw. The visual editor never computes quantities. Quantities come only from the engine,
fed by the change stream, so any design change can trigger recalculation (requirements 7 and 8).

## 13a. Phase 3 additions (2026-12-12)

```
packages/render3d       DOM-free three.js scene: entityParts (2D-consistent boxes), DesignScene
                        (InstancedMesh per bucket per level, incremental sync, picking), structure overlay
packages/geometry       + rooms.ts (rooms from spaces and interior walls), snapWallPoint, polar
packages/render2d       + drawing.ts (vector plan sheets → SVG; jsPDF in the app)
apps/web/src/view3d     Viewport3D (renderer, camera, orbit/walk, section, levels, gizmo, ghost),
                        interaction3d (select, drag with snapping, gizmo, placement)
apps/web/src/placement.ts  shared placement/snap rules for 2D and 3D
```

3D walkthrough additions (2026-12-16): `render3d/shell.ts` builds each container as hollow
axis-aligned parts (frame, recessed steel, lining, floor, ceiling) with holes for openings, joins
and stairs; `render3d/walk.ts` turns the same parts into a collision world (oriented boxes per
level elevation in a 2 m grid) and steps a grounded walker with bounded substeps. Rendering and
collision share one calculation, so what you see is what stops you. Door open/closed is view state
in `DesignScene`, never written to the design. Sample designs (`model/v4/samples.ts`) are plain v4
designs built in code by `SampleBuilder` (room kits for kitchens, bathrooms, bedrooms); their test
walks the collision world with a grid search from `findStart`, so a layout that blocks a room or
a door fails the build.

Both views edit through the same `EditorStore` commands (begin/preview/commit). The 3D scene
follows the same change stream as the spatial index, so 2D, 3D, the inspector, undo and the
takeoff cannot diverge. Rooms and the structure overlay are derived data, recomputed after
committed changes. Decisions: ADR 0011–0015.

## 13b. Realistic renderer (2026-12-17)

ADR [0022](docs/adr/0022-realistic-renderer.md). The shell boxes of `render3d/src/parts.ts` stay
the authoritative geometry (collision, navigation, plan bounds, takeoff). Drawing layers turn them
into visual parts with a shape: `detail.ts` (corrugation, posts, castings, cargo doors, door and
window hardware), `models.ts` (vendored CC0 furniture models baked into the unit box).
`shapes.ts` holds one geometry per shape; `DesignScene` keeps one InstancedMesh per level ×
bucket × shape × finish. `materials.ts` maps finish ids (model: `v4/finishes.ts`) to PBR
materials with world-projected texture coordinates; `lighting.ts` holds rendering modes, quality
presets, the sun path and environments; `cameras.ts` preset views and transitions. In the app,
`view3d/textures.ts` and `view3d/models.ts` load the vendored assets from `apps/web/assets/`
(served beside `dist/`); `Viewport3D.setRenderSettings` applies mode, quality, tone mapping, sky,
sun and shadows. Asset pipeline: [docs/ASSET-PIPELINE.md](docs/ASSET-PIPELINE.md).

## 14. Repository layout (target; Phase 1 created `packages/model`, `legacy/` and `tests/`)

```
apps/web/            React SPA (Vite)
apps/api/            Node/TypeScript API service, migrations, job worker, backups
packages/model/      schema, commands, migrations (incl. legacy v2 importer)
packages/geometry/   adjacency, support, spaces, faces, facts
packages/engine/     assemblies, takeoff, rule evaluation
packages/render2d/   display list, canvas & SVG/PDF backends
packages/render3d/   Three.js scene manager
packages/catalog/    products, identity, data quality, offers, prices, purchase, comparison, search (F1)
data/catalog/        container specs, assemblies (each with source)
data/rules/          jurisdiction rule packs (FL, Jacksonville…)
legacy/              stabilised legacy studio (index.html, app.js, app.css, vendor/), served until Phase 2 parity
tests/               e2e (Playwright), audit harness, golden fixtures
docs/                audit, ADRs (docs/adr/NNNN-*.md), user docs
```

## 15. Platform architecture (2026-12-13 directives)

The Master Development Directive (D0–D12) and the Additional Master Requirements (S1–S10) turn
Contain3r from a design tool into a design-to-purchase platform. The schema chain (S10) is the
backbone; each link is a module with its own package or service:

```
Project ─► Geometry (model v4) ─► Architectural components (openings, walls, stairs, rooms)
   ─► Assemblies (T1) ─► Products (catalog) ─► Suppliers / Offers ─► Price observations
   ─► Quantity records (takeoff v2) ─► Shopping lists / Purchase orders ─► Receipts / Invoices
   ─► Actual costs (append-only ledger) ─► Budget vs actual, scenarios
```

Full entity definitions and the PostgreSQL mapping are in
[docs/design/DATA-MODELS.md](docs/design/DATA-MODELS.md). The draft DDL is in
[docs/design/schema.sql](docs/design/schema.sql), the S1–S10 cross-reference in
[REQUIREMENTS-TRACE.md](docs/design/REQUIREMENTS-TRACE.md), data sources and APIs in
[SUPPLIER-SOURCES.md](docs/design/SUPPLIER-SOURCES.md), and verification rules in
[VERIFICATION.md](docs/design/VERIFICATION.md).

### 15.0 Integration layer

```
 public datasets (ENERGY STAR ✔, DOE, WaterSense) ─┐
 manual entry of FL approval / NOA / data sheets ──┼─► catalog (products, claims, levels) ─► search / fit / alternatives
 supplier price files (CSV ✔) / written quotes ────┤
 own-account APIs (ABC single-customer, Beacon, ───┴─► offers + price observations ─► purchase / comparison / POs
   Ferguson) — after owner accounts + terms
```
Each adapter is disabled until credentials and accepted terms are recorded. Big-box retail
prices have no legitimate self-serve API and are not scraped.

### 15.1 Modules

| Module | Where | State |
|---|---|---|
| Design model, geometry, editor, 2D/3D | `packages/model`, `geometry`, `editor-core`, `render2d`, `render3d`, `apps/web` | Built (Phases 1–3) |
| Catalog domain: units, sources and verification levels, spec registry, categories, products, identity, offers, price observations, purchase calculation, tax/delivery, requirements, opening fit, alternatives, offer and basket comparison, search with deterministic query parsing, CSV price-file import | `packages/catalog` | **Built in F1 (domain only, no UI, no data)** |
| Takeoff v2 (`QuantityRecord`, dependency tracking), assemblies | `packages/engine` | T1 |
| Product-to-design (selections, schedules, fit UI) | `packages/model` + `apps/web` | C2 |
| API, persistence, accounts, files, jobs | `apps/api` + PostgreSQL | F2 — in progress (ADR 0018, 0021) |
| Supplier adapters (authorised feeds, price files, quotes) | `apps/api` workers | P1 — needs authorised sources |
| Procurement and cost ledger | `packages/procurement` + API | P2 |
| Structural levels, rule packs, permit checklists | `packages/engine`, `data/rules` | E1, R1 |
| AI assistant (tools over the domain API, proposals only) | `apps/api` | A1 |

### 15.2 Invariants enforced in code (F1)

- A price cannot be stored without a basis and the evidence that basis requires; allowances are
  never prices and never enter totals (ADR 0016).
- Missing coverage, unit mismatch, missing tax rate or delivery quote makes a cost **null with a
  gap**, never zero.
- A product meets a requirement only with sourced claims at the required verification level;
  missing or conflicting data is *unknown*, and unknown or failing products are never offered as
  cheaper alternatives (S3).
- Products merge only on GTIN or manufacturer + model; similar names are review items (ADR 0017).
- AI-sourced data is schema-limited to `ai-suggested` (ADR 0019).
- Opening fit never changes a design; it returns choices for the user (S2).
- Price files only add prices to offers already linked to catalog products.
- Synthetic test records are flagged and never mixed with real records in search or comparison.

## 16. Backend as built (F2, 2026-12-13)

`apps/api` is a Node/TypeScript service (ADR 0018, 0021), bundled by `scripts/build-api.mjs`
to `apps/api/dist/server.mjs`.

Modules:
- `http.ts`: route definitions with access declarations and Zod validation.
- `auth.ts`: Argon2id, sessions, project roles.
- `routes/`: auth, projects, suppliers and catalog, admin and health.
- `migrate.ts`: SQL migrations, up and down, checksummed.
- `jobs.ts`: PostgreSQL queue with SKIP LOCKED.
- `scheduler.ts`: daily verified backups, authorised supplier refreshes, session cleanup.
- `backup.ts`: pg_dump from one snapshot, plus a manifest and a restore test.
- `secrets.ts`: AES-256-GCM vault.
- `suppliers/`: adapter registry, sync runner, catalog store with identity merge.

The API reference is `docs/API.md`, generated from the route table and checked by a test.

Data flow: the browser editor stays offline-first (IndexedDB). "Save to server" sends the full
design with the revision it was based on. The server validates it with `packages/model`,
stores an immutable revision keyed by canonical-JSON SHA-256, and refuses stale bases with 409.
Opening a server version keeps any different local copy as a duplicate. Product and price
validation uses the same Zod schemas as the browser (`packages/catalog`).

Runtime layout:
- **Repository** `/opt/contain3r`: code only.
- **Web directory** `/srv/contain3r/www`: built files only (after `deploy/install-root.sh`).
- **Private data** `~/contain3r-data`: `secrets/`, `backups/`, `files/`, `api.json`,
  `deploy.json`, `deploy-state.json`, and the development `pgdata/`.
- **Services** (systemd user units in `deploy/systemd-user/`): `contain3r-pg` (development
  PostgreSQL) and `contain3r-api`.

