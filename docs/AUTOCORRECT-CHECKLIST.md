# Validation, autocorrection, blueprints and estimating: checklist

The owner's directive of 2026-12-27 in 35 phases, one row for each paragraph or list of it. The exact words are in
[part 1](requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-2026-12-27.md) and
[part 2](requirements/WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-PART-2-2026-12-27.md); they decide when a row here is unclear.

- **Pending**: not worked on under this directive. Parts may exist from earlier work; they count only once compared with the row.
- **In progress**: works in part; the last column says what is missing.
- **Implemented**: written, without an automated test yet. **Tested**: an automated test covers it.
- **Verified**: tested, and tried in the running program. **Blocked**: cannot go on; the last column says why.

Limits that hold for every row: nothing is corrected unless the owner starts it, nothing the owner placed is deleted, no
size, slope, product or price is invented, no check is loosened to make a finding go away, and the program never says
that a design is approved, compliant or ready to build.

## How to go on

1. Read [HANDOFF.md](HANDOFF.md), then the phase's own text in the directive.
2. Order: the open rows of 4 (wizard options for the other systems), then the open rows of 5, then 6 onwards. Look at PDF pages as pictures: `pdfjs-dist` is installed and draws them in Chromium.
3. The engine is `packages/reports/src/checks/`: `findings.ts` (rules), `correct.ts` (solvers), `correct-all.ts`, `check.ts`
   (what is drawn and what it costs). A new rule needs an entry in `FINDING_RULES`; one that can be corrected also a solver.
4. Change the status here together with the test that proves it, and the counts with it.

## Where it stands

| Phase | Subject | Verified | Tested | Implemented | In progress | Pending | Blocked |
|---|---|---|---|---|---|---|---|
| 1 | Universal finding and correction engine | 0 | 5 | 0 | 2 | 0 | 0 |
| 2 | Manual auto-correct buttons | 11 | 3 | 0 | 4 | 0 | 0 |
| 3 | Auto-correct all | 2 | 12 | 0 | 2 | 0 | 0 |
| 4 | Correct the wizard generators | 0 | 8 | 0 | 4 | 0 | 0 |
| 5 | Room detection and space optimization | 0 | 7 | 0 | 6 | 1 | 0 |
| 6 | Finished dimension engine | 0 | 12 | 0 | 2 | 0 | 0 |
| 7 | Furniture, fixture and accessibility corrections | 0 | 6 | 0 | 4 | 3 | 0 |
| 8 | Bathroom autocorrection | 0 | 11 | 0 | 3 | 0 | 0 |
| 9 | Electrical design completion | 0 | 7 | 1 | 3 | 0 | 1 |
| 10 | Hvac and ventilation completion | 0 | 0 | 0 | 0 | 16 | 0 |
| 11 | Plumbing and water systems | 0 | 0 | 0 | 0 | 10 | 0 |
| 12 | Structural design screening and assisted redesign | 0 | 0 | 0 | 0 | 21 | 0 |
| 13 | Foundation, envelope and roofing | 0 | 0 | 0 | 0 | 12 | 0 |
| 14 | Building code validation overhaul | 0 | 0 | 0 | 0 | 22 | 0 |
| 15 | Blueprint and pdf quality overhaul | 0 | 0 | 0 | 0 | 19 | 0 |
| 16 | Cost estimator and material takeoff | 0 | 0 | 0 | 0 | 13 | 0 |
| 17 | Validation user interface | 2 | 1 | 0 | 4 | 10 | 0 |
| 18 | Export precheck | 8 | 1 | 1 | 0 | 0 | 0 |
| 19 | Testing and regression requirements | 0 | 6 | 0 | 2 | 14 | 0 |
| 20 | Performance, compatibility and reliability | 0 | 2 | 0 | 1 | 7 | 0 |
| 21 | Universal template inheritance | 0 | 3 | 0 | 2 | 0 | 0 |
| 22 | Live design validation | 0 | 0 | 0 | 0 | 8 | 0 |
| 23 | Intelligent dependency corrections | 0 | 1 | 0 | 1 | 4 | 0 |
| 24 | Intelligent design optimization | 0 | 0 | 0 | 0 | 8 | 0 |
| 25 | Redesign this area | 0 | 0 | 0 | 0 | 11 | 0 |
| 26 | Three-dimensional system clash detection | 0 | 0 | 0 | 0 | 7 | 0 |
| 27 | Advanced multistory validation | 0 | 0 | 0 | 0 | 6 | 0 |
| 28 | Construction feasibility simulation | 0 | 0 | 0 | 0 | 7 | 0 |
| 29 | Realistic human usability simulation | 0 | 0 | 0 | 0 | 10 | 0 |
| 30 | Budget-driven design and material optimization | 0 | 0 | 0 | 0 | 10 | 0 |
| 31 | Energy efficiency optimization | 0 | 0 | 0 | 0 | 8 | 0 |
| 32 | Complete design revision management | 0 | 0 | 0 | 0 | 7 | 0 |
| 33 | Independent blueprint quality control | 0 | 0 | 0 | 0 | 8 | 0 |
| 34 | Automated template and design stress testing | 0 | 0 | 0 | 0 | 13 | 0 |
| 35 | Unified product workflow | 0 | 0 | 0 | 0 | 7 | 0 |
| A | Final acceptance criteria | 0 | 0 | 0 | 0 | 7 | 0 |
| D | Final deliverables | 0 | 0 | 0 | 0 | 8 | 0 |
| C | Implementation and completion requirements | 0 | 0 | 0 | 0 | 15 | 0 |
| | **All** | **23** | **85** | **2** | **40** | **292** | **1** |

## Phase 1: Universal finding and correction engine

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 1.1 | Create a centralized, deterministic validation and correction engine shared by: | Tested | packages/reports/test/findings.test.ts |
| 1.2 | - Design wizard - 2D editor - 3D editor - Split view - Properties panel - Construction settings - Build plans - Structural screening - Building code screening - Electrical - Plumbing - HVAC - Furniture - Material takeoffs - Cost estimating - PDF generation | In progress | the Checks tab, Build plans and all views use it; the wizard, the takeoff and the PDF do not yet |
| 1.3 | Every actionable finding must have a stable identifier and contain: | Tested | packages/reports/test/findings.test.ts |
| 1.4 | - Finding ID - Rule ID and version - Category - Severity - Affected object IDs - Container IDs - Room IDs - Level - Exact location - Description - Current measured value - Required or recommended value - Difference - Measurement method - Source and applicable edition - Verification status - Explanation - Proposed correction - Available alternatives - Correction classification - Estimated cost difference - Affected dependent objects - Whether professional review is required | In progress | applicable edition and dependents are given for corrections, not for every finding |
| 1.5 | Support these correction classifications: | Tested | packages/reports/test/findings.test.ts |
| 1.6 | 1. Automatically correctable 2. Automatically correctable with user selection 3. Additional information required 4. Assisted redesign 5. Professional engineering required 6. Informational only | Tested | packages/reports/test/findings.test.ts |
| 1.7 | Do not represent professional engineering decisions as automatically approved solutions. | Tested | packages/reports/test/findings.test.ts |

## Phase 2: Manual auto-correct buttons

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 2.1 | Every individual actionable finding must have contextual buttons. | Verified | tests/e2e/design-check.spec.ts |
| 2.2 | Provide: | Verified | tests/e2e/design-check.spec.ts |
| 2.3 | [Show] [Auto-Correct] [Alternatives] [Details] | Verified | tests/e2e/design-check.spec.ts |
| 2.4 | For findings that cannot legitimately be automatically corrected, replace Auto-Correct with an appropriate working action: | In progress | buttons lead to the place where the information is entered; assisted redesign is phase 25 |
| 2.5 | [Enter Missing Information] [Select Product] [Choose Foundation] [Redesign Opening] [Review Structural Options] [Request Engineering Review] [Review Source] [Configure System] | In progress | Enter information and Configure work; Redesign Opening, Structural Options and Request Review do not exist and are not shown |
| 2.6 | No dead buttons, placeholder functionality or fake corrections. | Verified | tests/e2e/design-check.spec.ts |
| 2.7 | Show must: | Verified | tests/e2e/design-check.spec.ts |
| 2.8 | - Select the correct level - Open the appropriate editor - Zoom to the affected object - Highlight all affected geometry - Highlight obstructions - Display clearance envelopes - Show the actual measurement - Show the required measurement - Work in 2D, 3D and split view | Verified | tests/e2e/design-check.spec.ts |
| 2.9 | Auto-Correct must be manually initiated. | Verified | tests/e2e/design-check.spec.ts |
| 2.10 | Do not silently change existing user designs. | Verified | tests/e2e/design-check.spec.ts |
| 2.11 | When clicked, calculate one or more valid solutions. | Tested | packages/reports/test/findings.test.ts |
| 2.12 | Display a visual preview showing: | Verified | tests/e2e/design-check.spec.ts |
| 2.13 | - Existing geometry in red - Proposed geometry in green - Objects being moved - Before and after dimensions - Additional materials - Estimated cost difference - New dependencies - Related findings that will be resolved - Remaining limitations | In progress | added materials are shown as cost, not as a list |
| 2.14 | Provide: | Verified | tests/e2e/design-check.spec.ts |
| 2.15 | [Apply Correction] [Next Alternative] [Cancel] | Verified | tests/e2e/design-check.spec.ts |
| 2.16 | After applying a correction: | Tested | tests/e2e/design-check.spec.ts |
| 2.17 | - Update the actual project model - Update 2D and 3D geometry - Recalculate dependent quantities - Refresh pricing - Refresh construction information - Revalidate the entire affected design - Update all warning counts - Invalidate stale PDF exports - Preserve undo and redo - Persist the corrected state through normal project saving | In progress | plans are drawn from the design at export; an earlier PDF file is not marked as out of date |
| 2.18 | Only mark a finding resolved after the validator confirms that the underlying condition has genuinely been corrected. | Tested | packages/reports/test/findings.test.ts |

## Phase 3: Auto-correct all

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 3.1 | Add prominent buttons to the Checks panel and Build Plans dialog: | Verified | tests/e2e/design-check.spec.ts |
| 3.2 | [Check Design] [Auto-Correct All] [Correct Selected] [Undo Last Correction] | Verified | tests/e2e/design-check.spec.ts |
| 3.3 | Add individual category correction controls. | Tested | Correct these, at every group |
| 3.4 | Examples: | Tested | packages/reports/test/findings.test.ts |
| 3.5 | - Correct all furniture conflicts - Correct all fixture clearances - Complete electrical layout - Complete HVAC layout - Complete ventilation - Correct room accessibility - Correct door and window conflicts - Complete missing construction selections | In progress | Complete missing construction selections is not offered: they are the owner’s choices |
| 3.6 | Auto-Correct All must: | Tested | packages/reports/test/findings.test.ts |
| 3.7 | 1. Capture a complete project snapshot. 2. Perform a full validation. 3. Identify dependencies between findings. 4. Generate proposed corrections on a temporary model. 5. Resolve conflicts between proposed corrections. 6. Revalidate the proposed model. 7. Display the complete proposed change list. 8. Allow individual corrections to be excluded. 9. Recalculate the proposal when selections change. 10. Apply accepted changes as one atomic transaction. 11. Revalidate the final design. 12. Display resolved and unresolved findings. 13. Allow the entire operation to be undone. | Tested | packages/reports/test/findings.test.ts |
| 3.8 | Provide correction preferences: | Tested | packages/reports/test/findings.test.ts |
| 3.9 | - Minimal changes - Preserve current layout - Lowest estimated cost - Maximum usable space - Minimize structural modifications - Maximize accessibility - Balanced | Tested | packages/reports/test/findings.test.ts |
| 3.10 | Respect user locks on: | Tested | packages/reports/test/findings.test.ts |
| 3.11 | - Containers - Walls - Doors - Windows - Furniture - Fixtures - Appliances - Electrical devices - Plumbing - HVAC equipment - Structural information - Room boundaries | In progress | locked items stay; room boundaries and structural information have no lock |
| 3.12 | Do not delete user-created objects to make a validation warning disappear without specific user approval. | Tested | packages/reports/test/findings.test.ts |
| 3.13 | Prevent recursive correction loops, oscillating solutions, duplicate equipment, stale previews and infinite retries. | Tested | packages/reports/test/findings.test.ts |
| 3.14 | Corrections must be deterministic and idempotent. | Tested | packages/reports/test/findings.test.ts |
| 3.15 | Running Auto-Correct All again on an already corrected design must not keep moving objects or adding equipment. | Tested | packages/reports/test/findings.test.ts |
| 3.16 | If no valid solution exists, explain exactly why. | Tested | packages/reports/test/findings.test.ts |

## Phase 4: Correct the wizard generators

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 4.1 | The current wizard generates homes that immediately fail their own validation rules. | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.2 | Correct this at the generation level. | Tested | rooms, doors, windows and hoods are placed right by the generators; the rest is corrected before opening |
| 4.3 | Every wizard must internally validate candidate designs before presenting the finished design to the user. | Tested | finishHome in packages/reports/src/checks/generate.ts |
| 4.4 | Generate, validate, improve and revalidate candidate layouts. | In progress | one candidate is improved; several are not compared |
| 4.5 | Apply this to: | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.6 | - Single-container homes - Multiple-container homes - Pinwheel homes - Courtyard homes - L-shaped homes - U-shaped homes - H-shaped homes - Stacked homes - Side-by-side homes - Offset configurations - Custom layouts - All other existing templates | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.7 | Provide wizard options for: | In progress | electrical; heating, cooling and hot water; insulation; foundation; roof covering; sealing; outside; style. Missing: accessibility, structural preferences, finishes apart from the style |
| 4.8 | - Complete electrical layout - Complete lighting layout - Heating and cooling - Bathroom exhaust - Kitchen ventilation - Smoke alarms - Carbon monoxide alarm assumptions - Plumbing - Water heating - Foundation planning - Insulation - Wall construction - Ceiling construction - Roofing - Interior finishes - Furniture - Accessibility preferences - Structural modification preferences | In progress | lights and alarms come with electrical, hoods, fans and hot water with heating; accessibility and structural preferences are missing |
| 4.9 | Default residential wizard designs should contain complete preliminary building systems unless the user opts out. | In progress | electrical, heating, cooling, exhaust, hot water, insulation, roof covering and sealing by default; a foundation only when chosen, since it depends on the soil. The average costs do not follow the insulation, roof covering or sealing chosen (phase of the estimate) |
| 4.10 | Do not deliver a completed wizard design containing avoidable critical geometry or fixture clearance violations. | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.11 | If a requested combination cannot be generated successfully, explain the constraints and offer alternative layouts. | Tested | says what does not fit and offers other layouts and counts (tests/e2e/build-plans.spec.ts) |
| 4.12 | Never suppress valid warnings to make the wizard appear successful. | Tested | what stays is said on opening and listed in the Checks tab |

## Phase 5: Room detection and space optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 5.1 | Correct room identification throughout the application. | Tested | packages/engine snapshot rooms, one source for plans, checks and schedules |
| 5.2 | The reference PDF identifies every scheduled space as "Room", even though the validation engine recognizes individual bedrooms, bathrooms, kitchen and laundry. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.3 | Use persistent room identifiers and semantic room classifications. | In progress | uses are kept and rooms have keys and marks; a key changes when the walls round the room change |
| 5.4 | Support: | In progress | see the next row |
| 5.5 | - Living room - Great room - Dining room - Kitchen - Primary bedroom - Additional bedrooms - Bathroom - Half bathroom - Laundry - Utility room - Mechanical room - Hallway - Entry hall - Closet - Pantry - Office - Other occupied spaces | In progress | landing, entry hall and half bathroom are told apart; a utility room only when the owner says so |
| 5.6 | Maintain correct room names across all reports and views. | In progress | plans, schedules, checks and the 2D plan use one list (tests/e2e/design-check.spec.ts); circuits and air units still say “Bathroom” without its number |
| 5.7 | Differentiate enclosed rooms from functional zones inside open-plan spaces. | Tested | packages/geometry/test/floor-use.test.ts |
| 5.8 | The reference design contains a 1,691.9-square-foot combined space. Identify its functional zones and circulation areas without inventing physical walls. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.9 | Detect and measure hallways even when they are part of a larger open-plan area. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.10 | The existing report incorrectly states that no hallway exists despite multiple circulation corridors. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.11 | Implement: | In progress | see the next row |
| 5.12 | - Finished room area - Gross room area - Usable floor area - Narrowest usable width - Clear ceiling height - Circulation area - Furniture utilization - Dead space - Unusable corners - Obstructed floor area - Exterior versus interior space - Courtyard exclusion - Accurate polygon calculations with holes | In progress | finished, gross and usable area, narrowest width, ceiling, halls, floor under furniture, corners too narrow to use, courtyards; missing: share of the floor used by furniture as a figure |
| 5.13 | Offer optional layout optimization suggestions for excessive circulation space and poorly utilized areas. | Pending |  |
| 5.14 | Do not automatically shrink intentional open spaces. | Tested | nothing changes a room without being asked |

## Phase 6: Finished dimension engine

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 6.1 | Create one authoritative dimensional model. | Tested | one snapshot (packages/engine/src/snapshot.ts) for plans, checks, schedules, the 2D plan and Spaces |
| 6.2 | Differentiate: | In progress | see the next row |
| 6.3 | - Nominal container dimensions - Actual external dimensions - Published internal dimensions - Measured internal dimensions - Corrugated wall depth - Structural reinforcement - Insulation - Furring - Framing - Drywall - Finished flooring - Ceiling finishes - Service cavities - Ducts - Beams - Finished clear dimensions | In progress | nominal, outside, inside the steel and finished are apart; the finish is one build-up per wall. Measured (as built) sizes, ducts and beams under the ceiling are missing |
| 6.4 | All clearance and room usability measurements must use the applicable finished surfaces. | Tested | fixtures, halls, rooms, and the walls of the 3D view and walks (packages/render3d/test/builds.test.ts) |
| 6.5 | The reference report shows bedroom widths around 7 feet 5-3/4 inches in one section and 7 feet 8-5/16 inches in another section. | Tested | one is inside the steel, one between the finishes |
| 6.6 | Identify whether this difference results from legitimate finish allowances or inconsistent calculations. | Tested | a true difference: one wall lining of 64 mm, taken off once |
| 6.7 | Label both values clearly when appropriate. | Tested | finished sizes everywhere; inside the steel in the hint of Spaces and in the container table |
| 6.8 | Recalculate all affected measurements whenever an assembly, insulation thickness or finish changes. | Tested | packages/engine/test, generated-wizard.test.ts, off-walls.test.ts (furniture follows the finished walls); the 2D plan and Spaces are worked out again on every change |
| 6.9 | Do not apply finish allowances twice. | Tested | the build-up of each wall is taken off once (snapshot tests) |
| 6.10 | Keep internal geometric precision. | Tested | sizes are rounded only in print |
| 6.11 | Improve displayed dimensions using appropriate architectural rounding and tolerance rules. | Tested | packages/render2d/test/drawing.test.ts |
| 6.12 | Do not display a nominal 56-foot dimension as 55 feet 11-15/16 inches unless actual geometry requires it. | Tested | packages/render2d/test/drawing.test.ts |
| 6.13 | Distinguish real dimensional differences from floating-point artifacts and nominal ISO dimensions. | Tested | packages/render2d/test/drawing.test.ts |
| 6.14 | Never round a failing clearance into a passing value. | Tested | half a millimetre of storage rounding, no more (findings.test.ts) |

## Phase 7: Furniture, fixture and accessibility corrections

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 7.1 | Implement accurate collision and clearance calculations. | Pending |  |
| 7.2 | Use oriented geometry and actual object footprints. | Pending |  |
| 7.3 | Support arbitrary rotations and mirrored objects. | Pending |  |
| 7.4 | Check: | In progress | see the next row |
| 7.5 | - Door swings - Sliding door operation - Pocket door cavities - Window access - Emergency escape access - Furniture approach zones - Cabinet doors - Refrigerator doors - Dishwasher doors - Oven doors - Washer and dryer access - Appliance maintenance space - Toilet clearances - Shower access - Bathtub access - Vanity access - Bed access - Closet operation - Hallway circulation - Exterior door approach - Mechanical equipment service access | In progress | door swings, pocket cavities, windows, room to stand at appliances, basins, closets and beds are checked. How far a product’s own door opens is not known; exterior approach and equipment service are missing |
| 7.6 | The reference design has a closet obstructing both a pocket door and a window in Bedroom 2. | Tested | fixture reference-pinwheel.json; packages/reports/test/findings.test.ts |
| 7.7 | Provide a correction that searches valid positions and orientations for the closet while preserving its purpose. | Tested | packages/reports/test/findings.test.ts |
| 7.8 | Try corrections in this order where appropriate: | In progress | see the next row |
| 7.9 | 1. Move the conflicting item. 2. Rotate it. 3. Reposition adjacent movable objects. 4. Offer an equivalent smaller product. 5. Offer an alternative door configuration. 6. Offer an interior wall adjustment. 7. Offer a larger layout revision. | In progress | move, rotate, move what is beside it, a smaller fixture, another kind of door, an interior wall moved (packages/reports/test/move-wall.test.ts); no smaller furniture |
| 7.10 | Do not resize real products arbitrarily. | Tested | sizes come from the library; only another item is offered |
| 7.11 | Preserve minimum functional clearances. | Tested | packages/reports/test/findings.test.ts |
| 7.12 | Validate actual walkable routes from the entrance to rooms, fixtures, appliances and required exits. | Tested | packages/reports/test/courtyard-r2.test.ts, packages/render3d/test/samples.test.ts |
| 7.13 | Account for body-width clearance instead of testing a zero-width path through geometry. | Tested | a person is 500 mm wide; a closed way is confirmed in 50 mm steps |

## Phase 8: Bathroom autocorrection

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 8.1 | The reference design reports: | Tested | fixture packages/reports/test/fixtures/reference-pinwheel.json |
| 8.2 | Bathroom 1 toilet side clearance: 10-3/16 inches. | Tested | packages/reports/test/findings.test.ts |
| 8.3 | Bathroom 2 toilet side clearance: 10-9/16 inches. | Tested | packages/reports/test/findings.test.ts |
| 8.4 | Bathroom 2 toilet front clearance: 20-3/4 inches. | Tested | packages/reports/test/findings.test.ts |
| 8.5 | The currently displayed rule references 15 inches from the toilet centerline to side obstructions and 21 inches of front clearance. | Tested | packages/reports/test/findings.test.ts |
| 8.6 | Verify applicable jurisdictional requirements before treating these thresholds as authoritative. | In progress | shown as a planning value not compared by a person; the building department confirms it |
| 8.7 | Correct the geometry measurement engine to account for: | Tested | packages/reports/test/findings.test.ts |
| 8.8 | - Actual toilet centerline - Fixture orientation - Finished wall surfaces - Adjacent fixtures - Vanities - Door operation - Shower enclosures - Usable front space | Tested | packages/reports/test/findings.test.ts |
| 8.9 | Implement automatic correction through fixture repositioning, rotation and alternative layout generation. | Tested | packages/reports/test/findings.test.ts |
| 8.10 | If fixture movement alone cannot resolve the problem, propose changes to partitions or fixture selections. | Tested | packages/reports/test/move-wall.test.ts: other fixtures first, then the smallest move of an interior wall, for the owner to decide |
| 8.11 | Recheck every fixture after every proposed change. | Tested | packages/reports/test/findings.test.ts |
| 8.12 | Do not solve one toilet clearance by violating shower, vanity, doorway or hallway clearance. | Tested | packages/reports/test/findings.test.ts |
| 8.13 | Add optional recommended design margins above minimum requirements to accommodate construction tolerances. | In progress | a margin is used in ranking places; the owner cannot set it yet |
| 8.14 | Separate recommended margins from mandatory requirements. | Tested | packages/reports/test/findings.test.ts |

## Phase 9: Electrical design completion

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 9.1 | The current reference PDF contains an empty electrical section. | Tested | electrical sheets, symbols, panel schedule: reports/test/buildplans.test.ts |
| 9.2 | Implement and integrate preliminary electrical generation for all residential wizard designs. | Tested | finishHome lays it out by default: generated-wizard.test.ts, generated-samples.test.ts |
| 9.3 | Include: | In progress | see the next row |
| 9.4 | - Main electrical panel - Receptacles - Switches - Lighting - Exterior lighting - Exterior receptacles - Kitchen receptacles - Bathroom receptacles - Laundry connections - Dedicated appliance circuits - HVAC electrical connections - Water heater connection - Smoke alarms - Conditional carbon monoxide alarms - Exhaust fan connections - Range hood connection - Preliminary circuit assignments - Preliminary panel schedule - Preliminary load inventory - Estimated wiring routes - Material quantities - Estimated cost | In progress | all listed devices, circuits, panel schedule, load inventory, materials: electrical.test.ts, device-places.test.ts. Missing: routes are measured but not drawn; cost is by published averages per area, not from the devices |
| 9.5 | Use verified jurisdiction-specific requirements and adopted electrical code editions. | Blocked | no electrical code edition is held, and a person has to compare rules with their source |
| 9.6 | Account for appropriate GFCI, AFCI and wet-location requirements where applicable. | In progress | circuitProtection lists wet places and rooms per circuit for the electrician to decide; no code requirement is applied |
| 9.7 | Avoid placing devices: | Tested | see the next row |
| 9.8 | - Inside door openings - Inside pocket door cavities - Behind permanently obstructing objects - Inside windows - In inaccessible locations - Outside their supporting surfaces | Tested | doors, windows, pockets, fixed items, supporting surface; all samples clean: device-places.test.ts |
| 9.9 | Preserve existing user-placed electrical equipment. | Tested | electrical.test.ts, electrical-layout.test.ts, electrical-corrections.test.ts |
| 9.10 | Use stable identifiers to prevent duplicate devices. | Tested | ids from what a device serves or its place: device-places.test.ts |
| 9.11 | Provide individual automatic corrections for missing devices and incomplete electrical coverage. | Tested | adds only what is missing, moves only the misplaced device: electrical-corrections.test.ts |
| 9.12 | Distinguish preliminary electrical planning from engineered circuit sizing, service sizing and installation approval. | Implemented | notices on sheets, schedule and load inventory; no test of the new wording |

## Phase 10: Hvac and ventilation completion

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 10.1 | The current design contains no heating or cooling equipment. | Pending |  |
| 10.2 | The generated HVAC documentation describes ductless equipment despite the only scheduled item being a dryer vent. | Pending |  |
| 10.3 | Correct the generation and documentation systems. | Pending |  |
| 10.4 | Support preliminary layouts for: | Pending |  |
| 10.5 | - Single-zone mini-splits - Multi-zone mini-splits - Ducted heat pumps - Central HVAC - Dedicated ventilation systems - Bathroom exhaust - Kitchen exhaust - Dryer exhaust - Condensate drainage | Pending |  |
| 10.6 | Include: | Pending |  |
| 10.7 | - Indoor units - Outdoor units - Zone assignments - Refrigerant line routes - Drainage routes - Ventilation equipment - Exterior termination points - Electrical dependencies - Maintenance clearances - Equipment schedule - Preliminary material quantities - Estimated cost | Pending |  |
| 10.8 | Consider room connectivity, exterior exposure, windows, orientation, climate, insulation, ceiling heights and closed bedroom doors. | Pending |  |
| 10.9 | Do not assume that one indoor unit conditions every enclosed room through closed doors. | Pending |  |
| 10.10 | Provide preliminary load estimates only where sufficient data is available. | Pending |  |
| 10.11 | Clearly distinguish preliminary estimates from completed Manual J, Manual S and applicable duct design calculations. | Pending |  |
| 10.12 | Add individual correction actions: | Pending |  |
| 10.13 | [Add Heating and Cooling] [Add Bathroom Exhaust] [Add Range Hood] [Connect Outdoor Unit] [Route Condensate] [Complete Ventilation] | Pending |  |
| 10.14 | Verify that exhaust routes terminate outdoors and do not terminate inside walls, ceilings or concealed cavities. | Pending |  |
| 10.15 | Do not count dryer exhaust as bathroom ventilation or whole-house ventilation. | Pending |  |
| 10.16 | Do not describe equipment in the PDF unless it exists in the project model. | Pending |  |

## Phase 11: Plumbing and water systems

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 11.1 | Improve preliminary plumbing layout generation and validation. | Pending |  |
| 11.2 | Include: | Pending |  |
| 11.3 | - Cold water - Hot water - Sanitary drainage - Vent planning - Water heater - Shutoff valves - Fixture connections - Cleanout planning - Exterior connections - Sewer or septic connection assumptions - Pipe routing - Fittings - Pipe lengths - Insulation - Material quantities - Estimated costs | Pending |  |
| 11.4 | Detect: | Pending |  |
| 11.5 | - Disconnected fixtures - Missing water supplies - Missing drains - Impossible pipe routes - Routing through prohibited structural locations - Missing vent information - Conflicting elevations - Insufficient available routing depth | Pending |  |
| 11.6 | Provide correction proposals for missing connections, fixture grouping and conflicting routes. | Pending |  |
| 11.7 | Reconcile the plumbing fitting schedule with the material takeoff. | Pending |  |
| 11.8 | The existing PDF contains a fitting schedule and later claims fittings are not counted. | Pending |  |
| 11.9 | Clearly distinguish counted fittings, uncounted fittings, estimated fittings and unknown quantities. | Pending |  |
| 11.10 | Do not invent verified drain slopes, vent sizing or pipe sizing when required data is unavailable. | Pending |  |

## Phase 12: Structural design screening and assisted redesign

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 12.1 | The reference project removes approximately 99 percent of six long container walls and approximately 96 percent of four end walls. | Pending |  |
| 12.2 | All seven containers have structural modifications. | Pending |  |
| 12.3 | The application reports 24 openings without reinforcement. | Pending |  |
| 12.4 | Implement structural modification minimization in the wizard. | Pending |  |
| 12.5 | Provide structural layout preferences: | Pending |  |
| 12.6 | - Preserve maximum original steel - Minimize full-length wall removals - Minimize reinforcement cost - Preserve open floor plan - Balanced | Pending |  |
| 12.7 | Analyze: | Pending |  |
| 12.8 | - Individual opening dimensions - Combined opening intervals - Overlapping openings - Remaining uninterrupted wall segments - Corner posts - Top and bottom rails - Corner castings - Adjacent structural modifications - Stacked container support - Unsupported offsets - Load path continuity indicators - Opening proximity to structural members | Pending |  |
| 12.9 | Offer assisted design alternatives: | Pending |  |
| 12.10 | - Smaller connecting openings - Retained wall sections - Multiple shorter openings - Repositioned openings - Alternative room arrangements - Alternative container arrangements - Reduced structural modification layouts | Pending |  |
| 12.11 | Display before and after steel removal percentages. | Pending |  |
| 12.12 | Show the estimated cost implications of each alternative. | Pending |  |
| 12.13 | Parse and distinguish: | Pending |  |
| 12.14 | - Individual openings - Paired openings between adjacent containers - Physical steel cuts - Shared structural assemblies - Reinforcement requirements | Pending |  |
| 12.15 | Prevent double-counting reinforcement and shared assemblies. | Pending |  |
| 12.16 | Do not automatically size structural beams, columns, welds, anchors or reinforcement without a validated engineering method and required project inputs. | Pending |  |
| 12.17 | Do not present conceptual reinforcement as approved. | Pending |  |
| 12.18 | Do not remove or suppress structural review requirements. | Pending |  |
| 12.19 | Separate the IBC simplified container comparison from actual jurisdiction-specific adopted building code requirements. | Pending |  |
| 12.20 | Determine applicability before evaluating individual rules. | Pending |  |
| 12.21 | A multi-container structure outside a simplified method's scope must be identified as requiring the appropriate structural analysis. | Pending |  |

## Phase 13: Foundation, envelope and roofing

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 13.1 | Add a foundation selection assistant supporting applicable preliminary options such as: | Pending |  |
| 13.2 | - Slab on grade - Engineered piers - Continuous footing systems - Crawlspace - Other supported systems | Pending |  |
| 13.3 | Collect: | Pending |  |
| 13.4 | - Site location - Soil information - Flood information - Grade - Wind exposure - Container configuration - Available engineering information | Pending |  |
| 13.5 | Allow users to select planning assumptions. | Pending |  |
| 13.6 | Do not convert assumptions into verified engineering results. | Pending |  |
| 13.7 | Complete preliminary envelope and roofing information: | Pending |  |
| 13.8 | - Roof area - Roof assembly - Roof coating - Roof slope assumptions - Drainage direction - Gutters - Downspouts - Flashing - Container joints - Waterproofing - Exterior sealants - Corrosion protection - Thermal bridging - Insulation - Air sealing - Vapor and moisture management | Pending |  |
| 13.9 | The reference PDF reports missing roof coating and drainage information for all seven containers. | Pending |  |
| 13.10 | Calculate measurable quantities automatically. | Pending |  |
| 13.11 | Request missing assembly information when required. | Pending |  |
| 13.12 | Do not fabricate roof slopes or drainage designs. | Pending |  |

## Phase 14: Building code validation overhaul

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 14.1 | The current application reports that all 27 Florida code rules and all four model structural comparison rules are unverified. | Pending |  |
| 14.2 | This substantially reduces the usefulness of the checker. | Pending |  |
| 14.3 | Build a maintainable versioned rules registry. | Pending |  |
| 14.4 | Every rule must include: | Pending |  |
| 14.5 | - Jurisdiction - Code family - Edition - Effective date - Applicable permit date range - Section - Authoritative source URL - Source provenance - Applicability conditions - Measurement method - Units - Thresholds - Exceptions - Required model inputs - Verification status - Last review date - Regression tests | Pending |  |
| 14.6 | Inspect the actual adopted authoritative sources. | Pending |  |
| 14.7 | Verify edition selection against the permit application date. | Pending |  |
| 14.8 | Account for local amendments where supported. | Pending |  |
| 14.9 | Do not rely on search engine excerpts as authoritative verification. | Pending |  |
| 14.10 | Do not automatically mark computer-extracted rules as human-reviewed. | Pending |  |
| 14.11 | Do not require every ordinary homeowner to independently verify every code rule before the application can provide useful preliminary screening. | Pending |  |
| 14.12 | Separate: | Pending |  |
| 14.13 | - Verified deterministic checks - Provisional design screening - Unverified source transcriptions - Missing product information - Unknown applicability - Not applicable - Professional review required | Pending |  |
| 14.14 | Allow provisional measurements and improvement suggestions without representing them as definitive code compliance. | Pending |  |
| 14.15 | Improve screening for: | Pending |  |
| 14.16 | - Habitable room area - Finished minimum widths - Ceiling height - Emergency escape openings - Exit doors - Hallway widths - Stairways - Guards - Handrails - Smoke alarms - Carbon monoxide alarms - Plumbing fixture clearances - Shower dimensions - Natural light - Ventilation - Bathroom exhaust - Heating - Applicable energy requirements - Other supported residential requirements | Pending |  |
| 14.17 | Never use nominal window dimensions as verified net clear egress dimensions. | Pending |  |
| 14.18 | Never use nominal door dimensions as verified clear opening dimensions. | Pending |  |
| 14.19 | Never use total window area as verified glazing or openable area. | Pending |  |
| 14.20 | Add product specification fields for actual clear dimensions, glazing area, operable area and relevant product ratings. | Pending |  |
| 14.21 | Provide correction actions for missing product data. | Pending |  |
| 14.22 | Preserve all professional-review and permitting disclaimers. | Pending |  |

## Phase 15: Blueprint and pdf quality overhaul

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 15.1 | Improve all generated blueprint sheets. | Pending |  |
| 15.2 | The current floor plan has overlapping annotations, generic room names and insufficient interior dimensions. | Pending |  |
| 15.3 | Implement: | Pending |  |
| 15.4 | - Vector-based architectural linework - Consistent line weights - Professional dimension strings - Finished interior dimensions - Exterior dimensions - Opening locations - Wall offsets - Room names - Room areas - Room identifiers - Container identifiers - Door and window identifiers - Fixture identifiers - Section references - Elevation references - Drawing legends - Scale bars - North arrows - Consistent title blocks - Revision information - Project information | Pending |  |
| 15.5 | Implement annotation collision detection. | Pending |  |
| 15.6 | Prevent text from overlapping: | Pending |  |
| 15.7 | - Furniture - Wall lines - Fixtures - Dimension strings - Other labels - Drawing borders - Title blocks | Pending |  |
| 15.8 | Use leader lines and external callouts where needed. | Pending |  |
| 15.9 | Create enlarged bathroom and kitchen plans when required for readability. | Pending |  |
| 15.10 | Automatically create additional sheets when drawing density exceeds a readable threshold. | Pending |  |
| 15.11 | Include separate sheets where appropriate for: | Pending |  |
| 15.12 | - Architectural floor plans - Dimensioned floor plans - Furniture plans - Container placement - Container modifications - Interior partitions - Foundation planning - Roof planning - Electrical layouts - Lighting layouts - Plumbing supplies - Drainage - HVAC - Ventilation - Reflected ceiling plans - Door schedules - Window schedules - Room schedules - Material schedules | Pending |  |
| 15.13 | Ensure printed drawing geometry matches the stated scale. | Pending |  |
| 15.14 | Verify physical PDF page size and scale mathematically. | Pending |  |
| 15.15 | Remove empty or misleading system sheets. | Pending |  |
| 15.16 | If a requested system is missing, present a clear incomplete system notice and provide the correction action before export. | Pending |  |
| 15.17 | Improve the 3D export views: | Pending |  |
| 15.18 | - Accurate geometry - Consistent materials - Appropriate lighting - Correct roof visibility - Correct ceiling visibility - No clipping - No floating furniture - No missing walls - No z-fighting - Suitable resolution for printing | Pending |  |
| 15.19 | All exported views must come from the actual saved design. | Pending |  |

## Phase 16: Cost estimator and material takeoff

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 16.1 | The current reference estimate is $322,950 but excludes several major construction systems. | Pending |  |
| 16.2 | Create a clearer estimate with separate categories for: | Pending |  |
| 16.3 | - Containers - Delivery - Crane and placement - Site preparation - Foundation - Structural modifications - Reinforcement allowances - Welding - Corrosion protection - Roofing - Waterproofing - Insulation - Interior framing - Drywall - Flooring - Painting - Doors - Windows - Electrical - Plumbing - HVAC - Ventilation - Appliances - Cabinetry - Countertops - Bathroom fixtures - Utility connections - Engineering - Permits - Labor - Equipment - Contractor overhead - Contractor profit - Taxes - Contingency - Other project-specific costs | Pending |  |
| 16.4 | Distinguish: | Pending |  |
| 16.5 | - Measured quantities - Calculated quantities - Estimated quantities - Allowances - User-entered quotes - Unknown costs - Excluded costs | Pending |  |
| 16.6 | Provide: | Pending |  |
| 16.7 | - Known subtotal - Preliminary construction estimate - Estimated all-in project cost where supportable - Low, expected and high ranges - Cost per gross square foot - Cost per finished usable square foot - Missing cost categories - Estimate completeness | Pending |  |
| 16.8 | Never represent an unknown cost as zero. | Pending |  |
| 16.9 | Do not present unsupported regional pricing as current verified supplier pricing. | Pending |  |
| 16.10 | Add regional pricing configuration with source dates. | Pending |  |
| 16.11 | Correct duplicate quantities and inconsistent waste factors. | Pending |  |
| 16.12 | When a correction is proposed, calculate the incremental material and cost difference. | Pending |  |
| 16.13 | When a correction is accepted, update every affected estimate and material schedule. | Pending |  |

## Phase 17: Validation user interface

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 17.1 | Replace excessively long repetitive validation output with a professional grouped interface. | Verified | tests/e2e/design-check.spec.ts |
| 17.2 | Provide a summary containing: | In progress | counts by severity |
| 17.3 | - Critical design issues - Correctable issues - Missing information - Engineering review - Recommendations - Unverified rules - Passed checks - Not applicable | In progress | no counts of passed and not applicable checks in this list |
| 17.4 | Add filters: | Verified | tests/e2e/design-check.spec.ts |
| 17.5 | - All - Auto-correctable - Critical - By room - By container - By level - By system - Engineering - Missing information - Resolved | In progress | grouping by room, container, level and system; no Resolved filter (the history has them) |
| 17.6 | Group repeated findings while retaining access to each individual affected object. | Pending |  |
| 17.7 | For example: | Pending |  |
| 17.8 | Structural wall modifications — 22 affected walls | Pending |  |
| 17.9 | Expand to show every wall, its measurements, its location and available correction options. | Pending |  |
| 17.10 | Avoid ambiguous duplicate labels such as "Hall, east wall". | Pending |  |
| 17.11 | Always include container IDs and unique room identifiers. | Pending |  |
| 17.12 | Add a persistent correction history showing: | Tested | tests/e2e/design-check.spec.ts |
| 17.13 | - Original finding - Original measurement - Applied correction - Updated measurement - Cost difference - Date - Result - Undo capability | In progress | no cost difference in the history |
| 17.14 | Add a design readiness dashboard showing: | Pending |  |
| 17.15 | - Geometry completeness - Space planning completeness - Electrical completeness - Plumbing completeness - HVAC completeness - Construction information completeness - Cost estimate completeness - Documentation completeness - Outstanding professional review | Pending |  |
| 17.16 | Use transparent scoring calculations. | Pending |  |
| 17.17 | Do not label a project 100 percent code compliant, structurally approved, permit ready or construction ready based solely on automated screening. | Pending |  |

## Phase 18: Export precheck

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 18.1 | Before generating build plans, automatically run a current validation against the exact project revision being exported. | Verified | tests/e2e/design-check.spec.ts |
| 18.2 | Display: | Verified | tests/e2e/design-check.spec.ts |
| 18.3 | - Critical unresolved issues - Automatically correctable issues - Missing systems - Missing specifications - Outstanding engineering - Cost exclusions | Verified | tests/e2e/design-check.spec.ts |
| 18.4 | Provide: | Verified | tests/e2e/design-check.spec.ts |
| 18.5 | [Auto-Correct All] [Review Issues] [Export Preliminary Plans] [Cancel] | Verified | tests/e2e/design-check.spec.ts |
| 18.6 | Continue allowing preliminary exports with appropriate warnings. | Verified | tests/e2e/design-check.spec.ts |
| 18.7 | Include a clear first-page status summary in the PDF. | Verified | packages/reports/test/export-state.test.ts |
| 18.8 | Include a correction and outstanding-items report. | Verified | packages/reports/test/export-state.test.ts |
| 18.9 | Prevent stale validation results from being included in a newly exported PDF. | Tested | worked out from the design object of the export itself |
| 18.10 | Every sheet, schedule, material quantity and estimate must reference the same immutable export snapshot. | Implemented | drawings, schedules, quantities and costs are made from one design object; no test compares them yet |

## Phase 19: Testing and regression requirements

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 19.1 | Create comprehensive automated tests. | Pending |  |
| 19.2 | Use the seven-container three-bedroom pinwheel design as a regression fixture. | Tested | packages/reports/test/findings.test.ts |
| 19.3 | Reproduce the original findings before correcting them. | Tested | packages/reports/test/findings.test.ts |
| 19.4 | Test: | Pending |  |
| 19.5 | - Missing electrical devices - Missing HVAC equipment - Missing exhaust fans - Missing kitchen exhaust - Missing alarms - Both toilet side clearance failures - Bathroom 2 front clearance failure - Bedroom 2 closet and door conflict - Bedroom 2 closet and window conflict - Hallway detection - Finished room dimensions - Generic room name failures - Structural opening calculations - Paired container openings - Missing reinforcement information - Foundation selection - Roofing quantities - Plumbing quantities - Cost exclusions - PDF consistency | Pending |  |
| 19.6 | Add boundary tests immediately below, equal to and above each supported numeric threshold. | Pending |  |
| 19.7 | Test metric and imperial units. | Pending |  |
| 19.8 | Test rotated containers, mirrored designs, stacked designs, concave spaces, courtyards and irregular layouts. | Pending |  |
| 19.9 | Test every available wizard template. | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 19.10 | Generate randomized valid and deliberately invalid layouts with reproducible seeds. | In progress | mixed wizard homes with a fixed seed; deliberately invalid ones are missing |
| 19.11 | Verify: | Pending |  |
| 19.12 | - Corrections genuinely remove the targeted finding. - Corrections do not introduce new critical violations. - Locked objects remain unchanged. - User-created equipment is preserved. - Repeated corrections do not duplicate objects. - Undo restores the original model. - Redo restores the corrected model. - Save and reload preserve corrections. - PDF exports match the corrected design. - Cost and quantities match the corrected design. - 2D and 3D geometry remain synchronized. - No stale references remain after object replacement. - Cancellation leaves the project untouched. - Failed transactions roll back completely. | Tested | packages/reports/test/findings.test.ts |
| 19.13 | Run browser-based end-to-end testing. | Tested | tests/e2e/design-check.spec.ts |
| 19.14 | Test desktop and mobile layouts. | Tested | tests/e2e/design-check.spec.ts |
| 19.15 | Test signed-in and supported guest workflows. | Pending |  |
| 19.16 | Generate actual PDFs for representative designs. | Pending |  |
| 19.17 | Render every generated PDF page to images and inspect for: | Pending |  |
| 19.18 | - Clipping - Overlapping text - Missing geometry - Empty drawings - Broken dimensions - Incorrect scales - Incorrect room names - Incorrect page references - Missing legends - Table overflow - Inconsistent quantities - Incorrect equipment descriptions | Pending |  |
| 19.19 | Use automated PDF text extraction, geometry assertions, visual regression tests and manual visual inspection. | Pending |  |
| 19.20 | Run all existing tests, linting, type checking and production builds. | Pending |  |
| 19.21 | Fix introduced regressions. | Pending |  |
| 19.22 | Do not weaken tests or disable existing validation rules to obtain passing results. | In progress | holds for all work so far |

## Phase 20: Performance, compatibility and reliability

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 20.1 | Keep validation responsive on large projects. | Pending |  |
| 20.2 | Use spatial indexing, incremental validation, caching and background processing where appropriate. | In progress | spatial index and remembered walks and findings; no background thread |
| 20.3 | Provide progress indicators and cancellation for expensive correction searches. | Tested | tests/e2e/design-check.spec.ts |
| 20.4 | Validate imported project data and numeric inputs. | Pending |  |
| 20.5 | Reject invalid coordinates, impossible dimensions, NaN, infinite values and malformed geometry. | Pending |  |
| 20.6 | Protect against excessive correction search complexity. | Tested | packages/reports/test/findings.test.ts |
| 20.7 | Maintain backward compatibility with existing saved projects. | Pending |  |
| 20.8 | Implement versioned migrations if required. | Pending |  |
| 20.9 | Preserve original project data during migration. | Pending |  |
| 20.10 | Keep all project permissions and existing security controls intact. | Pending |  |

## Phase 21: Universal template inheritance

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 21.1 | Automatically discover every registered wizard, template and design generator. | Tested | samples by their registry, wizard kinds and layouts by its own lists |
| 21.2 | Create a shared generation pipeline that automatically applies all validation, correction, optimization, estimating and blueprint functionality to every existing and future template. | In progress | validation, correction and systems; optimization does not exist yet |
| 21.3 | Do not maintain a hardcoded list of supported templates. | Tested | tests/unit/generators.test.ts |
| 21.4 | Add automated tests that fail whenever a new wizard or template bypasses the shared pipeline. | Tested | tests/unit/generators.test.ts |
| 21.5 | Include mixed container sizes, mixed heights, rotated containers, multistory structures, detached buildings, connecting structures and irregular configurations. | In progress | mixed lengths, heights, storeys and detached buildings; no mixed sizes in one wizard home |

## Phase 22: Live design validation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 22.1 | Implement optional real-time validation during editing. | Pending |  |
| 22.2 | Add user-configurable settings: | Pending |  |
| 22.3 | - Live validation - Prevent invalid placement - Display clearance envelopes - Display recommended placement - Display construction conflicts - Display cost changes while editing - Snap to nearest valid position | Pending |  |
| 22.4 | While dragging or placing objects, display: | Pending |  |
| 22.5 | Green — valid placement Yellow — potential concern Red — confirmed conflict Blue — recommended placement | Pending |  |
| 22.6 | Include accessible icons and text indicators. | Pending |  |
| 22.7 | Allow intentional placement overrides while retaining the underlying validation warning. | Pending |  |
| 22.8 | Maintain smooth rendering through incremental calculations, debouncing and background processing. | Pending |  |

## Phase 23: Intelligent dependency corrections

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 23.1 | Implement a complete building component dependency graph. | Pending |  |
| 23.2 | When moving a toilet, automatically evaluate affected water lines, drainage, venting, floor penetrations, clearances and material quantities. | In progress | water, drain and vent runs, clearances and cost follow a moved fixture |
| 23.3 | When moving a wall, automatically evaluate affected electrical devices, plumbing, HVAC, windows, doors, furniture, framing, insulation, flooring and finishes. | Pending |  |
| 23.4 | When moving a window, reevaluate emergency escape, daylight, ventilation, structural modifications, waterproofing and furniture conflicts. | Pending |  |
| 23.5 | Include dependent corrections in the correction preview. | Pending |  |
| 23.6 | Prevent orphaned, disconnected, floating or inaccessible components following any correction. | Tested | packages/reports/test/findings.test.ts |

## Phase 24: Intelligent design optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 24.1 | Add a user-initiated Optimize Design button. | Pending |  |
| 24.2 | Provide selectable optimization objectives: | Pending |  |
| 24.3 | - Lowest construction cost - Maximum usable interior space - Minimum steel removal - Minimum wasted hallway space - Maximum natural lighting - Maximum privacy - Best furniture usability - Improved accessibility - Reduced plumbing runs - Reduced electrical runs - Improved energy efficiency - Simplest construction - Balanced optimization | Pending |  |
| 24.4 | Generate multiple valid alternatives when feasible. | Pending |  |
| 24.5 | Display side-by-side comparisons containing: | Pending |  |
| 24.6 | - 2D floor plans - 3D previews - Estimated construction cost - Usable square footage - Circulation percentage - Structural modifications - Steel removal percentage - Plumbing lengths - Electrical lengths - Energy performance assumptions - Outstanding validation findings | Pending |  |
| 24.7 | Allow users to lock existing rooms, furniture, containers, construction selections and exterior appearance. | Pending |  |
| 24.8 | Preserve the original design and save alternatives as separate revisions. | Pending |  |

## Phase 25: Redesign this area

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 25.1 | Add a contextual Redesign This Area button. | Pending |  |
| 25.2 | Support independent regeneration of: | Pending |  |
| 25.3 | - Bathrooms - Kitchens - Bedrooms - Living rooms - Laundry rooms - Mechanical rooms - Hallways - Staircases - Individual container interiors - Entire levels - Entire structures | Pending |  |
| 25.4 | Allow users to select an individual room or draw a boundary around an area requiring redesign. | Pending |  |
| 25.5 | Preserve everything outside the selected area unless dependent changes are explicitly approved. | Pending |  |
| 25.6 | Generate multiple layout alternatives. | Pending |  |
| 25.7 | When individual autocorrection cannot resolve a problem, offer assisted redesign automatically as an option. | Pending |  |
| 25.8 | Identify conflicting constraints and explain the smallest practical changes needed. | Pending |  |
| 25.9 | Possible alternatives include: | Pending |  |
| 25.10 | - Rearranging fixtures - Changing furniture - Moving partitions - Increasing room dimensions - Changing door configurations - Changing container orientation - Adding another container - Changing requested room counts | Pending |  |
| 25.11 | Display cost differences, usable space differences and remaining validation findings before applying changes. | Pending |  |

## Phase 26: Three-dimensional system clash detection

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 26.1 | Implement coordinated 3D conflict detection between: | Pending |  |
| 26.2 | - Plumbing supplies - Sanitary drains - Electrical wiring and conduit - HVAC ducts - Refrigerant lines - Condensate drains - Structural members - Container rails - Corner posts - Floor framing - Ceiling framing - Pocket door cavities - Insulation - Cabinets - Appliances - Roof penetrations - Foundation components | Pending |  |
| 26.3 | Check physical intersections, installation clearances, maintenance access and available cavity depth. | Pending |  |
| 26.4 | Provide assisted rerouting alternatives. | Pending |  |
| 26.5 | Highlight conflicts in 2D and 3D. | Pending |  |
| 26.6 | Include vertical elevations and finished ceiling heights. | Pending |  |
| 26.7 | Never introduce unapproved structural penetrations. | Pending |  |

## Phase 27: Advanced multistory validation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 27.1 | Implement comprehensive multistory coordination. | Pending |  |
| 27.2 | Validate: | Pending |  |
| 27.3 | - Floor-to-floor elevations - Stair headroom - Stair geometry - Landing dimensions - Riser consistency - Tread dimensions - Guard locations - Handrails - Stair openings - Door conflicts at landings - Upper-level accessibility - Emergency escape - Vertical plumbing alignment - Container support alignment - Unsupported offsets | Pending |  |
| 27.4 | Generate alternative staircase configurations where sufficient information exists. | Pending |  |
| 27.5 | Automatically recalculate staircase geometry when floor thickness, container heights or elevations change. | Pending |  |
| 27.6 | Maintain professional engineering requirements for structural openings and load transfer. | Pending |  |

## Phase 28: Construction feasibility simulation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 28.1 | Add a dedicated construction feasibility checker. | Pending |  |
| 28.2 | Evaluate preliminary feasibility of: | Pending |  |
| 28.3 | - Container transportation - Site delivery access - Crane positioning assumptions - Container installation sequence - Welding access - Fastening access - Insulation installation - Interior wall installation - Window and door installation - Equipment installation - Equipment replacement - Appliance delivery - Furniture delivery - Plumbing maintenance - Electrical panel access - Roof maintenance | Pending |  |
| 28.4 | Detect equipment and furniture that cannot reasonably pass through available openings. | Pending |  |
| 28.5 | Allow users to specify site restrictions, delivery dimensions and equipment sizes. | Pending |  |
| 28.6 | Provide a preliminary construction sequence showing dependencies between major installation activities. | Pending |  |
| 28.7 | Clearly identify which activities require professional construction planning and engineered lifting procedures. | Pending |  |

## Phase 29: Realistic human usability simulation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 29.1 | Add configurable occupant profiles. | Pending |  |
| 29.2 | Include: | Pending |  |
| 29.3 | - Occupant height - Shoulder width - Walking clearance - Mobility requirements - Wheelchair turning envelopes - Furniture access preferences | Pending |  |
| 29.4 | Simulate whether occupants can: | Pending |  |
| 29.5 | - Enter every room - Access beds - Open cabinets - Open appliances - Operate doors - Use toilets - Enter showers - Reach sinks - Access closets - Sit at dining tables - Move through furnished rooms - Reach required exits | Pending |  |
| 29.6 | Improve first-person walkthrough collision detection. | Pending |  |
| 29.7 | Prevent walking through walls, appliances, furniture, closed doors and structural objects. | Pending |  |
| 29.8 | Allow supported doors to open during walkthrough mode. | Pending |  |
| 29.9 | Highlight areas that are technically reachable but impractical for everyday use. | Pending |  |
| 29.10 | Separate comfort recommendations from mandatory rules. | Pending |  |

## Phase 30: Budget-driven design and material optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 30.1 | Add a user-defined target construction budget. | Pending |  |
| 30.2 | Display the current estimated amount above or below budget. | Pending |  |
| 30.3 | Provide optional cost-saving redesign alternatives: | Pending |  |
| 30.4 | - Reduced structural modifications - Standardized windows and doors - Shared plumbing walls - Shorter utility routes - More efficient framing - Reduced drywall waste - Reduced flooring waste - Alternative finishes - Alternative container arrangements | Pending |  |
| 30.5 | Implement material cutting optimization. | Pending |  |
| 30.6 | Account for: | Pending |  |
| 30.7 | - Available stock sizes - Saw kerf - Material orientation - Reusable offcuts - Minimum usable remnants - Waste allowances - Product packaging - Purchase quantities | Pending |  |
| 30.8 | Generate optimized cutting diagrams for supported linear and sheet materials. | Pending |  |
| 30.9 | Display measured quantities, purchase quantities, estimated waste and potential savings separately. | Pending |  |
| 30.10 | Never compromise required safety provisions to meet a construction budget. | Pending |  |

## Phase 31: Energy efficiency optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 31.1 | Implement preliminary energy performance analysis. | Pending |  |
| 31.2 | Consider: | Pending |  |
| 31.3 | - Geographic location - Climate zone - Building orientation - Solar exposure - Window area - Window performance - Insulation assemblies - Roof construction - Exterior shading - Container thermal bridging - Air leakage assumptions - HVAC efficiency - Condensation risk | Pending |  |
| 31.4 | Generate energy efficiency improvement alternatives. | Pending |  |
| 31.5 | Display estimated construction cost differences, potential operating cost differences and estimated payback periods where sufficient data exists. | Pending |  |
| 31.6 | Allow configurable utility rates. | Pending |  |
| 31.7 | Identify assumptions and calculation limitations. | Pending |  |
| 31.8 | Do not claim certified energy performance without appropriate professional verification. | Pending |  |

## Phase 32: Complete design revision management

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 32.1 | Automatically create recoverable revisions before: | Pending |  |
| 32.2 | - Auto-Correct All - Major layout optimization - Assisted redesign - Container arrangement changes - Major construction assembly changes - Project migrations | Pending |  |
| 32.3 | Support: | Pending |  |
| 32.4 | - Named revisions - Automatic revision snapshots - Revision comparison - Restore previous revision - Duplicate revision - Compare construction costs - Compare geometry - Compare outstanding findings - Compare material quantities | Pending |  |
| 32.5 | Provide visual overlays showing differences between two project revisions. | Pending |  |
| 32.6 | Preserve project ownership and access permissions. | Pending |  |
| 32.7 | Never silently overwrite the original design. | Pending |  |

## Phase 33: Independent blueprint quality control

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 33.1 | Implement an independent post-generation PDF inspection system. | Pending |  |
| 33.2 | Do not rely exclusively on the calculations used to generate the drawings. | Pending |  |
| 33.3 | Independently verify: | Pending |  |
| 33.4 | - Drawing scale - Dimensional accuracy - Container counts - Opening counts - Fixture counts - Room areas - Equipment counts - Schedule references - Material totals - Cost totals - Page references - Drawing boundaries - Text collisions - Missing labels - Empty drawings - Duplicate objects - Contradictory statements | Pending |  |
| 33.5 | Compare exported PDF content against the immutable source project snapshot. | Pending |  |
| 33.6 | Generate a blueprint quality report. | Pending |  |
| 33.7 | Automatically regenerate correctable presentation errors. | Pending |  |
| 33.8 | Never modify actual building geometry to accommodate PDF formatting limitations. | Pending |  |

## Phase 34: Automated template and design stress testing

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 34.1 | Automatically enumerate every available wizard and template during testing. | Pending |  |
| 34.2 | Test all supported discrete combinations where practical. | Pending |  |
| 34.3 | Use boundary-value, pairwise, property-based and randomized testing for larger configuration spaces. | Pending |  |
| 34.4 | Include combinations of: | Pending |  |
| 34.5 | - Container lengths - Container heights - Container counts - Bedroom counts - Bathroom counts - Number of levels - Orientation - Foundation selections - Insulation thicknesses - Interior assemblies - Exterior finishes - HVAC systems - Electrical options - Plumbing options - Furniture packages - Accessibility preferences - Imperial and metric units | Pending |  |
| 34.6 | Create a reduced regression suite for every pull request. | Pending |  |
| 34.7 | Create a comprehensive scheduled regression suite. | Pending |  |
| 34.8 | Run at least 1,000 randomized generated designs in extended testing where computationally practical. | Pending |  |
| 34.9 | Preserve failed designs and random seeds as reproducible regression fixtures. | Pending |  |
| 34.10 | Test every correction handler independently and in combination with other correction handlers. | Pending |  |
| 34.11 | Test complete generation through final PDF export. | Pending |  |
| 34.12 | Add CI protection against regressions involving: | Pending |  |
| 34.13 | - Geometry - Autocorrection - Wizard generation - PDF generation - Material quantities - Cost calculations - Project persistence - Existing project compatibility | Pending |  |

## Phase 35: Unified product workflow

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 35.1 | Create a unified user experience: | Pending |  |
| 35.2 | 1. Create design. 2. Configure preferences. 3. Generate preliminary layout. 4. Validate design. 5. Review findings. 6. Auto-correct selected findings. 7. Optimize design. 8. Compare alternatives. 9. Complete construction selections. 10. Review costs. 11. Verify blueprint quality. 12. Export preliminary build plans. | Pending |  |
| 35.3 | Make this workflow available to manually created designs and existing saved projects. | Pending |  |
| 35.4 | Keep the interface professional, responsive and consistent with the existing Contain3r design system. | Pending |  |
| 35.5 | Provide contextual explanations suitable for homeowners, contractors and experienced designers. | Pending |  |
| 35.6 | Avoid overwhelming users with repetitive warnings. | Pending |  |
| 35.7 | Retain detailed technical information through expandable sections. | Pending |  |

## Final acceptance criteria

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| A.1 | FINAL ACCEPTANCE CRITERIA | Pending |  |
| A.2 | The reference wizard design must be capable of producing, through wizard generation or manually initiated corrections: | Pending |  |
| A.3 | - Zero avoidable furniture collisions. - Zero avoidable fixture clearance failures. - Zero avoidable door and window obstructions. - Correctly identified bedrooms, bathrooms and hallways. - A complete preliminary electrical layout. - A complete preliminary heating and cooling layout. - Bathroom exhaust for both bathrooms. - Kitchen exhaust. - Preliminary alarm coverage. - Accurate finished dimensions. - Consistent room schedules. - Consistent equipment schedules. - Consistent cost estimates and material takeoffs. - Readable, accurately scaled architectural drawings. - Individual working correction actions. - Working Auto-Correct All. - Working preview, cancellation, undo and redo. - Accurate outstanding engineering requirements. | Pending |  |
| A.4 | Where a solution cannot be safely or legitimately determined, provide a specific explanation and the next appropriate action. | Pending |  |
| A.5 | Do not claim structural approval or guaranteed code compliance. | Pending |  |
| A.6 | Do not fabricate missing product or engineering specifications. | Pending |  |
| A.7 | Do not remove legitimate findings simply to achieve zero errors. | Pending |  |

## Final deliverables

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| D.1 | FINAL DELIVERABLES | Pending |  |
| D.2 | After implementing everything, provide: | Pending |  |
| D.3 | 1. Root causes identified. 2. Files and components changed. 3. Implemented correction actions. 4. Before and after validation counts. 5. Before and after cost estimates. 6. Before and after reference floor plan screenshots. 7. Updated reference PDF. 8. Automated test results. 9. Browser and visual verification results. 10. Remaining limitations. 11. Outstanding engineering decisions. 12. Updated version and build number. 13. Commit identifiers. | Pending |  |
| D.4 | Continue implementation and testing until all achievable acceptance criteria are satisfied. | Pending |  |
| D.5 | Do not stop at a mockup, scaffold, partial implementation or untested solution. | Pending |  |
| D.6 | CONTINUATION OF CONTAIN3R IMPLEMENTATION | Pending |  |
| D.7 | These are additional requirements to the previous 20-phase implementation. Incorporate them into the existing work. Do not restart development or discard completed changes. | Pending |  |
| D.8 | All additional functionality must apply globally to every existing and future wizard, template, custom design, saved project and imported project. | Pending |  |

## Implementation and completion requirements

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| C.1 | IMPLEMENTATION AND COMPLETION REQUIREMENTS | Pending |  |
| C.2 | Integrate these additional phases with the previous 20 phases. | Pending |  |
| C.3 | Maintain a persistent implementation checklist in the repository covering all 35 phases. | Pending |  |
| C.4 | Track each individual requirement as: | Pending |  |
| C.5 | - Pending - In progress - Implemented - Tested - Verified - Blocked, with specific explanation | Pending |  |
| C.6 | Do not mark functionality complete based solely on the presence of a UI control or code stub. | Pending |  |
| C.7 | Implement actual working functionality. | Pending |  |
| C.8 | Verify existing implementation before duplicating work. | Pending |  |
| C.9 | Preserve existing features and backward compatibility. | Pending |  |
| C.10 | Run all applicable automated tests, browser tests, production builds and PDF verification. | Pending |  |
| C.11 | Fix identified regressions. | Pending |  |
| C.12 | If context limits are reached, persist the current state, test results, remaining requirements and exact continuation instructions in the repository. | Pending |  |
| C.13 | Resume from the existing implementation state. | Pending |  |
| C.14 | Continue until all achievable requirements are implemented, tested and verified. | Pending |  |
| C.15 | Provide a final completion report with evidence and remaining limitations. | Pending |  |
