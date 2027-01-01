# Master directive of 2026-12-31: where each section stands

Made by `node scripts/directive-matrix.mjs` from `docs/requirements/directive-matrix.json`: change that file, not this one.
The text of the directive is in `docs/requirements/MASTER-DIRECTIVE-2026-12-31.md`; the older numbering of 85 sections is in `docs/BUILD-PLAN-GENERATOR-CHECKLIST.md`.

Existing and missing functionality were read in the code at commit d1f880e, not measured. 'changes' lists what was done since. A section is "Complete and tested" only when every point of it works and is tested.

- Partially implemented: 89
- Not implemented: 11

| Section | Title | Status | Changed under this directive |
|---|---|---|---|
| [1](#section-1) | Constraint-aware design generation | Partially implemented |  |
| [2](#section-2) | Real steel-cut optimization | Partially implemented | yes |
| [3](#section-3) | Five meaningful design options | Partially implemented | yes |
| [4](#section-4) | Room sizing and space efficiency | Partially implemented |  |
| [5](#section-5) | Room adjacency and privacy | Partially implemented | yes |
| [6](#section-6) | Strict no-drill construction mode | Partially implemented | yes |
| [7](#section-7) | Complete wall assembly designer | Partially implemented |  |
| [8](#section-8) | Insulation and moisture modeling | Partially implemented |  |
| [9](#section-9) | Courtyard and site drainage | Partially implemented |  |
| [10](#section-10) | Foundation and support planning | Partially implemented | yes |
| [11](#section-11) | Roof design | Partially implemented | yes |
| [12](#section-12) | HVAC and conditioned area | Partially implemented | yes |
| [13](#section-13) | Plumbing generation | Partially implemented | yes |
| [14](#section-14) | Electrical generation | Partially implemented |  |
| [15](#section-15) | Unified penetration register | Partially implemented | yes |
| [16](#section-16) | Backing and mounting | Partially implemented |  |
| [17](#section-17) | Three-dimensional clash detection | Partially implemented |  |
| [18](#section-18) | Opening coordination | Partially implemented |  |
| [19](#section-19) | Main floor plan improvements | Partially implemented |  |
| [20](#section-20) | Architectural drawing quality | Partially implemented |  |
| [21](#section-21) | 3D presentation | Partially implemented |  |
| [22](#section-22) | Cost estimation | Partially implemented | yes |
| [23](#section-23) | Budget-aware redesign | Partially implemented | yes |
| [24](#section-24) | Area and quantity reconciliation | Partially implemented | yes |
| [25](#section-25) | Material takeoffs and cut lists | Partially implemented | yes |
| [26](#section-26) | PDF organization | Partially implemented |  |
| [27](#section-27) | Professional terminology | Partially implemented |  |
| [28](#section-28) | Design readiness dashboard | Partially implemented |  |
| [29](#section-29) | Professional review workflow | Partially implemented | yes |
| [30](#section-30) | Construction sequencing | Partially implemented |  |
| [31](#section-31) | Change propagation | Partially implemented |  |
| [32](#section-32) | Revision management | Partially implemented |  |
| [33](#section-33) | PDF quality control | Partially implemented |  |
| [34](#section-34) | Florida and regional support | Partially implemented | yes |
| [35](#section-35) | Performance and software quality | Partially implemented |  |
| [36](#section-36) | Regression fixtures | Partially implemented |  |
| [37](#section-37) | Before and after report | Partially implemented |  |
| [38](#section-38) | Original completion requirements | Partially implemented |  |
| [39](#section-39) | Physical container inventory | Partially implemented |  |
| [40](#section-40) | Used container inspection | Not implemented |  |
| [41](#section-41) | Container condition and repair costs | Partially implemented | yes |
| [42](#section-42) | Transportation feasibility | Partially implemented |  |
| [43](#section-43) | Crane and placement planning | Partially implemented |  |
| [44](#section-44) | Assembly and fabrication feasibility | Partially implemented |  |
| [45](#section-45) | Container joints | Partially implemented |  |
| [46](#section-46) | Field measurements and tolerances | Not implemented |  |
| [47](#section-47) | Property and site designer | Partially implemented |  |
| [48](#section-48) | Site orientation | Partially implemented |  |
| [49](#section-49) | Complete land development cost | Partially implemented |  |
| [50](#section-50) | Estimate confidence | Partially implemented | yes |
| [51](#section-51) | Procurement and supplier quotes | Partially implemented | yes |
| [52](#section-52) | Standardized components | Not implemented |  |
| [53](#section-53) | Furniture and equipment delivery | Partially implemented | yes |
| [54](#section-54) | Kitchen designer | Partially implemented |  |
| [55](#section-55) | Bathroom designer | Partially implemented |  |
| [56](#section-56) | Lighting and daylight | Partially implemented |  |
| [57](#section-57) | Acoustic and vibration design | Partially implemented |  |
| [58](#section-58) | Energy and operating costs | Partially implemented |  |
| [59](#section-59) | Solar and off-grid planning | Not implemented |  |
| [60](#section-60) | Fire and life safety | Partially implemented | yes |
| [61](#section-61) | Accessibility and aging in place | Partially implemented |  |
| [62](#section-62) | Multi-story and future expansion | Partially implemented |  |
| [63](#section-63) | Hybrid construction | Partially implemented |  |
| [64](#section-64) | Conventional construction comparison | Not implemented |  |
| [65](#section-65) | Maintenance and lifecycle | Not implemented |  |
| [66](#section-66) | Interactive construction walkthrough | Partially implemented |  |
| [67](#section-67) | Interactive dimension editing | Partially implemented |  |
| [68](#section-68) | Automatic correction engine | Partially implemented |  |
| [69](#section-69) | Transparent design scoring | Partially implemented |  |
| [70](#section-70) | Import and export | Partially implemented | yes |
| [71](#section-71) | Document and field management | Partially implemented |  |
| [72](#section-72) | Security and data integrity | Partially implemented | yes |
| [73](#section-73) | Unified project data model | Partially implemented |  |
| [74](#section-74) | Expanded testing and acceptance | Partially implemented |  |
| [75](#section-75) | Original implementation phases | Partially implemented |  |
| [76](#section-76) | Actual container corrugation designer | Partially implemented | yes |
| [77](#section-77) | Interior mounting system comparison | Partially implemented |  |
| [78](#section-78) | Material performance and product library | Partially implemented |  |
| [79](#section-79) | Adhesive and material compatibility | Not implemented |  |
| [80](#section-80) | Structural efficiency and container value | Partially implemented | yes |
| [81](#section-81) | Automatic container count optimization | Partially implemented | yes |
| [82](#section-82) | Automatic floor plan generation from requirements | Partially implemented |  |
| [83](#section-83) | Design diversity and optimization quality | Partially implemented |  |
| [84](#section-84) | Automatic requirement conflict resolution | Partially implemented |  |
| [85](#section-85) | Natural-language design editing | Not implemented |  |
| [86](#section-86) | Construction detail library | Partially implemented |  |
| [87](#section-87) | Interior and exterior elevations | Partially implemented |  |
| [88](#section-88) | Framing and finish layout drawings | Partially implemented |  |
| [89](#section-89) | Room finish and specification schedules | Partially implemented |  |
| [90](#section-90) | Complete owner-builder mode | Partially implemented | yes |
| [91](#section-91) | Tools and equipment planning | Partially implemented |  |
| [92](#section-92) | Construction cash flow | Not implemented |  |
| [93](#section-93) | Contractor bid and quote comparison | Partially implemented |  |
| [94](#section-94) | Change order management | Not implemented |  |
| [95](#section-95) | Inspection and quality control checklists | Partially implemented |  |
| [96](#section-96) | As-built and hidden utility records | Not implemented |  |
| [97](#section-97) | Complete user experience redesign | Partially implemented |  |
| [98](#section-98) | Professional presentation and sharing | Partially implemented |  |
| [99](#section-99) | Continuous validation and release quality | Partially implemented |  |
| [100](#section-100) | Final implementation and delivery requirements | Partially implemented | yes |

## Section 1

**Constraint-aware design generation** (requirement: line 145 of the directive). Status: **Partially implemented**.

- Existing: wizard needs with must/nice, lot and budget wishes; finish, correct and recheck loop; candidates rejected with a reason, ranked, shown side by side (packages/model/src/v4/wizard-wishes.ts, intent.ts, checks/generate.ts, optimize.ts, findings.ts, export-state.ts)
- Missing, and remaining limits: moisture, transport/assembly and property as ranking measures; energy is only a surface ratio; the nine issue classes are not separated as listed (no optimization-opportunity or product-specific class)
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: reports/test/optimize.test.ts, goals.test.ts, generated-wizard.test.ts, findings.test.ts

## Section 2

**Real steel-cut optimization** (requirement: line 188 of the directive). Status: **Partially implemented**.

- Existing: net area and cut length, share per wall, longest opening, whole stretch, post and top distances, overlaps, affected containers; smaller openings tried against the design as baseline (packages/geometry/src/steel-cuts.ts, checks/structure.ts, steel.ts, packages/engine/src/snapshot.ts)
- Missing, and remaining limits: ranking by reinforcement, welding, finishing or temporary support; alternatives by moved rooms, cargo doors, orientation, connectors, walkways, preserved containers
- Changes: Steel taken out in figures (area, share, edges, longest opening, distance to posts) beside a named baseline; zones and containers to keep whole, entered with their source, measured wall by wall and reported as warnings, which Optimize Design does not add to
- Files changed: `packages/reports/src/checks/steel.ts`, `packages/reports/src/buildplans.ts`, `packages/model/src/v4/steel-limits.ts`, `packages/engine/src/steel-limit-breaks.ts`, `apps/web/src/ui/SteelLimits.tsx`
- Depends on: structural clearances from an engineer or container drawings
- Tests added: `packages/reports/test/pinwheel-versions.test.ts`, `packages/editor-core/test/steel-limits.test.ts`, `tests/e2e/steel-limits.spec.ts`
- Tests there before: geometry/test/steel-cuts.test.ts, reports/test/steel.test.ts, steel-cut-once.test.ts

## Section 3

**Five meaningful design options** (requirement: line 233 of the directive). Status: **Partially implemented**.

- Existing: fourteen goals, layout-difference test, seeded variants, left-out reasons, table with 20 measures, sketches and 3D (checks/goals.ts, optimize.ts, web/ui/OptimizeContent.tsx)
- Missing, and remaining limits: profiles for duration, resale, maintenance, storm resilience, expansion and off-grid: named as not measurable, not offered; accessibility and privacy as measured by remarks; energy by outside surface only
- Changes: A set of up to five different designs for goals the owner chooses (default: cost, steel, floor, outside surface, balanced), a next best plan where one plan is best at several, the reasons when there are fewer, and all comparison figures; a layout without the main suite asked for says so
- Files changed: `apps/web/src/ui/OptimizeContent.tsx`, `packages/reports/src/checks/goals.ts`, `packages/reports/src/checks/optimize.ts`, `packages/reports/src/comparison.ts`
- Depends on: none
- Tests added: `packages/reports/test/comparison.test.ts`, `packages/reports/test/five-plans.test.ts`, `tests/e2e/optimize.spec.ts`
- Tests there before: reports/test/goals.test.ts, optimize.test.ts

## Section 4

**Room sizing and space efficiency** (requirement: line 288 of the directive). Status: **Partially implemented**.

- Existing: finished polygons, narrow parts, floor account by use, operating room, door swings, least/good/most sizes, owner ranges, search for better floor use, rooms kept open on purpose (packages/reports/src/space/*.ts, checks/ways.ts, packages/model/src/v4/space-brief.ts)
- Missing, and remaining limits: cabinet movement not confirmed; largest usable rectangle and "constrained area" not reported as named; no recorded evaluation of the sample's great room and 279 sq ft study against a program
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: reports/test/space.test.ts, account.test.ts, operate.test.ts, livability.test.ts

## Section 5

**Room adjacency and privacy** (requirement: line 329 of the directive). Status: **Partially implemented**.

- Existing: privacy remarks (bath door, toilet view, bedroom door), walking distances, room and door corrections, sound ways between rooms, privacy share in score (checks/livability.ts, correct.ts, bathroom-place.ts, packages/engine/src/acoustics.ts, packages/reports/src/space/near.ts)
- Missing, and remaining limits: closet or storage buffers as a deliberate correction; a preference does not change the score; new homes are not yet laid out by these wishes
- Changes: the owner enters pairs of rooms to be near, joined by a door or kept apart, each a preference or a requirement; measured through the home's own doors and walls, reported by the checks, and requirements met already are kept by Optimize Design; private bathrooms beside their bedroom are no fault
- Files changed: `packages/model/src/v4/room-relations.ts`, `packages/reports/src/checks/relations.ts`, `apps/web/src/ui/RoomRelations.tsx`
- Depends on: acoustic ratings of chosen products
- Tests added: `packages/editor-core/test/room-relations.test.ts`, `tests/e2e/room-relations.spec.ts`
- Tests there before: reports/test/livability.test.ts, acoustics.test.ts, bathroom-place.test.ts

## Section 6

**Strict no-drill construction mode** (requirement: line 364 of the directive). Status: **Partially implemented**.

- Existing: per-layer hold, support evidence, reviewed exceptions, failed/unverified states, glue never auto-approved, "free of shell" conversion, wall options (packages/engine/src/shell.ts, shell-others.ts, wall-options.ts, packages/model/src/v4/insulation.ts)
- Missing, and remaining limits: load transfer, thermal movement and inspection access are text evidence, not calculated; gutters and metal at the roof edge have no field for what they are fixed to
- Changes: five project-wide policies with a rule for each of twelve trades (packages/model/src/v4/attachment-policy.ts), applied to every layer, the roof covering, what hangs on walls, pipe supports and cable supports; register by trade (policyRegister), comparison of the policies for a design, printed in the construction schedules. Holes made on purpose keep their own record under every policy; glue alone fails under every policy
- Files changed: `packages/model/src/v4/attachment-policy.ts`, `packages/engine/src/shell.ts`, `packages/engine/src/shell-others.ts`, `apps/web/src/ui/AttachmentPolicy.tsx`, `packages/reports/src/construction.ts`
- Depends on: adhesive, clamp and framing approvals
- Tests added: `packages/editor-core/test/attachment-policy.test.ts`, `tests/e2e/attachment-policy.spec.ts`
- Tests there before: engine/test/shell.test.ts, shell-others.test.ts, reports/test/shell-notes.test.ts, wall-options.test.ts

## Section 7

**Complete wall assembly designer** (requirement: line 423 of the directive). Status: **Partially implemented**.

- Existing: editable layers per surface, scaled wall, floor-edge, ceiling, joint, wet-wall and backing details, finished losses recalculated (packages/model/src/v4/insulation.ts, packages/reports/src/details.ts, web/ui/Insulation.tsx, packages/engine/src/snapshot.ts)
- Missing, and remaining limits: per-layer cost, fire documentation and installation sequence fields; kitchen-service, acoustic and roof sections as own editable assemblies; real corrugation in details (typical ribs drawn)
- Changes: none yet
- Files changed: none
- Depends on: container profile drawings, product data
- Tests added: none
- Tests there before: engine/test/insulation.test.ts, layers.test.ts, reports/test/details.test.ts

## Section 8

**Insulation and moisture modeling** (requirement: line 462 of the directive). Status: **Partially implemented**.

- Existing: rated R only with source, warnings for bridging, condensation, trapped moisture, vapor, air barrier; water/air/vapor/warmth table by place (packages/engine/src/insulation.ts, control-layers.ts)
- Missing, and remaining limits: steel temperature or dew-point calculation, effective R, air-leakage value, drying model, radiant barrier and decorative-panel classes
- Changes: none yet
- Files changed: none
- Depends on: product properties, climate data, specialist hygrothermal analysis
- Tests added: none
- Tests there before: engine/test/insulation.test.ts, reports/test/control-layers.test.ts, warm-check.test.ts

## Section 9

**Courtyard and site drainage** (requirement: line 492 of the directive). Status: **Partially implemented**.

- Existing: surface, step, fall, drain count, overflow, cleanout entries; roof share, gallons per inch, doors; roof plan with arrows and planning drain marks (packages/engine/src/courtyard-water.ts, packages/reports/src/roofsheet.ts, web/ui/Weatherproofing.tsx)
- Missing, and remaining limits: per-courtyard entries (one record for all), spot elevations, low points, wall runoff, rainfall scenarios, blocked-drain simulation, grading, discharge route, courtyard section
- Changes: none yet
- Files changed: none
- Depends on: local rainfall intensity, outlet elevation, approved discharge
- Tests added: none
- Tests there before: reports/test/courtyard-water.test.ts, engine/test/weatherproofing.test.ts, downspouts.test.ts

## Section 10

**Foundation and support planning** (requirement: line 526 of the directive). Status: **Partially implemented**.

- Existing: support points, foundation plan, comparison of the program's systems with site facts, site and flood entries, warnings (packages/engine/src/foundation.ts, checks/foundation-options.ts, web/ui/FoundationsContent.tsx)
- Missing, and remaining limits: hybrid system not found; load paths under removed walls only as text, extra supports unplaced; coordination with independent framing, roofs and equipment
- Changes: An engineer's document counts only for the foundation, containers, openings and ground it was recorded for
- Files changed: `packages/model/src/v4/approvals.ts`, `packages/engine/src/foundation.ts`
- Depends on: soil report, loads, engineer's sizes and connections
- Tests added: `packages/editor-core/test/approvals.test.ts`
- Tests there before: reports/test/foundation-options.test.ts, engine/test/structure.test.ts, crawlspace.test.ts

## Section 11

**Roof design** (requirement: line 562 of the directive). Status: **Partially implemented**.

- Existing: six roof systems, flat/shed/gable/custom, insulation, deck, edges, gutters, downspouts, covered courtyard, roof plan and schedule, attachment state (packages/engine/src/roofing.ts, packages/reports/src/roofsheet.ts, packages/model/src/v4/roofing.ts)
- Missing, and remaining limits: ventilated and solar-ready options; dedicated roof section drawing; side-by-side roof comparison; openings and penetrations placed on the plan (count only); over-roof frame
- Changes: The same for the wind attachment of the roof
- Files changed: `packages/model/src/v4/approvals.ts`, `packages/engine/src/roofing.ts`
- Depends on: wind uplift design, manufacturer details
- Tests added: `packages/editor-core/test/approvals.test.ts`
- Tests there before: engine/test/roofing.test.ts, reports/test/roof-costs.test.ts, editor-core/test/roofing.test.ts

## Section 12

**HVAC and conditioned area** (requirement: line 598 of the directive). Status: **Partially implemented**.

- Existing: direct/indirect/unserved/unheated/undecided floor summing to finished floor, thermal envelope apart; mini-split and grille layout, line sets, condensate, ERV, load inputs (packages/engine/src/served.ts, hvac.ts, packages/reports/src/buildplans.ts)
- Missing, and remaining limits: comparison of system types or of the seven units with alternatives; dehumidification; per-unit noise, service access, condensate fall
- Changes: Served, indirectly served, unserved, unheated and undecided floor told apart for each room and in total
- Files changed: `packages/engine/src/served.ts`
- Depends on: Manual J/S/D calculation, equipment data
- Tests added: `packages/reports/test/one-measure.test.ts`
- Tests there before: reports/test/one-measure.test.ts, line-sets.test.ts, engine/test/hvac.test.ts

## Section 13

**Plumbing generation** (requirement: line 631 of the directive). Status: **Partially implemented**.

- Existing: fixtures, cold/hot/drain runs, drain fall and depth, water/drain crossings, valves, cleanouts, fall to sewer, riser, shared-pipe alternative (packages/engine/src/plumbing.ts, pipe-route.ts, pipe-crossings.ts, service-points.ts, checks/drain-space.ts, shared-pipes.ts)
- Missing, and remaining limits: vent routing, supply-pipe elevations, crossmember geometry, reserved access panels (needed ones listed, "None is drawn"), resolution of the three access problems not evidenced
- Changes: The plans no longer say that entered elevations are missing
- Files changed: `packages/reports/src/buildplans.ts`
- Depends on: plumber's sizing, container underframe drawings
- Tests added: none
- Tests there before: engine/test/pipe-route.test.ts, pipe-crossings.test.ts, service-points.test.ts, reports/test/shared-pipes.test.ts

## Section 14

**Electrical generation** (requirement: line 665 of the directive). Status: **Partially implemented**.

- Existing: automatic devices, circuits, panel schedule, load inventory, protection notes, open circuits, gas/electric choices, cable against posts and steel (packages/engine/src/electrical.ts, wiring.ts, equipment.ts, checks/conflicts.ts)
- Missing, and remaining limits: panel alternatives; cameras; generator, solar, battery, EV readiness; cable against studs, pipes and rails (the plans say untested)
- Changes: none yet
- Files changed: none
- Depends on: equipment ratings, adopted local code, utility data
- Tests added: none
- Tests there before: engine/test/electrical.test.ts, wiring.test.ts, reports/test/electrical-corrections.test.ts

## Section 15

**Unified penetration register** (requirement: line 703 of the directive). Status: **Partially implemented**.

- Existing: needed passages by trade compared with user-entered groups; group records reason, seal, corrosion, container, review (packages/engine/src/passages.ts, shell-others.ts, packages/model/src/v4/weatherproofing.ts)
- Missing, and remaining limits: one register with an ID per hole, surface, position, elevation, sleeve, fire, inspection; consolidation; synchronization with drawings and `planCost`; passages are counts, not places
- Changes: One register of crossings with an id, mark, container, surface, place, height, pipe size, what is near and what may share a hole
- Files changed: `packages/engine/src/passage-register.ts`, `packages/reports/src/construction.ts`
- Depends on: engineer/trade approval, firestop listings
- Tests added: `packages/reports/test/passage-register.test.ts`
- Tests there before: reports/test/passages.test.ts, engine/test/shell-others.test.ts

## Section 16

**Backing and mounting** (requirement: line 735 of the directive). Status: **Partially implemented**.

- Existing: places that hang, are tied back or may take grab bars, host wall, document note, schedule, one typical detail (packages/engine/src/backing.ts, packages/reports/src/details.ts, web/ui/Backing.tsx)
- Missing, and remaining limits: mirrors, handrails, wall cabinets, exterior equipment; reserved backing geometry, wall elevations, quantities; open places stay open until text is typed
- Changes: none yet
- Files changed: none
- Depends on: equipment weights and mounting instructions
- Tests added: none
- Tests there before: reports/test/details.test.ts

## Section 17

**Three-dimensional clash detection** (requirement: line 766 of the directive). Status: **Partially implemented**.

- Existing: rule-based conflicts for furniture, doors, pockets, drains, ducts, beams, posts, stairs, foundation, each with a nature; tested/partly/not-tested table (checks/conflicts.ts, clash-kinds.ts); readiness rows select items on the plan
- Missing, and remaining limits: general 3D volume test; studs, crossmembers, roof penetrations, reinforcement envelopes; professional-review and preference classes; clash highlighting, isolation or rerouting in 3D (generic section box only)
- Changes: none yet
- Files changed: none
- Depends on: engineer's member sizes
- Tests added: none
- Tests there before: reports/test/trades.test.ts, overhead.test.ts, readiness.test.ts

## Section 18

**Opening coordination** (requirement: line 806 of the directive). Status: **Partially implemented**.

- Existing: drawn size, rough opening from product, steel cut, clear-when-open data, stable D/W/O marks and cut IDs, swings, blocked windows, courtyard egress check (packages/engine/src/snapshot.ts, packages/model/src/v4/opening-clear.ts, checks/ways.ts, window-way.ts, code.ts)
- Missing, and remaining limits: reinforced and finished openings as own sizes; threshold, landing, flashing and screening coordination per opening
- Changes: none yet
- Files changed: none
- Depends on: manufacturer rough and clear openings
- Tests added: none
- Tests there before: reports/test/opening-clear.test.ts, window-way.test.ts, engine/test/snapshot.test.ts

## Section 19

**Main floor plan improvements** (requirement: line 841 of the directive). Status: **Partially implemented**.

- Existing: furnished, dimensioned, enlarged, ceiling and container plans, automatic scale and frame, lettering checks, north arrow, scale bar, key plan (packages/render2d/src/drawing.ts, compose.ts, packages/reports/src/buildplans.ts, ceilings.ts)
- Missing, and remaining limits: A2 and A0 sheets (`PAPER` has neither); circulation and accessibility plan sheets; the dimensioned and ceiling plans are extras outside the full package
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: reports/test/lettering.test.ts, sheet-layout.test.ts, enlarged.test.ts, render2d/test/compose.test.ts

## Section 20

**Architectural drawing quality** (requirement: line 868 of the directive). Status: **Partially implemented**.

- Existing: vector sheets, title block, sheet numbers, revision stamp, scales, keys, wall/floor/ceiling/wet-wall details, elevations and sections (packages/render2d/src/drawing.ts, packages/reports/src/details.ts, elevations.ts)
- Missing, and remaining limits: revision table; cross-referenced detail callouts not confirmed; own details for kitchens, bathrooms, laundry, utility, thresholds, roof edge, door and window heads/sills
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: reports/test/details.test.ts, sheet-keys.test.ts, symbol-key.test.ts, tests/e2e/pdf-look.spec.ts

## Section 21

**3D presentation** (requirement: line 893 of the directive). Status: **Partially implemented**.

- Existing: camera presets, room views, roof-off, exploded floors, 16 construction layers (structure, insulation, foundation, framing), wiring view, PNG/JPEG/WebP export (packages/render3d/src/cameras.ts, roomviews.ts, viewmodes.ts, packages/engine/src/layers.ts, web/ui/RenderWorkspace.tsx)
- Missing, and remaining limits: courtyard camera; plumbing and HVAC layers in 3D; construction stages; interior and courtyard pictures in the plan set (`planViews`)
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: render3d/test/construction-layers.test.ts, furnishings.test.ts, same-plane.test.ts, tests/e2e/pictures-3d.spec.ts

## Section 22

**Cost estimation** (requirement: line 921 of the directive). Status: **Partially implemented**.

- Existing: low/expected/high, provisional, unpriced list, added percentages, cost per four areas, source for each rate, regional index, contractor quotes, own rates, budget (packages/reports/src/costs.ts, cost-averages.ts, packages/engine/src/estimate.ts, packages/model/src/v4/rates.ts)
- Missing, and remaining limits: owner-builder/contractor/hybrid scenarios, escalation, optional upgrades and owner-supplied split in the plan estimate; waste and tax only if entered
- Changes: Openings between two containers count both steel walls; connections follow what stands at the lot; site services, insurance and loan are named as missing
- Files changed: `packages/reports/src/costs.ts`
- Depends on: local quotes; published averages combine labor and material
- Tests added: `packages/reports/test/costs.test.ts`
- Tests there before: reports/test/costs.test.ts, engine/test/estimate.test.ts, editor-core/test/rates.test.ts

## Section 23

**Budget-aware redesign** (requirement: line 950 of the directive). Status: **Partially implemented**.

- Existing: budget limit in Optimize, hinged for pocket/barn doors, narrower windows with stated saving, steel-keeping and shared-pipe variants, over/under text, no added problems (checks/savings.ts, optimize.ts, steel.ts, shared-pipes.ts)
- Missing, and remaining limits: savings for fewer containers, simpler roof or HVAC, finishes, less area, deferred upgrades; a stop on "within budget" while work is unpriced (defects 1, 2)
- Changes: No plan is called within the budget while work has no price; the comparison shows how many kinds have none; fewer containers count as better
- Files changed: `packages/reports/src/checks/optimize.ts`, `packages/reports/src/checks/traits.ts`, `apps/web/src/ui/WizardWishes.tsx`, `apps/web/src/ui/OptimizeContent.tsx`
- Depends on: none
- Tests added: `packages/reports/test/budget.test.ts`
- Tests there before: reports/test/budget.test.ts, tests/e2e/optimize.spec.ts

## Section 24

**Area and quantity reconciliation** (requirement: line 974 of the directive). Status: **Partially implemented**.

- Existing: exact-mm snapshot; one deck/patio measure used by area table, both takeoffs and estimate; served states, footprint, site coverage, explanations (packages/engine/src/snapshot.ts, served.ts, packages/geometry/src/outdoor-floor.ts)
- Missing, and remaining limits: wall and roof areas come from other services (roofing.ts, takeoff2); circulation defined twice (snapshot and space/account.ts); no reconciliation test across walls, roofs and site coverage
- Changes: One measure for decks, patios, courtyards and gross floor
- Files changed: `packages/geometry/src/outdoor-floor.ts`, `packages/geometry/src/envelope.ts`
- Depends on: lot size, entered by the user
- Tests added: `packages/reports/test/one-measure.test.ts`
- Tests there before: reports/test/one-measure.test.ts, account.test.ts, room-types.test.ts

## Section 25

**Material takeoffs and cut lists** (requirement: line 1006 of the directive). Status: **Partially implemented**.

- Existing: net/waste/purchase, kerf, stock-length and sheet choice, offcuts within a surface, stud-aligned joints, grouped cuts, wall labels, diagrams (packages/engine/src/linear.ts, sheets.ts, takeoff2/engine.ts, packages/reports/src/cutsheet.ts)
- Missing, and remaining limits: six maturity levels (only a per-line confidence), grain, remnants across surfaces or inventory, stock at hand, cost-based optimization, fabrication lock
- Changes: Offcuts used on other surfaces, and whole sheets at hand, both on request
- Files changed: `packages/engine/src/sheets.ts`, `packages/model/src/v4/board-cutting.ts`, `apps/web/src/ui/BoardCutting.tsx`
- Depends on: supplier stock and measured dimensions
- Tests added: `packages/engine/test/board-cutting.test.ts`
- Tests there before: engine/test/sheets.test.ts, linear.test.ts, reports/test/cutting-lists.test.ts, engine/test/board-joints.test.ts

## Section 26

**PDF organization** (requirement: line 1037 of the directive). Status: **Partially implemented**.

- Existing: part tick-boxes; 5 reader profiles (full, owner, concept, budget, engineering); "What is still open" table with finding IDs; contents page and PDF bookmarks; separate BOM/contractor reports in PDF/DOCX/XLSX/CSV (packages/reports/src/buildplans.ts, checks/export-state.ts, apps/web/src/reportPdf.ts, ui/Reports.tsx)
- Missing, and remaining limits: design comparison, purchasing, sequencing and professional review packages; separate structural and MEP packages; clickable contents and cross-references (no link annotations in reportPdf.ts); one master issue register (conflicts, health, readiness and findings are separate lists)
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: buildplans.test.ts, export-state.test.ts, tests/e2e/build-plans.spec.ts

## Section 27

**Professional terminology** (requirement: line 1063 of the directive). Status: **Partially implemented**.

- Existing: owner/contractor/designer reader setting for findings and steps (apps/web/src/findingWords.ts, steps.ts); plural helpers; placeholder-word check in the finished PDF (packages/reports/src/pdf-inspect.ts)
- Missing, and remaining limits: the reader setting does not reach drawings, schedules or the build plans PDF; no controlled glossary; informal terms remain in plans ("Holding the steel up while it is cut", "What the money is for"); labor/labour mixed
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: plan-wording.test.ts, buildplans.test.ts (undefined/NaN text)

## Section 28

**Design readiness dashboard** (requirement: line 1079 of the directive). Status: **Partially implemented**.

- Existing: readiness areas with Show/Open navigation; design health with 16 areas and 8 states; correction preview with plan, 3D and cost; Auto-Correct All with undo; effect of an answer (packages/reports/src/checks/readiness.ts, health.ts, correct-all.ts, dependents.ts; ui/ReadinessContent.tsx, DesignCheckContent.tsx, MissingAnswer.tsx)
- Missing, and remaining limits: fire safety, accessibility and materials as own categories; one dashboard (readiness and health use different categories and counts); "automatically correctable", "user decision" and "dependencies" as states per category
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: readiness.test.ts, health.test.ts, correct-everything.test.ts, tests/e2e/checks.spec.ts, health.spec.ts, design-check.spec.ts

## Section 29

**Professional review workflow** (requirement: line 1102 of the directive). Status: **Partially implemented**.

- Existing: structural documents with title, kind, engineer, license, date, reference, file SHA-256, covered elements; approval fingerprints invalidated by change; files on site conditions (packages/model/src/v4/structure.ts, conditions.ts, ui/Structure.tsx)
- Missing, and remaining limits: documents for containers, foundations, roofs, equipment, utilities, drainage (foundation and roof have only a tick and reference text); revision and scope fields; superseded status; document history; stacked or neighbouring containers do not invalidate
- Changes: Approvals cover everything cut out of the same containers, and for the whole project every container
- Files changed: `packages/model/src/v4/structure.ts`
- Depends on: the documents themselves
- Tests added: `packages/editor-core/test/approvals.test.ts`
- Tests there before: engine/test/structure.test.ts, editor-core/test/structure.test.ts, apps/api/test/files.test.ts

## Section 30

**Construction sequencing** (requirement: line 1116 of the directive). Status: **Partially implemented**.

- Existing: design-dependent task list with prerequisites, blockers, issues, professional named, three STOP hold points, notes and ticks (packages/engine/src/checklist.ts, ui/Checklist.tsx)
- Missing, and remaining limits: durations, dates, Gantt, critical path, parallel-work view, trade assignment; tasks for survey, soil investigation, procurement, commissioning; documents linked per task
- Changes: none yet
- Files changed: none
- Depends on: real durations and lead times from contractors (user-entered ones could be built now)
- Tests added: none
- Tests there before: engine/test/checklist.test.ts, tests/e2e/checklist.spec.ts

## Section 31

**Change propagation** (requirement: line 1149 of the directive). Status: **Partially implemented**.

- Existing: derived results recomputed from one design; incremental takeoff; TOUCHES/LEADS_TO system table with before/after figures; stale-check and stale-plans notices; revision on every sheet (packages/reports/src/checks/dependents.ts, packages/engine/src/takeoff2/engine.ts, apps/web/src/lastPlans.ts)
- Missing, and remaining limits: object-level dependency graph; dependents table explains corrections rather than driving recalculation; no costs, siding or cabinetry nodes; foundation and roof engineering ticks survive changes; no test covering the whole insulation-change chain
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: dependents.test.ts, same-revision.test.ts, takeoff-v2.incremental.test.ts

## Section 32

**Revision management** (requirement: line 1161 of the directive). Status: **Partially implemented**.

- Existing: named alternatives (max 8), duplicate, rename, apply; immutable server revisions with restore; plan overlay, change list, findings only in one version; cost and steel comparison table (ui/VersionsContent.tsx, ui/Alternatives.tsx, apps/api/src/routes/projects.ts)
- Missing, and remaining limits: revision clouds and revision table on sheets; named server revisions; cost, material and steel differences inside the version comparison (it points to another table; server revisions have none); long local history without a server
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: tests/e2e/versions.spec.ts, cost-dashboard.spec.ts, apps/api/test/platform.test.ts

## Section 33

**PDF quality control** (requirement: line 1182 of the directive). Status: **Partially implemented**.

- Existing: finished PDF reopened and compared: letters, clipping, overlap, empty/sparse pages, contents, sheet references and numbers, revision, name, units, scale, small text, counts, schedules, cost; larger-paper retry (packages/reports/src/pdf-inspect.ts, pdf-read.ts, render2d/src/compose.ts)
- Missing, and remaining limits: explicit checks in that inspection for legends, broken tables, orphaned headings, orientation; visual regression of rendered pages (no image comparison in the test suite); print-legibility validation
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: tests/e2e/pdf-look.spec.ts, lettering.test.ts, sheet-layout.test.ts, sheet-keys.test.ts

## Section 34

**Florida and regional support** (requirement: line 1211 of the directive). Status: **Partially implemented**.

- Existing: two Florida residential packs (8th 2023, 9th 2026) and an IBC container pack with source URL, read method, transcription date, per-rule reviewer; user-entered wind, flood, soil, frost, snow, seismic with source (data/rules/, packages/reports/src/checks/code.ts, packages/model/src/v4/conditions.ts)
- Missing, and remaining limits: other states; county/municipal amendments as rules; coastal, termite, rainfall, corrosion and energy-code data; pack chosen by location (Florida is used for every design)
- Changes: Florida's rules are only a hint for a home in another state
- Files changed: `packages/reports/src/checks/code.ts`
- Depends on: 9th Edition full text (pack note says not publicly readable 2026-12-23); local amendments; human comparison of draft rules
- Tests added: `packages/reports/test/other-state.test.ts`
- Tests there before: checks.test.ts, rule-facts.test.ts, rule-method.test.ts

## Section 35

**Performance and software quality** (requirement: line 1223 of the directive). Status: **Partially implemented**.

- Existing: incremental takeoff; worker jobs with progress and stop; autosave with retry; undo/redo; stored text kept before repairs; validation and limits; seeded random-design tests; perf e2e (apps/web/src/background.ts, packages/editor-core/src/persist.ts, store.ts, packages/model/src/v4/schema.ts)
- Missing, and remaining limits: PDF export in the worker (buildPlans.ts lays out on the page) and a cancel button for it; user-visible generation seed; responsiveness test during export
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: editor-core/test/editor.test.ts, takeoff-v2.incremental.test.ts, random-designs.test.ts, older-designs.test.ts, tests/e2e/perf.spec.ts

## Section 36

**Regression fixtures** (requirement: line 1231 of the directive). Status: **Partially implemented**.

- Existing: original pinwheel and versions, single, two-container, courtyard, mixed-length, multi-story samples; wizard matrix; pairwise; damaged random designs; older project files (packages/model/src/v4/sample-list.ts, packages/reports/test/fixtures/, test/wizard-matrix.test.ts)
- Missing, and remaining limits: named end-to-end fixtures for no-drill, conventional attachment, hot-humid, cold, accessible, restricted budget, missing site data and impossible requirements (only separate feature tests); one matrix running every listed function on every fixture
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: samples.test.ts, pairwise.test.ts, accessible.test.ts, budget.test.ts, shell.test.ts, hvac-sun.test.ts

## Section 37

**Before and after report** (requirement: line 1255 of the directive). Status: **Partially implemented**.

- Existing: measured table of original pinwheel against versions A, B, C: floor areas, cut length, cost and range, bedroom window share, five livability faults (docs/PINWHEEL-VERSIONS.md, packages/reports/test/pinwheel-versions.test.ts)
- Missing, and remaining limits: largest opening, wall percentages, structural and foundation issue counts, HVAC coverage, penetrations, no-drill violations, backing, fixture access, missing-cost count, PDF pages, readability, professional items; report against the 81-page reference export
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: pinwheel-versions.test.ts (table must equal measurement)

## Section 38

**Original completion requirements** (requirement: line 1265 of the directive). Status: **Partially implemented**.

- Existing: features span wizard, editor, 3D, checks, estimator, takeoff, cutting, plans, schema and docs; web build 105 in history
- Missing, and remaining limits: depends on open sections 1 to 37; no record found of every page of regenerated samples being inspected for this directive
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: unit and e2e suites exist, not run here

## Section 39

**Physical container inventory** (requirement: line 1281 of the directive). Status: **Partially implemented**.

- Existing: 10/20/40/45 ft standard and high cube specs with source status; custom outside sizes; label and finishes (packages/model/src/v4/specs.ts, types.ts, schema.ts)
- Missing, and remaining limits: reefer, open-side and double-door types; per-unit ID, manufacturer, year, condition, price, supplier, delivery, actual inside dimensions, corner geometry, door orientation, corrugation, photos, inspections; replacing a conceptual unit with a purchased one
- Changes: none yet
- Files changed: none
- Depends on: supplier data sheets for purchased units
- Tests added: none
- Tests there before: editor-core/test/branches.test.ts (custom sizes), model/test/v4.test.ts

## Section 40

**Used container inspection** (requirement: line 1302 of the directive). Status: **Not implemented**.

- Existing: only two checklist tasks, "Inspect the containers before buying" and "Assess existing coatings and floor treatment" (packages/engine/src/checklist.ts)
- Missing, and remaining limits: per-container inspection workflow, all inspection fields, photos, measurements, reports, status, remediation allowances
- Changes: none yet
- Files changed: none
- Depends on: on-site inspection results and laboratory tests
- Tests added: none
- Tests there before: none for a workflow

## Section 41

**Container condition and repair costs** (requirement: line 1314 of the directive). Status: **Partially implemented**.

- Existing: estimate names "Checking, cleaning and rust repair" as unpriced (packages/reports/src/costs.ts); generic rate lines can hold a user's own sum
- Missing, and remaining limits: one figure for each kind, not for each single container; condition findings (section on inspection) do not lead to costs; no published rates for preparation are on record
- Changes: prices by size, transport and nine items of preparation for five kinds of container, as offered to the owner; comparison of total cost, only between kinds with every figure; the kind chosen goes into the estimate; printed with the plans
- Files changed: `packages/model/src/v4/container-supply.ts`, `packages/reports/src/costs.ts`, `packages/reports/src/container-value.ts`, `apps/web/src/ui/ContainerSupply.tsx`
- Depends on: repair and condition-grade prices (user-entered allowances could be built now)
- Tests added: `packages/editor-core/test/container-supply.test.ts`, `tests/e2e/container-supply.spec.ts`
- Tests there before: costs.test.ts checks only that it is named as missing

## Section 42

**Transportation feasibility** (requirement: line 1324 of the directive). Status: **Partially implemented**.

- Existing: entered gate width, overhead height and access text compared with container size; hauler questions; delivery average (packages/reports/src/checks/feasibility.ts, packages/model/src/v4/conditions.ts)
- Missing, and remaining limits: vehicle model, distance, driveway geometry, turning space, slope/ground/tree/utility checks, staging, delivery order, route drawing, permit and escort costs
- Changes: none yet
- Files changed: none
- Depends on: hauler vehicle data and route survey
- Tests added: none
- Tests there before: feasibility.test.ts

## Section 43

**Crane and placement planning** (requirement: line 1336 of the directive). Status: **Partially implemented**.

- Existing: lift count, distance to the farthest container, crane setback entry, "middle not last" and stacking remarks, closed-courtyard warning, one-visit crane average, lifting-plan task (packages/reports/src/checks/feasibility.ts, costs.ts)
- Missing, and remaining limits: modelled placement order, setup areas, obstacles, restricted zones, reach drawing, sequence conflict evaluation, separate mobilization in the plan estimate, visits other than one
- Changes: none yet
- Files changed: none
- Depends on: crane load charts, container weights, qualified lift plan
- Tests added: none
- Tests there before: feasibility.test.ts

## Section 44

**Assembly and fabrication feasibility** (requirement: line 1350 of the directive). Status: **Partially implemented**.

- Existing: remarks on narrow gaps between containers, equipment and furniture carry-in, service space, panel access, fixtures needing access panels, pre-closure STOP checks (checks/feasibility.ts, delivery.ts, service-space.ts, packages/engine/src/closing.ts)
- Missing, and remaining limits: trapped assemblies and inaccessible fasteners per connection; preassembly requirements; off-site/on-site/factory-finished/hybrid choice; separate pre- and post-placement checklists
- Changes: none yet
- Files changed: none
- Depends on: product installation manuals
- Tests added: none
- Tests there before: feasibility.test.ts, delivery.test.ts, service-space.test.ts, checklist.test.ts

## Section 45

**Container joints** (requirement: line 1360 of the directive). Status: **Partially implemented**.

- Existing: derived joint runs (side seams, roof seams, stacked, roof intersections, base, corners) with lengths; sealing products and takeoff per joint kind (packages/geometry/src/joints.ts, packages/model/src/v4/weatherproofing.ts, packages/engine/src/weatherproofing.ts)
- Missing, and remaining limits: persistent joint objects with ID and status; end-to-end, offset, L, T and connector classes; gap, elevation, connection, insulation, trim, drainage, maintenance and movement data per joint
- Changes: none yet
- Files changed: none
- Depends on: joint and connection details from the engineer
- Tests added: none
- Tests there before: geometry/test/joints.test.ts, engine/test/weatherproofing.test.ts

## Section 46

**Field measurements and tolerances** (requirement: line 1370 of the directive). Status: **Not implemented**.

- Existing: nominal sizes marked typical-unverified; custom outside dimensions; drawing-based "measured" findings, which are not field measurements (packages/model/src/v4/specs.ts, packages/reports/src/checks/measured.ts)
- Missing, and remaining limits: actual-dimension records, uncertainty, floor elevations, corner coordinates, squareness, foundation alignment, cumulative tolerance, mobile worksheets, invalidation of fabrication sizes
- Changes: none yet
- Files changed: none
- Depends on: field measurements
- Tests added: none
- Tests there before: none

## Section 47

**Property and site designer** (requirement: line 1384 of the directive). Status: **Partially implemented**.

- Existing: text/number site conditions (setbacks, easements, lot area, slope, flood, utilities) with source class and attached file; two elevation conflict checks (packages/model/src/v4/conditions.ts, ui/Site.tsx)
- Missing, and remaining limits: address/parcel, boundary polygon, drawn setbacks, existing structures, trees, wells, elevation points; buildable-area polygon; placement evaluation (readiness.ts itself lists the site plan as missing)
- Changes: none yet
- Files changed: none
- Depends on: survey and parcel data (manual boundary entry could be built now)
- Tests added: none
- Tests there before: readiness.test.ts

## Section 48

**Site orientation** (requirement: line 1396 of the directive). Status: **Partially implemented**.

- Existing: NOAA-formula sun by place, date and time with 3D shadows; plan facing; glass by true side; shade angles; outdoor unit kept off afternoon sun in hot climates (packages/render3d/src/solar.ts, ui/ViewModes.tsx, checks/shade.ts, surroundings.ts, packages/engine/src/hvac.ts)
- Missing, and remaining limits: side-by-side orientation comparison with figures; heat gain; views, noise, driveway, utility distance, trees, solar and expansion scoring
- Changes: none yet
- Files changed: none
- Depends on: local weather and site surroundings
- Tests added: none
- Tests there before: render3d/test/solar.test.ts, shade.test.ts, surroundings.test.ts, hvac-sun.test.ts

## Section 49

**Complete land development cost** (requirement: line 1406 of the directive). Status: **Partially implemented**.

- Existing: averages for foundation, delivery, crane, engineering, permits, connections; own sums for site work, drainage, impact fees, tax; low/expected/high by cost kind; missing work named (packages/reports/src/costs.ts, cost-averages.ts)
- Missing, and remaining limits: land amount, closing, environmental, septic, well, architecture, security, temporary services, insurance, fencing, financing as lines; survey, clearing, grading, driveway, landscaping only lumped or unpriced; land/total-project/optional split
- Changes: none yet
- Files changed: none
- Depends on: local fees and quotes
- Tests added: none
- Tests there before: costs.test.ts (sums, nothing twice)

## Section 50

**Estimate confidence** (requirement: line 1447 of the directive). Status: **Partially implemented**.

- Existing: low/expected/high totals labelled as every item at its low or high; counted versus provisional shares; weak-source share; no invented percentages (packages/reports/src/costs.ts costConfidence, costBySort)
- Missing, and remaining limits: optimistic, conservative and custom scenarios; items that rise together are named in words only
- Changes: The ten items with the widest price range, each with the total at its low and its high price
- Files changed: `packages/reports/src/costs.ts`
- Depends on: none for ranking and scenarios; cost distribution data for real statistics
- Tests added: `packages/reports/test/container-value.test.ts`
- Tests there before: costs.test.ts

## Section 51

**Procurement and supplier quotes** (requirement: line 1463 of the directive). Status: **Partially implemented**.

- Existing: offers, packs, price basis, quote dates and expiry, lead time, tax and delivery per supplier (packages/catalog/src/price.ts, purchase.ts, delivered.ts); shopping list and RFQ (packages/reports/src/shopping.ts); BOM by trade, supplier or CSI (bom.ts); CSV/XLSX/DOCX/PDF export
- Missing, and remaining limits: order, delivery and installation records (Purchased/Received are only blank print boxes); grouping by room, container, phase or delivery date; single-supplier versus split comparison in the app (`compareBaskets` has no caller)
- Changes: What is not settled about an order is said even when it has a total
- Files changed: `packages/reports/src/shopping.ts`
- Depends on: supplier prices, quotes, lead times, tax rate
- Tests added: none
- Tests there before: shopping, reports, delivered, price-purchase, compare-search-csv

## Section 52

**Standardized components** (requirement: line 1475 of the directive). Status: **Not implemented**.

- Existing: neighbours only: board-cut and offcut planning (packages/engine/src/sheets.ts, shares.ts), opening units grouped by type and size (packages/catalog/src/opening-units.ts), locks
- Missing, and remaining limits: any standardization optimizer for doors, windows, cabinets, fixtures, lumber, trim, lighting, plumbing or HVAC; reductions in unique products, waste, complexity, installation time, replacement difficulty and cost
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: none for this section

## Section 53

**Furniture and equipment delivery** (requirement: line 1485 of the directive). Status: **Partially implemented**.

- Existing: carry-in search through doors, turns, heads, stairs and three assembly stages, with own packed sizes and "before fittings/walls" results (packages/reports/src/checks/delivery.ts, packages/render3d/src/delivery.ts)
- Missing, and remaining limits: theater seats, cabinets, counters and showers are never evaluated; lifting in through a window or from outside; outdoor HVAC units; replacement access is a sentence, not a checked route; handrails not modelled
- Changes: Theater seats, showers, counters and islands are listed as not checked until their packed size is entered
- Files changed: `packages/reports/src/checks/delivery.ts`
- Depends on: packed sizes of the products bought
- Tests added: `packages/reports/test/delivery.test.ts`
- Tests there before: packages/reports/test/delivery.test.ts, service-space.test.ts

## Section 54

**Kitchen designer** (requirement: line 1495 of the directive). Status: **Partially implemented**.

- Existing: counters, island, pantry, sinks, fridge, stove, dishwasher, vented hood; checks for triangle, aisle, traffic, two cooks (packages/reports/src/checks/livability.ts); access aisles (accessible.ts); equipment connections (packages/engine/src/equipment.ts); kitchen takeoff with backsplash (takeoff2/assemblies.ts)
- Missing, and remaining limits: a kitchen designer; peninsula, microwave, separate wall oven or cooktop, wall cabinets; kitchen elevations; cabinet and countertop schedule with cut-outs; hood airflow
- Changes: none yet
- Files changed: none
- Depends on: cabinet and appliance data sheets
- Tests added: none
- Tests there before: livability, more-counter, equipment, use-distances

## Section 55

**Bathroom designer** (requirement: line 1505 of the directive). Status: **Partially implemented**.

- Existing: showers in five sizes, tubs, vanities, toilets; clearances, basin and exhaust checks (packages/reports/src/checks/code.ts); grab-bar backing places (packages/engine/src/backing.ts); shower sizing; shower membrane quantities separate from tile (assemblies.ts); wet-area hold task (checklist.ts)
- Missing, and remaining limits: wet-room and curbless concepts; placeable grab bars; drain position and floor slope; bathroom-specific enlarged plans and interior elevations (enlarged sheets are made only where a plan is too dense); waterproofing detail records
- Changes: none yet
- Files changed: none
- Depends on: tested membrane and drain system data
- Tests added: none
- Tests there before: bathroom-place, suite-showers, basins, storage, details

## Section 56

**Lighting and daylight** (requirement: line 1517 of the directive). Status: **Partially implemented**.

- Existing: glass-to-floor ratio and shade angles (packages/reports/src/checks/shade.ts); sun by place, date and clock (packages/render3d/src/solar.ts); day, dusk and night presets while walking (lighting.ts); lights, switches and ceiling plan (packages/engine/src/electrical.ts)
- Missing, and remaining limits: daylight levels; task/general/accent/courtyard classification; fixture lumens or photometric data in the design; emergency lighting; an explicit statement separating pictures from photometric analysis was not found
- Changes: none yet
- Files changed: none
- Depends on: fixture IES or lumen data
- Tests added: none
- Tests there before: shade, solar, lighting, electrical, ceilings; tests/e2e/realistic.spec.ts

## Section 57

**Acoustic and vibration design** (requirement: line 1529 of the directive). Status: **Partially implemented**.

- Existing: bedroom-to-loud-room paths, door/outlet/duct/steel bridges, eight measures, evidence records, topics airborne/impact/vibration, no invented ratings (packages/engine/src/acoustics.ts, apps/web/src/ui/Sound.tsx)
- Missing, and remaining limits: outdoor units, HVAC equipment and plumbing noise as sources; quiet rooms other than bedrooms; side-by-side assembly comparison; colour-coded conflict map; echo is explained only
- Changes: none yet
- Files changed: none
- Depends on: laboratory reports for the exact assemblies
- Tests added: none
- Tests there before: packages/reports/test/acoustics.test.ts, states.test.ts, tests/e2e/sound.spec.ts

## Section 58

**Energy and operating costs** (requirement: line 1543 of the directive). Status: **Partially implemented**.

- Existing: annual heat and simple sun-adjusted cooling by degree days, from entered U, SHGC, COP and $/kWh; design-temperature heat flow; ideas with savings; missing inputs named (packages/engine/src/energy-use.ts, apps/web/src/ui/EnergyUse.tsx)
- Missing, and remaining limits: monthly figures; dehumidification, ventilation, water heating, lighting, appliances, standby, solar; fuel prices, occupancy, thermostat, escalation; equipment comparison
- Changes: none yet
- Files changed: none
- Depends on: climate normals, tariffs, equipment ratings
- Tests added: none
- Tests there before: packages/engine/test/energy-use.test.ts, tests/e2e/energy.spec.ts

## Section 59

**Solar and off-grid planning** (requirement: line 1555 of the directive). Status: **Not implemented**.

- Existing: neighbours only: sewer/septic and water supply site entries (packages/model/src/v4/conditions.ts), sewer-fall check (drain-space.ts), roof area and roof-water figures
- Missing, and remaining limits: solar, batteries, generators, critical loads, rainwater collection, well and septic planning, equipment-room sizing, storage and demand balance
- Changes: none yet
- Files changed: none
- Depends on: utility rules, equipment data, structural review of roof loads
- Tests added: none
- Tests there before: none for this section

## Section 60

**Fire and life safety** (requirement: line 1565 of the directive). Status: **Partially implemented**.

- Existing: escape openings with data-sheet clear sizes, closed-courtyard exclusion, exit door, halls, stairs, guards, smoke and CO alarms (packages/reports/src/checks/code.ts); unknown stays unknown; furniture included in ways
- Missing, and remaining limits: measured exit travel and discharge to the street; closed-door scenarios; garage separation; batteries; fuel-equipment clearances; emergency-vehicle access; fire-rated separation
- Changes: A room named a garage is taken into account by the alarm rule
- Files changed: `packages/reports/src/checks/code.ts`
- Depends on: every rule pack is still a draft with no verifier; local authority interpretation
- Tests added: none
- Tests there before: checks, room-types, rule-facts, opening-clear, window-way

## Section 61

**Accessibility and aging in place** (requirement: line 1577 of the directive). Status: **Partially implemented**.

- Existing: walker, wheelchair, aging and custom profiles; doors, halls, turning circle, toilet, aisles, bedside, reach, ramps, outdoor access; ADA labelled voluntary for a private house (packages/model/src/v4/access.ts, packages/reports/src/checks/accessible.ts, ramps.ts)
- Missing, and remaining limits: threshold heights as data; shower entry and size; knee space, kitchen reach and controls beyond switches/outlets; a future-improvement plan (one grab-bar note only); a named reduced-mobility profile
- Changes: none yet
- Files changed: none
- Depends on: applicable legal requirements for the project
- Tests added: none
- Tests there before: accessible, ramps, body, use-distances

## Section 62

**Multi-story and future expansion** (requirement: line 1589 of the directive). Status: **Partially implemented**.

- Existing: levels, stacking, bearing and cantilever flags, interior/exterior stairs with headroom and landings, balconies, roof decks, plumbing between floors (packages/engine/src/structure.ts, packages/reports/src/checks/stair-space.ts, add-container.ts)
- Missing, and remaining limits: mezzanines; turned stairs are compared but not drawn; phased expansion designs; upper-floor crane sequencing; load-path documentation; roof-deck waterproofing design
- Changes: none yet
- Files changed: none
- Depends on: engineered load path
- Tests added: none
- Tests there before: stair-space, stair-shapes, structure, pipes-between-floors, wizard-stairs, supports

## Section 63

**Hybrid construction** (requirement: line 1599 of the directive). Status: **Partially implemented**.

- Existing: "Framed Room Floor", decks, porches and flat/pitched roofs outside containers (packages/model/src/v4/catalog.ts), framed-floor quantities (takeoff2/assemblies.ts)
- Missing, and remaining limits: framed exterior walls and enclosed framed rooms, corridors, breezeways, garages, utility buildings; metal-framed buildings; hybrid versus all-container comparison; steel/fabrication savings against added cost; all-container requirement switch
- Changes: none yet
- Files changed: none
- Depends on: regional framed-construction rates
- Tests added: none
- Tests there before: roof and deck tests only (roofs, supports, roof-costs)

## Section 64

**Conventional construction comparison** (requirement: line 1621 of the directive). Status: **Not implemented**.

- Existing: alternatives comparison and published container-home averages (packages/engine/src/estimate.ts, packages/reports/src/costs.ts), container designs only
- Missing, and remaining limits: conventional, hybrid or other system model with equal scope; area, labour, engineering, transport, duration, operating and maintenance comparison
- Changes: none yet
- Files changed: none
- Depends on: sourced conventional-construction rates for the region
- Tests added: none
- Tests there before: none

## Section 65

**Maintenance and lifecycle** (requirement: line 1633 of the directive). Status: **Not implemented**.

- Existing: neighbours only: a warranty field in catalog product data (packages/catalog/src/product.ts), service-space checks, "will have to be replaced" text
- Missing, and remaining limits: homeowner manual, intervals, installation dates, warranty tracking, replacement allowances, service records, lifecycle costs
- Changes: none yet
- Files changed: none
- Depends on: manufacturer maintenance intervals and warranties
- Tests added: none
- Tests there before: none

## Section 66

**Interactive construction walkthrough** (requirement: line 1643 of the directive). Status: **Partially implemented**.

- Existing: 16 construction layers from project geometry, selection with materials and cost share, presets, transparency (packages/engine/src/layers.ts, apps/web/src/ui/ConstructionInspector.tsx); section box, level explode, category hiding; dependency-ordered checklist
- Missing, and remaining limits: the 19-stage timeline; site, delivery and placement stages; plumbing, electrical, HVAC and backing layers in the inspector; dependencies shown in 3D
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: construction-layers, layers, viewmodes, checklist; tests/e2e/construction-inspector.spec.ts

## Section 67

**Interactive dimension editing** (requirement: line 1673 of the directive). Status: **Partially implemented**.

- Existing: drag in plan and 3D, typed sizes in imperial (fractions) and metric, snaps, guides, groups, copies, multi-select, undo, item/room locks, live fit colours and cost change (packages/geometry/src/snap.ts, packages/editor-core/src/commands.ts, live-place.ts, CostBar.tsx)
- Missing, and remaining limits: locked dimensions and relational constraints; direct editing of supports and service chases; live steel and area effect during a drag
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: editor, geometry, live-place, big-change; tests/e2e/editor.spec.ts, live-place.spec.ts

## Section 68

**Automatic correction engine** (requirement: line 1683 of the directive). Status: **Partially implemented**.

- Existing: checked, previewed corrections with resolved/new findings, owner-choice offers, exclusion, one-step undo, later take-back, refusal of new problems (packages/reports/src/checks/correct.ts, correct-all.ts, no-worse.ts); space, steel, pipe and duplicate-opening corrections
- Missing, and remaining limits: the explicit A to D classes (the code has "asks", "professional" and status values); label fixes, measurement reconciliation and material grouping as corrections
- Changes: none yet
- Files changed: none
- Depends on: professional decisions
- Tests added: none
- Tests there before: correct-everything, correct-whole, correct-twice, each-correction, take-back, findings, export-state

## Section 69

**Transparent design scoring** (requirement: line 1702 of the directive). Status: **Partially implemented**.

- Existing: weighted score with owner shares, every deduction in words, unmeasured parts left out, critical items listed apart, documentation counted separately (packages/reports/src/space/score.ts, readiness.ts, health.ts)
- Missing, and remaining limits: budget, energy, accessibility, site fit, maintenance, flexibility and documentation as scored dimensions; confidence limits; "cost" is only the steel-cut share
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: space, efficiency, health, readiness

## Section 70

**Import and export** (requirement: line 1716 of the directive). Status: **Partially implemented**.

- Existing: PDF, SVG plan, PNG, DOCX, CSV, XLSX, JSON export (apps/web/src/export.ts, actions.ts, packages/reports/src/xlsx.ts, docx.ts); import of v4 and older files, price and rate CSV
- Missing, and remaining limits: DXF, IFC, glTF/GLB and OBJ export; survey, DXF, IFC, image, floor-plan and supplier-schedule import; conversion-loss report
- Changes: A number that is not known is written as such in Excel files, not as zero
- Files changed: `packages/reports/src/xlsx.ts`
- Depends on: none
- Tests added: none
- Tests there before: import, older-designs, everywhere (JSON round trip), reports, rates (CSV round trip)

## Section 71

**Document and field management** (requirement: line 1740 of the directive). Status: **Partially implemented**.

- Existing: engineering and site documents with file fingerprint, server storage, approval tied to geometry (packages/model/src/v4/structure.ts, apps/web/src/attach.ts, apps/api/src/routes/projects.ts); checklist ticks and notes; design revisions
- Missing, and remaining limits: general register for permits, inspections, invoices, warranties, photos, as-builts, change orders; tags, search, expiry, document revisions; mobile capture; progress photos
- Changes: none yet
- Files changed: none
- Depends on: the documents themselves
- Tests added: none
- Tests there before: apps/api/test/files.test.ts, site-files, structure, checklist

## Section 72

**Security and data integrity** (requirement: line 1752 of the directive). Status: **Partially implemented**.

- Existing: Argon2id, sessions, CSRF, deny-by-default routes, project roles, revisions, audit, encrypted credentials, SSRF guard, CSV formula guard, restore-tested backups, AI off with per-request consent (apps/api/src/auth.ts, http.ts, backup.ts, routes/ai.ts, safe-fetch.ts)
- Missing, and remaining limits: upload content check (the declared type is trusted); removal of files of deleted projects; per-export permissions; archive handling; finished ASVS write-up
- Changes: Deleting a project removes its stored documents, unless another project keeps the same file
- Files changed: `apps/api/src/routes/projects.ts`
- Depends on: independent security review
- Tests added: `apps/api/test/files.test.ts`
- Tests there before: platform, accounts, files, safe-fetch, ops, ai-pricing

## Section 73

**Unified project data model** (requirement: line 1764 of the directive). Status: **Partially implemented**.

- Existing: one typed v4 design feeding editors, 3D, quantities and reports; stable entity IDs, validation, millimetres, undo transactions, snapshot, fingerprints (packages/model/src/v4/schema.ts, types.ts, packages/engine/src/snapshot.ts)
- Missing, and remaining limits: site, building, room, assembly, utility, penetration, issue, task and review as related records (rooms are derived and keyed by container; issues are recomputed); a dependency graph; a schema migration chain beyond the legacy import
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: v4, properties, everywhere, snapshot, same-revision

## Section 74

**Expanded testing and acceptance** (requirement: line 1776 of the directive). Status: **Partially implemented**.

- Existing: broad unit, property, random-design and browser suites; PDF read-back (packages/reports/src/pdf-inspect.ts)
- Missing, and remaining limits: inaccessible joints, contradictory sequences, invalid confidence claims, irregular-polygon input, tablet runs; Firefox/WebKit only on request; mobile is thinly covered
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: none

## Section 75

**Original implementation phases** (requirement: line 1844 of the directive). Status: **Partially implemented**.

- Existing: work across most phases; CHANGELOG.md, release.json, docs/BUILD-PLAN-GENERATOR-CHECKLIST.md
- Missing, and remaining limits: phase 5 (logistics, container inventory), lifecycle and conventional comparison are largely absent; that checklist follows another numbering; I found no matrix for this 100-section directive
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: tests/unit/project-info.test.ts and test-coverage.test.ts check registries, not phase completion

## Section 76

**Actual container corrugation designer** (requirement: line 1865 of the directive). Status: **Partially implemented**.

- Existing: entered wall and roof profiles (pitch, depth, flats) used only as a surface factor for coatings and roofing (packages/model/src/v4/weatherproofing.ts, packages/engine/src/weatherproofing.ts, roofing.ts); scaled wall, ceiling, rail and joint sections (packages/reports/src/details.ts); `battenFit` in packages/engine/src/wall-options.ts, called only by its test
- Missing, and remaining limits: steel thickness, edge, rail and corner geometry, separate inner/outer profile; entered profile in 3D; recess-fit evaluation in the app
- Changes: Details draw the wall profile that is entered and name its source; the foam fill is offered from it
- Files changed: `apps/web/src/ui/Insulation.tsx`, `packages/model/src/v4/weatherproofing.ts`, `packages/reports/src/details.ts`
- Depends on: maker's drawing or field measurement of the containers bought
- Tests added: `packages/engine/test/weatherproofing.test.ts`, `packages/reports/test/details.test.ts`
- Tests there before: packages/engine/test/weatherproofing.test.ts, packages/reports/test/wall-options.test.ts, details.test.ts

## Section 77

**Interior mounting system comparison** (requirement: line 1902 of the directive). Status: **Partially implemented**.

- Existing: current design plus five ways (own 2×4 frame, own steel studs, flat 2×4, channel, deep only at drains) with usable floor, lost floor, width, height, cavity, layers into steel, open items; "Use" applies one (packages/engine/src/wall-options.ts, WaysPart in apps/web/src/ui/Insulation.tsx)
- Missing, and remaining limits: bonded furring, continuous insulated framing, prefabricated and removable panels; per-way cost, quantities, backing, moisture, thermal, complexity; side-by-side sections; choice by room
- Changes: none yet
- Files changed: none
- Depends on: approval documents for bonded or panel products
- Tests added: none
- Tests there before: packages/reports/test/wall-options.test.ts

## Section 78

**Material performance and product library** (requirement: line 1940 of the directive). Status: **Partially implemented**.

- Existing: product schema with sourced claims, certifications, documents, installation text, custom products, substitution classes (packages/catalog/src/product.ts, categories.ts, spec-keys.ts, alternatives.ts); ENERGY STAR data
- Missing, and remaining limits: density, acoustic and moisture-limit spec keys; I did not find dedicated adhesive or acoustic categories in the part of categories.ts I read; no seeded library of construction materials
- Changes: none yet
- Files changed: none
- Depends on: manufacturer data sheets and prices
- Tests added: none
- Tests there before: packages/catalog/test/requirements-fit-alt.test.ts, compare-search-csv.test.ts, product-identity.test.ts

## Section 79

**Adhesive and material compatibility** (requirement: line 1980 of the directive). Status: **Not implemented**.

- Existing: bonded holds are never accepted without a named document (packages/engine/src/shell.ts, shell-others.ts)
- Missing, and remaining limits: the register itself: substrate/material pairs, environmental limits, movement, durability, incompatible or undocumented pairs
- Changes: none yet
- Files changed: none
- Depends on: adhesive and coating makers' compatibility documents
- Tests added: none
- Tests there before: only the document rule, packages/engine/test/shell-others.test.ts

## Section 80

**Structural efficiency and container value** (requirement: line 2009 of the directive). Status: **Partially implemented**.

- Existing: whole-home steel removed, share, major and longest openings, containers cut (packages/reports/src/checks/steel.ts); cost by container from entered prices (`byContainer`, packages/engine/src/estimate.ts); what is left of each cut wall (buildplans.ts)
- Missing, and remaining limits: insulation and lining frame as shares of their own (the published finish price does not part them); reinforcement by member; a drawn hybrid alternative
- Changes: A table for each container: floor, walls kept, steel taken out, buying, delivery, cutting, finish and cost for each square foot; those with more than half of their walls gone are named, with the advice to price a framed part
- Files changed: `packages/reports/src/container-value.ts`
- Depends on: none for the report
- Tests added: `packages/reports/test/container-value.test.ts`
- Tests there before: packages/reports/test/steel.test.ts

## Section 81

**Automatic container count optimization** (requirement: line 2038 of the directive). Status: **Partially implemented**.

- Existing: optimizer tries ten layouts, and with "one plan for each goal" one further container count for some (packages/reports/src/checks/optimize.ts, goals.ts); wizard lists homes within a container limit (packages/model/src/v4/wizard-wishes.ts)
- Missing, and remaining limits: lengths mixed on purpose beyond short wings; conventional framing or connectors between containers; time to build and upkeep (not known)
- Changes: The best plan for each number of containers from three fewer to one more, in the usual length or another that fits, all figures side by side, a recommended number with its reasons, and why a number has no plan
- Files changed: `apps/web/src/ui/OptimizeContent.tsx`, `packages/reports/src/checks/optimize.ts`
- Depends on: none
- Tests added: `packages/reports/test/container-counts.test.ts`, `tests/e2e/optimize.spec.ts`
- Tests there before: goals.test.ts, optimize.test.ts, wizard-wishes.test.ts

## Section 82

**Automatic floor plan generation from requirements** (requirement: line 2071 of the directive). Status: **Partially implemented**.

- Existing: structured wizard for rooms, limits, budget, climate (apps/web/src/ui/Wizard.tsx, WizardWishes.tsx); needs saved as must or wish (packages/model/src/v4/intent.ts); conflicts named (packages/reports/src/checks/intent.ts)
- Missing, and remaining limits: conversational input, optional and excluded classes, needs for pantry, suite, area, no-drill; interpreted-requirements review; saved requirement profiles
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: packages/reports/test/intent.test.ts, wizard-matrix.test.ts, tests/e2e/wizard-wishes.spec.ts

## Section 83

**Design diversity and optimization quality** (requirement: line 2108 of the directive). Status: **Partially implemented**.

- Existing: ten layouts (side, line, L, T, Z, U, H, E, square, pinwheel), stacking, rotation- and mirror-proof plan difference, deterministic seed, better/worse table (packages/reports/src/checks/goals.ts, optimize.ts)
- Missing, and remaining limits: offset, clustered, pavilion and hybrid layouts; difference by utilities or construction approach; stored optimization history; Pareto-style tradeoff view
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: goals.test.ts, optimize.test.ts

## Section 84

**Automatic requirement conflict resolution** (requirement: line 2139 of the directive). Status: **Partially implemented**.

- Existing: container-count conflict with three ways out (packages/reports/src/checks/intent.ts `conflict`); wizard limit alternatives (wizard-wishes.ts); drain-fit, access and courtyard findings
- Missing, and remaining limits: conflicts for budget, setbacks, area, no-drill, accessibility; ranking by smallest change; cost and design effect of each option; per-requirement lock beyond "must"
- Changes: none yet
- Files changed: none
- Depends on: lot shape and setbacks for the property case
- Tests added: none
- Tests there before: intent.test.ts, wizard-wishes.test.ts

## Section 85

**Natural-language design editing** (requirement: line 2163 of the directive). Status: **Not implemented**.

- Existing: structured "Change this home" for showers, floor use, storage units, finishes, with preview and undo (packages/reports/src/checks/change-home.ts, apps/web/src/ui/ChangeContent.tsx); the only language-model feature found is price review (apps/api/src/routes/ai.ts)
- Missing, and remaining limits: any text-to-operation editing
- Changes: none yet
- Files changed: none
- Depends on: optional AI provider key; a rule-based parser needs none
- Tests added: none
- Tests there before: change-home.test.ts covers the structured dialog only

## Section 86

**Construction detail library** (requirement: line 2195 of the directive). Status: **Partially implemented**.

- Existing: up to about a dozen conceptual details chosen from the design, each with its open decisions (packages/reports/src/details.ts), as an extra part, not in the full package
- Missing, and remaining limits: revision, applicable conditions, supporting documents and review status per detail; floor assembly, courtyard edge, deck, electrical/HVAC penetration, access panel and finish details
- Changes: none yet
- Files changed: none
- Depends on: product and engineer details for final versions
- Tests added: none
- Tests there before: packages/reports/test/details.test.ts

## Section 87

**Interior and exterior elevations** (requirement: line 2239 of the directive). Status: **Partially implemented**.

- Existing: four exterior elevations with openings, decks, stairs, roofs, and two sections (packages/reports/src/elevations.ts); container sides (buildplans.ts)
- Missing, and remaining limits: all interior room elevations and plan markers; site grade, finishes and equipment on exterior elevations
- Changes: none yet
- Files changed: none
- Depends on: survey grades
- Tests added: none
- Tests there before: packages/reports/test/buildplans.test.ts, same-revision.test.ts (one design feeds every sheet)

## Section 88

**Framing and finish layout drawings** (requirement: line 2269 of the directive). Status: **Partially implemented**.

- Existing: interior wall framing elevations, stick, board and replacement-floor cutting diagrams and lists, ceiling plans (packages/reports/src/buildplans.ts, cutsheet.ts, ceilings.ts); backing list
- Missing, and remaining limits: independent lining-frame layout, member schedule for it, finished flooring, tile and exterior finish layouts, backing and cavity locations on drawings
- Changes: none yet
- Files changed: none
- Depends on: engineer's members for structural framing
- Tests added: none
- Tests there before: packages/engine/test/cutting.test.ts, framing.test.ts, packages/reports/test/ceilings.test.ts, cutting-lists.test.ts

## Section 89

**Room finish and specification schedules** (requirement: line 2297 of the directive). Status: **Partially implemented**.

- Existing: finish schedule grouped by level and surface (packages/render3d/src/finishSchedule.ts), door, window, room and fixture tables, product selections with documents
- Missing, and remaining limits: room-by-room finish schedule, baseboard, tile, countertop, hardware rows; Economy to Custom packages; immediate cost difference (finishes.ts states finishes carry no price)
- Changes: none yet
- Files changed: none
- Depends on: product prices
- Tests added: none
- Tests there before: packages/render3d/test/finishSchedule.test.ts, packages/editor-core/test/finishes.test.ts

## Section 90

**Complete owner-builder mode** (requirement: line 2333 of the directive). Status: **Partially implemented**.

- Existing: "I do this work" on a rate line: no cash cost, hours kept, optional value (packages/model/src/v4/rates.ts, apps/web/src/ui/Rates.tsx)
- Missing, and remaining limits: owner-builder mode, task selection, weekly hours, skills, tools, schedule extension, inspections, DIY versus contracted comparison, regulated-work warning
- Changes: Hours typed by hand on a line of your own work are counted
- Files changed: `packages/model/src/v4/rates.ts`
- Depends on: labour hours where no source is on record
- Tests added: none
- Tests there before: packages/editor-core/test/rates.test.ts, tests/e2e/rates.spec.ts

## Section 91

**Tools and equipment planning** (requirement: line 2372 of the directive). Status: **Partially implemented**.

- Existing: equipment, lift, crane and welding rate categories; takeoff equipment hours
- Missing, and remaining limits: equipment and tool schedule by phase, duration, buy versus rent, operator requirements, storage, access, isolated-task flag, schedule link
- Changes: none yet
- Files changed: none
- Depends on: local rental prices
- Tests added: none
- Tests there before: rates.test.ts covers rates only

## Section 92

**Construction cash flow** (requirement: line 2400 of the directive). Status: **Not implemented**.

- Existing: total and category budget, saved estimate revisions, cost by phase (packages/model/src/v4/estimate.ts, apps/web/src/ui/CostDashboard.tsx)
- Missing, and remaining limits: commitments, payments, invoices, remaining cost, contingency use, change orders, weekly/monthly projection, funding milestones, lender draws
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: packages/engine/test/estimate.test.ts covers the estimate, not cash flow

## Section 93

**Contractor bid and quote comparison** (requirement: line 2430 of the directive). Status: **Partially implemented**.

- Existing: several priced lines per trade with scope text, quote or estimate, expiry, materials included, double-count warning (packages/model/src/v4/contractors.ts, apps/web/src/ui/Contractors.tsx); supplier quote requests (packages/reports/src/shopping.ts); "Contractor budgeting" plan set
- Missing, and remaining limits: exclusions, allowances, tax, schedule, milestones, warranty, documents; scope normalization; missing-work and low-quote flags; bid package per trade
- Changes: none yet
- Files changed: none
- Depends on: the quotes
- Tests added: none
- Tests there before: packages/editor-core/test/contractors.test.ts, tests/e2e/contractors.spec.ts

## Section 94

**Change order management** (requirement: line 2463 of the directive). Status: **Not implemented**.

- Existing: exists only as neighbours: design versions, estimate comparison, correction log (apps/web/src/ui/VersionsContent.tsx, packages/engine/src/estimate.ts `compareEstimates`) | missing: change order records, reason, approval and implementation status, schedule impact, preserved contract value, cumulative effects | tests: none | external: none
- Missing, and remaining limits: change order records, reason, approval and implementation status, schedule impact, preserved contract value, cumulative effects
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: none

## Section 95

**Inspection and quality control checklists** (requirement: line 2490 of the directive). Status: **Partially implemented**.

- Existing: project-specific checklist of about 27 tasks with dependencies, stop points, open issues, professional named, tick and note; states that it is no approval (packages/engine/src/checklist.ts, packages/model/src/v4/checklist.ts)
- Missing, and remaining limits: photos, responsible party, corrective action, retest, documents; inspection items within categories; equipment commissioning; internal versus official as separate records
- Changes: none yet
- Files changed: none
- Depends on: local inspection list
- Tests added: none
- Tests there before: packages/engine/test/checklist.test.ts, tests/e2e/checklist.spec.ts

## Section 96

**As-built and hidden utility records** (requirement: line 2534 of the directive). Status: **Not implemented**.

- Existing: planned routes and places to keep reachable only (buildplans.ts, packages/engine/src/closing.ts)
- Missing, and remaining limits: installed-condition records, photos, measured routes, serial numbers, valves as installed, hidden-utility search, planned-versus-installed view, as-built set
- Changes: none yet
- Files changed: none
- Depends on: field data, once the module exists
- Tests added: none
- Tests there before: none

## Section 97

**Complete user experience redesign** (requirement: line 2563 of the directive). Status: **Partially implemented**.

- Existing: twelve-step guide with next action (apps/web/src/steps.ts), reader setting (homeowner/contractor/designer) that changes explanations, themes, undo, shortcuts, help, mobile layout, axe scans
- Missing, and remaining limits: the 11-stage navigation, beginner/advanced/professional modes that change what is shown, command search, breadcrumbs
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: tests/unit/steps.test.ts, tests/e2e/steps.spec.ts, editor.spec.ts

## Section 98

**Professional presentation and sharing** (requirement: line 2611 of the directive). Status: **Partially implemented**.

- Existing: "Owner overview" set (costs, 3D views, plans), rendered pictures (apps/web/src/ui/RenderWorkspace.tsx), project report with section and price switches, notices on conceptual content
- Missing, and remaining limits: presentation package with alternatives, materials and open decisions together; presentation mode; shareable viewer; redaction of address, supplier and notes
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: tests/e2e/pictures-3d.spec.ts, packages/reports/test/project.test.ts

## Section 99

**Continuous validation and release quality** (requirement: line 2643 of the directive). Status: **Partially implemented**.

- Existing: CI for unit, migration, backup-restore, API, Chromium e2e, secret scan, dependency audit; stored page pictures (tests/e2e/pictures.spec.ts); design measuring script (scripts/design-audit.mjs)
- Missing, and remaining limits: automatic gate comparing area, steel, cost, penetrations, page count, time and memory with accepted baselines; explanation requirement; Firefox/WebKit in CI (only with E2E_ALL_BROWSERS); performance job is informational; dashboard shows acceptance status, not build health
- Changes: none yet
- Files changed: none
- Depends on: none
- Tests added: none
- Tests there before: as listed

## Section 100

**Final implementation and delivery requirements** (requirement: line 2692 of the directive). Status: **Partially implemented**.

- Existing: older checklist for another numbering, docs/BUILD-PLAN-GENERATOR-CHECKLIST.md, most rows "Not compared yet"; docs/status/acceptance.json
- Missing, and remaining limits: the matrix for sections 1 to 99 with the required columns; docs/ has none at this commit
- Changes: This matrix
- Files changed: `docs/requirements/directive-matrix.json`, `scripts/directive-matrix.mjs`
- Depends on: none
- Tests added: `tests/unit/directive-matrix.test.ts`
- Tests there before: tests/unit/test-coverage.test.ts checks only docs/TEST-COVERAGE.md
