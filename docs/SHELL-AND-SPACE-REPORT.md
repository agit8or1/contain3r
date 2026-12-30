# Shell, walls and usable space: report

Answers section 7 of `docs/requirements/SHELL-AND-SPACE-DIRECTIVE-2026-12-30.md`. **Outline: every place marked "to measure" is filled in on the final version, after the full test run.** Nothing here is an engineering approval, a permit or a statement of code compliance.

Released before this work: build 103 (`6898407`). This work is not deployed and not pushed. Saved designs are not changed by it.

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

Five 40 ft high cubes side by side. "Baseline" is what the brief quotes from build 102. The last column is `shellReport()` on the final version.

| | Baseline (brief) | New plan, walls as before | New plan, nothing in the steel |
|---|---|---|---|
| Finished floor | 1,480.1 sq ft | to measure | to measure |
| Great room | 783.5 | to measure | to measure |
| Theater | 178.8 | to measure | to measure |
| Laundry; each bath | 86.5 | to measure | to measure |
| Bedrooms | 86.5 / 85.8 / 85.8 | to measure | to measure |
| Storage | one closet | to measure | to measure |
| Seats to sit together | to measure | to measure | to measure |
| Floor taken back from empty middle | n/a | to measure | to measure |
| Edges of steel cut | to measure | to measure | to measure |
| Screws into the steel | 1,590 | to measure | to measure |
| Adhesive bead | 2,120 ft | to measure | to measure |
| Supports without a document | to measure | to measure | to measure |
| Wall drains too thick for their wall | to measure | to measure | to measure |
| Cost, averages | to measure | to measure | to measure |

Cost on published averages. What holds the layers without the steel has no quantity and no price, so the last column is lower than the real cost.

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

PDFs looked at sheet by sheet: to fill in.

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
