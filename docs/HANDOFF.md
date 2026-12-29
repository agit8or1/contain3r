# Development handoff

Keep this current at each milestone. Read it first in a new session.

## Where things are (2026-12-14)

- Version and phase: `release.json`; progress: `npm run status` (docs/status/acceptance.json).
- Repository: public GitHub `agit8or1/contain3r`, branch `main`; workflow in
  [DEVELOPMENT-WORKFLOW.md](DEVELOPMENT-WORKFLOW.md); requirements in
  [requirements/MASTER-DIRECTIVE-2026-12-14.md](requirements/MASTER-DIRECTIVE-2026-12-14.md),
  [requirements/DATA-SOURCES-DIRECTIVE-2026-12-14.md](requirements/DATA-SOURCES-DIRECTIVE-2026-12-14.md) and
  [requirements/DOCUMENTATION-INTERIOR-ACCESS-DIRECTIVE-2026-12-14.md](requirements/DOCUMENTATION-INTERIOR-ACCESS-DIRECTIVE-2026-12-14.md).
- Upstream licence evidence: [legal/upstream/oasis-engineering/](legal/upstream/oasis-engineering/README.md)
  (append-only; `npm run check:notices` guards it and the notices).
- Runtime data, secrets and backups: `$CONTAIN3R_HOME` (default `~/contain3r-data`), never in Git.

## Now in progress (2026-12-27, branch `feature/realistic-threejs-renderer`, version 1.0.0)

Three owner directives of 2026-12-26 are being worked through together. Read the checklists first:
[GRAPHICS-OVERHAUL-CHECKLIST.md](GRAPHICS-OVERHAUL-CHECKLIST.md) (visual redesign and graphics) and
[BLUEPRINT-ACCURACY-CHECKLIST.md](BLUEPRINT-ACCURACY-CHECKLIST.md). Versions are full numbers, without `-dev`.

- The reference screenshot of the redesign is still missing: it goes to `docs/requirements/reference-mockup.png`.
- The 3D engine is its own script (`apps/web/src/view3d.ts`, loaded by `view3dLoader.tsx`); nothing outside it may
  import `Viewport3D` or three.
- Light, looks and stored settings: `packages/render3d/src/lighting.ts`. Light inside rooms: `indoor.ts`.
- Render workspace: `ui/RenderWorkspace.tsx`, `view3d/pictures.ts` (`openStudio`), `Viewport3D.renderPicture`.
- Library pictures: `npm run build:web && node scripts/thumbnails.mjs` after changing an item's geometry
  (`tests/unit/thumbnails.test.ts` says when).
- Controls inside menus are reached in browser tests with `tests/support/toolbar.ts`.
- `engine/src/snapshot.ts` is the one measured description of a design. Plans, schedules, checks and costs read it; takeoff,
  services layouts and the sizes in the construction report's opening table (only its marks do) do not yet. It is remembered per design object: never
  change a design in place.
- Newest owner directive (2026-12-27, after build 71): wizard, validation, autocorrection, blueprints and estimating, 20 phases, in
  [requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-2026-12-27.md](requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-2026-12-27.md).
  Part 2 (phases 21–35): [requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-PART-2-2026-12-27.md](requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-PART-2-2026-12-27.md).
  **Status of every requirement and how to go on: [AUTOCORRECT-CHECKLIST.md](AUTOCORRECT-CHECKLIST.md).** Done so far: the
  correction engine (phases 1–3 and 8, nearly) and the shared step for generated homes (part of 4 and 21).
- Newest directives (2026-12-28): the sheets of the plans, done but for what [SHEET-LAYOUT-CHECKLIST.md](SHEET-LAYOUT-CHECKLIST.md) lists
  (`render2d/src/compose.ts` places every drawing; `reports/src/pdf-inspect.ts` checks the finished file), and space planning, 26 sections:
  [requirements/SPACE-PLANNING-DIRECTIVE-2026-12-28.md](requirements/SPACE-PLANNING-DIRECTIVE-2026-12-28.md), in the app since build 93, on every home the program makes since build 94:
  [SPACE-PLANNING-CHECKLIST.md](SPACE-PLANNING-CHECKLIST.md) says what is open. Look at the drawn plans of every improvement, not only at its score.
- The 32 sections of [WHOLE-HOUSE-CHECKLIST.md](WHOLE-HOUSE-CHECKLIST.md) (the owner's courtyard home), ahead of the 35 phases. A room's kind comes
  from `engine/src/room-use.ts`; walks from `render3d/src/sense.ts` and `routes.ts` (125 mm steps miss gaps under 625 mm: confirm with
  `indoorPartsFine` before calling a way closed). What the web app takes from the reports script is listed in `scripts/build-web.mjs`.
- `reports/src/checks/`: `findings.ts` (rules, stable ids), `correct.ts` (one solver per rule), `correct-all.ts`, `generate.ts`
  (`finishHome`: every home the program makes goes through it; `tests/unit/generators.test.ts` fails on a bypass), `check.ts`
  (what is drawn and what it costs), `furnish.ts` (furniture for large empty rooms of generated homes), `packages/geometry/src/floor-use.ts` (halls and places inside open rooms, exact), `export-state.ts` (what the export dialog and the first pages of the plans say). The page part is `apps/web/src/ui/DesignCheckContent.tsx`.
- `model/src/v4/clearances.ts` keeps windows, doorways and pocket doors of generated homes clear; it never runs on the owner's designs.
- Build `apps/web/dist` in the checkout that is deployed: script names depend on the folder.
- `geometry/src/supports.ts` works out posts and guards of porches, balconies and upper decks for 3D and the elevations; never stored.
- `model/src/v4/wizard-doors.ts` finds where a door fits in a furnished home's outside wall (balconies, side decks).
- `reports/src/roofsheet.ts` (A-151) and `riser.ts` (P-201, P-202) draw the roof plan and the riser diagrams.
- `model/src/v4/conditions.ts` is the one list of site conditions: the form, the plan table and the readiness check all follow it.
- `reports/src/checks/`: `conflicts.ts` and `readiness.ts` are new; a new requirement goes into `readiness.ts`.

## Recently completed

- 3D viewing modes (2026-12-17): 3D → *View* panel (no roof, dollhouse, element categories,
  wall see-through, orthographic, exploded levels), walk mini-map, active level follows the walker
  (`render3d/src/viewmodes.ts`, `apps/web/src/ui/ViewModes.tsx`).
- Price-source priority applied to every server-selected price (`selectPrice`, 2026-12-15).
- Material matching with approval: `POST /api/matching`, `Design.materials`, Quantities tab →
  Products and prices (MATERIAL-ESTIMATING.md §2.1).
- Frozen estimate and batched price checks with cancel and comparison (§2.2).
- Supplier delivery terms (migration 0005) and delivered cost per supplier order, pickup.
- Product requirements per takeoff item (`Design.materialRequirements`), checked in matching.
- Reports: bill of materials as PDF, DOCX, XLSX and CSV (`packages/reports`, Quantities → Reports).
- Shopping lists (QR codes, tick boxes) and requests for quotation per supplier.
- Price checks for selected items (merged into the last full check) and provider syncs of
  those items' suppliers from the same control (`POST /api/matching/sync`, MATERIAL-ESTIMATING.md §2.2).
- Availability per line from the latest stock report of each offer, counted for the approved
  products, with an in-stock alternative to approve (`availability.ts`, MATERIAL-ESTIMATING.md §2.2).
- Complete project report: cover, contents, summary, design checks, costs, vector plan sheets
  per level and 3D view, bill of materials (`project.ts`, `apps/web/src/projectReport.ts`).
- DS1 data sources (0.10.0-dev): Data Sources & Integrations workspace, 28 researched providers
  (docs/design/PROVIDER-RESEARCH.md, generated by scripts/gen-providers.py), access classes and
  grants, free-data-only mode, atomic budgets, usage, universal search (live ENERGY STAR),
  SearchAPI Home Depot connector (awaiting key), SSRF-safe product URL import with review.
- Acknowledgment of Oasis Engineering (README top, About card) and preserved licence evidence.

- T1 takeoff settings: editable waste, ratios and specifications, project and per-item assembly
  choice, custom assemblies with validation and a personal library (0.9.0-dev).
- GitHub migration: licence, notices, pre-publication review, README, status graphics, CI and
  security workflows.

- 3D engine and walkthrough (directive 2026-12-16, branch `feature/3d-walkthrough`): hollow
  container shells with cut openings, joins and stair openings (`packages/render3d/src/shell.ts`);
  grounded first-person walk with collisions, doors that open, stairs between levels
  (`walk.ts`); fly mode. Checklist: [3D-WALKTHROUGH-CHECKLIST.md](3D-WALKTHROUGH-CHECKLIST.md).
- Sample designs (top-bar Samples button, the empty-plan start card, or File → Sample designs, `packages/model/src/v4/samples.ts`): 39 furnished
  layouts including the demonstration home, built with `SampleBuilder` room kits; each is checked
  for overlaps and walk reachability (`packages/render3d/test/samples.test.ts`).
- Walkthrough controls: pointer lock, touch joystick, walk settings (`Settings.walk`, pure logic
  in `packages/render3d/src/controls.ts`), start point picked in the plan (`walk-start` tool).
- Automatic walks and tours (§8): planner and follower in `packages/render3d/src/nav.ts`, tours
  in `tour.ts`, saved data `Design.walkthrough` (`packages/model/src/v4/walkthrough.ts`, commands
  in `editor-core`), UI `ToursPanel`/`AutoWalkBar` in `View3DPane.tsx`. Open-source evaluation:
  `docs/design/3D-OPEN-SOURCE-EVALUATION.md` (no navmesh library, by decision).

- Accounts and sharing (owner request 2026-12-16, branch `feature/users-sharing`): Users tab and
  Sharing panel in `apps/web/src/ui/Accounts.tsx`; `must_change_password` (migration 0006);
  project list `mine`, `owner_name`, `member_count`; tests `apps/api/test/accounts.test.ts`.
- Provider key requirement: `KEY_NEED` in `apps/api/src/suppliers/providers.ts` (none,
  self-serve-key, approval; `apps/api/test/provider-keys.test.ts` keeps it consistent with the
  credentials); shown in Data sources (`KEY_TEXT`, filter `#ds-filter-nokey`).
- Status and changelog load on demand from `apps/web/dist/project-info.<hash>.js`
  (`loadProjectDetails` in `apps/web/src/version.ts`); the bundle keeps the release only.
  Editor script 1,963 KiB of the 2,048 KiB budget.
- Supplier directory: `packages/catalog/src/directory.ts` (links only; evidence in
  `docs/design/research/supplier-directory-2026-12-16.md`), "Search at" links in `Takeoff.tsx`,
  `DirectoryAdd` and `SupplierSearch` in `Server.tsx`.

## Next, in order

0. **Realistic renderer directive** (2026-12-17,
   [requirements/REALISTIC-RENDERER-DIRECTIVE-2026-12-17.md](requirements/REALISTIC-RENDERER-DIRECTIVE-2026-12-17.md),
   progress in [REALISTIC-RENDERER-CHECKLIST.md](REALISTIC-RENDERER-CHECKLIST.md)) on branch
   `feature/realistic-threejs-renderer` (cut from `feature/3d-walkthrough`, not merged). Done:
   corrugated containers and opening detail (1–2), finish catalog + PBR materials + vendored CC0
   textures and skies (3), tone mapping, HDR environment, sun, quality presets (4), room finishes
   and 10 CC0 furniture models (5), site ground (6), Design/Realistic/Presentation, camera
   presets, fit selection and image export (7), detail level by quality and benchmarks (8),
   door swing animation and opening cargo doors (2), finish schedule in the project report (3),
   ambient occlusion (4, 7), distance level of detail (8), procedural models for beds, kitchen,
   bath and laundry, ceiling fixtures (point lights removed: they tinted neighbouring rooms),
   furniture facing, many more samples (5), site and landscaping catalog (6), keyboard shortcuts
   for camera views (7), material browser with swatches (3). Open (checklist):
   sloped terrain (not supported), a GPU benchmark (software WebGL could not measure Realistic + High
   above 50 containers).
   Do not merge into `main` without the owner; deploy to the dev server only after validation.

0a. Owner requests 2026-12-18 (before item 1): floors (done, §11), door types and options
   (done: French, pocket, barn, bifold; style, finish, colour, hinge side; hardware and
   finishing by type, MATERIAL-ESTIMATING.md §12). Courtyard samples done (6, 8, 10 and 16 containers,
   up to about 5,100 sf). Door and window units matched by type and size done (§13).

0b. Owner requests 2026-12-18 (done): allowances are cited published averages
   (ADR 0023, MATERIAL-ESTIMATING.md §14), contractor pricing (§15), AI price check (ADR 0024,
   §16; AI connectors for Anthropic, OpenAI, Ollama: not tested live, needs the owner's key).
   - **Contractor pricing** (done) as an option: include trade contractors (electrical, plumbing, HVAC,
     and others such as concrete, framing, drywall) in the budget, beside materials: per trade a
     quote or a bid (amount, scope, contractor, date, expiry) entered by the owner, or labour left
     out. Verified quotes stay distinct from estimates; nothing invented (no default labour rates).
   - **AI for more accurate pricing** (done, ADR 0024): depends on item 3 (AI providers, off by default). AI may
     only *suggest* (find a supplier page, read a price the owner can check, spot a stale or odd
     price); every result is `ai-suggested`, cites its source, never becomes a verified price and
     never prices an estimate without approval. Paid API calls need the owner's own key and
     consent (CLAUDE.md: no API charges are authorised).
   Then item 1.

0g. Owner request 2026-12-22 (done): nothing the app furnishes by itself stands in front of a window or in a
   doorway. `packages/model/src/v4/clearances.ts`: `placementProblems` (the check), `clearWindows` (moves,
   narrows or drops windows; run on every wizard design and sample) and `clearDoorways` (samples). Checked for
   all wizard combinations and samples by `inTheWay` in `packages/render3d/test/design-checks.ts`. Items a
   person places are not moved.
0f. Construction estimating milestone 10, first part (done): checklist (`packages/engine/src/checklist.ts`,
   `ui/Checklist.tsx`, `markChecklistTask`, `doc.checklist`) and contractor documents
   (`packages/reports/src/construction.ts`, in the on-demand report script with the estimate engine: keep
   `estimates.ts` out of `ui/Reports.tsx`, it adds 40 KiB to the editor). **Next: §16 layers and inspector.**

0e. Owner request 2026-12-22 (done): what stands inside a container moves with it (`containerContents`,
   `withContents` in `packages/editor-core/src/commands.ts`; used by move, rotate, align, distribute, move to
   level and both drags). Duplicate copies the contents
   too, locked ones included; delete still acts on the selection only. Floor buttons
   on the 2D plan: `FloorButtons` in `ui/Canvases.tsx` (`#floor-buttons`).

0f. Owner request 2026-12-23 (**cut-outs, HVAC, checks**, ADR 0025): `cutWallSection` in `editor-core/src/cut-walls.ts` (opening type
   `cutout`; shared walls become a `join` with a removal), plan tool `{kind:'cut'}`; `engine/src/hvac.ts` (`withHvac`, `hvacPlan`; devices of
   group `hvac`); checks in `packages/reports/src/checks/` (`plan`, `structure`, `code`, `facts`, `sections`), rules in `data/rules/`,
   dialog `apps/web/src/ui/BuildPlansContent.tsx`. The checks of sample designs moved to `render3d/src/sense.ts`. Rule reviews are in the
   browser (`contain3r.rule-reviews`). Cost pages: `packages/reports/src/costs.ts` (`planCost`; rates: MARKET_AVERAGES and `cost-averages.ts`, owner's own under `allowances['plan.*']`). Open: a person has to verify the rules; read R311.6 to R315 and the 9th Edition on the source pages;
   (toilet clearances done in build 70: `TOILET_SIDE`, `PAST_TOILET`, `packages/reports/test/toilets.test.ts`); editable line sets; a unit per dwelling in duplexes.

0e. Owner requests 2026-12-22 (**build plans, electrical, wizard counts and bathrooms, sorted samples**):
   `packages/reports/src/buildplans.ts` builds the set (sheets from render2d `planSheet`/`blankSheet`), `apps/web/src/buildPlans.ts`
   makes the PDF; `packages/engine/src/electrical.ts` (`withElectrical`, `circuits`), `plumbing.ts` (`plumbingPlan`); devices in
   `model/src/v4/devices.ts`, wall runs in `geometry/src/wallruns.ts`. Samples = `DRAWN_SAMPLES` + wizard homes in `sample-list.ts`.
   Samples, build plans, help, allowances and takeoff settings dialogs are in the on-demand `dialogs.<hash>.js`
   (`dialogsLoader.tsx`). Keep the calls in `sample-list.ts` marked pure, or every script carries the wizard.
   Bathroom arrangements: `BATH_PLANS` in `wizard-rooms.ts` (`end` = door in the cross wall). Elevations and sections:
   `packages/reports/src/elevations.ts` (2026-12-23); fittings in `plumbing.ts`; structure view parts: `STRUCTURE_PARTS`,
   setting `structureHidden`. 3D views (2026-12-23): `planViews` in `buildplans.ts` lists them, `render3DViews` in
   `apps/web/src/export.ts` draws them (`Viewport3D.stillView`, `settled`, `framedView` in render3d). Sample layouts
   are checked by `senseProblems` in `packages/render3d/test/design-checks.ts` (samples only: many wizard homes
   have bare upper landings, and the smallest tiny homes no refrigerator). Open: editable pipe runs, conduit, DXF
   export.

0d. Owner requests 2026-12-21 (done before milestone 9): **design wizard** covering storeys 1–3, 20′/40′/45′
   standard or high cube, 1–8 bedrooms, 1–5 baths, study, laundry, decks, landscaping, styles
   (`packages/model/src/v4/wizard.ts`; form `apps/web/src/ui/Wizard.tsx` in the on-demand `wizard.<hash>.js`,
   loader `apps/web/src/wizardLoader.tsx`, editor `openNewDesign`; number of containers automatic or chosen,
   `wizardContainerCounts`, 2026-12-22; design types (tiny, two homes, guest house, office, workshop) in
   `wizard-buildings.ts`, layouts line, L, T, Z, U, H, E, square and pinwheel in `wizard-shapes.ts`, roof terrace, kinds of
   bedroom and bathroom in `wizard-rooms.ts`, 2026-12-22; all of `wizardCombinations` checked in
   `packages/render3d/test/wizard-part*.test.ts` (`wizard-suite.ts`, split so they run side by side), checks shared with the samples in `packages/render3d/test/design-checks.ts`);
   **more and better designs** (kits `fullBath`, `spaBath`, `livingEnd`, `study`, `laundryRoom`, `sideWall`;
   sample `great-room-spa`); **3D Floors menu** (`#levels3d` values `all`, `upToActive:<level>`,
   `activeOnly:<level>`; the top floor shown gets its roof lifted: render3d `setOpenLevel`); 3D drops land on
   the floor under the pointer (`interaction3d.floorPoint`); compact scrolling File menu; WebGL context-loss
   message. Owner's "area goes white when objects collide" (reported twice):
   **cause found 2026-12-22**: `webglAvailable()` ran on every render of `View3D` and made a WebGL context each time; past
   about 16 the browser drops the oldest, the visible one. Now asked once (`tests/e2e/white-screen.spec.ts` counts contexts).
   Also: error guards (`apps/web/src/ui/Guard.tsx`), full plan painting during drags, *Low* quality after a lost context, and
   `apps/web/src/problems.ts` (About → Known limitations: problems seen in this browser). Outdoor options: `wizard-outdoor.ts` (decks attach to a door, `atDoor`). Large open rooms: `BIG_ROOMS`, `living`, `theater`, `openRoom`. Not yet: the older samples'
   small bathrooms (their nav and tour tests pin positions), 10′ containers, cantilevers and stacked duplexes in the wizard.

0c. **Construction estimating directive** (completion report: [CONSTRUCTION-ESTIMATING-REPORT.md](CONSTRUCTION-ESTIMATING-REPORT.md); owner, 2026-12-18,
   [requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md](requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md),
   progress and milestones in [CONSTRUCTION-ESTIMATING-CHECKLIST.md](CONSTRUCTION-ESTIMATING-CHECKLIST.md)):
   wall modification, cutting, reinforcement, welding, sealing, corrosion, insulation, finished
   interior sizes, roofing, foundations, labour and equipment rates, cost dashboard, live change
   preview, scenarios, construction layers, checklist, exports. Ten milestones; 1 (cut lists,
   validation project) and 2 (partial and multiple wall removals, conflict flags) done, except
   selecting a wall in 3D (open) and utility penetrations / independent frame (moved to 7 and 6).
   Milestone 3 (cutting methods, net-of-overlap steel cuts, production rates, consumables,
   grinding, temporary support, disposal and scrap credit; MATERIAL-ESTIMATING.md §19) done;
   cost rates for labour and equipment go with milestone 4.
   Milestone 4 (labour and equipment rate library, `Design.rates`, MATERIAL-ESTIMATING.md §20:
   units, crew vs labour hours, minimums, DIY, owner-supplied, percentages, double-charge rules,
   installed totals by item and trade, rate-entry CSV template) done; per-record labour columns in
   Products and prices go with milestone 9.
   Milestone 5 (insulation design system, MATERIAL-ESTIMATING.md §21) done: layered systems per
   surface class, presets A and B, compiled assembly as each container's `container.interior`
   default, warnings, nominal R only, finished interior and preset A vs B. Left for later
   milestones: clearances, finished floor elevations and the 3D model at the finished faces (9,
   10), cost comparison of presets (9). Milestone 6 (structural reinforcement and welding,
   MATERIAL-ESTIMATING.md §22) done: `Design.structure` sections, members, connections and
   engineering documents (approval fingerprints, invalidation), no-splice steel schedule and cut
   list, welds only from details or allowances, flags, hot-work checklist, scheme comparison,
   project file storage (`/api/projects/:id/files`). Left: members drawn in 2D/3D (10).
   Server dialogs now load on demand (`server-panels.<hash>.js`, `apps/web/src/serverPanelsLoader.tsx`).
   Milestone 7 (waterproofing, sealing and corrosion protection, MATERIAL-ESTIMATING.md §23) done:
   `Design.weatherproofing`, joints measured once (`packages/geometry/src/joints.ts`), compiled
   assemblies (`packages/engine/src/weatherproofing.ts`: slots `seal.joint`, `opening.seal`,
   `seal.penetration`, `protection.surface`), penetrations, drainage and weep warnings, protection
   per surface with coverage from the data sheet or volume solids and film. Left: joints drawn as
   a construction layer (10), roof drainage design (8).
   Milestone 8 (roofing and drainage, foundations and floor connections, MATERIAL-ESTIMATING.md
   §24, §25) done: `Design.roofing` (`packages/model/src/v4/roofing.ts`, engine
   `packages/engine/src/roofing.ts`, subject kind `roof`, slots `roof.surface`, `roof.gutters`,
   `roof.drains`), roof survey (`packages/geometry/src/roofs.ts`), drainage arrows in 2D (render2d
   `drainage`) and 3D (`packages/render3d/src/drainage.ts`), installation labour from an entered
   rate; `Design.foundation` (`packages/engine/src/foundation.ts`, subject `foundation`, slots
   `foundation.system`, `container.subfloor`, `join.bridge`). Panels `ui/Roofing.tsx`,
   `ui/Foundation.tsx` in the construction-panels script. Left: drawn as a construction layer (10).
   Milestone 9 (cost dashboard, live change preview, alternatives, MATERIAL-ESTIMATING.md §26) done:
   `packages/engine/src/estimate.ts` (`projectEstimate`, `compareEstimates`), `Design.budget`,
   `estimateHistory`, `alternatives` (`packages/model/src/v4/estimate.ts`), trials in `EditorStore`
   (`startTrial`, `applyTrial`, `cancelTrial`, `committedDoc` is what gets saved, `autoTrial`), commands
   `packages/editor-core/src/estimating.ts`, UI `CostDashboard.tsx`, `Alternatives.tsx`, `CostBar.tsx` with
   `apps/web/src/estimates.ts` (cached per design object). Rates and Contractors moved to the
   construction-panels script, which now shares `matchingStore` with the editor. Previewing every edit
   is a setting, off by default. Left for 10: clearances at the finished faces, exports of the
   estimate and comparison.
   Next open milestone: 10 (construction layers and inspector, checklist, exports).
   Bundle: report writers are now a separate on-demand script (`reports.<hash>.js`,
   `apps/web/src/reportsLoader.ts`). The insulation, structure and weatherproofing panels are a
   separate script loaded with the Quantities tab (`construction-panels.<hash>.js`,
   `apps/web/src/constructionPanels.ts`, `constructionPanelsLoader.tsx`); it bundles its own copy
   of model, engine and editor-core (pure code), so the store recognises a `CommandError` by name
   (`isCommandError`). Editor at 1,960 KiB of 2,048 after milestone 7. New Quantities panels go
   into that script.
   Note: the old default interior assembly insulates shared conditioned walls on both sides (the
   double count the directive forbids); the insulation design fixes it when used. Works ahead of
   item 1.
1. Data sources, continued (on the renderer branch, owner's choice 2026-12-17): sheet sizes
   for gypsum board done (MATERIAL-ESTIMATING.md §10; the chosen size now feeds purchase (sheet count per product size); floors by floor finish and room floors done (§11); cutting diagrams and
   linear stock done (§17)); delivered-cost comparison with the frozen estimate;
   DOE CCMS CSV import, more ENERGY STAR datasets, barcode lookup; local supplier
   details (contacts, service area, discounts, accounts) and saved import mappings; personal
   (bring-your-own-key) integrations; per-user limits.
2. Documents, continued (the BOM report and the DOCX/XLSX/CSV/PDF writers exist in
   `packages/reports`, `apps/web/src/reportPdf.ts`; shopping lists and RFQs per supplier in
   `shopping.ts`; the complete project report in `project.ts`): report templates, section
   order, preview and revision history; cost workbooks; shopping lists by construction phase;
   purchase orders; elevations and sections as drawing sheets.
3. AI providers (OpenAI, Anthropic, Ollama, OpenAI-compatible), off by default, evidence-bound.
   Connectors and the price check done (ADR 0024); left: one switch per AI feature, document and
   page extraction with evidence and review (acceptance ai-2), a live test with the owner's key.
4. Interior design studio (see the documentation/interior/access directive).
5. Procurement: shopping lists, exports (CSV, Excel, PDF), purchase conversion from takeoff.
6. Budget and Estimating workspace.
7. Performance: the 1,000-container takeoff regression (edit 69 ms, drag commit 367 ms, undo 182
   ms, heap 48 MiB at 0.9.0-dev) — move takeoff to a worker or make subject building incremental.
8. Golden fixtures for the v2 assembly additions (independent check).

## Known issues

- SearchAPI has not been tested live (no key). Its field names follow the published
  documentation; verify with the first real test and adjust `mapHomeDepotResults` if needed.
- `npm run check:web` compares with the committed bundle: rebuild and commit `apps/web/dist`
  whenever the changelog, status data or web code changes (CI fails otherwise).

- Performance at 1,000 containers regressed with the larger assembly library (see above);
  all budgets still pass.
- Installation instructions are deliberately unpublished until the installer is tested on clean
  systems.
