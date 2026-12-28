# Whole-house validation, layout and plans: checklist

Progress on [the owner's directive of 2026-12-27 in 32 sections](requirements/WHOLE-HOUSE-VALIDATION-DIRECTIVE-2026-12-27.md), which came from testing
a six-container courtyard home. Its exact words decide. Work on the 35 phases goes on in [AUTOCORRECT-CHECKLIST.md](AUTOCORRECT-CHECKLIST.md);
where both ask for the same, it is built once and noted in both.

- **Pending**, **In progress**, **Tested**, **Verified**, **Blocked**: as in that checklist. A section is Tested only when every item in it is.
- Line: two lines of work run side by side. A: rooms, routes, layouts. B: systems, plans, costs. -: not shared out yet.

| # | Section | Line | Status | What works, and what is missing |
|---|---|---|---|---|
| 1 | Replace object-only auto correct with whole-house validation | A | In progress | Several candidates, each checked against the whole home; counts of rooms and beds kept (`checks/counts.ts`); the owner's decisions asked one by one; rounds noticed; a copy kept (`packages/reports/test/correct-whole.test.ts`). Open: limits the owner sets, other than locked items. |
| 2 | Fix room detection and classification | A | In progress | A room is named by everything in it (`engine/src/room-use.ts`); beds in the open are said, studios known, a chosen use comes first; `packages/reports/test/courtyard-r2.test.ts`. Open: guest rooms and mudrooms as types, zones of an open room drawn, a test that the rooms add up to the finished floor. |
| 3 | Implement real indoor circulation validation | A | In progress | Indoor routes apart from outdoor ones, routes drawn and listed, rooms closed or cut in two by furniture found and opened, doors and openings suggested (`render3d/src/routes.ts`, `checks/blocked.ts`, `checks/connect.ts`). Open: narrow places and door swings in the drawing, escape and mechanical service routes, corridors and extra bathrooms as proposals. |
| 4 | Improve bedroom and privacy design | A | In progress | Beds in the open, bedrooms that cannot be closed or lie behind another, room beside beds, storage for clothes; the dining table is asked of the home. Open: the number of bedrooms chosen in the wizard compared with the rooms, bunk and shared rooms, partitions as proposals. |
| 5 | Fix bathroom generation and validation | B | Tested in parts | Basins are counted by room; wall-hung basin, tub with shower, laundry, utility and bar sinks are types of their own with pipes, materials and 3D; a bathroom without a basin is offered one with room to stand, as the owner’s choice (`basins.test.ts`). Courtyard homes with two bathrooms are samples (section 16). Open: advice on the number of bathrooms by walking distance. |
| 6 | Improve structural awareness | B | Tested in parts | Steel cut away by share, containers, major openings, longest opening in one line, openings opposite each other, cut containers that carry others (`checks/steel.ts`), in the comparison of alternatives; a version that keeps more steel with the same rooms and no new problem, kept as an alternative. Corner posts, rails and castings are flagged in the structure panel. `steel.test.ts`. Open: the wizard does not yet choose between layouts by steel. |
| 7 | Foundation and site coordination | B | Tested in parts | Fourteen site questions in the wizard, answered or plainly left open; what is open is one missing point in Checks, plans and design health; floor against ground and flood water; drains against supports; supports without a chosen foundation are marked as assumed. Open: utility entry points on the plan. |
| 8 | Plumbing routing and coordination | B | In progress | Runs stay within the home (`engine/src/pipe-route.ts`), open ground is crossed only between buildings and then said; longest drain with its fall; plans, risers, lengths and fittings from the same runs; `pipe-route.test.ts` on every sample. Open: heights of the runs, checks against supports, beams and other trades along the way, chases, wet walls in the wizard, prices by length. |
| 9 | Electrical and equipment coordination | B | Tested in parts | One choice of electric or gas (`Design.energy`) and one equipment list (`engine/src/equipment.ts`) for plans, schedules, checks and costs; `equipment.test.ts` compares them on the owner's home. An undecided water heater keeps the electrical check open, also when a circuit is drawn. Open: clearances and ratings from a chosen product, panel space as drawn, pumps (none in the library), the choice in the wizard. |
| 10 | Hvac, insulation and building envelope | B | In progress | Rooms served and not served, exhaust and condensate ends, measures for a load calculation; layered insulation with service cavities, thermal breaks and moisture warnings, which now reach the Checks tab and the plans; finished sizes follow the build-up. Open: the load calculation itself stays with a professional; cladding has no price. |
| 11 | Fix auto correct history and reporting | B | In progress | Each entry holds the parts, their places before and after, the changes, the state and what is still open, and the cost of each step; one entry can be taken back (`take-back.test.ts`). Open: a state for “waits for the owner”. |
| 12 | Improve floor plan and blueprint presentation | B | In progress | 3/8 in scale, upright sheets, landscaping on a sheet of its own; ten sheet sizes with a title block and lettering that suit them; symbols and circuit numbers keep apart; `lettering.test.ts` finds lettering over lettering or off the sheet on every size. Enlarged floor, electrical and plumbing plans in parts with match lines (`enlarged.test.ts`); revision on every sheet. Open: enlarged HVAC plan, lettering against linework, dimension strings on narrow container sides. |
| 13 | Reduce pdf bloat | B | In progress | Same design, same content: 81 → 63 pages (20 drawings in both). Profiles, summary, notes apart, bookmarks by part, sheets named with their page; `build-plans.spec.ts` checks page use and every bookmark. Open: the same openings are listed in three schedules, engineering points in three lists; the revision is on the cover, not on each sheet. |
| 14 | Improve estimate accuracy | B | Tested in parts | Counted, provisional, added and unpriced costs apart (`reports/src/costs.ts`), confidence as shares that can be checked, cost of each correction in the plans, the owner's percentages from Rates; `costs.test.ts`. The owner’s own sums for reinforcement, site work, drainage, outside finishes, fees and sales tax (no published rate is on record). Open: tax worked out from materials apart from work. |
| 15 | Add design health dashboard | B | Tested | Sixteen parts with explicit states from the findings themselves (`checks/health.ts`): Checks tab, wizard, plans; tiles list their findings, which are shown in 2D and 3D; before and after of a correction by part. `health.test.ts`, `health.spec.ts`. |
| 16 | Improve the six-container courtyard template | A | In progress | Samples `courtyard-six-three` and `courtyard-six-four` (`packages/reports/test/courtyard-planned.test.ts`); R2 is a fixture; trade-offs side by side and a redesign preview through *Compare with a ready-made home*; saved projects are untouched. Open: laundry of the four-bedroom home stands in the gallery without a door. |
| 17 | Automated testing and regression prevention | - | Pending |  |
| 18 | Final acceptance requirements | - | Pending |  |
| 19 | Intelligent whole-house layout optimization | A | Pending |  |
| 20 | Preserve original design intent | A | In progress | `Design.intent` (`packages/model/src/v4/intent.ts`): needs as must or wish, and the wizard's answers; checks `intent.*` with the conflict named (`packages/reports/test/intent.test.ts`); panel *What you asked for*. Budget, foundation, style and locks are kept in their own fields. Open: accessibility (section 26), garage (recorded only). |
| 21 | Architectural practicality and livability | A | In progress | Twelve kinds of advice (`packages/reports/src/checks/livability.ts`, `packages/reports/test/livability.test.ts`), put aside per project (`Design.quietAdvice`); bedrooms walked through, TV seats, beds, laundry standing room and closets were checked before. Open: dead ends and unusable corners, a library item for trash and recycling. |
| 22 | Furniture delivery and equipment replacement | A | Pending |  |
| 23 | Maintenance and service access | B | Tested in parts | Free floor in front of water heaters, air handlers and outdoor units, one definition for layouts and checks (`engine/src/service.ts`); panels through the trade conflicts; corrections may not fill it. `surroundings.test.ts`. Open: shutoffs, cleanouts, filters and meters are not drawn; clearances from a chosen product. |
| 24 | Natural lighting, ventilation and energy efficiency | B | Tested in parts | Direction of the home, openings by room and true side, air from two sides, rooms without a window, west glass, humid climate (`checks/surroundings.ts`), a table in the plans. Open: shade of courtyards and overhangs is not worked out. |
| 25 | Roof, waterproofing and drainage coordination | B | Tested in parts | Ponding, valleys, walls, courtyards, overflow, uplift, flashing, cut edges, penetrations and thresholds from the roof and weatherproofing designs; not designed is missing, never passed. Open: deck drainage, downspout places on the plan. |
| 26 | Accessibility and aging-in-place options | A | Pending |  |
| 27 | Auto correct preview and version control | A | In progress | Before and after on the plan and in 3D, changes, cost, what is solved and what stays, single yes or no, alternatives, a copy before every run of Auto-Correct All. Open: original and proposed side by side, assumptions named, a copy before a single correction. |
| 28 | Prevent false positives and false passes | B | In progress | One source for editor, wizard, Auto Correct and plans; what is not entered, not looked at or not verified is missing, never passed; not applicable is said. Open: applicability and needed data written for each rule, root cause before its symptoms. |
| 29 | Automated randomized design testing | A | Pending |  |
| 30 | Automatic wizard template quality gate | A | Pending |  |
| 31 | Performance and reliability | - | Pending |  |
| 32 | Final release and verification requirements | - | Pending |  |

The owner's design is a permanent test case: `packages/reports/test/fixtures/courtyard-r2.json`. Its floor plan went from
3/16 to 3/8 in to the foot.

## Causes found

| Reported | Cause |
|---|---|
| The open area is one primary bedroom | One bed names the whole connected room (`roomKind`) |
| A kitchen sink counts as a basin | The code count matched every type that starts with `sink` |
| Appliances pass, the water heater has no circuit | The check looked at furniture only; the heater is a device |
| A water heater corrected by “Lay out heating, cooling and exhaust air” | The correction laid out the whole system again instead of adding the heater |
| Small plans on large sheets | No scale between 1/4 and 1/2 in, sheets never upright, landscaping counted as part of the home |
