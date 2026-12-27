# Construction estimating checklist

Progress on [requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md](requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md)
(owner, 2026-12-18). Branch `feature/realistic-threejs-renderer` (owner's stacking decision,
2026-12-17). `[x]` done with evidence, `[~]` partly, `[ ]` open. Nothing is ticked without a test
or a document that proves it.

## What already existed (2026-12-18, before this directive)

- Takeoff v2 (`packages/engine/src/takeoff2/`): assemblies per subject, formulas with sources,
  waste, rounding, engineering flags, gaps; incremental recompute (property-tested against a full
  recompute).
- `join.wall-removal`: a join removes the **whole** shared length of both side walls; beam and
  posts as preliminary-engineering lines.
- `opening.container-cut`: panel removed (w × h), cut perimeter, steel frame
  (preliminary-engineering). Openings in a container wall are treated as exterior (`exterior = 1`).
- Interior insulation by spray foam or rigid board per container (`container.interior-*`).
- Flat and gable roofs over framed areas; anchors at four corners per container on the ground.
- Products, offers, prices, purchase by pack and sheet layout, delivered cost, frozen estimate
  comparison, contractor pricing (quotes/estimates, double-count warning), allowances as cited
  published averages, AI price check (suggestions only).

## Milestones (in order)

1. **Cut lists and validation geometry**: linear stock cut lists with a no-splice mode for
   structural steel; the six-container courtyard validation project with exact-geometry tests;
   courtyard detection; the §19 insulation and opening formulas as tested functions.
2. **Partial wall removal**: `JoinEntity` removal extents (offset, length, sill, head) with
   migration; both panels' cut perimeter and removed area; interior passage not counted as
   exterior; 2D, 3D, collision and rooms follow the extents.
3. **Cutting and fabrication**: cutting methods, editable production and equipment rates,
   consumables, disposal and scrap credit; overlap handling.
4. **Labour and equipment rate library**: rate units (sf, lf, bf, lb, ea, opening, joint, hour,
   day, assembly), crew-hours vs labour-hours, DIY; installed totals per record; no invented rates.
5. **Insulation design system**: layered assemblies, presets A and B, R-value vs assembly
   performance, warnings, shared-wall rule, finished interior dimensions.
6. **Structural reinforcement and welding**: member schedules from user-entered specifications
   only, steel cut list without splicing, weld quantities from connection details or explicit
   allowances, flags, engineering documents per element and invalidation on change.
7. **Waterproofing, sealing and corrosion protection.**
8. **Roofing and drainage, foundations and floor connections.**
9. **Cost dashboard, live change preview, scenarios.**
10. **Construction layers and inspector, checklist, exports.**

## 1. Cut lists and validation geometry

- [x] Linear stock cut lists (trim, plates, track): first-fit decreasing, kerf, offcuts shared,
  proven at the length bound (`packages/engine/src/linear.ts`, `test/linear.test.ts`,
  `tests/e2e/takeoff.spec.ts`).
- [x] No-splice mode for structural members: a piece longer than the stock is reported, never
  spliced (`cutStock(…, { splice: false })`, `test/linear.test.ts`).
- [x] Gypsum board cutting diagrams per surface (`cutSurface`, `test/sheets.test.ts`).
- [x] Six-container courtyard validation project with exact geometry tests (§19):
  `validationCourtyardSix()`, `packages/geometry/test/envelope.test.ts`; independently recomputed
  (`docs/status/takeoff-golden-check.md`). Not one of the Samples (no doors or furniture).
- [x] Courtyard detection, outer and courtyard perimeter, shared joints, exposed wall
  (`packages/geometry/src/envelope.ts`). Not yet used by roof or floor quantities (milestone 8).
- [x] §19 formulas through the existing assembly formulas and purchase step: spray foam 2,500 /
  2,750 bf, 6 kits; rigid board 35 sheets, bundles; 4 × 4 window 16 sf, 16 lf
  (`packages/engine/test/directive-19.test.ts`).
- [~] 4 × 4 window "correct individual flashing components": one flashing-tape line today
  (perimeter + laps); separate sill, jamb and head pieces come with milestone 7.

## 2. Partial wall removal

- [x] `JoinEntity.removal` (offset, width, sill, head); absent = whole wall (backward compatible,
  no file migration needed); validated in the schema and the edit command.
- [x] One resolver (`joinCut`) for takeoff, plan, print drawing, 3D shell and structure overlay,
  rooms, spaces, broken-join check; walkthrough collision uses the 3D parts.
- [x] Both walls: panel removed `(La + Lb) × Hr`, cut perimeter of both walls, beam and posts from
  the removal (preliminary engineering); no weld assumed. §19 passage: 192 sf, 80 lf, one space,
  skin unchanged (`packages/engine/test/wall-modification.test.ts`).
- [x] Openings in a wall shared with a touching container are interior passages through both
  walls (the "all container openings are exterior" assumption corrected).
- [x] Inspector editing with undo; browser test (`tests/e2e/construction.spec.ts`); 3D shell test
  (`packages/render3d/test/partial-join.test.ts`).
- [x] Several removals in one shared wall (one join each, *Add another opening in this wall*),
  retained intermediate sections listed per removal; the interior walls lose the union, overlapping
  removals never count twice (`packages/geometry/src/wall-removals.ts`,
  `packages/engine/test/wall-removals.test.ts`, 3D two holes in `partial-join.test.ts`, browser
  test in `tests/e2e/construction.spec.ts`).
- [x] Flags: overlapping removals, an opening inside a removal, a removal cut into a corner post,
  a container above a removal (engineering); an opening in a shared wall is an interior passage
  (info), no longer "blocked". Rails cannot be cut (a removal stays within the interior height).
- [x] Utility penetrations: in milestone 7 (penetration groups: boots, sealant, warnings).
- [ ] Independent structural frame option: moved to milestone 6 (member schedules from
  user-entered specifications).
- [ ] Selecting a container wall in 3D to choose its modification (today: the inspector).

## 3. Cutting and fabrication

- [x] Selectable cutting methods: plasma, mechanical, abrasive, contractor fabrication, custom;
  "not chosen" by default (a gap, nothing assumed). Project-wide in *Takeoff settings → Steel
  cuts*, per opening (its construction assemblies) and per wall removal (*Cutting*)
  (`packages/engine/src/takeoff2/assemblies.ts`, slot `cut.method`, subject kind `cut`).
- [x] Square feet of removed steel, linear feet of actual cuts, openings, panels removed, from
  the design; both steel walls of a passage (MATERIAL-ESTIMATING.md §19).
- [x] Overlaps counted once: a cut is charged only steel and edges no earlier cut removed or
  cut (removals first, then openings by id, edit-order independent); a door inside a removal
  adds nothing; deleting the removal gives it back its full cut; incremental recompute equals a
  full one (`packages/geometry/src/steel-cuts.ts`, `test/steel-cuts.test.ts`,
  `packages/engine/test/cutting.test.ts`, independently recomputed).
- [x] Editable production rates (cutting, grinding, handling), consumable lives (tips, blades,
  wheels, discs, custom per foot), crew size: assembly parameters, editable per project; shipped
  as missing specifications (no invented rates).
- [x] Cutting consumables, grinding and preparation, equipment hours per method, fabrication
  labour (crew-hours and labour-hours), panel handling, temporary support (preliminary
  engineering), disposal weight, optional scrap recovery credit.
- [x] Contractor fabrication: openings on the quote, no own labour, equipment or consumables;
  disposal only when the quote leaves it out.
- [x] Browser test (`tests/e2e/construction.spec.ts`: method, rate, hours, per-removal
  contractor, undo).
- [x] Equipment and labour **cost** rates (per hour, per day, hire minimums, mobilization) and
  the price of the scrap credit: the rate library (milestone 4).

## 4. Labour and equipment rate library

- [x] Rate library in the design (`Design.rates`, `packages/model/src/v4/rates.ts`), edited in
  *Quantities → Labour and equipment rates* with undo; saved and opened again; invalid lines dropped
  with a warning (`packages/editor-core/test/rates.test.ts`).
- [x] Units: sf, lf, bf, lb, item, opening, weld joint, hour, day, assembly, fixed price,
  percentage; mismatched units are not counted, never converted.
- [x] Crew-hours vs labour-hours: rates per crew-hour or per labour-hour price only their kind;
  edge grinding split into `crew.` and `labor.` lines; unpriced hours listed.
- [x] Mobilization, equipment and material delivery, crane, welding equipment, lifts, contractor
  minimum (and a minimum charge per line), engineering, inspections, permit allowance, disposal,
  scrap credit, sales tax, overhead, markup, contingency (percentages never compounded),
  owner-supplied materials, owner labour (DIY).
- [x] No double charging: *already in* a contractor's price, *charged twice?* flag by trade,
  *replaces* (allowance → quote).
- [x] Installed totals per takeoff item and per trade; project total with complete/incomplete;
  each line's formula (*how*).
- [x] Price classes per rate (directive §13 list); totals by class.
- [x] Rate-entry template (CSV, rates empty), export and import with row errors.
- [x] No invented rates: nothing ships; a line without an amount is *not priced*.
- [x] Browser test (`tests/e2e/rates.spec.ts`), takeoff integration (`packages/engine/test/rates-takeoff.test.ts`).
- [x] Material, labour, equipment and installed cost per takeoff item with its product, price class,
  date and formula: the lines of the cost dashboard (milestone 9).
- [x] Price classes on catalog price observations mapped to the directive's list (`priceClassOf`,
  milestone 9).

## 5. Insulation design system

- [x] Layered systems (outside → in, one container-steel layer), chosen per surface class
  project-wide and per container (`Design.insulation`, `packages/model/src/v4/insulation.ts`); edited
  in *Quantities → Insulation design* with undo (`packages/editor-core/test/insulation.test.ts`).
- [x] Independent selection for exterior walls, courtyard walls, shared conditioned walls, walls to
  unconditioned containers, roofs, ceilings under a container, exposed floors, floors on a
  container; unconditioned containers (`packages/geometry/src/surfaces.ts`, engine facts).
- [x] Materials: closed- and open-cell foam, polyiso, XPS, EPS, mineral wool board and batts,
  fiberglass, continuous exterior and interior insulation, custom layers (takeoff item per sf).
- [x] Presets A and B as the directive lists them; layers customized, reordered, enabled or disabled.
- [x] Quantities through the takeoff (compiled assembly as the `container.interior` default):
  net area, thickness, board feet (corrugation fill where entered), kits and sheets at purchase,
  batts, tape, fasteners, adhesive, furring, thermal breaks, vapor retarders, drywall, paint; §19
  foam and board tests through the compiled lines (`packages/engine/test/insulation.test.ts`).
- [x] Shared conditioned walls never insulated twice (finish only by default; courtyard-of-six test).
- [x] Nominal R (rated values entered, with source) vs effective whole-assembly (not calculated).
- [x] Warnings: thermal bridging, condensation, trapped moisture, exposed foam, missing thermal
  barrier, corrosion, incompatible vapor control, uninsulated surfaces, incomplete air barrier;
  climate (hot-humid for Jacksonville); no energy target without a verified code source.
- [x] Finished interior: original and finished width, length and ceiling height, usable floor and
  floor lost; preset A vs B (usable floor, wall area, warnings) (`tests/e2e/insulation.spec.ts`).
- [ ] Installation labour and installed price per layer: priced by the rate library (milestone 4)
  on the takeoff items; no per-layer labour items yet.
- [ ] Furniture, door and walkway clearance against the finished faces; finished floor elevations;
  the 3D model at the finished faces (directive §9): with the cost dashboard / layers (9, 10).
- [x] Preset comparison by material and installed cost: keep each preset as an alternative
  (milestone 9).

## 6. Structural reinforcement and welding

- [x] Steel sections entered by the user (designation, weight with its source, stock lengths); a
  member without one is a missing specification, never a default size (`Design.structure`,
  `packages/model/src/v4/structure.ts`; *Quantities → Structure*, undo,
  `packages/editor-core/test/structure.test.ts`).
- [x] Members per element (wall removal, opening, project-wide) for every role the directive lists
  (tubing, channels, wide-flange beams, columns, headers, jambs, sills, plates, gussets, floor
  reinforcement, floor transition and foundation plates, independent frame members, intermediate
  supports, anchorage, horizontal and vertical container connections); lengths from the opening
  geometry by length rule, entered bearing, per steel wall; lf, sf, weight, shop or site.
- [x] Steel material schedule and preliminary cut list from the stock lengths entered, no splicing;
  over-long pieces listed as not supplied; the least-steel stock length recommended
  (`packages/engine/src/structure-plan.ts`).
- [x] Connections: MIG, flux-core, stick, bolted, welded plate, mechanical connectors, mixed, custom;
  tracked by category (structural, opening reinforcement, container joining, floor transition,
  attachment) and shop or site. Weld length only from the detail (joints × segments × length) or an
  explicit allowance; never the cut length. Filler, gas, discs, crew and labour hours, welder hours,
  preparation, inspection, coating repair, temporary support, bolts; rates with no default.
- [x] Flags: missing reinforcement, missing section, missing connection detail, large opening,
  modified upper rail, corner post or castings, unsupported upper container, concentrated
  foundation loads, potential floor deflection, no document, approval invalidated (with §18's
  removed corner posts and load above).
- [x] Engineering documents per element, with an optional stored file (`/api/projects/:id/files`,
  `apps/api/test/files.test.ts`); approval fingerprints; any change to the element, its containers,
  members, connections or sections invalidates it; approved elements' lines engineer-specified.
  Budget lines stay available while engineering is outstanding.
- [x] Scheme comparison per wall removal: partial removal, clear span, intermediate supports,
  independent frame (geometry only).
- [x] Hot-work safety checklist (coatings, ventilation, fire prevention, inspection, hot work before
  foam), flagged against spray foam.
- [x] Browser test (`tests/e2e/structure.spec.ts`: section, members, weld detail, schedule without
  splices, approval invalidated by a change; the server dialogs load on demand).
- [ ] Members drawn in 2D and 3D, and weld locations as a construction layer: milestone 10.
- [ ] Steel prices per pound or per piece from suppliers: matched like other items in *Products and
  prices*; no steel supplier feed yet.

## 7. Waterproofing, sealing and corrosion protection

- [x] Sealing assemblies per joint kind: vertical and horizontal container joints (roof seams,
  stacked seams), roof and floor intersections, exterior corners, windows, doors, movement joints
  (`Design.weatherproofing`, *Quantities → Weatherproofing*; `packages/engine/src/weatherproofing.ts`;
  MATERIAL-ESTIMATING.md §23).
- [x] Each physical joint measured once, never once per container; the container assembly's half
  roof seams step aside (`packages/geometry/src/joints.ts`, `packages/geometry/test/joints.test.ts`:
  the six-container courtyard by hand).
- [x] Materials: polyurethane, hybrid and silicone sealants, butyl tape, EPDM gaskets, backer rod,
  metal (five metals) and flexible flashing, self-adhered and liquid membranes, sill pans,
  penetration boots, interior air seal.
- [x] Quantities: joint length, cartridges from the specified joint size and the product's volume,
  backer rod, flashing pieces with laps and fasteners, membrane sf and rolls with laps, corners,
  waste; missing data are gaps (`packages/engine/test/weatherproofing.test.ts`).
- [x] Window flashing as individual sill, jamb and head components; the §19 window 16 lf, 16 sf.
- [x] Weeps preserved: window sills left unsealed; warnings when sealed or when a drained cavity's
  base is sealed.
- [x] Utility penetrations (plumbing, electrical, HVAC, roof) as entered groups: boots, sealant
  along the circumference, warnings (also closes the item moved here from milestone 2).
- [x] Warnings: unsealed joints, missing flashing and sill pans, roof drainage (water
  accumulation), courtyard drainage, incompatible materials, unprotected penetrations.
- [x] Corrosion protection per surface (walls, roofs, underbody, cut edges): cleaning, mechanical
  rust removal, blasting with media, rust treatment; zinc-rich, epoxy and rust-inhibitive primers,
  intermediate, topcoats, marine, exterior paint, roof and underbody coatings; coats, coverage from
  the maker or volume solids and film thickness; gallons with loss; full or localized.
- [x] Corrugated area from the profile the user enters (exact trapezoid), never an assumed factor.
- [x] Standard, high-humidity and coastal exposure, with warnings (the coating maker chooses the
  system).
- [x] Browser test (`tests/e2e/weatherproofing.spec.ts`).
- [~] Weld-area protection: the connections' coating repair (milestone 6), not repeated here.
- [ ] Joints and flashing drawn as a construction layer in 2D and 3D: milestone 10.
- [x] Roof drainage design itself (slope, drains, gutters): milestone 8 (below).

## 8. Roofing and drainage, foundations and floor connections

- [x] Roof systems: existing container roof with a coating upgrade, TPO, EPDM, PVC, standing-seam
  metal, separate engineered over-roof; flat, shed, gable and custom configurations, per roof
  (`Design.roofing`, *Quantities → Roofing and drainage*; MATERIAL-ESTIMATING.md §24).
- [x] Exposed roof per container and edge classes (outside, courtyard, wall, roof), overhang corners
  (`packages/geometry/src/roofs.ts`, `packages/geometry/test/roofs.test.ts`).
- [x] Roof area with pitch and overhang, less openings; insulation, cover board, deck, underlayment,
  membranes (field and turned up walls, rolls with laps), panels and clips, coating, edge metal,
  wall flashing, termination bar, ridge cap, opening curbs, fasteners
  (`packages/engine/test/roofing.test.ts`).
- [x] Gutters (collinear eaves joined), hangers, end caps, downspouts per run, downspout pipe;
  drains and overflow scuppers or secondary drains.
- [x] Installation labour: crew- and labour-hours from the roofer's entered production rate and crew
  (a gap until entered), priced by the rate library.
- [x] Open courtyards detected and excluded from roof and conditioned floor unless covered; a
  covered courtyard is a roof with framing to engineer, optionally conditioned.
- [x] Drainage arrows in 2D and 3D, red where water goes into a courtyard, against a wall or into a
  valley (`packages/render3d/src/drainage.ts`, `packages/render3d/test/drainage.test.ts`,
  `tests/e2e/roofing.spec.ts`).
- [x] Warnings: ponding, slope below ¼ in 12, courtyard, wall and valley drainage, missing overflow,
  missing wind-uplift engineering, gable shape, covered courtyard, double insulation or coating.
- [x] Foundations: piers, continuous footings, slab, grade beams, piles, anchor plates and bolts,
  casting clamps, support points (corners shared or not, intermediate, extra), moisture and pest
  protection (`Design.foundation`, *Quantities → Foundation and floors*; MATERIAL-ESTIMATING.md §25).
- [x] Actual quantities when specified, gaps and an engineering allowance otherwise; preliminary
  engineering until documented.
- [x] Four corner supports not assumed sufficient after modifications (wall removals, large
  openings, stacking); concentrated loads from the structure design's columns.
- [x] Floors: keep, encapsulate or replace the factory floor, leveling, underfloor from the insulation
  design; floor bridges across wall removals.
- [x] Browser test (`tests/e2e/roofing.spec.ts`: rolls, valley, arrows in 2D and 3D, gutters,
  labour, foundation supports and piers, undo).
- [ ] Roof and foundation drawn as a construction layer: milestone 10.

## 9. Cost dashboard, live change preview, scenarios

- [x] Dashboard in *Quantities*: every category of directive §14, total, cost per finished living
  square foot, known / estimated / unpriced apart (`packages/engine/src/estimate.ts`,
  `packages/engine/test/estimate.test.ts`, `tests/e2e/cost-dashboard.spec.ts`; MATERIAL-ESTIMATING.md §26).
- [x] Charts with their figures, expandable lines, materials against labour, price certainty,
  completeness, missing information with links.
- [x] Cost by container, room, opening, construction phase and trade; each adds up to the total.
- [x] Budget (project and category), saved revisions, product price changes between revisions.
- [x] Unit prices for containers and materials without a supplier; never counted beside an approved
  product's price.
- [x] The last edit's cost change shown at once; optional cost bar on screen.
- [x] Change preview before committing: before, after, difference, percent, changes by group,
  engineering, living area, unpriced items; follows a drag; Apply, Cancel, Save as alternative.
- [x] Alternatives compared side by side without changing the design, incomplete ones marked.
- [~] "Automatically" before any modification: a setting, off by default, because every edit would
  then wait for *Apply* before it is saved. The owner may ask for it on by default.
- [ ] Clearances and finished floor elevations against the finished faces (from milestone 5): 10.

## 10. Checklist, contractor documents, construction layers

- [x] Project-specific checklist with dependencies, unresolved prerequisites and professional reviews
  (`packages/engine/src/checklist.ts`, `packages/engine/test/checklist.test.ts`, `tests/e2e/checklist.spec.ts`).
- [x] Contractor schedules, priced and unpriced, PDF, DOCX, XLSX and CSV; unresolved structural items kept
  out of the fabrication schedule (`packages/reports/src/construction.ts`, `packages/reports/test/construction.test.ts`).
- [x] Quote request per trade; engineering-dependent items apart in shopping lists.
- [x] Construction layers and inspector in 2D and 3D (directive §16): `packages/engine/src/layers.ts`,
  `packages/render2d/src/layers.ts`, `packages/render3d/src/constructionLayers.ts`,
  `apps/web/src/ui/ConstructionInspector.tsx`; tests `packages/engine/test/layers.test.ts`,
  `packages/render3d/test/construction-layers.test.ts`, `tests/e2e/construction-inspector.spec.ts`.
- [ ] Deferred items still open: clearances and finished floor elevations against the finished faces;
  selecting a container wall in 3D.
