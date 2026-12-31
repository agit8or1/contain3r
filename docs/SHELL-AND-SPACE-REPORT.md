# Shell, walls and usable space: report

Answers section 7 of `docs/requirements/SHELL-AND-SPACE-DIRECTIVE-2026-12-30.md`. Figures and PDFs are from `db5572c`, after its full test run. Nothing here is an engineering approval, a permit or a statement of code compliance.

Released before this work: build 103 (`6898407`). The owner agreed on 2026-12-30 that this version goes live as the next build once the run and the PDFs are clean. Saved designs are not changed by it.

## 1. What a person sees

| Area | New |
|---|---|
| Insulation panel | what is fastened to the container, layer by layer, and what else touches it; a preview without screws into the steel, one undo step; exceptions with place, reason, seal, corrosion and review |
| Insulation panel | ways to hold the walls, measured side by side; framing of its own behind single walls |
| Insulation panel | whether boxes, cables and drains fit in the walls; a raceway where a wall is too shallow |
| Insulation panel | sound between rooms; what hangs on the walls and needs backing |
| Weatherproofing panel | each hole through the steel with its record |
| Build plans | sheet A-901 with wall details; schedule of build-ups; water, air, vapor and warmth place by place |
| Design check | eight separate answers: verified, failed, unverified or not applicable |
| Checklist | stops before anything is covered |
| Auto-Correct | reaches more, shows every choice, makes no bed smaller without a yes |
| Wizard | a new plan for many homes of three to six containers side by side: larger bedrooms with closets, a short hall, no empty middle; asks for the climate; "Keep more of the steel" draws the earlier plan |
| Samples | more places for bins, food and linen; no bed or dresser with its back to the open room; the home with a workshop has the new three-container plan |

## 2. The home of the brief: before and after

Five 40 ft high cubes side by side. "Baseline" is the plan the wizard drew before this work, measured with the same tools; it gives the 1,480.1 sq ft the brief quotes. The last column is the build-up "shallow walls, deep where water runs".

| | Baseline (brief) | New plan, walls as before | New plan, nothing in the steel |
|---|---|---|---|
| Finished floor | 1,480.1 sq ft | 1,468.2 | 1,449.4 |
| Great room | 783.5 | 594.1 | 585.2 |
| Theater | 178.8 | 178.7 | 177.3 |
| Laundry; main bath; shared bath | 86.5; 86.5; 86.5 | 52.7; 89.8; 53.3 | 51.1; 86.6; 53.3 |
| Bedrooms: main, and two more | 85.8; 86.5; 85.8 | 184.4; 117.5; 116.6 | 183.9; 115.6; 115.6 |
| Storage | 5 ft of shelf, 5 ft of rail | 55 ft of shelf, 20 ft of rail; dressing room 52.3 and storage room 28.8 sq ft | the same; 52.3 and 28.6 sq ft |
| Seats to sit together | 6 | 9 | 9 |
| Floor without a use | 165.7 sq ft | 0.7 | 0.7 |
| Edges of steel cut | 584 ft | 590 ft | 590 ft |
| Screws of the lining into the steel | 1,586 | 1,553 | 0 |
| Adhesive bead | 2,115 ft | 2,070 ft | 0 |
| Layers whose support has no document | 7 | 7 | 12 |
| Drains too thick for the wall behind them | 4 of 4 | 2 of 4 | 0 of 4 |
| Cost, averages | $261,215 | $266,702 | $266,702, without what holds the layers |

Cost on published averages. What holds the layers without the steel has no quantity and no price, so the last column is lower than the real cost.

More material than before: gypsum board 5,898 sq ft in place of 5,112, 2×4 studs 125 in place of 70, pocket doors 9 in place of 3. The new rooms need more inner walls.

With the walls of the last column, seven things of the kitchen (cabinets, counters, sink and appliances) stand in the deeper north wall. The program says "will not work as drawn". Auto-Correct clears all seven in one step; without it the plan is not usable.

## 3. Cases the brief asks to be tested

| Case | Test |
|---|---|
| Hidden screw tip reaches a rib | `engine/test/shell.test.ts` |
| Shallow box | `reports/test/service-space.test.ts` |
| Obstructed drain | near a support: `reports/test/wet-rooms.test.ts`; over a beam: `reports/test/pipes-between-floors.test.ts` |
| Unsupported ceiling | `engine/test/shell.test.ts` |
| Cladding without restraint | `engine/test/shell.test.ts` |
| Adhesive without an approval | `engine/test/shell.test.ts`, `shell-others.test.ts` |
| Automotive mat left out of the quantities | `reports/test/acoustics.test.ts` |
| Acoustic bridge | `reports/test/acoustics.test.ts`, `states.test.ts` |
| Shared walls kept and removed | `reports/test/wall-options.test.ts`, `shell-report.test.ts` |
| Finish depth that breaks the clearance of a bed | `reports/test/shell-notes.test.ts` |
| Locked rooms | `reports/test/locked-rooms.test.ts` |
| Open plan kept on purpose | `reports/test/open-on-purpose.test.ts` |
| Nothing prohibited in model, quantities, details and notes | model and quantities: `shell.test.ts`, `shell-report.test.ts`; plans, details and exported notes: `reports/test/shell-notes.test.ts` |
| Missing support blocks a pass | `engine/test/shell.test.ts` |
| Older designs | `engine/test/shell.test.ts` |

## 4. Tests run

Full run on `db5572c`, 2026-12-30:

| Part | Passed | Failed | Other |
|---|---:|---:|---|
| Templates checked | 81 | 0 | |
| Unit tests | 13,217 | 0 | every file loaded |
| Browser tests | 297 | 0 | 21 skipped |
| Audit | 27 | 0 | 6 for information |

Two full runs before it, on `4d1ef25` and `8dfad57`, had failures. Those that were faults in the program were corrected, tests that expected earlier plans were renewed, and the whole run was made again.

Types and lint clean.

Three sets of build plans were exported from the built app and every page was looked at: the five-container home with walls as before (68 pages), the same with nothing in the steel (71), and the home with a workshop (60). The check of the finished PDF finds nothing wrong in any. In the set with nothing in the steel, no wording of a lining screwed or glued to the container is left.

Small faults of wording seen there in build 104. No size or quantity is wrong:

- Corrected after build 104: the table "Geometry check" gave millimetres first, also in plans in feet, and one note on supports began with a small letter.
- Open: Bedroom 2 and Bedroom 3 can change names when the walls change, because the number follows the size.
- Not a fault: the heating table was said to give room areas inside the steel. It gives the finished areas, the same as the plans (measured room by room on the five-container home).

## 5. What stays open

- New homes still start with a lining screwed to the steel. A lining that stands by itself makes rooms narrower, and not every layout fits yet. The owner sees the floor it costs before this changes.
- The frames that would hold the lining, the ceiling, the outer insulation and the cladding without the steel are not designed. They stay "unverified", without quantity and price.
- A design whose roof covering is fastened needs a deck on a frame of its own, or another way to hold it.
- The details sheet is made when asked for and is not in the full package.
- Recessed adhesive battens (D): the fit can be worked out, but no panel offers it.
- Screw patterns, board layout and fire details of tested assemblies are not filled in: they belong to the assembly chosen.
- Nothing is worked out about dew points and drying.
- Pipes: the way of each drain is drawn with a usual fall and kept clear of supports, rails, beams and stairs. Vents and cleanouts are named and not drawn, fittings are counted and not placed, and how each hole through the floor or a wall is made is open: the program lists how many are needed and adds none.
- Wizard: other storeys, other numbers of containers, special bathrooms, a study, or a larger kitchen or living room still get the earlier plan. The full list is in `docs/FIVE-CONTAINER-HOME.md`.
- Targets of the brief that the five-container home does not meet: no pantry room (a cabinet in the kitchen instead) and a kitchen, dining and living area smaller than aimed at (587 of 650 sq ft). Bedrooms 2 and 3, the shared bath and the storage room are up to 2 sq ft short. The queen bed has one long side at the wall and the main bedroom is entered through its dressing room; the owner decided on 2026-12-30 that both stay.
- Three containers: the queen bed of the second bedroom also has one long side at the wall. The owner decided on 2026-12-30 that it stays.
- Four containers: the shared bathroom and the laundry have 42 sq ft each, less than the 55 and 50 aimed at.
- The new plans take more steel out than the earlier ones. Every opening needs an engineer's design.

## 6. Reviews nobody has done

Structural engineer: load path of every free-standing layer, cut openings, bracing, roof frame, foundation. Licensed trades: circuits, box fill, pipe sizes, vents, cleanouts, equipment. Envelope designer for the climate: water, air, vapor and warmth. Maker's data: adhesives, sound, fire. Building department: everything it adopts.

## 7. Files changed

From `6898407` (build 103) to `db5572c`: 125 files, 7,049 lines added, 260 removed. The built app in `apps/web/dist` is not counted. Later commits that only fill in this report are not counted either.

| Part | New | Changed |
|---|---|---|
| Model: layers and how they are held, sound, weatherproofing, wizard, samples | 3 | 12 |
| Geometry: surfaces | 0 | 1 |
| Engine: shell, wall options, holes, sound, backing, checklist, quantities | 11 | 9 |
| Editor commands | 1 | 2 |
| Reports: checks, Auto-Correct, details, build plans, costs, space | 24 | 25 |
| Drawings and 3D view | 0 | 2 |
| App: panels, loading, buttons that hide upper floors in 3D | 4 | 9 |
| Browser tests and stored examples | 2 | 8 |
| Documents, changelog, build script | 5 | 7 |

New and changed count tests as well as program files. The full list: `git diff --name-status 6898407 db5572c -- . ':!apps/web/dist'`.
