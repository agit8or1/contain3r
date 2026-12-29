# Space planning: checklist

The owner's directive of 2026-12-28, 26 sections: [SPACE-PLANNING-DIRECTIVE-2026-12-28.md](requirements/SPACE-PLANNING-DIRECTIVE-2026-12-28.md).
One engine does all of it: `packages/reports/src/space/`. Marks: `[x]` built and tested, `[~]` partly, `[ ]` not started.

| # | Section | State | Where, and what is missing |
|---|---|---|---|
| 1 | Ten-container home as the test case | [~] | Measured and improved (below); four of its six bedrooms, one of them much. |
| 2 | One central engine | [~] | Measures, score and recovery work on finished floors of any design. Every template and wizard home goes through it (row 23), and so do the new plans that Optimize Design shows (it compares them without it, then keeps the better floor where at most a tenth of what was chosen is lost). Auto-Correct does not call it yet. |
| 3 | Room sizes | [x] | `space-brief.ts`, `targets.ts`: comfort ranges in the project file, scaled by people and by compact, comfortable, generous; own ranges win. Least and comfortable values are kept apart and never called code. No screen for them yet (21). |
| 4 | Wasted space | [~] | `floor.ts`: ends of halls, corners, halls wider than needed, floor beyond the room's generous size, rooms without a use; every part of the floor once. Missing: needless loops, doubled rooms, space under stairs, cost and structural effect of each area. |
| 5 | Recovery | [~] | `recover.ts`: furniture stood another way, closets, interior walls moved (with the walls beside them, clear of stairs and windows), a TV with its seats, beds exchanged, inside doors moved along their wall where that beats leaving them. Tried 2026-12-29: inside walls around the washer and dryer where they stand. In none of the ten open laundries of the templates and wizard homes looked at does that work without a bedroom, the way outdoors or a window behind it; the machines would have to move. Missing: such rooms with the machines moved, and pantry, linen and mud rooms made out of spare floor. |
| 6 | Rooms over several containers | [~] | Bedrooms grow over the line of joined containers; things may stand across it. Missing: opening a steel wall for a room. |
| 7 | Furniture fit | [~] | `fit.ts`: free floor beside and before 21 kinds of items, in three states. Missing: drawers, window access, sizes the library does not have (California king, sectional). |
| 8 | People | [~] | Adults, children, guests; read from the beds when not said. Missing: pets, entertaining, work from home, renting. |
| 9 | Neighbours and privacy | [x] | `near.ts`: weighted wishes measured on foot through the home's doors. |
| 10 | Getting around | [~] | Share, width and length of halls, rooms reached outdoors. Walks between all rooms exist in the design check and are not in the score. |
| 11 | Several floors | [~] | An upper floor in parts that are joined only over the floor below is found, with the way on foot (`floor-parts.ts`, `livable.split-floor`). Offered, never done unasked: one more container on top of one that stands below, open to both parts, with the way before and after, what it adds and what is still for an engineer (`floor-parts.test.ts`). Landings and headroom of stairs are measured (`stair-space.ts`), rooms over rooms with pipes in the plumbing checks. The same by a covered deck on that roof with a door into both parts: outdoors, no container more. Walks follow the floor of a room, round a courtyard (`indoor-way.ts`). Missing: all ways side by side in one table with their cost, and a shared landing, one stair in the middle and moved upper containers among them; a bridge without a container under it is not drawn, that is for an engineer. |
| 12 | Courtyards | [~] | Wizard, U-shape and square: the courtyard is 8 ft narrower to 8 ft wider than usual, foot by foot (`courtyardWidths`, `wizard-shapes.ts`); the garden door of the front wing moves clear of the wings and the stair, or is left out on two floors with the narrowest. The same containers and rooms whatever the width, and the choice is kept with the design. Areas in the plans: courtyards, decks and patios, patios, roof terraces, separate roofs, ground covered, gross floor area, and site coverage where the lot size is entered (`courtyards.test.ts`, `wizard-courtyard.spec.ts`). Missing: other courtyard sizes for a home that is already drawn, the depth of a courtyard, the pinwheel and the E-shape, and plans for a pool or a garden courtyard. |
| 13 | Storage | [x] | Measured for the people who live there; what nobody can stand before is not counted; places for a pantry, clothes, coats and linen are found and checked (`checks/storage.ts`, `storage.test.ts`, `space.spec.ts`). Rails, shelves and drawers of each piece, as is usual for its size, and whether there is a room for tools, bicycles and seasonal things, with a door to the outside. No garage or shed is drawn by the program. |
| 14 | Kitchen and bathroom | [x] | Clearances are measured; the design check has counters, ways, doors, bins, room at an island, people crossing before the stove, a counter by the refrigerator, a toilet in view, two people at work at once, a wall for a towel near the shower, gaps nobody can clean (`livability.ts`, `storage.test.ts`). |
| 15 | Systems and cost | [~] | Pipe for each room with water and steel cut away count in the score. |
| 16 | Score | [x] | `score.ts`: 0 to 100 with each missing point in words, shares to set, what has to be solved listed apart from it. |
| 17 | Several plans | [~] | Optimize Design → One plan for each goal: ten goals, A to J (`checks/goals.ts`, `goals.test.ts`, `optimize.spec.ts`). Every plan is made, finished and checked in full; what fails is left out with the reason. Plans are told apart by where their rooms are, turned or mirrored alike, or by a quarter less steel cut; one plan can be the best for several goals, and goals the design serves best are named. A seed decides which other arrangements are tried besides the ten layouts (a larger living room, more containers, bedrooms in the other order). Missing: moved stairs, doors moved for a plan of its own, and layouts outside the wizard's ten shapes. A small home often has only one or two real alternatives of its size. |
| 18 | Auto-Correct | [~] | Checks → Auto-Correct and improve: problems first, then rooms, storage places and shorter steel openings, in three levels and ten kinds to choose, each change shown and left out on its own (`checks/space-steps.ts`, `SpaceContent.tsx`); whole new plans (level 4) are Optimize Design. Fixtures of bathrooms and laundries nearer to other pipes are the ninth kind, in the third level (`shared-pipes.ts`, `shared-pipes.test.ts`). Kitchen counter is the tenth, also in the third level (`moreCounter` in `correct.ts`, `more-counter.test.ts`). Missing: stairs as a kind of their own. |
| 19 | Heatmap | [x] | Checks → Use of the floor: seven colours with letters, on the plan and in 3D, each switched on its own; size, reason, ideas and “leave it on purpose” for the area clicked (`checks/space-map.ts`, `tests/e2e/space.spec.ts`). The area's share of the estimate, and “Look for a better use of this part”, which chooses only the changes made there (`stepsAt`). |
| 20 | Before and after | [x] | Side by side with marked changes, score by part, floor, halls, storage, steel, cost and rooms; each change taken or left out and checked again; tried, applied in one undo step or kept as an alternative (`space-map.test.ts`, `space.spec.ts`). Turning circles and the narrowest door; the comparison as a PDF with both plans and pictures (`spaceComparison`). |
| 21 | Wizard | [~] | “Your wishes”: people, rooms to match, priorities, seats, storage, lot, containers, storeys, budget; other homes for the same rooms when a limit is not kept (`wizard-wishes.ts`, `wizard-wishes.test.ts`, `wizard-wishes.spec.ts`). Bedroom sizes of one's own are kept in the brief and compared with the finished rooms; “Separate rooms” keeps the steel between kitchen, dining and living. The space engine runs before the home opens. Missing: bedroom sizes and a closed plan given to the layout itself. |
| 22 | One source of truth | [~] | Every step is made on a copy, checked in full and kept only when nothing new is wrong. |
| 23 | Every design and template | [~] | `finishHome` runs the engine on every template and wizard home before anyone sees it; `every-home-optimized.test.ts` finds them through their own lists and fails if one goes round it. Buildings without bedrooms are not judged as homes. The bed of a small room and the wall of a larger one can change together, when no single change is left (large residence: the king bed gets 142 sq ft in place of 86). |
| 24 | Speed | [~] | Runs in a background worker with progress, ways looked at and the best score; it can be stopped, or ended with the best found so far; 15 seconds, 1 minute or no limit. Homes the program makes get at most 160 ways, a count and not a time, so the result is the same on every machine. Missing: an estimate of the work that is left. |
| 25 | Acceptance | [ ] | |
| 26 | Limits said honestly | [x] | Below. |

## The ten-container home

The great room really is one room of 1,375 sq ft: its walls are found correctly, over six joined containers. Of its floor
266 sq ft are halls and 369 sq ft are in no use; 147 sq ft of that is more than the room needs for seven people.
The bedrooms are what is wrong: five of six are 86 sq ft, the king bed of the primary bedroom has 6 in at one side,
and no room is wider than one container, though the containers beside them are joined.

What recovery makes of it (2026-12-29, `in-the-way.test.ts`; every plan looked at): the bedroom with the king bed has 161 sq ft,
the others 127, 93, 93, 86 and 86. All six together have about 19 % more floor. The score goes from 71.5 to 75.8, and its part for
getting around from 79 to 73. In build 93 it was 30 % more floor, at the price of a passage too narrow at the head of the stairs
(getting around fell to 54): no step may narrow a hall like that any more. Two bedrooms stay at 86 sq ft: one is shut in by a bathroom, the other by the stairs. A window goes
along its own wall where a moved wall would end on it: same size, same room; outer doors stay.

Looking at the plans showed what scores and checks had let through: walls at the head of the stairs, against a window and in
the middle of a door, and a sofa in the air beside the upper floor. These four are rules of the design check now, for every
design. The engine also leaves alone what has pipes behind it, and does not give a bedroom the outside door of a shared room.

## Limits

- All distances and sizes are planning values of this program or the owner's. The score is no statement about safety, a code or the structure.
- A wing one container wide stays that wide: a queen bed there has at most 15 in at each side, a king bed about 7 in.
- Recovery changes bedrooms only. Of two changes at once it looks only at exchanged beds with a moved wall, at most 60 ways in a home; other pairs are not found.
- Floor under a joint of two containers is taken as levelled; the bottom rails stand about ½ in higher than the plywood there.
