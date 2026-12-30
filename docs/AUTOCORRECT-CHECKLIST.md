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
| 1 | Universal finding and correction engine | 0 | 7 | 0 | 0 | 0 | 0 |
| 2 | Manual auto-correct buttons | 11 | 7 | 0 | 0 | 0 | 0 |
| 3 | Auto-correct all | 2 | 13 | 0 | 1 | 0 | 0 |
| 4 | Correct the wizard generators | 0 | 11 | 0 | 1 | 0 | 0 |
| 5 | Room detection and space optimization | 0 | 14 | 0 | 0 | 0 | 0 |
| 6 | Finished dimension engine | 0 | 14 | 0 | 0 | 0 | 0 |
| 7 | Furniture, fixture and accessibility corrections | 0 | 11 | 0 | 2 | 0 | 0 |
| 8 | Bathroom autocorrection | 0 | 13 | 0 | 0 | 0 | 1 |
| 9 | Electrical design completion | 0 | 10 | 0 | 0 | 0 | 2 |
| 10 | Hvac and ventilation completion | 0 | 16 | 0 | 0 | 0 | 0 |
| 11 | Plumbing and water systems | 0 | 10 | 0 | 0 | 0 | 0 |
| 12 | Structural design screening and assisted redesign | 0 | 21 | 0 | 0 | 0 | 0 |
| 13 | Foundation, envelope and roofing | 0 | 12 | 0 | 0 | 0 | 0 |
| 14 | Building code validation overhaul | 0 | 18 | 0 | 4 | 0 | 0 |
| 15 | Blueprint and pdf quality overhaul | 0 | 19 | 0 | 0 | 0 | 0 |
| 16 | Cost estimator and material takeoff | 0 | 12 | 0 | 1 | 0 | 0 |
| 17 | Validation user interface | 2 | 15 | 0 | 0 | 0 | 0 |
| 18 | Export precheck | 8 | 2 | 0 | 0 | 0 | 0 |
| 19 | Testing and regression requirements | 0 | 19 | 0 | 3 | 0 | 0 |
| 20 | Performance, compatibility and reliability | 0 | 10 | 0 | 0 | 0 | 0 |
| 21 | Universal template inheritance | 0 | 5 | 0 | 0 | 0 | 0 |
| 22 | Live design validation | 0 | 8 | 0 | 0 | 0 | 0 |
| 23 | Intelligent dependency corrections | 0 | 6 | 0 | 0 | 0 | 0 |
| 24 | Intelligent design optimization | 0 | 8 | 0 | 0 | 0 | 0 |
| 25 | Redesign this area | 0 | 11 | 0 | 0 | 0 | 0 |
| 26 | Three-dimensional system clash detection | 0 | 7 | 0 | 0 | 0 | 0 |
| 27 | Advanced multistory validation | 0 | 6 | 0 | 0 | 0 | 0 |
| 28 | Construction feasibility simulation | 0 | 7 | 0 | 0 | 0 | 0 |
| 29 | Realistic human usability simulation | 0 | 10 | 0 | 0 | 0 | 0 |
| 30 | Budget-driven design and material optimization | 0 | 10 | 0 | 0 | 0 | 0 |
| 31 | Energy efficiency optimization | 0 | 8 | 0 | 0 | 0 | 0 |
| 32 | Complete design revision management | 0 | 7 | 0 | 0 | 0 | 0 |
| 33 | Independent blueprint quality control | 0 | 8 | 0 | 0 | 0 | 0 |
| 34 | Automated template and design stress testing | 0 | 12 | 1 | 0 | 0 | 0 |
| 35 | Unified product workflow | 0 | 7 | 0 | 0 | 0 | 0 |
| A | Final acceptance criteria | 0 | 4 | 0 | 3 | 0 | 0 |
| D | Final deliverables | 0 | 0 | 1 | 7 | 0 | 0 |
| C | Implementation and completion requirements | 0 | 1 | 7 | 7 | 0 | 0 |
| | **All** | **23** | **379** | **9** | **29** | **0** | **3** |

## Phase 1: Universal finding and correction engine

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 1.1 | Create a centralized, deterministic validation and correction engine shared by: | Tested | packages/reports/test/findings.test.ts |
| 1.2 | - Design wizard - 2D editor - 3D editor - Split view - Properties panel - Construction settings - Build plans - Structural screening - Building code screening - Electrical - Plumbing - HVAC - Furniture - Material takeoffs - Cost estimating - PDF generation | Tested | Checks tab, wizard (health.spec.ts), Auto-Correct, plans and the properties of an item (design-check.spec.ts) share findings.ts. The Quantities and Reports tabs do not show findings: they list amounts, not parts of the plan |
| 1.3 | Every actionable finding must have a stable identifier and contain: | Tested | packages/reports/test/findings.test.ts |
| 1.4 | - Finding ID - Rule ID and version - Category - Severity - Affected object IDs - Container IDs - Room IDs - Level - Exact location - Description - Current measured value - Required or recommended value - Difference - Measurement method - Source and applicable edition - Verification status - Explanation - Proposed correction - Available alternatives - Correction classification - Estimated cost difference - Affected dependent objects - Whether professional review is required | Tested | Every field is on the finding (findings.ts), with the edition of a code rule and what goes along with its parts (tied.test.ts); alternatives, cost difference and what else is affected come with its proposals, made when asked for, since working them out for every finding would take minutes. Every field checked on all findings of all samples and the reference home (complete-lists.test.ts) |
| 1.5 | Support these correction classifications: | Tested | packages/reports/test/findings.test.ts |
| 1.6 | 1. Automatically correctable 2. Automatically correctable with user selection 3. Additional information required 4. Assisted redesign 5. Professional engineering required 6. Informational only | Tested | packages/reports/test/findings.test.ts |
| 1.7 | Do not represent professional engineering decisions as automatically approved solutions. | Tested | packages/reports/test/findings.test.ts |

## Phase 2: Manual auto-correct buttons

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 2.1 | Every individual actionable finding must have contextual buttons. | Verified | tests/e2e/design-check.spec.ts |
| 2.2 | Provide: | Verified | tests/e2e/design-check.spec.ts |
| 2.3 | [Show] [Auto-Correct] [Alternatives] [Details] | Verified | tests/e2e/design-check.spec.ts |
| 2.4 | For findings that cannot legitimately be automatically corrected, replace Auto-Correct with an appropriate working action: | Tested | Every rule that needs an entry leads to it, and what a professional decides leads to its options or to a list of questions, in every sample (packages/reports/test/next-steps.test.ts); buttons in the browser (tests/e2e/design-check.spec.ts) |
| 2.5 | [Enter Missing Information] [Select Product] [Choose Foundation] [Redesign Opening] [Review Structural Options] [Request Engineering Review] [Review Source] [Configure System] | Tested | Enter Missing Information, Select Product, Choose Foundation, Redesign Opening, Review Structural Options, Configure (insulation, roof), Questions for the engineer (a file to send, nothing is sent), source as a link in Details (next-steps.test.ts, design-check.spec.ts) |
| 2.6 | No dead buttons, placeholder functionality or fake corrections. | Verified | tests/e2e/design-check.spec.ts |
| 2.7 | Show must: | Verified | tests/e2e/design-check.spec.ts |
| 2.8 | - Select the correct level - Open the appropriate editor - Zoom to the affected object - Highlight all affected geometry - Highlight obstructions - Display clearance envelopes - Show the actual measurement - Show the required measurement - Work in 2D, 3D and split view | Verified | tests/e2e/design-check.spec.ts |
| 2.9 | Auto-Correct must be manually initiated. | Verified | tests/e2e/design-check.spec.ts |
| 2.10 | Do not silently change existing user designs. | Verified | tests/e2e/design-check.spec.ts |
| 2.11 | When clicked, calculate one or more valid solutions. | Tested | packages/reports/test/findings.test.ts |
| 2.12 | Display a visual preview showing: | Verified | tests/e2e/design-check.spec.ts |
| 2.13 | - Existing geometry in red - Proposed geometry in green - Objects being moved - Before and after dimensions - Additional materials - Estimated cost difference - New dependencies - Related findings that will be resolved - Remaining limitations | Tested | Red/green, sizes, cost, materials that change, usable floor, dependencies, what is solved and stays: DesignCheckContent.tsx, checks/summary.ts, packages/reports/test/findings.test.ts |
| 2.14 | Provide: | Verified | tests/e2e/design-check.spec.ts |
| 2.15 | [Apply Correction] [Next Alternative] [Cancel] | Verified | tests/e2e/design-check.spec.ts |
| 2.16 | After applying a correction: | Tested | tests/e2e/design-check.spec.ts |
| 2.17 | - Update the actual project model - Update 2D and 3D geometry - Recalculate dependent quantities - Refresh pricing - Refresh construction information - Revalidate the entire affected design - Update all warning counts - Invalidate stale PDF exports - Preserve undo and redo - Persist the corrected state through normal project saving | Tested | Model, 2D, 3D, quantities, checks, undo, saving; plans carry a revision (same-revision.test.ts); the last PDF made on this device is called out of date when the design differs (tests/unit/last-plans.test.ts, tests/e2e/redesign-area.spec.ts). A copy printed or made on another device cannot be known |
| 2.18 | Only mark a finding resolved after the validator confirms that the underlying condition has genuinely been corrected. | Tested | packages/reports/test/findings.test.ts |

## Phase 3: Auto-correct all

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 3.1 | Add prominent buttons to the Checks panel and Build Plans dialog: | Verified | tests/e2e/design-check.spec.ts |
| 3.2 | [Check Design] [Auto-Correct All] [Correct Selected] [Undo Last Correction] | Verified | tests/e2e/design-check.spec.ts |
| 3.3 | Add individual category correction controls. | Tested | Correct these, at every group |
| 3.4 | Examples: | Tested | packages/reports/test/findings.test.ts |
| 3.5 | - Correct all furniture conflicts - Correct all fixture clearances - Complete electrical layout - Complete HVAC layout - Complete ventilation - Correct room accessibility - Correct door and window conflicts - Complete missing construction selections | In progress | One button per kind of finding ("Correct these", DesignCheckContent.tsx) covers the first seven. Missing: Complete missing construction selections (left to the owner on purpose) |
| 3.6 | Auto-Correct All must: | Tested | packages/reports/test/findings.test.ts |
| 3.7 | 1. Capture a complete project snapshot. 2. Perform a full validation. 3. Identify dependencies between findings. 4. Generate proposed corrections on a temporary model. 5. Resolve conflicts between proposed corrections. 6. Revalidate the proposed model. 7. Display the complete proposed change list. 8. Allow individual corrections to be excluded. 9. Recalculate the proposal when selections change. 10. Apply accepted changes as one atomic transaction. 11. Revalidate the final design. 12. Display resolved and unresolved findings. 13. Allow the entire operation to be undone. | Tested | packages/reports/test/findings.test.ts |
| 3.8 | Provide correction preferences: | Tested | packages/reports/test/findings.test.ts |
| 3.9 | - Minimal changes - Preserve current layout - Lowest estimated cost - Maximum usable space - Minimize structural modifications - Maximize accessibility - Balanced | Tested | packages/reports/test/findings.test.ts |
| 3.10 | Respect user locks on: | Tested | packages/reports/test/findings.test.ts |
| 3.11 | - Containers - Walls - Doors - Windows - Furniture - Fixtures - Appliances - Electrical devices - Plumbing - HVAC equipment - Structural information - Room boundaries | Tested | Any item can be locked in its properties (lock.test.ts); a whole room under Rooms, with its size, furniture, doors and windows (locked-rooms.test.ts); walls marked as engineer-specified are left alone |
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
| 4.4 | Generate, validate, improve and revalidate candidate layouts. | Tested | The home shown is improved and checked again (generate.ts); several plans for the same wishes, one for each goal, are made, checked and compared in Optimize Design (optimize.ts, goals.ts) and as other homes under “Your wishes” in the wizard (wizard-wishes.ts) (goals.test.ts, optimize.test.ts, wizard-wishes.test.ts) |
| 4.5 | Apply this to: | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.6 | - Single-container homes - Multiple-container homes - Pinwheel homes - Courtyard homes - L-shaped homes - U-shaped homes - H-shaped homes - Stacked homes - Side-by-side homes - Offset configurations - Custom layouts - All other existing templates | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.7 | Provide wizard options for: | Tested | See 4.8. The finishes are tested in wizard-finishes.test.ts and in the browser (wizard-finishes.spec.ts) |
| 4.8 | - Complete electrical layout - Complete lighting layout - Heating and cooling - Bathroom exhaust - Kitchen ventilation - Smoke alarms - Carbon monoxide alarm assumptions - Plumbing - Water heating - Foundation planning - Insulation - Wall construction - Ceiling construction - Roofing - Interior finishes - Furniture - Accessibility preferences - Structural modification preferences | Tested | Every item is a question or part of what is laid out: floor, wall and ceiling finishes (wizard-finishes.test.ts, in the browser wizard-finishes.spec.ts), alarms for smoke and carbon monoxide with the electrical layout, insulation decides how walls and ceilings are built up, getting about, keeping steel |
| 4.9 | Default residential wizard designs should contain complete preliminary building systems unless the user opts out. | In progress | Electrical, heating, hot water, insulation, roof covering, sealing by default: generated-wizard.test.ts. Missing: foundation only when chosen (depends on soil); costs follow the roof covering and gutters (roof-costs.test.ts), but not the kind of insulation, which is inside one published sum for the finish, nor sealing, for which no rate is on record |
| 4.10 | Do not deliver a completed wizard design containing avoidable critical geometry or fixture clearance violations. | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 4.11 | If a requested combination cannot be generated successfully, explain the constraints and offer alternative layouts. | Tested | says what does not fit and offers other layouts and counts (tests/e2e/build-plans.spec.ts) |
| 4.12 | Never suppress valid warnings to make the wizard appear successful. | Tested | what stays is said on opening and listed in the Checks tab |

## Phase 5: Room detection and space optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 5.1 | Correct room identification throughout the application. | Tested | packages/engine snapshot rooms, one source for plans, checks and schedules |
| 5.2 | The reference PDF identifies every scheduled space as "Room", even though the validation engine recognizes individual bedrooms, bathrooms, kitchen and laundry. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.3 | Use persistent room identifiers and semantic room classifications. | Tested | Name, use and floor of a room follow its floor when a wall or container beside it is added, taken away or replaced, in the same undo step (editor-core room-names.ts and test); uses are kept when furniture moves (courtyard-r2.test.ts) |
| 5.4 | Support: | Tested | as 5.5 |
| 5.5 | - Living room - Great room - Dining room - Kitchen - Primary bedroom - Additional bedrooms - Bathroom - Half bathroom - Laundry - Utility room - Mechanical room - Hallway - Entry hall - Closet - Pantry - Office - Other occupied spaces | Tested | All listed kinds are uses with names (USE_LABELS and nameRooms in packages/engine/src/snapshot.ts); every use a person can choose names the room and stands on the floor plan (packages/reports/test/open-rooms.test.ts) |
| 5.6 | Maintain correct room names across all reports and views. | Tested | Names come from the snapshot everywhere; circuits named after a room follow when its use is changed under Spaces (renamedCircuits, plumbing-lists.test.ts) |
| 5.7 | Differentiate enclosed rooms from functional zones inside open-plan spaces. | Tested | packages/geometry/test/floor-use.test.ts |
| 5.8 | The reference design contains a 1,691.9-square-foot combined space. Identify its functional zones and circulation areas without inventing physical walls. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.9 | Detect and measure hallways even when they are part of a larger open-plan area. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.10 | The existing report incorrectly states that no hallway exists despite multiple circulation corridors. | Tested | packages/reports/test/open-rooms.test.ts |
| 5.11 | Implement: | Tested | as 5.12 |
| 5.12 | - Finished room area - Gross room area - Usable floor area - Narrowest usable width - Clear ceiling height - Circulation area - Furniture utilization - Dead space - Unusable corners - Obstructed floor area - Exterior versus interior space - Courtyard exclusion - Accurate polygon calculations with holes | Tested | All work (snapshot.test.ts, open-rooms.test.ts, floor-use.test.ts); the floor under furniture and its share per room are in the snapshot and under Rooms |
| 5.13 | Offer optional layout optimization suggestions for excessive circulation space and poorly utilized areas. | Tested | Advice on too much hall, dead ends and unusable corners (checks/livability.ts, livability.test.ts); Optimize Design offers other plans (optimize.test.ts). Never applied by itself |
| 5.14 | Do not automatically shrink intentional open spaces. | Tested | nothing changes a room without being asked |

## Phase 6: Finished dimension engine

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 6.1 | Create one authoritative dimensional model. | Tested | one snapshot (packages/engine/src/snapshot.ts) for plans, checks, schedules, the 2D plan and Spaces |
| 6.2 | Differentiate: | Tested | as 6.3 |
| 6.3 | - Nominal container dimensions - Actual external dimensions - Published internal dimensions - Measured internal dimensions - Corrugated wall depth - Structural reinforcement - Insulation - Furring - Framing - Drywall - Finished flooring - Ceiling finishes - Service cavities - Ducts - Beams - Finished clear dimensions | Tested | Nominal, outside, inside, finished, insulation, furring, board, service cavity apart (snapshot.ts, insulation.ts); height left under ducts and beams from depths entered by hand (overhead.test.ts); measured sizes as a custom container |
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
| 7.1 | Implement accurate collision and clearance calculations. | Tested | Clashes, front and side clearances, room to stand, finished walls: packages/reports/test/findings.test.ts, every-rule.test.ts, closet.test.ts |
| 7.2 | Use oriented geometry and actual object footprints. | In progress | Every item is one box of its real size, turned by quarter turns (furnitureRect in packages/geometry/src/footprint.ts); tested in findings.test.ts. Missing: round or irregular outlines, turns in between |
| 7.3 | Support arbitrary rotations and mirrored objects. | In progress | Quarter turns and mirror images work (turned.test.ts, mirrored.test.ts). Missing: any other angle; Rotation is 0, 90, 180 or 270 only (packages/model/src/v4/types.ts) |
| 7.4 | Check: | Tested | as 7.5 |
| 7.5 | - Door swings - Sliding door operation - Pocket door cavities - Window access - Emergency escape access - Furniture approach zones - Cabinet doors - Refrigerator doors - Dishwasher doors - Oven doors - Washer and dryer access - Appliance maintenance space - Toilet clearances - Shower access - Bathtub access - Vanity access - Bed access - Closet operation - Hallway circulation - Exterior door approach - Mechanical equipment service access | Tested | Equipment service space, open appliances, room doors against them, cabinet doors and drawers (livability.test.ts), and what one steps onto outside a ground floor door once the elevations are entered (outside-doors.test.ts) |
| 7.6 | The reference design has a closet obstructing both a pocket door and a window in Bedroom 2. | Tested | fixture reference-pinwheel.json; packages/reports/test/findings.test.ts |
| 7.7 | Provide a correction that searches valid positions and orientations for the closet while preserving its purpose. | Tested | packages/reports/test/findings.test.ts |
| 7.8 | Try corrections in this order where appropriate: | Tested | as 7.9 |
| 7.9 | 1. Move the conflicting item. 2. Rotate it. 3. Reposition adjacent movable objects. 4. Offer an equivalent smaller product. 5. Offer an alternative door configuration. 6. Offer an interior wall adjustment. 7. Offer a larger layout revision. | Tested | move, rotate, move what is beside it, a smaller fixture, a bed one size smaller for as many people or a loveseat for a sofa, another kind of door, an interior wall moved (each-correction.test.ts, move-wall.test.ts, correct-whole.test.ts) |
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
| 8.6 | Verify applicable jurisdictional requirements before treating these thresholds as authoritative. | Blocked | Thresholds are shown as planning values, and the review of rules is in Build plans; a person has to compare the toilet rule with the adopted code text |
| 8.7 | Correct the geometry measurement engine to account for: | Tested | packages/reports/test/findings.test.ts |
| 8.8 | - Actual toilet centerline - Fixture orientation - Finished wall surfaces - Adjacent fixtures - Vanities - Door operation - Shower enclosures - Usable front space | Tested | packages/reports/test/findings.test.ts |
| 8.9 | Implement automatic correction through fixture repositioning, rotation and alternative layout generation. | Tested | packages/reports/test/findings.test.ts |
| 8.10 | If fixture movement alone cannot resolve the problem, propose changes to partitions or fixture selections. | Tested | packages/reports/test/move-wall.test.ts: other fixtures first, then the smallest move of an interior wall, for the owner to decide |
| 8.11 | Recheck every fixture after every proposed change. | Tested | packages/reports/test/findings.test.ts |
| 8.12 | Do not solve one toilet clearance by violating shower, vanity, doorway or hallway clearance. | Tested | packages/reports/test/findings.test.ts |
| 8.13 | Add optional recommended design margins above minimum requirements to accommodate construction tolerances. | Tested | packages/reports/test/extra-room.test.ts: the owner chooses the extra room; where only the minimum fits, that is offered and said |
| 8.14 | Separate recommended margins from mandatory requirements. | Tested | packages/reports/test/findings.test.ts |

## Phase 9: Electrical design completion

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 9.1 | The current reference PDF contains an empty electrical section. | Tested | electrical sheets, symbols, panel schedule: reports/test/buildplans.test.ts |
| 9.2 | Implement and integrate preliminary electrical generation for all residential wizard designs. | Tested | finishHome lays it out by default: generated-wizard.test.ts, generated-samples.test.ts |
| 9.3 | Include: | Tested | as 9.4 |
| 9.4 | - Main electrical panel - Receptacles - Switches - Lighting - Exterior lighting - Exterior receptacles - Kitchen receptacles - Bathroom receptacles - Laundry connections - Dedicated appliance circuits - HVAC electrical connections - Water heater connection - Smoke alarms - Conditional carbon monoxide alarms - Exhaust fan connections - Range hood connection - Preliminary circuit assignments - Preliminary panel schedule - Preliminary load inventory - Estimated wiring routes - Material quantities - Estimated cost | Tested | All listed are there: devices, circuits, schedule, loads, materials, and wiring runs over the ceiling with cable lengths, round corner posts and indoors where there is a way (engine/src/wiring.ts, wiring.test.ts), drawn on the electrical sheet (buildplans.test.ts), in plan and 3D from the Checks tab (design-check.spec.ts). The cost goes by floor area, because the published prices do |
| 9.5 | Use verified jurisdiction-specific requirements and adopted electrical code editions. | Blocked | no electrical code edition is held, and a person has to compare rules with their source |
| 9.6 | Account for appropriate GFCI, AFCI and wet-location requirements where applicable. | Blocked | Wet places and rooms per circuit are named (circuitProtection, device-places.test.ts). Whether protection is required needs the adopted electrical code, which is not held, and a person to compare it |
| 9.7 | Avoid placing devices: | Tested | see the next row |
| 9.8 | - Inside door openings - Inside pocket door cavities - Behind permanently obstructing objects - Inside windows - In inaccessible locations - Outside their supporting surfaces | Tested | doors, windows, pockets, fixed items, supporting surface; all samples clean: device-places.test.ts |
| 9.9 | Preserve existing user-placed electrical equipment. | Tested | electrical.test.ts, electrical-layout.test.ts, electrical-corrections.test.ts |
| 9.10 | Use stable identifiers to prevent duplicate devices. | Tested | ids from what a device serves or its place: device-places.test.ts |
| 9.11 | Provide individual automatic corrections for missing devices and incomplete electrical coverage. | Tested | adds only what is missing, moves only the misplaced device: electrical-corrections.test.ts |
| 9.12 | Distinguish preliminary electrical planning from engineered circuit sizing, service sizing and installation approval. | Tested | Preliminary in the text and on every electrical sheet; the load inventory says it is not a load calculation (packages/reports/test/plan-wording.test.ts) |

## Phase 10: Hvac and ventilation completion

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 10.1 | The current design contains no heating or cooling equipment. | Tested | Wizard homes get heating and cooling by default: generated-wizard.test.ts, hvac.test.ts; a home without is finding hvac.none |
| 10.2 | The generated HVAC documentation describes ductless equipment despite the only scheduled item being a dryer vent. | Tested | hvacSummary describes only units that are drawn: packages/engine/test/hvac.test.ts "says only what is there" |
| 10.3 | Correct the generation and documentation systems. | Tested | Layout and text come from one hvacPlan: packages/engine/test/hvac.test.ts, generated-samples.test.ts |
| 10.4 | Support preliminary layouts for: | Tested | as 10.5 |
| 10.5 | - Single-zone mini-splits - Multi-zone mini-splits - Ducted heat pumps - Central HVAC - Dedicated ventilation systems - Bathroom exhaust - Kitchen exhaust - Dryer exhaust - Condensate drainage | Tested | Ductless single and multi, air handler with ducts, bath, kitchen, dryer exhaust, condensate: hvac.test.ts; fresh air unit with heat recovery, its two ducts and the distance of its intake from exhausts: fresh-air.test.ts. Placed by the owner, not by the automatic layout |
| 10.6 | Include: | Tested | as 10.7 |
| 10.7 | - Indoor units - Outdoor units - Zone assignments - Refrigerant line routes - Drainage routes - Ventilation equipment - Exterior termination points - Electrical dependencies - Maintenance clearances - Equipment schedule - Preliminary material quantities - Estimated cost | Tested | Units, zones, line sets, drains, ends, circuits, service room, schedule, lengths, cost; a central system is named as not in the total, for no published rate is on record. Checked on every sample (complete-lists.test.ts) |
| 10.8 | Consider room connectivity, exterior exposure, windows, orientation, climate, insulation, ceiling heights and closed bedroom doors. | Tested | Outside walls, windows, room size, closed doors; in a hot climate the outdoor unit keeps out of the afternoon sun once the direction of the plan is entered (hvac-sun.test.ts); insulation, ceiling heights and openings by side are listed for the load calculation, which decides sizes |
| 10.9 | Do not assume that one indoor unit conditions every enclosed room through closed doors. | Tested | Rooms without a unit are named as not served behind a closed door: zones and indirect in hvac.test.ts; hvac.unserved in hvac-corrections.test.ts |
| 10.10 | Provide preliminary load estimates only where sufficient data is available. | Tested | With insulation, windows, leaks and design temperatures entered, heat needed at the coldest hour and gained through surfaces at the hottest (Quantities → Heating and cooling in a year; engine/src/energy-use.ts, energy-use.test.ts); nothing without them. Sun, people and damp air are named as missing |
| 10.11 | Clearly distinguish preliminary estimates from completed Manual J, Manual S and applicable duct design calculations. | Tested | The plans say no load is worked out and no unit sized, and that Manual J, S and D are the contractor's work (packages/reports/test/plan-wording.test.ts) |
| 10.12 | Add individual correction actions: | Tested | as 10.13 |
| 10.13 | [Add Heating and Cooling] [Add Bathroom Exhaust] [Add Range Hood] [Connect Outdoor Unit] [Route Condensate] [Complete Ventilation] | Tested | One correction each for unit, fan, hood, outdoor unit (hvac-corrections.test.ts), whole layout (courtyard-faults.test.ts); condensate is always routed. The buttons read Auto-Correct, not these names |
| 10.14 | Verify that exhaust routes terminate outdoors and do not terminate inside walls, ceilings or concealed cavities. | Tested | Every fan, hood and dryer run ends on an outside wall, in all samples: packages/engine/test/hvac.test.ts |
| 10.15 | Do not count dryer exhaust as bathroom ventilation or whole-house ventilation. | Tested | packages/engine/test/hvac.test.ts "a dryer vent is no heating, cooling or ventilation"; bathrooms count only an exhaust fan |
| 10.16 | Do not describe equipment in the PDF unless it exists in the project model. | Tested | packages/engine/test/hvac.test.ts "says only what is there" |

## Phase 11: Plumbing and water systems

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 11.1 | Improve preliminary plumbing layout generation and validation. | Tested | as 11.3 and 11.5 |
| 11.2 | Include: | Tested | as 11.3 |
| 11.3 | - Cold water - Hot water - Sanitary drainage - Vent planning - Water heater - Shutoff valves - Fixture connections - Cleanout planning - Exterior connections - Sewer or septic connection assumptions - Pipe routing - Fittings - Pipe lengths - Insulation - Material quantities - Estimated costs | Tested | Pipes with lengths and the insulation of hot pipe (buildplans.test.ts), heater, valves, cleanouts, entries, fittings, where vents have no way up (trades.test.ts). Pipe is priced in the published average of a bathroom or kitchen, not by the foot: no rate by the foot is on record, and the estimate says what long runs are left out. Vents are laid out by the plumber. Every fixture of every sample is joined to its drain (complete-lists.test.ts) |
| 11.4 | Detect: | Tested | as 11.5 |
| 11.5 | - Disconnected fixtures - Missing water supplies - Missing drains - Impossible pipe routes - Routing through prohibited structural locations - Missing vent information - Conflicting elevations - Insufficient available routing depth | Tested | Open ground, supports, rails, beams, ducts, stair hole and no heater are found; drains lower than the space under the home (plumbing.room) and vents not drawn (plumbing.vents) have findings of their own (every-rule.test.ts). A drain from the floor above that hangs too low in a room is said, from its length and fall (trades.drain-and-ceiling-height, overhead.test.ts); water pipes are not compared with the depth of a floor. Water and drains are routed to every fixture that needs them, checked on every sample (complete-lists.test.ts) |
| 11.6 | Provide correction proposals for missing connections, fixture grouping and conflicting routes. | Tested | Heater, pocket door at pipes, and pipes through the opening of a stair have a correction (trades.test.ts); routes go round supports by themselves; wet rooms not over others are named and their room can be planned again as a whole. Beams and ducts are notes for the trades: their depth decides, and it is theirs |
| 11.7 | Reconcile the plumbing fitting schedule with the material takeoff. | Tested | Stop valves are the same in the plumbing plan and the bill of materials for every sample, washer and water heater included (packages/engine/test/plumbing-lists.test.ts). The main valve where water comes in and the valve of a wall-hung tankless heater are only in the plumbing plan; traps, elbows and tees are not compared |
| 11.8 | The existing PDF contains a fitting schedule and later claims fittings are not counted. | Tested | packages/reports/test/buildplans.test.ts: the materials part lists the same counted fittings as the plumbing part |
| 11.9 | Clearly distinguish counted fittings, uncounted fittings, estimated fittings and unknown quantities. | Tested | Every line of the fittings table is marked counted (turns and branches of the runs), estimated (usual set of a fixture), not counted or unknown, with the reason (buildplans.test.ts) |
| 11.10 | Do not invent verified drain slopes, vent sizing or pipe sizing when required data is unavailable. | Tested | Sizes and slope are called usual, not calculated; vents are "not designed", fall "not known": packages/reports/test/readiness.test.ts |

## Phase 12: Structural design screening and assisted redesign

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 12.1 | The reference project removes approximately 99 percent of six long container walls and approximately 96 percent of four end walls. | Tested | Context for 12.4: shares are measured and compared, and keeping steel can be asked for in the wizard. In L, U, T and E layouts the steel stays behind the partitions of the wings: with three bedrooms the share cut falls from about 52 % to 26 % (steel.test.ts); short end walls between wings stay open |
| 12.2 | All seven containers have structural modifications. | Tested | as 12.1 |
| 12.3 | The application reports 24 openings without reinforcement. | Tested | as 12.1; openings without reinforcement are counted (checks/structure.ts) |
| 12.4 | Implement structural modification minimization in the wizard. | Tested | Side by side by itself; in every layout with Walls between containers → Keep more of the steel in the wizard (packages/reports/test/wizard-steel.test.ts: 6 to 12 points less wall cut, same rooms, no new problem) |
| 12.5 | Provide structural layout preferences: | Tested | In the wizard (as laid out, or keep more of the steel; tests/e2e/wizard-steel.spec.ts), in Auto-Correct and as goals of Optimize Design |
| 12.6 | - Preserve maximum original steel - Minimize full-length wall removals - Minimize reinforcement cost - Preserve open floor plan - Balanced | Tested | Wizard: keep more steel (wizard-steel.test.ts). Least steel cut, fewest whole walls, lowest cost, open floor plan and balanced are goals of Optimize Design (optimize.test.ts) |
| 12.7 | Analyze: | Tested | as 12.8 |
| 12.8 | - Individual opening dimensions - Combined opening intervals - Overlapping openings - Remaining uninterrupted wall segments - Corner posts - Top and bottom rails - Corner castings - Adjacent structural modifications - Stacked container support - Unsupported offsets - Load path continuity indicators - Opening proximity to structural members | Tested | Openings, overlaps, whole stretches, castings, rails, stacking, offsets, the wall left to the nearest corner post and up to the top rail, and all containers that come down through one (structure.ts, steel.ts, checks.test.ts). Geometry only: no loads |
| 12.9 | Offer assisted design alternatives: | Tested | See 12.10 |
| 12.10 | - Smaller connecting openings - Retained wall sections - Multiple shorter openings - Repositioned openings - Alternative room arrangements - Alternative container arrangements - Reduced structural modification layouts | Tested | Two shorter openings or one narrower one for each removed wall, a door or window slid along its wall so that a longer stretch stays whole (cut-walls.test.ts), narrower windows (budget.test.ts), other room and container plans (optimize.ts) |
| 12.11 | Display before and after steel removal percentages. | Tested | Steel area and percent of this design beside each alternative: apps/web/src/ui/Alternatives.tsx; tests/e2e/health.spec.ts, packages/reports/test/steel.test.ts |
| 12.12 | Show the estimated cost implications of each alternative. | Tested | Estimate and difference of each alternative: Alternatives.tsx, optimize.ts; tests/e2e/cost-dashboard.spec.ts, optimize.test.ts. Coarse: removed walls are priced each, only told apart at 8 ft |
| 12.13 | Parse and distinguish: | Tested | See 12.14: packages/engine/test/snapshot.test.ts, cutting.test.ts, structure.test.ts |
| 12.14 | - Individual openings - Paired openings between adjacent containers - Physical steel cuts - Shared structural assemblies - Reinforcement requirements | Tested | 23 openings are 31 cuts, a removal is one element through both walls, reinforcement per element: snapshot.test.ts, buildplans.test.ts, cutting.test.ts, structure.test.ts (packages/engine/test, packages/reports/test) |
| 12.15 | Prevent double-counting reinforcement and shared assemblies. | Tested | Overlapping cuts are charged once, members counted once per steel wall: packages/engine/test/wall-removals.test.ts, cutting.test.ts, structure.test.ts, packages/geometry/test/steel-cuts.test.ts |
| 12.16 | Do not automatically size structural beams, columns, welds, anchors or reinforcement without a validated engineering method and required project inputs. | Tested | Sizes only as entered, a member without a section is missing: packages/engine/test/structure.test.ts; no solver for what an engineer decides: packages/reports/test/findings.test.ts |
| 12.17 | Do not present conceptual reinforcement as approved. | Tested | Reinforcement stays preliminary until a document is approved, and a change ends it: packages/engine/test/structure.test.ts; steel table says UNRESOLVED: packages/reports/test/buildplans.test.ts |
| 12.18 | Do not remove or suppress structural review requirements. | Tested | Every cut stays a professional point and nothing says approved: packages/reports/test/checks.test.ts (structural check), health.test.ts, readiness.test.ts |
| 12.19 | Separate the IBC simplified container comparison from actual jurisdiction-specific adopted building code requirements. | Tested | Own rule pack data/rules/us/ibc/2024-containers.json, own section, marked not adopted in Florida: checks/sections.ts, packages/reports/test/checks.test.ts |
| 12.20 | Determine applicability before evaluating individual rules. | Tested | Edition by date, homes above three stories outside the residential code, limits for one container only for one, “not applicable” when nothing alike is drawn (rule-method.test.ts, checks.test.ts) |
| 12.21 | A multi-container structure outside a simplified method's scope must be identified as requiring the appropriate structural analysis. | Tested | packages/reports/test/checks.test.ts: the check says that several containers are outside the simplified method and need a full analysis |

## Phase 13: Foundation, envelope and roofing

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 13.1 | Add a foundation selection assistant supporting applicable preliminary options such as: | Tested | Compare foundations sets the kinds side by side by the drawing and the site entries, names what is not entered, and chooses in one step (packages/reports/test/foundation-options.test.ts, tests/e2e/foundations.spec.ts) |
| 13.2 | - Slab on grade - Engineered piers - Continuous footing systems - Crawlspace - Other supported systems | Tested | Slab, piers, continuous footings with or without a closed crawlspace, grade beams, piles: packages/model/src/v4/foundation.ts, packages/engine/test/crawlspace.test.ts, roofing.test.ts, tests/e2e/build-plans.spec.ts |
| 13.3 | Collect: | Tested | See 13.4: packages/editor-core/test/conditions.test.ts, tests/e2e/health.spec.ts |
| 13.4 | - Site location - Soil information - Flood information - Grade - Wind exposure - Container configuration - Available engineering information | Tested | Location, soil, report, flood, grade, wind, exposure with source: model/src/v4/conditions.ts; editor-core/test/conditions.test.ts, reports/test/readiness.test.ts, e2e/health.spec.ts. Containers are in the drawing |
| 13.5 | Allow users to select planning assumptions. | Tested | Own entry marked "not verified", wizard starting points for foundation and roof: packages/reports/test/readiness.test.ts, tests/e2e/build-plans.spec.ts |
| 13.6 | Do not convert assumptions into verified engineering results. | Tested | Own entries count as assumptions, foundation is not complete without an engineer's document, no size given: packages/reports/test/readiness.test.ts |
| 13.7 | Complete preliminary envelope and roofing information: | Tested | See 13.8: packages/engine/test/roofing.test.ts, weatherproofing.test.ts, insulation.test.ts, downspouts.test.ts |
| 13.8 | - Roof area - Roof assembly - Roof coating - Roof slope assumptions - Drainage direction - Gutters - Downspouts - Flashing - Container joints - Waterproofing - Exterior sealants - Corrosion protection - Thermal bridging - Insulation - Air sealing - Vapor and moisture management | Tested | All 16 subjects have entries, quantities or warnings (thermal bridging as a warning, never a value): packages/engine/test/roofing.test.ts, weatherproofing.test.ts, insulation.test.ts, downspouts.test.ts |
| 13.9 | The reference PDF reports missing roof coating and drainage information for all seven containers. | Tested | Context for 13.8. With a roofing design the coating and drainage gaps go (packages/engine/test/roofing.test.ts); without one it is said to be missing (packages/reports/test/surroundings.test.ts) |
| 13.10 | Calculate measurable quantities automatically. | Tested | Roof area, eaves, gutters, seams, coatings, supports from the drawing: packages/engine/test/roofing.test.ts, weatherproofing.test.ts, packages/geometry/test/roofs.test.ts |
| 13.11 | Request missing assembly information when required. | Tested | Missing data are gaps that say where to enter them: packages/engine/test/roofing.test.ts; findings with a button to the panel: checks/findings.ts, packages/reports/test/surroundings.test.ts |
| 13.12 | Do not fabricate roof slopes or drainage designs. | Tested | No slope or drain is given that was not entered: packages/reports/test/readiness.test.ts, packages/engine/test/roofing.test.ts |

## Phase 14: Building code validation overhaul

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 14.1 | The current application reports that all 27 Florida code rules and all four model structural comparison rules are unverified. | In progress | Context for 14.3. Still true: 27 Florida rules in each of 2 editions and 4 container rules are drafts (data/rules, verifiedBy null) |
| 14.2 | This substantially reduces the usefulness of the checker. | Tested | Every rule is screened as provisional while nobody has compared it (checks/code.ts, checks.test.ts): what looks short is listed with its source in Checks, in the export dialog and in the plans |
| 14.3 | Build a maintainable versioned rules registry. | Tested | Rule packs by jurisdiction and edition, editionFor, review stamps: data/rules, checks/code.ts, checks.test.ts; every field of every pack checked by rule-method.test.ts |
| 14.4 | Every rule must include: | Tested | See 14.5 |
| 14.5 | - Jurisdiction - Code family - Edition - Effective date - Applicable permit date range - Section - Authoritative source URL - Source provenance - Applicability conditions - Measurement method - Units - Thresholds - Exceptions - Required model inputs - Verification status - Last review date - Regression tests | Tested | Jurisdiction, code, edition, dates, section, URL, how read, limits, exceptions and status in data/rules; applicability, measuring method, inputs and units in checks/rule-method.ts, shown beside each rule; review date per rule once a person compares it (rule-method.test.ts: every rule has them, and every measured rule tells short from enough) |
| 14.6 | Inspect the actual adopted authoritative sources. | In progress | 8th Edition: 19 of 27 rules read on up.codes, not the official site; 8 from excerpts. 9th: 6 from the state supplement, 21 carried over. Missing: the official texts, opened and compared |
| 14.7 | Verify edition selection against the permit application date. | Tested | editionFor(date) switches on 2026-12-31: packages/reports/test/checks.test.ts, tests/e2e/checks.spec.ts |
| 14.8 | Account for local amendments where supported. | Tested | Local changes are entered with their source as a site condition and printed with the code check, never applied by themselves (rule-method.test.ts). The program holds no local amendment itself |
| 14.9 | Do not rely on search engine excerpts as authoritative verification. | Tested | Rules read in excerpts are labelled so and are never verified without a person: checks/code.ts READ_LABELS, packages/reports/test/checks.test.ts |
| 14.10 | Do not automatically mark computer-extracted rules as human-reviewed. | Tested | Every pack is a draft with verifiedBy null; a review needs a name and the same text: packages/reports/test/checks.test.ts, tests/e2e/checks.spec.ts |
| 14.11 | Do not require every ordinary homeowner to independently verify every code rule before the application can provide useful preliminary screening. | Tested | Provisional screening for all 27 rules without anyone ticking them; a result still needs a person (code.ts screening, checks.test.ts, design-check.spec.ts) |
| 14.12 | Separate: | Tested | See 14.13 |
| 14.13 | - Verified deterministic checks - Provisional design screening - Unverified source transcriptions - Missing product information - Unknown applicability - Not applicable - Professional review required | Tested | Results: pass or fail, not verified, missing information, missing product data, not applicable, outside the method, professional; and apart from them the provisional screening (code.ts CODE_RESULTS, SCREENING, checks.test.ts) |
| 14.14 | Allow provisional measurements and improvement suggestions without representing them as definitive code compliance. | Tested | Screening names each room, stair, opening or alarm that looks short, never as compliance; corrections come from the design findings (checks.test.ts, design-check.spec.ts) |
| 14.15 | Improve screening for: | In progress | See 14.16 |
| 14.16 | - Habitable room area - Finished minimum widths - Ceiling height - Emergency escape openings - Exit doors - Hallway widths - Stairways - Guards - Handrails - Smoke alarms - Carbon monoxide alarms - Plumbing fixture clearances - Shower dimensions - Natural light - Ventilation - Bathroom exhaust - Heating - Applicable energy requirements - Other supported residential requirements | In progress | Measured in code.ts, checks.test.ts, stair-space.test.ts (also headroom, landings, carbon monoxide alarms by what burns fuel); guard height and the presence of a handrail once entered. Missing: energy rules; fan and heating ratings; gaps in guards |
| 14.17 | Never use nominal window dimensions as verified net clear egress dimensions. | Tested | A unit's size can fail, never prove, an escape opening: checks/code.ts unitAtLeast, packages/reports/test/checks.test.ts |
| 14.18 | Never use nominal door dimensions as verified clear opening dimensions. | Tested | An exit door large enough by its unit size stays "missing information": checks/code.ts, packages/reports/test/checks.test.ts |
| 14.19 | Never use total window area as verified glazing or openable area. | Tested | Window share can fail, never pass, for light and air; picture windows never open: checks/code.ts, packages/reports/test/checks.test.ts |
| 14.20 | Add product specification fields for actual clear dimensions, glazing area, operable area and relevant product ratings. | Tested | Clear width and height, where the opening part starts and glass are entered per opening from its data sheet (model opening-clear.ts, ClearSizes.tsx), used by the code check, door widths and light (opening-clear.test.ts, products.spec.ts); lost when the unit changes |
| 14.21 | Provide correction actions for missing product data. | Tested | Select product and Remove the product on findings about products (next-steps.test.ts, design-check.spec.ts); readiness names each opening without one (checks/readiness.ts) |
| 14.22 | Preserve all professional-review and permitting disclaimers. | Tested | Notices in the app, on the cover and in each check, never "approved": packages/reports/test/checks.test.ts, export-state.test.ts, buildplans.test.ts, tests/e2e/checks.spec.ts |

## Phase 15: Blueprint and pdf quality overhaul

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 15.1 | Improve all generated blueprint sheets. | Tested | Context for 15.4 to 15.12, each with its tests |
| 15.2 | The current floor plan has overlapping annotations, generic room names and insufficient interior dimensions. | Tested | Overlaps and generic names are solved (lettering.test.ts, buildplans.test.ts). Clear widths and depths of every room as dimension lines on dimensioned plans, made when ticked (roomspans.ts, roomspans.test.ts); the floor plan of the full package gives them as text |
| 15.3 | Implement: | Tested | See 15.4 |
| 15.4 | - Vector-based architectural linework - Consistent line weights - Professional dimension strings - Finished interior dimensions - Exterior dimensions - Opening locations - Wall offsets - Room names - Room areas - Room identifiers - Container identifiers - Door and window identifiers - Fixture identifiers - Section references - Elevation references - Drawing legends - Scale bars - North arrows - Consistent title blocks - Revision information - Project information | Tested | drawing.test.ts, buildplans.test.ts, enlarged.test.ts; finished interior dimensions on the dimensioned plans (roomspans.test.ts); places of inside walls in the table of wall framing; a key to lines and marks on the floor plan, with how elevations are named; fixtures with their marks of the plumbing plan (buildplans.test.ts) |
| 15.5 | Implement annotation collision detection. | Tested | placeLabel, dimension strings, markedDevices and drawingFaults in packages/render2d/src/drawing.ts; packages/reports/test/lettering.test.ts, packages/render2d/test/drawing.test.ts |
| 15.6 | Prevent text from overlapping: | Tested | See 15.7 |
| 15.7 | - Furniture - Wall lines - Fixtures - Dimension strings - Other labels - Drawing borders - Title blocks | Tested | Labels, dimensions, borders and title block; cables, pipes, treads, swings and outlines of furniture are broken where lettering stands, and drawingFaults reports a line through a word (lettering.test.ts, every sample in feet and metres). Walls and the building outline stay whole: a room label looks for a place clear of them and of furniture first |
| 15.8 | Use leader lines and external callouts where needed. | Tested | Leader lines for valves and cleanouts, and for a piece of furniture too small for its name: the name stands beside it on free floor (nameBeside, lettering.test.ts) |
| 15.9 | Create enlarged bathroom and kitchen plans when required for readability. | Tested | Where a plan is smaller than 1/4 in = 1 ft it is drawn again in enlarged parts, bathrooms and kitchens with it (planParts, enlarged.test.ts); no plan is smaller without them (sheet-layout.test.ts). A sheet for one bathroom alone is not made, because the plans show it as large |
| 15.10 | Automatically create additional sheets when drawing density exceeds a readable threshold. | Tested | More sheets come from scale (below 1/4 in = 1 ft the floor is split, planParts) and from what is on the drawing: where words cannot be kept apart the floor is drawn again in larger parts (tooFull in buildplans.ts, enlarged.test.ts). A drawing that can be read gets no extra sheet |
| 15.11 | Include separate sheets where appropriate for: | Tested | as 15.12 |
| 15.12 | - Architectural floor plans - Dimensioned floor plans - Furniture plans - Container placement - Container modifications - Interior partitions - Foundation planning - Roof planning - Electrical layouts - Lighting layouts - Plumbing supplies - Drainage - HVAC - Ventilation - Reflected ceiling plans - Door schedules - Window schedules - Room schedules - Material schedules | Tested | Dimensioned plans and ceiling plans with lights are made when ticked (roomspans.test.ts, ceilings.test.ts, in the browser with the look at the PDF: extra-plans.spec.ts): they would take the full package of the ten-container home over its 18 sheets. No sheet of its own, on purpose, because another one has it: furniture (floor plan), ventilation (heating and cooling plan), water and drains (plumbing plan by colour, risers) |
| 15.13 | Ensure printed drawing geometry matches the stated scale. | Tested | Plan mm map exactly to paper mm (40 ft is 254 mm at 1:48): packages/render2d/test/drawing.test.ts; PDF pages keep the sheet size: tests/e2e/build-plans.spec.ts |
| 15.14 | Verify physical PDF page size and scale mathematically. | Tested | Dimension lines in the finished PDF are measured against the scale of their sheet, in feet and metric (pdf-look.spec.ts) |
| 15.15 | Remove empty or misleading system sheets. | Tested | A system not laid out gives a notice with the way to add it and no sheet; supports nobody chose are titled as assumed (packages/reports/test/plan-wording.test.ts) |
| 15.16 | If a requested system is missing, present a clear incomplete system notice and provide the correction action before export. | Tested | Missing systems listed before export, with correct and review buttons: checks/export-state.ts, BuildPlansContent.tsx; export-state.test.ts, tests/e2e/design-check.spec.ts |
| 15.17 | Improve the 3D export views: | Tested | as 15.18 |
| 15.18 | - Accurate geometry - Consistent materials - Appropriate lighting - Correct roof visibility - Correct ceiling visibility - No clipping - No floating furniture - No missing walls - No z-fighting - Suitable resolution for printing | Tested | Roof, ceiling and floor views, light and geometry (buildplans.test.ts, shell.test.ts, through-steel.test.ts, pictures-3d.spec.ts); no two visible faces of different colours in one plane and every item on its finished floor, in every sample (same-plane.test.ts) |
| 15.19 | All exported views must come from the actual saved design. | Tested | Sheets, lists and 3D views are made from the one open design: packages/reports/test/same-revision.test.ts, buildplans.test.ts; apps/web/src/view3d/pictures.ts |

## Phase 16: Cost estimator and material takeoff

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 16.1 | The current reference estimate is $322,950 but excludes several major construction systems. | In progress | separate sums for each kind of work, the chosen roof covering and gutters with them (roof-costs.test.ts). Without a rate on record: outside paint and cladding, sealing, corrosion protection, extra steel, site work, rain drainage; the owner enters a sum for them |
| 16.2 | Create a clearer estimate with separate categories for: | Tested | costs.ts costByWork: table “Each kind of work” in the plans; costs.test.ts: same total on every sample, nothing twice |
| 16.3 | - Containers - Delivery - Crane and placement - Site preparation - Foundation - Structural modifications - Reinforcement allowances - Welding - Corrosion protection - Roofing - Waterproofing - Insulation - Interior framing - Drywall - Flooring - Painting - Doors - Windows - Electrical - Plumbing - HVAC - Ventilation - Appliances - Cabinetry - Countertops - Bathroom fixtures - Utility connections - Engineering - Permits - Labor - Equipment - Contractor overhead - Contractor profit - Taxes - Contingency - Other project-specific costs | Tested | Every kind listed has a line with its sum, the sum it is part of, or that it is missing. No separate price for insulation, drywall, flooring, paint (one published sum), welding, corrosion protection, labor: the sources do not part them. Each kind is looked for in the estimate of every sample (complete-lists.test.ts, costs.test.ts) |
| 16.4 | Distinguish: | Tested | Each line says counted, measured, worked out, assumed or entered; provisional, own rates, added and excluded are apart (packages/reports/test/costs.test.ts) |
| 16.5 | - Measured quantities - Calculated quantities - Estimated quantities - Allowances - User-entered quotes - Unknown costs - Excluded costs | Tested | Each line says counted, measured, worked out, assumed or entered; provisional, own rates, added and excluded are apart (packages/reports/test/costs.test.ts) |
| 16.6 | Provide: | Tested | packages/reports/src/costs.ts: all eight figures; costs.test.ts covers the totals, ranges and missing list, buildplans.test.ts the finished sq ft, plan-wording.test.ts the gross and finished price for each sq ft as printed |
| 16.7 | - Known subtotal - Preliminary construction estimate - Estimated all-in project cost where supportable - Low, expected and high ranges - Cost per gross square foot - Cost per finished usable square foot - Missing cost categories - Estimate completeness | Tested | packages/reports/src/costs.ts: all eight figures; costs.test.ts covers the totals, ranges and missing list, buildplans.test.ts the finished sq ft, plan-wording.test.ts the gross and finished price for each sq ft as printed |
| 16.8 | Never represent an unknown cost as zero. | Tested | packages/reports/test/costs.test.ts, packages/engine/test/estimate.test.ts: an unknown cost is listed, never $0 |
| 16.9 | Do not present unsupported regional pricing as current verified supplier pricing. | Tested | packages/reports/test/costs.test.ts: averages are named as not quotes, with dated sources |
| 16.10 | Add regional pricing configuration with source dates. | Tested | Own rates have date and location (rates.ts); averages have dated sources; a local cost index with its source, entered with the site conditions, is applied to the averages only and printed with the estimate (costs.test.ts). The program holds no index of its own |
| 16.11 | Correct duplicate quantities and inconsistent waste factors. | Tested | packages/reports/test/costs.test.ts (each thing once), packages/engine/test/takeoff-v2.settings.test.ts and takeoff-v2.golden.test.ts (waste) |
| 16.12 | When a correction is proposed, calculate the incremental material and cost difference. | Tested | Cost and each quantity that differs, before and after; packages/reports/test/findings.test.ts |
| 16.13 | When a correction is accepted, update every affected estimate and material schedule. | Tested | packages/reports/test/same-revision.test.ts, packages/engine/test/takeoff-v2.incremental.test.ts |

## Phase 17: Validation user interface

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 17.1 | Replace excessively long repetitive validation output with a professional grouped interface. | Verified | tests/e2e/design-check.spec.ts |
| 17.2 | Provide a summary containing: | Tested | Counts on the filters, passed count, unverified and not applicable rules (DesignCheckContent.tsx); the browser test compares each number with what is listed (design-check.spec.ts) |
| 17.3 | - Critical design issues - Correctable issues - Missing information - Engineering review - Recommendations - Unverified rules - Passed checks - Not applicable | Tested | Counts on the filters, passed count, unverified and not applicable rules (DesignCheckContent.tsx); the browser test compares each number with what is listed (design-check.spec.ts) |
| 17.4 | Add filters: | Verified | tests/e2e/design-check.spec.ts |
| 17.5 | - All - Auto-correctable - Critical - By room - By container - By level - By system - Engineering - Missing information - Resolved | Tested | Filters with counts, by room, container and floor (Only in …), by system as grouping, and Resolved: what an earlier check since opening the page found and is gone (tests/e2e/design-check.spec.ts) |
| 17.6 | Group repeated findings while retaining access to each individual affected object. | Tested | More than 3 of one rule fold into one line that says how many; opened, each has its own buttons (DesignCheckContent.tsx, design-check.spec.ts) |
| 17.7 | For example: | Tested | See 17.9 |
| 17.8 | Structural wall modifications — 22 affected walls | Tested | See 17.9 |
| 17.9 | Expand to show every wall, its measurements, its location and available correction options. | Tested | Each cut wall is listed with its container number, measurements and place, and Options to keep more steel tries shorter openings with their cost (packages/reports/test/cut-walls.test.ts, tests/e2e/design-check.spec.ts). Walls with only doors or windows name what to do instead |
| 17.10 | Avoid ambiguous duplicate labels such as "Hall, east wall". | Tested | Places, groups and filters (design-check.spec.ts) and the sentences about cut walls (cut-walls.test.ts, every sample: no two alike) carry room and container numbers |
| 17.11 | Always include container IDs and unique room identifiers. | Tested | As 17.10 |
| 17.12 | Add a persistent correction history showing: | Tested | tests/e2e/design-check.spec.ts |
| 17.13 | - Original finding - Original measurement - Applied correction - Updated measurement - Cost difference - Date - Result - Undo capability | Tested | packages/reports/test/take-back.test.ts, export-state.test.ts, tests/e2e/health.spec.ts |
| 17.14 | Add a design readiness dashboard showing: | Tested | packages/reports/test/readiness.test.ts, tests/e2e/checks.spec.ts (16 areas; space planning is under Architecture, documentation under Drawings) |
| 17.15 | - Geometry completeness - Space planning completeness - Electrical completeness - Plumbing completeness - HVAC completeness - Construction information completeness - Cost estimate completeness - Documentation completeness - Outstanding professional review | Tested | packages/reports/test/readiness.test.ts, tests/e2e/checks.spec.ts (16 areas; space planning is under Architecture, documentation under Drawings) |
| 17.16 | Use transparent scoring calculations. | Tested | packages/reports/test/readiness.test.ts: percent is met of total, both shown |
| 17.17 | Do not label a project 100 percent code compliant, structurally approved, permit ready or construction ready based solely on automated screening. | Tested | packages/reports/test/readiness.test.ts, health.test.ts, export-state.test.ts |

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
| 18.10 | Every sheet, schedule, material quantity and estimate must reference the same immutable export snapshot. | Tested | packages/reports/test/same-revision.test.ts |

## Phase 19: Testing and regression requirements

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 19.1 | Create comprehensive automated tests. | In progress | broad tests exist; missing parts are in 19.6, 19.7, 19.17 and 19.18 |
| 19.2 | Use the seven-container three-bedroom pinwheel design as a regression fixture. | Tested | packages/reports/test/findings.test.ts |
| 19.3 | Reproduce the original findings before correcting them. | Tested | packages/reports/test/findings.test.ts |
| 19.4 | Test: | Tested | packages/reports/test: electrical-corrections, hvac-corrections, findings, every-rule, open-rooms, costs, same-revision; packages/engine/test: structure, roofing, pipe-route (.test.ts) |
| 19.5 | - Missing electrical devices - Missing HVAC equipment - Missing exhaust fans - Missing kitchen exhaust - Missing alarms - Both toilet side clearance failures - Bathroom 2 front clearance failure - Bedroom 2 closet and door conflict - Bedroom 2 closet and window conflict - Hallway detection - Finished room dimensions - Generic room name failures - Structural opening calculations - Paired container openings - Missing reinforcement information - Foundation selection - Roofing quantities - Plumbing quantities - Cost exclusions - PDF consistency | Tested | packages/reports/test: electrical-corrections, hvac-corrections, findings, every-rule, open-rooms, costs, same-revision; packages/engine/test: structure, roofing, pipe-route (.test.ts) |
| 19.6 | Add boundary tests immediately below, equal to and above each supported numeric threshold. | Tested | Just under, at and just over for doors, halls, turning circle, kitchen aisle, beside the bed, toilet side and panel space (packages/reports/test/limits.test.ts), toilet front (findings.test.ts), door width (accessible.test.ts) |
| 19.7 | Test metric and imperial units. | Tested | Findings the same in metric and imperial, with metric words, for three homes (packages/reports/test/limits.test.ts); formats, sheets and scales (v4.test.ts, drawing.test.ts, takeoff.spec.ts) |
| 19.8 | Test rotated containers, mirrored designs, stacked designs, concave spaces, courtyards and irregular layouts. | Tested | packages/reports/test: turned, mirrored, open-rooms, random-designs (.test.ts); packages/geometry/test/rooms.test.ts |
| 19.9 | Test every available wizard template. | Tested | packages/reports/test/generated-samples.test.ts, generated-wizard.test.ts |
| 19.10 | Generate randomized valid and deliberately invalid layouts with reproducible seeds. | Tested | packages/reports/test/random-designs.test.ts with random-designs.ts: fixed seeds, also designs damaged on purpose |
| 19.11 | Verify: | Tested | introduces row 19.12: packages/reports/test/findings.test.ts, take-back.test.ts, random-designs.test.ts |
| 19.12 | - Corrections genuinely remove the targeted finding. - Corrections do not introduce new critical violations. - Locked objects remain unchanged. - User-created equipment is preserved. - Repeated corrections do not duplicate objects. - Undo restores the original model. - Redo restores the corrected model. - Save and reload preserve corrections. - PDF exports match the corrected design. - Cost and quantities match the corrected design. - 2D and 3D geometry remain synchronized. - No stale references remain after object replacement. - Cancellation leaves the project untouched. - Failed transactions roll back completely. | Tested | packages/reports/test/findings.test.ts |
| 19.13 | Run browser-based end-to-end testing. | Tested | tests/e2e/design-check.spec.ts |
| 19.14 | Test desktop and mobile layouts. | Tested | tests/e2e/design-check.spec.ts |
| 19.15 | Test signed-in and supported guest workflows. | Tested | guest: tests/e2e specs without a server; signed in: tests/e2e/server.spec.ts (Checks and Auto-Correct are not tried signed in) |
| 19.16 | Generate actual PDFs for representative designs. | Tested | tests/e2e/build-plans.spec.ts, health.spec.ts, pictures.spec.ts; scripts/template-gate.mjs makes one for each template |
| 19.17 | Render every generated PDF page to images and inspect for: | Tested | tests/e2e/pictures.spec.ts: the townhouse with five parts and the whole set of the courtyard home without 3D views, 57 pages, each against a stored picture; pictures-3d.spec.ts for the 3D views; pages looked at 2026-12-29. Compared again 2026-12-29: no difference beyond the limits |
| 19.18 | - Clipping - Overlapping text - Missing geometry - Empty drawings - Broken dimensions - Incorrect scales - Incorrect room names - Incorrect page references - Missing legends - Table overflow - Inconsistent quantities - Incorrect equipment descriptions | Tested | lettering, dimensions, names, page references and quantities (drawing.test.ts, lettering.test.ts, pdf-look.spec.ts); lines of wiring, water and air missing from the key (sheet-keys.test.ts, all samples; it found the pipes outdoors); a cell of a table running into the next one (pdf-look.spec.ts) |
| 19.19 | Use automated PDF text extraction, geometry assertions, visual regression tests and manual visual inspection. | Tested | text extraction (pdf-read.ts), geometry (drawingFaults, pdf-inspect.ts), pictures of two homes (pictures.spec.ts); the pages of the courtyard set looked at one by one 2026-12-29 |
| 19.20 | Run all existing tests, linting, type checking and production builds. | Tested | .github/workflows/ci.yml and the "ci" script in package.json run all of them. Full run of build 99 on 0e3eddc: templates 71 of 71, unit tests 11,751 passed and 2 failed, browser tests 272 passed and 3 failed; four of the five failures were two missing library pictures, since drawn, and one ran out of time under load and passed when run again |
| 19.21 | Fix introduced regressions. | In progress | ongoing: goes on with all work, cannot be closed by one test |
| 19.22 | Do not weaken tests or disable existing validation rules to obtain passing results. | In progress | ongoing rule; packages/reports/test/every-rule.test.ts guards that the rules still fire |

## Phase 20: Performance, compatibility and reliability

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 20.1 | Keep validation responsive on large projects. | Tested | Checks run in a worker while the page draws (tests/e2e/health.spec.ts); the two largest homes are checked within a limit (packages/reports/test/check-speed.test.ts) |
| 20.2 | Use spatial indexing, incremental validation, caching and background processing where appropriate. | Tested | Spatial index, caches by content and a background worker (background.test.ts). After one edit the whole check takes about 0.1 s for one container home and 0.5 s for sixteen containers (measured 2026-12-29 on this server), so no partial check is kept; what the caches give equals a cold start (warm-check.test.ts) |
| 20.3 | Provide progress indicators and cancellation for expensive correction searches. | Tested | tests/e2e/design-check.spec.ts |
| 20.4 | Validate imported project data and numeric inputs. | Tested | packages/model/test/import.test.ts, v4.test.ts, properties.test.ts |
| 20.5 | Reject invalid coordinates, impossible dimensions, NaN, infinite values and malformed geometry. | Tested | packages/model/test/import.test.ts and v4.test.ts: non-finite numbers, far coordinates and bad entities are dropped and reported |
| 20.6 | Protect against excessive correction search complexity. | Tested | packages/reports/test/findings.test.ts |
| 20.7 | Maintain backward compatibility with existing saved projects. | Tested | packages/model/test/import.test.ts, v4.test.ts: older files open |
| 20.8 | Implement versioned migrations if required. | Tested | packages/model/src/v4/file.ts and legacy.ts: import.test.ts, v4.test.ts; server: apps/api/test/platform.test.ts |
| 20.9 | Preserve original project data during migration. | Tested | packages/editor-core/test/editor.test.ts, tests/e2e/owner-keeps.spec.ts: the stored text is kept before repairs are saved over it, and can be saved to a file |
| 20.10 | Keep all project permissions and existing security controls intact. | Tested | apps/api/test/platform.test.ts (every route by role), tests/e2e/server.spec.ts (sharing) |

## Phase 21: Universal template inheritance

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 21.1 | Automatically discover every registered wizard, template and design generator. | Tested | samples by their registry, wizard kinds and layouts by its own lists |
| 21.2 | Create a shared generation pipeline that automatically applies all validation, correction, optimization, estimating and blueprint functionality to every existing and future template. | Tested | finishHome and the template gate give checks, correction, costs and PDF to all; every template, layout and kind of building goes through the space engine that improves its floor (every-home-optimized.test.ts). Optimize Design, which makes other plans to choose from, is asked for by the owner and not run by itself |
| 21.3 | Do not maintain a hardcoded list of supported templates. | Tested | tests/unit/generators.test.ts |
| 21.4 | Add automated tests that fail whenever a new wizard or template bypasses the shared pipeline. | Tested | tests/unit/generators.test.ts |
| 21.5 | Include mixed container sizes, mixed heights, rotated containers, multistory structures, detached buildings, connecting structures and irregular configurations. | Tested | rotated, stacked, detached, mixed heights; seven of the templates mix container lengths (among them l-shaped, guest-house, demonstration-home) and pass the same tests (generated-samples.test.ts). A wizard home has one length |

## Phase 22: Live design validation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 22.1 | Implement optional real-time validation during editing. | Tested | On by default, can be switched off; tests/e2e/live-place.spec.ts, packages/reports/test/live-place.test.ts (agrees with the full check on every item of every sample) |
| 22.2 | Add user-configurable settings: | Tested | Settings menu: liveCheck, keepValid, snapValid, showClearances, showRecommended, costBar, snapping; tests/e2e/live-place.spec.ts |
| 22.3 | - Live validation - Prevent invalid placement - Display clearance envelopes - Display recommended placement - Display construction conflicts - Display cost changes while editing - Snap to nearest valid position | Tested | Each is a setting; conflicts with walls, items, doors, windows, other containers and support below are named while placing. Pipes, ducts and wires are not looked at live, only by the full check; tests/e2e/live-place.spec.ts |
| 22.4 | While dragging or placing objects, display: | Tested | Placing and dragging in the plan, in words also in 3D (packages/render2d/src/renderer.ts drawPlacing); tests/e2e/live-place.spec.ts; 3D has no browser test of its own |
| 22.5 | Green — valid placement Yellow — potential concern Red — confirmed conflict Blue — recommended placement | Tested | Green, yellow, red and blue in both themes (packages/render2d/src/theme.ts); tests/e2e/live-place.spec.ts |
| 22.6 | Include accessible icons and text indicators. | Tested | A sign and words at the item and in the status line, which is read out (aria-live); outlines differ too; tests/e2e/live-place.spec.ts |
| 22.7 | Allow intentional placement overrides while retaining the underlying validation warning. | Tested | Alt puts it down anyway and the finding stays in the checks; tests/e2e/live-place.spec.ts |
| 22.8 | Maintain smooth rendering through incremental calculations, debouncing and background processing. | Tested | About 0.1 ms per item looked at; the level is read once per drag; the nearest place is looked for only when the pointer rests, about 0.1 s in the two-bedroom sample. Not in the background worker |

## Phase 23: Intelligent dependency corrections

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 23.1 | Implement a complete building component dependency graph. | Tested | checks/dependents.ts: one table from 11 kinds of parts to 20 systems, and from system to system; no loops, every system reached (dependents.test.ts); shown in the correction preview |
| 23.2 | When moving a toilet, automatically evaluate affected water lines, drainage, venting, floor penetrations, clearances and material quantities. | Tested | water, drain, vent, floor and roof holes, free floor, flooring, with pipe length and quantities before and after (dependents.test.ts); routes and clearances are checked again after every correction. Vents are named, not drawn |
| 23.3 | When moving a wall, automatically evaluate affected electrical devices, plumbing, HVAC, windows, doors, furniture, framing, insulation, flooring and finishes. | Tested | devices, pipes, air, openings, furniture, framing, insulation, boards and flooring named with the quantities that differ (dependents.test.ts); move-wall.ts takes walls, doors and devices along |
| 23.4 | When moving a window, reevaluate emergency escape, daylight, ventilation, structural modifications, waterproofing and furniture conflicts. | Tested | escape, daylight, fresh air, steel, sealing and furniture named, with glass and steel cut before and after (dependents.test.ts); clear opening depends on the product |
| 23.5 | Include dependent corrections in the correction preview. | Tested | tests/e2e/design-check.spec.ts (changes by kind), packages/reports/test/correct-whole.test.ts |
| 23.6 | Prevent orphaned, disconnected, floating or inaccessible components following any correction. | Tested | packages/reports/test/findings.test.ts |

## Phase 24: Intelligent design optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 24.1 | Add a user-initiated Optimize Design button. | Tested | tests/e2e/optimize.spec.ts |
| 24.2 | Provide selectable optimization objectives: | Tested | Eighteen goals (packages/reports/src/checks/optimize.ts), among them least hallway, furniture usability, electrical runs and simplest construction (packages/reports/test/optimize.test.ts, tests/e2e/optimize.spec.ts) |
| 24.3 | - Lowest construction cost - Maximum usable interior space - Minimum steel removal - Minimum wasted hallway space - Maximum natural lighting - Maximum privacy - Best furniture usability - Improved accessibility - Reduced plumbing runs - Reduced electrical runs - Improved energy efficiency - Simplest construction - Balanced optimization | Tested | Eighteen goals (packages/reports/src/checks/optimize.ts), among them least hallway, furniture usability, electrical runs and simplest construction (packages/reports/test/optimize.test.ts, tests/e2e/optimize.spec.ts) |
| 24.4 | Generate multiple valid alternatives when feasible. | Tested | packages/reports/test/optimize.test.ts |
| 24.5 | Display side-by-side comparisons containing: | Tested | 3D pictures, hall share, share of the steel cut away and cable length are in the table (optimize.spec.ts) |
| 24.6 | - 2D floor plans - 3D previews - Estimated construction cost - Usable square footage - Circulation percentage - Structural modifications - Steel removal percentage - Plumbing lengths - Electrical lengths - Energy performance assumptions - Outstanding validation findings | Tested | Floor plans and 3D pictures of every plan side by side, inside or outside (PlansIn3D.tsx, optimize.spec.ts) |
| 24.7 | Allow users to lock existing rooms, furniture, containers, construction selections and exterior appearance. | Tested | Items, containers and whole rooms are kept by every correction, saving and better use of the floor (locked-rooms.test.ts); new plans draw a new home and keep nothing drawn. The exterior look changes only by hand; Auto-Correct All leaves containers, outside parts and construction choices as they are (complete-lists.test.ts) |
| 24.8 | Preserve the original design and save alternatives as separate revisions. | Tested | tests/e2e/optimize.spec.ts: kept as alternatives, the design is unchanged |

## Phase 25: Redesign this area

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 25.1 | Add a contextual Redesign This Area button. | Tested | Checks tab, and Properties of a selected item or container; tests/e2e/redesign-area.spec.ts |
| 25.2 | Support independent regeneration of: | Tested | Rooms, all rooms of a container, of a floor and of the whole home (redesign.test.ts, redesign-area.spec.ts, extra-plans.spec.ts); see 25.3 |
| 25.3 | - Bathrooms - Kitchens - Bedrooms - Living rooms - Laundry rooms - Mechanical rooms - Hallways - Staircases - Individual container interiors - Entire levels - Entire structures | Tested | Rooms with furniture or fixtures, container interiors, levels and the whole home over several floors (redesign.test.ts, in the browser extra-plans.spec.ts). Hallways and staircases have nothing in them to arrange: their walls and the flight stay, and are changed by the corrections |
| 25.4 | Allow users to select an individual room or draw a boundary around an area requiring redesign. | Tested | A room from the list, or the rooms of what is selected, a box drawn around items included; tests/e2e/redesign-area.spec.ts |
| 25.5 | Preserve everything outside the selected area unless dependent changes are explicitly approved. | Tested | packages/reports/test/redesign.test.ts: nothing outside the room differs except devices the program placed itself; a wall moves only as a proposal to agree to |
| 25.6 | Generate multiple layout alternatives. | Tested | Up to three: close to how it is, open floor, as different as possible; packages/reports/test/redesign.test.ts |
| 25.7 | When individual autocorrection cannot resolve a problem, offer assisted redesign automatically as an option. | Tested | Where a correction finds no way, a button redesigns that room (DesignCheckContent.tsx, data-do=redesign); the redesign itself in tests/e2e/redesign-area.spec.ts; the button after a failed correction has no browser test of its own |
| 25.8 | Identify conflicting constraints and explain the smallest practical changes needed. | Tested | Wishes that clash are named with the least that would make them fit: containers, bathrooms or bedrooms (intent.test.ts); a finding without a correction says what each try would break |
| 25.9 | Possible alternatives include: | Tested | See 25.10 |
| 25.10 | - Rearranging fixtures - Changing furniture - Moving partitions - Increasing room dimensions - Changing door configurations - Changing container orientation - Adding another container - Changing requested room counts | Tested | Moves, turns, other fixtures, partitions and doors; a larger room with another container beside it, only when asked and seen first (checks/add-container.ts, redesign.test.ts, extra-plans.spec.ts); other container arrangements as whole new plans (optimize.test.ts, goals.test.ts); one bedroom or bathroom more or fewer as new plans in Optimize Design, only when asked (optimize.test.ts, optimize.spec.ts) |
| 25.11 | Display cost differences, usable space differences and remaining validation findings before applying changes. | Tested | Cost, usable floor, materials, open floor and problems before and after; packages/reports/test/findings.test.ts, tests/e2e/redesign-area.spec.ts |

## Phase 26: Three-dimensional system clash detection

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 26.1 | Implement coordinated 3D conflict detection between: | Tested | Pipes, drains, their vents through the storey above and under decks, ducts, condensate, wiring, beams, corner posts, stair openings, supports, pocket doors, panel, cabinets, devices, ceiling height under ducts and beams (checks/conflicts.ts, trades.test.ts, overhead.test.ts, wiring.test.ts). Ceiling framing has no place in the drawing, so nothing can be compared with it: said to be for the trades; a drain from above and the ceiling height (overhead.test.ts) |
| 26.2 | - Plumbing supplies - Sanitary drains - Electrical wiring and conduit - HVAC ducts - Refrigerant lines - Condensate drains - Structural members - Container rails - Corner posts - Floor framing - Ceiling framing - Pocket door cavities - Insulation - Cabinets - Appliances - Roof penetrations - Foundation components | Tested | as 26.1 |
| 26.3 | Check physical intersections, installation clearances, maintenance access and available cavity depth. | Tested | Crossings on plan, panel space, service room; depth of ducts and beams against the service cavity and the build-up of the ceiling, once entered (trades.test.ts, overhead.test.ts). The program sizes neither |
| 26.4 | Provide assisted rerouting alternatives. | Tested | A duct in the way of a beam or stair is offered another outside wall with its length, fans and lamps another place in their room; the wall can be chosen in the inspector and is saved, turned and mirrored (packages/reports/test/trades.test.ts). Pipes follow their fixtures: moving these is the way |
| 26.5 | Highlight conflicts in 2D and 3D. | Tested | Show marks the parts and the run of the pipe or duct itself, in 2D and 3D (packages/reports/test/trades.test.ts, checks/check.ts) |
| 26.6 | Include vertical elevations and finished ceiling heights. | Tested | Drain depth and water/drain crossings have heights (pipe-crossings.test.ts); ceiling height left under ducts and beams (overhead.test.ts) |
| 26.7 | Never introduce unapproved structural penetrations. | Tested | packages/reports/test/correct-whole.test.ts, tests/e2e/design-check.spec.ts: a doorway in steel waits for a yes and names the engineer |

## Phase 27: Advanced multistory validation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 27.1 | Implement comprehensive multistory coordination. | Tested | as 27.3; dead load paths are for the engineer and said to be |
| 27.2 | Validate: | Tested | as 27.3 |
| 27.3 | - Floor-to-floor elevations - Stair headroom - Stair geometry - Landing dimensions - Riser consistency - Tread dimensions - Guard locations - Handrails - Stair openings - Door conflicts at landings - Upper-level accessibility - Emergency escape - Vertical plumbing alignment - Container support alignment - Unsupported offsets | Tested | Riser, tread, width, headroom, landings, doors that swing over them (stair-space.test.ts), guards and handrails once entered (checks.test.ts), support corners, pipes round the stair, one-floor access, escape, wet rooms upstairs over dry ones (surroundings.test.ts) |
| 27.4 | Generate alternative staircase configurations where sufficient information exists. | Tested | Straight, quarter turn and half turn compared for the same climb: steps per flight, floor taken, whether it fits in its container (geometry stair-shapes.ts and test, architecture.spec.ts), in the properties of a stair. The program draws straight flights only |
| 27.5 | Automatically recalculate staircase geometry when floor thickness, container heights or elevations change. | Tested | Without a number of risers of its own a flight is divided again from the height of the floor, and the rules on risers and treads see it (packages/reports/test/stair-space.test.ts); the run stays as drawn |
| 27.6 | Maintain professional engineering requirements for structural openings and load transfer. | Tested | packages/reports/src/checks/structure.ts always asks for designed framing at stair holes, cut walls and roof-borne corners; checked on every sample, never correctable by itself (complete-lists.test.ts) |

## Phase 28: Construction feasibility simulation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 28.1 | Add a dedicated construction feasibility checker. | Tested | Checks → Check building it goes through twelve steps of the work on site, by the drawing, with who settles each (packages/reports/test/feasibility.test.ts, tests/e2e/design-check.spec.ts) |
| 28.2 | Evaluate preliminary feasibility of: | Tested | as 28.3 |
| 28.3 | - Container transportation - Site delivery access - Crane positioning assumptions - Container installation sequence - Welding access - Fastening access - Insulation installation - Interior wall installation - Window and door installation - Equipment installation - Equipment replacement - Appliance delivery - Furniture delivery - Plumbing maintenance - Electrical panel access - Roof maintenance | Tested | Transport, access, crane with the reach to ask for once its distance is entered, order, courtyard, welding, insulation and inner walls, upper windows, equipment, panel, pipes and roof (feasibility.test.ts); deliveries and replacement (delivery.test.ts). The way in is entered, not measured: no site plan with roads |
| 28.4 | Detect equipment and furniture that cannot reasonably pass through available openings. | Tested | By doors, halls and turns, and up straight flights to other floors (packages/reports/test/delivery.test.ts); a floor without a flight is said not to be checked |
| 28.5 | Allow users to specify site restrictions, delivery dimensions and equipment sizes. | Tested | Narrowest place on the way in, lowest wire and the distance of the crane are site conditions (feasibility.test.ts); size as delivered of any furniture or equipment is carried in the delivery check (delivery.test.ts); entered in the browser in entered-sizes.spec.ts |
| 28.6 | Provide a preliminary construction sequence showing dependencies between major installation activities. | Tested | packages/engine/test/checklist.test.ts: tasks from the design with what each waits for; also tests/e2e/checklist.spec.ts |
| 28.7 | Clearly identify which activities require professional construction planning and engineered lifting procedures. | Tested | Lifting plan and the professional for each task in the checklist, and who settles each step of building it (feasibility.test.ts) |

## Phase 29: Realistic human usability simulation

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 29.1 | Add configurable occupant profiles. | Tested | Getting about (walker, wheelchair, aging in place, own limits) and the size of the people (model body.ts: tallest, widest, bed from both sides), kept with the project (accessible.test.ts, body.test.ts, design-check.spec.ts). One set for the home: the tallest and the widest decide |
| 29.2 | Include: | Tested | Context of 29.3 |
| 29.3 | - Occupant height - Shoulder width - Walking clearance - Mobility requirements - Wheelchair turning envelopes - Furniture access preferences | Tested | Height, shoulder width, walking clearance, mobility, turning circle, bed side and beds reached from both sides (checks/body.ts, accessible.ts; body.test.ts) |
| 29.4 | Simulate whether occupants can: | Tested | Context of 29.5 |
| 29.5 | - Enter every room - Access beds - Open cabinets - Open appliances - Operate doors - Use toilets - Enter showers - Reach sinks - Access closets - Sit at dining tables - Move through furnished rooms - Reach required exits | Tested | Rooms, beds, appliances, toilets, showers, sinks, closets, dining chairs, furnished ways, door leaves (ways.ts), room doors against open machines, cabinet doors (livability.test.ts), way out; fit to a person’s size where it was entered (body.ts) |
| 29.6 | Improve first-person walkthrough collision detection. | Tested | packages/render3d/test/walk.test.ts and nav.test.ts: sliding along walls, no tunnelling at 5 fps, stairs, openings, start points |
| 29.7 | Prevent walking through walls, appliances, furniture, closed doors and structural objects. | Tested | Walls, closed doors, windows, sofa, appliances, cabinets, bathtub and corner posts stop the walker (packages/render3d/test/walk.test.ts) |
| 29.8 | Allow supported doors to open during walkthrough mode. | Tested | tests/e2e/view3d.spec.ts (E opens a closed door and the walker steps in), packages/render3d/test/walk.test.ts and doors.test.ts |
| 29.9 | Highlight areas that are technically reachable but impractical for everyday use. | Tested | Narrow places on the ways are listed and drawn in red on the plan and in 3D (check.ts routesOf; ways.test.ts, design-check.spec.ts), dead ends and blocked rooms named (dead-ends.ts, blocked.ts) |
| 29.10 | Separate comfort recommendations from mandatory rules. | Tested | packages/reports/test/livability.test.ts: advice is always a note, never a warning, and can be put aside; kinds of statement kept apart in rule-facts.test.ts |

## Phase 30: Budget-driven design and material optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 30.1 | Add a user-defined target construction budget. | Tested | packages/editor-core/test/estimating.test.ts (set, saved, cleared) and tests/e2e/cost-dashboard.spec.ts |
| 30.2 | Display the current estimated amount above or below budget. | Tested | tests/e2e/cost-dashboard.spec.ts shows the amount over the budget; it compares the cost dashboard, not the larger estimate of the build plans |
| 30.3 | Provide optional cost-saving redesign alternatives: | Tested | Optimize Design by cost, with the budget as an optional limit (packages/reports/test/budget.test.ts, tests/e2e/steps.spec.ts) |
| 30.4 | - Reduced structural modifications - Standardized windows and doors - Shared plumbing walls - Shorter utility routes - More efficient framing - Reduced drywall waste - Reduced flooring waste - Alternative finishes - Alternative container arrangements | Tested | Less steel cut, other container arrangements, narrower windows and hinged doors with what each saves (checks/savings.ts, budget.test.ts), boards, sticks and floor sheets cut with least waste (cutsheet.ts, floor-sheets.test.ts), fixtures of bathrooms and laundries next to the pipes of other rooms with the pipe saved (checks/shared-pipes.ts, shared-pipes.test.ts). Pipe is not valued in money: the published averages are by the room. Cheaper finishes cannot be valued: the inside finish is one published sum |
| 30.5 | Implement material cutting optimization. | Tested | packages/engine/test/linear.test.ts and sheets.test.ts, on hand-worked cases and the demonstration home |
| 30.6 | Account for: | Tested | as 30.7 |
| 30.7 | - Available stock sizes - Saw kerf - Material orientation - Reusable offcuts - Minimum usable remnants - Waste allowances - Product packaging - Purchase quantities | Tested | Stock sizes, kerf on lengths and on sawn floor sheets, orientation, offcuts, smallest rest kept, waste, packs, purchase (sheets, linear, floor-sheets tests); gypsum board is scored, so it loses no width. Finish flooring is bought by area |
| 30.8 | Generate optimized cutting diagrams for supported linear and sheet materials. | Tested | Board diagrams and stick bars in the Quantities tab (takeoff.spec.ts) and on a sheet of the build plans, with sawn replacement floors (cutsheet.ts, buildplans.test.ts). Finish flooring is bought by area |
| 30.9 | Display measured quantities, purchase quantities, estimated waste and potential savings separately. | Tested | Measured, to buy, waste, rests to use again and potential saving apart for boards and lengths (packages/engine/test/sheets.test.ts, linear.test.ts, tests/e2e/takeoff.spec.ts) |
| 30.10 | Never compromise required safety provisions to meet a construction budget. | Tested | packages/reports/test/optimize.test.ts: no plan with a further critical problem, fewer rooms or a lost must is offered, also when cost is what matters |

## Phase 31: Energy efficiency optimization

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 31.1 | Implement preliminary energy performance analysis. | Tested | Quantities → Heating and cooling in a year: heat through each surface, windows and leaks by degree days (packages/engine/src/energy-use.ts, packages/engine/test/energy-use.test.ts by hand, tests/e2e/energy.spec.ts) |
| 31.2 | Consider: | Tested | as 31.3 |
| 31.3 | - Geographic location - Climate zone - Building orientation - Solar exposure - Window area - Window performance - Insulation assemblies - Roof construction - Exterior shading - Container thermal bridging - Air leakage assumptions - HVAC efficiency - Condensation risk | Tested | Joined in one result: areas, insulation, roof, windows, leaks, equipment, the sun through the glass (one figure entered for all sides), thermal bridges as a share entered (energy-use.test.ts). Apart: orientation, shade and condensation (shade.test.ts, surroundings.test.ts) |
| 31.4 | Generate energy efficiency improvement alternatives. | Tested | Thicker insulation, an insulated floor, better windows, fewer leaks, each with what it saves (energy-use.test.ts); compact plans in Optimize Design |
| 31.5 | Display estimated construction cost differences, potential operating cost differences and estimated payback periods where sufficient data exists. | Tested | Saving a year in heat and dollars, and what it may cost to pay back within 10 years; no price of an improvement is on record, so no payback time is made up (energy-use.test.ts, energy.spec.ts) |
| 31.6 | Allow configurable utility rates. | Tested | Price of electricity entered with the design (energy-use.test.ts, energy.spec.ts); no gas price |
| 31.7 | Identify assumptions and calculation limitations. | Tested | What is left out, what is missing and which figures are too high or low are said with the result (energy-use.test.ts) |
| 31.8 | Do not claim certified energy performance without appropriate professional verification. | Tested | The plans of samples of every kind are searched for wording that claims a certified, compliant or approved result (packages/reports/test/plan-wording.test.ts); optimize.ts and insulation.ts say 'Not an energy calculation' and 'Not calculated' |

## Phase 32: Complete design revision management

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 32.1 | Automatically create recoverable revisions before: | Tested | See 32.2 |
| 32.2 | - Auto-Correct All - Major layout optimization - Assisted redesign - Container arrangement changes - Major construction assembly changes - Project migrations | Tested | Auto-Correct, single corrections and Optimize plans: correct-whole.test.ts. Container moves, insulation, foundation, roof and assembly changes: packages/editor-core/test/big-change.test.ts and tests/e2e/steps.spec.ts, one copy an hour of each kind. Assisted redesign is applied as a correction. Converted and repaired projects keep the text they were read from |
| 32.3 | Support: | Tested | See 32.4 |
| 32.4 | - Named revisions - Automatic revision snapshots - Revision comparison - Restore previous revision - Duplicate revision - Compare construction costs - Compare geometry - Compare outstanding findings - Compare material quantities | Tested | Names, copies, restore, duplicate, costs, quantities; geometry over each other, changes and open findings of any two versions, also revisions kept on the server without opening them (tests/e2e/versions.spec.ts, with a stand-in for the server) |
| 32.5 | Provide visual overlays showing differences between two project revisions. | Tested | Any two versions kept with the design are drawn over each other: Quantities → Compare two versions on the plan (apps/web/src/ui/VersionsContent.tsx, tests/e2e/versions.spec.ts). Revisions kept only on the server have to be opened and kept as an alternative first |
| 32.6 | Preserve project ownership and access permissions. | Tested | apps/api/test/accounts.test.ts (owner, designer, viewer) and platform.test.ts (each route by role) |
| 32.7 | Never silently overwrite the original design. | Tested | apps/api/test/platform.test.ts (stale save refused, restore is a new revision) and packages/reports/test/correct-whole.test.ts |

## Phase 33: Independent blueprint quality control

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 33.1 | Implement an independent post-generation PDF inspection system. | Tested | packages/reports/src/pdf-read.ts opens the finished file, pdf-inspect.ts looks through it; makeBuildPlans does this for every PDF it makes; tests/e2e/pdf-look.spec.ts |
| 33.2 | Do not rely exclusively on the calculations used to generate the drawings. | Tested | Lengths are measured between the ticks on the paper against the stated scale, words are read from the file, counts come from the design and not from the drawing code; room names and the cost come from the same engine as the plans |
| 33.3 | Independently verify: | Tested | See 33.4 |
| 33.4 | - Drawing scale - Dimensional accuracy - Container counts - Opening counts - Fixture counts - Room areas - Equipment counts - Schedule references - Material totals - Cost totals - Page references - Drawing boundaries - Text collisions - Missing labels - Empty drawings - Duplicate objects - Contradictory statements | Tested | 20 points in pdf-inspect.ts; pdf-look.spec.ts damages a real file in 19 ways and each is noticed. Room areas as printed are not compared, only the names of rooms; contradictions are looked for in counts, revision and cost, not in sentences |
| 33.5 | Compare exported PDF content against the immutable source project snapshot. | Tested | The file is compared with the design it was made from; a design changed since is noticed (pdf-look.spec.ts) |
| 33.6 | Generate a blueprint quality report. | Tested | List under the finished PDF in the Build plans dialog, can be saved as text (pdf-look.spec.ts) |
| 33.7 | Automatically regenerate correctable presentation errors. | Tested | If text collides or leaves the paper and no paper was chosen, the set is made once more on larger sheets and the better file is kept (apps/web/src/buildPlans.ts). In the browser: larger sheets when they help, the first set when not, never on a paper the owner chose (build-plans.spec.ts) |
| 33.8 | Never modify actual building geometry to accommodate PDF formatting limitations. | Tested | Making the plans leaves the design as it was, byte for byte (packages/reports/test/buildplans.test.ts) |

## Phase 34: Automated template and design stress testing

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 34.1 | Automatically enumerate every available wizard and template during testing. | Tested | packages/reports/test/templates.ts finds them by the program's own lists; tests/unit/template-quality.test.ts and generators.test.ts fail for one that is missing |
| 34.2 | Test all supported discrete combinations where practical. | Tested | packages/render3d/test/wizard-suite.ts runs all of wizardCombinations in six parts |
| 34.3 | Use boundary-value, pairwise, property-based and randomized testing for larger configuration spaces. | Tested | Limits (limits.test.ts), every pair of wizard and construction choices (packages/reports/test/pairwise.test.ts: 62 homes, a quarter on every run, all with PAIRS=all), property tests and seeded random designs |
| 34.4 | Include combinations of: | Tested | as 34.5 |
| 34.5 | - Container lengths - Container heights - Container counts - Bedroom counts - Bathroom counts - Number of levels - Orientation - Foundation selections - Insulation thicknesses - Interior assemblies - Exterior finishes - HVAC systems - Electrical options - Plumbing options - Furniture packages - Accessibility preferences - Imperial and metric units | Tested | Lengths, heights, counts, rooms, storeys, layouts, kitchens, access, foundations, insulation, roofing, gas or electric, units, style, storage, steel, inside build-ups, outside looks, tank or tankless heater and household in pairs: 62 homes (pairwise.test.ts; a quarter on every run, all with PAIRS=all). Orientation in mirrored.test.ts |
| 34.6 | Create a reduced regression suite for every pull request. | Tested | .github/workflows/ci.yml runs npm test (17 quick random seeds of random-designs.test.ts) and the browser tests on every pull request; it runs there and passes |
| 34.7 | Create a comprehensive scheduled regression suite. | Implemented | Weekly run of 1,000 random designs in eight parts and of every pair of choices (.github/workflows/long-checks.yml); it starts once it is on the main branch |
| 34.8 | Run at least 1,000 randomized generated designs in extended testing where computationally practical. | Tested | RANDOM_DESIGNS=1000 in packages/reports/test/random-designs.test.ts; a run of 2026-12-28 is noted in docs/WHOLE-HOUSE-CHECKLIST.md (21 of them needed more than 180 s); no stored result file |
| 34.9 | Preserve failed designs and random seeds as reproducible regression fixtures. | Tested | random-designs.test.ts names seed and history of a failure and keeps failed seeds in FAILED, which is empty so far; the owner's faulty homes are fixtures; that a seed gives the same design again is tested |
| 34.10 | Test every correction handler independently and in combination with other correction handlers. | Tested | each-correction.test.ts: 25 faults, each corrected by itself on a finished home, with no new problem and no room or bed lost, and four mixes of four or five faults corrected together; the others in access, conflicts, electrical-corrections, hvac-corrections, routes-corrected; correct-twice and random runs mix them |
| 34.11 | Test complete generation through final PDF export. | Tested | tests/e2e/build-plans.spec.ts to the downloaded PDF; packages/reports/test/template-gate.ts for all 67 templates, by hand with npm run gate:templates |
| 34.12 | Add CI protection against regressions involving: | Tested | .github/workflows/ci.yml with the suites of 34.13 |
| 34.13 | - Geometry - Autocorrection - Wizard generation - PDF generation - Material quantities - Cost calculations - Project persistence - Existing project compatibility | Tested | In CI: geometry.test.ts, findings.test.ts, wizard-suite.ts, build-plans.spec.ts, takeoff-v2.golden.test.ts, costs.test.ts, editor.test.ts, import.test.ts and v4.test.ts |

## Phase 35: Unified product workflow

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| 35.1 | Create a unified user experience: | Tested | File → Steps from idea to plans (apps/web/src/ui/StepsContent.tsx, tests/e2e/steps.spec.ts) |
| 35.2 | 1. Create design. 2. Configure preferences. 3. Generate preliminary layout. 4. Validate design. 5. Review findings. 6. Auto-correct selected findings. 7. Optimize design. 8. Compare alternatives. 9. Complete construction selections. 10. Review costs. 11. Verify blueprint quality. 12. Export preliminary build plans. | Tested | All twelve steps with where the design stands on each and a button to each part (apps/web/src/steps.ts, tests/unit/steps.test.ts, tests/e2e/steps.spec.ts). Checks and Optimize are known only since the page was opened |
| 35.3 | Make this workflow available to manually created designs and existing saved projects. | Tested | Read from the design itself, so any design has it: tests/unit/steps.test.ts with a wizard home, a drawn sample and an empty design |
| 35.4 | Keep the interface professional, responsive and consistent with the existing Contain3r design system. | Tested | tests/e2e/redesign.spec.ts (sizes, no control cut off or covered) and design-check.spec.ts on a phone |
| 35.5 | Provide contextual explanations suitable for homeowners, contractors and experienced designers. | Tested | Steps (tests/unit/steps.test.ts) and every kind of finding (tests/unit/finding-words.test.ts, design-check.spec.ts) are explained for homeowner, contractor or experienced designer |
| 35.6 | Avoid overwhelming users with repetitive warnings. | Tested | packages/reports/test/rule-facts.test.ts (no problem said twice, causes before what follows), repeats.test.ts, livability.test.ts (put aside) |
| 35.7 | Retain detailed technical information through expandable sections. | Tested | tests/e2e/design-check.spec.ts: details of a finding open and close; groups fold in apps/web/src/ui/DesignCheckContent.tsx |

## Final acceptance criteria

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| A.1 | FINAL ACCEPTANCE CRITERIA | In progress | Context of A.3 |
| A.2 | The reference wizard design must be capable of producing, through wizard generation or manually initiated corrections: | In progress | Context of A.3 |
| A.3 | - Zero avoidable furniture collisions. - Zero avoidable fixture clearance failures. - Zero avoidable door and window obstructions. - Correctly identified bedrooms, bathrooms and hallways. - A complete preliminary electrical layout. - A complete preliminary heating and cooling layout. - Bathroom exhaust for both bathrooms. - Kitchen exhaust. - Preliminary alarm coverage. - Accurate finished dimensions. - Consistent room schedules. - Consistent equipment schedules. - Consistent cost estimates and material takeoffs. - Readable, accurately scaled architectural drawings. - Individual working correction actions. - Working Auto-Correct All. - Working preview, cancellation, undo and redo. - Accurate outstanding engineering requirements. | In progress | docs/REFERENCE-HOME.md (reference-home.test.ts): 3 critical and 9 warnings before, 0 and 4 after; nothing left on furniture, fixtures, doors or windows; electrical, heating, exhaust and alarms laid out. The 4 left need another layout: one bathroom, reached only outdoors from two bedrooms (the directive speaks of two). Circuits wait for electric or gas |
| A.4 | Where a solution cannot be safely or legitimately determined, provide a specific explanation and the next appropriate action. | Tested | packages/reports/test/findings.test.ts and misdeeds.ts: whatever stays has a reason; rule-facts.test.ts: every rule has a way on |
| A.5 | Do not claim structural approval or guaranteed code compliance. | Tested | packages/reports/test/export-state.test.ts and readiness.test.ts: never approved, safe or compliant |
| A.6 | Do not fabricate missing product or engineering specifications. | Tested | insulation.test.ts, cutting.test.ts and readiness.test.ts: what is not entered stays missing, with no made-up rate, slope or size |
| A.7 | Do not remove legitimate findings simply to achieve zero errors. | Tested | packages/reports/test/every-rule.test.ts and may-stay.ts: rules still fire on a home with that fault; findings.test.ts keeps the professional ones |

## Final deliverables

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| D.1 | FINAL DELIVERABLES | In progress | Context of D.3 |
| D.2 | After implementing everything, provide: | In progress | Context of D.3 |
| D.3 | 1. Root causes identified. 2. Files and components changed. 3. Implemented correction actions. 4. Before and after validation counts. 5. Before and after cost estimates. 6. Before and after reference floor plan screenshots. 7. Updated reference PDF. 8. Automated test results. 9. Browser and visual verification results. 10. Remaining limitations. 11. Outstanding engineering decisions. 12. Updated version and build number. 13. Commit identifiers. | In progress | docs/REFERENCE-HOME.md: counts, costs, corrections, limits, and floor plans before and after. Missing: its PDF from the final build, and the commit list of the last merge |
| D.4 | Continue implementation and testing until all achievable acceptance criteria are satisfied. | In progress | Work goes on: open rows remain in this checklist and in docs/WHOLE-HOUSE-CHECKLIST.md |
| D.5 | Do not stop at a mockup, scaffold, partial implementation or untested solution. | In progress | What is marked Tested works; phases 31 and 33 are only begun |
| D.6 | CONTINUATION OF CONTAIN3R IMPLEMENTATION | In progress | Heading; takes the status of D.7 and D.8 |
| D.7 | These are additional requirements to the previous 20-phase implementation. Incorporate them into the existing work. Do not restart development or discard completed changes. | Implemented | Phases 21 to 35 were added to the same code and to docs/AUTOCORRECT-CHECKLIST.md; nothing was started again |
| D.8 | All additional functionality must apply globally to every existing and future wizard, template, custom design, saved project and imported project. | In progress | Checks, corrections, costs and plans read any design, and generators.test.ts guards new templates; what is missing in phases 27 to 35 is missing for all |

## Implementation and completion requirements

| # | Requirement | Status | Evidence or what is missing |
|---|---|---|---|
| C.1 | IMPLEMENTATION AND COMPLETION REQUIREMENTS | In progress | Heading; takes the status of the rows below it |
| C.2 | Integrate these additional phases with the previous 20 phases. | Implemented | One checklist and one engine (packages/reports/src/checks/) for phases 1 to 35 |
| C.3 | Maintain a persistent implementation checklist in the repository covering all 35 phases. | Implemented | docs/AUTOCORRECT-CHECKLIST.md, linked from docs/HANDOFF.md |
| C.4 | Track each individual requirement as: | Implemented | Context of C.5 |
| C.5 | - Pending - In progress - Implemented - Tested - Verified - Blocked, with specific explanation | Implemented | docs/AUTOCORRECT-CHECKLIST.md uses these six statuses; many rows were behind the code until this audit |
| C.6 | Do not mark functionality complete based solely on the presence of a UI control or code stub. | In progress | Rule of work: a row counts as Tested only with a named test; earlier rows outside phases 27 to 35 are not part of this audit |
| C.7 | Implement actual working functionality. | In progress | Working code for most; energy analysis, PDF inspection and the joined workflow are missing (31, 33, 35) |
| C.8 | Verify existing implementation before duplicating work. | Implemented | Rule of work, kept by this comparison of the open rows with code and tests |
| C.9 | Preserve existing features and backward compatibility. | Tested | packages/model/test/import.test.ts, v4.test.ts and tests/e2e/features.spec.ts: older files open; the whole suite runs in .github/workflows/ci.yml |
| C.10 | Run all applicable automated tests, browser tests, production builds and PDF verification. | In progress | .github/workflows/ci.yml runs tests, browser tests, builds and PDF tests; the template gate and the long random run are by hand; results were not looked at in this audit |
| C.11 | Fix identified regressions. | In progress | Goes on with the work; whether every suite passes now was not looked at (no test runs in this audit) |
| C.12 | If context limits are reached, persist the current state, test results, remaining requirements and exact continuation instructions in the repository. | Implemented | docs/HANDOFF.md, docs/AUTOCORRECT-CHECKLIST.md and docs/WHOLE-HOUSE-CHECKLIST.md hold the state and how to go on |
| C.13 | Resume from the existing implementation state. | Implemented | Rule of work; docs/HANDOFF.md is read first and work goes on in the same branch history |
| C.14 | Continue until all achievable requirements are implemented, tested and verified. | In progress | Open rows remain, see the gaps of phases 27 to 35 |
| C.15 | Provide a final completion report with evidence and remaining limitations. | In progress | docs/WHOLE-HOUSE-REPORT.md: causes, what works, limits, decisions, tests; to be closed with the results and the PDF of the final build |
