# Architectural design: checklist

The owner's directive of 2026-12-29, 40 sections: [ARCHITECTURAL-DESIGN-DIRECTIVE-2026-12-29.md](requirements/ARCHITECTURAL-DESIGN-DIRECTIVE-2026-12-29.md).
It goes on from the space-planning directive of 2026-12-28 ([checklist](SPACE-PLANNING-CHECKLIST.md)) and uses the same engine,
`packages/reports/src/space/`; there is no second one. Marks: `[x]` built and tested, `[~]` partly, `[ ]` not started.
A row gets its `[x]` only with evidence: a test, a measurement or a plan somebody looked at. "Before" is version 1.0.0, build 100 (2c36c34).

| # | Section | State | Evidence, and what is missing |
|---|---|---|---|
| 1 | Audit and baseline | [x] | `npm run audit:designs`; build 100 is kept in `docs/audit/designs-build-100.json`: 71 homes, none skipped. 41 samples: halls 10.0 %, floor of no use 11.6 %, score 76.2. 30 wizard homes: 25.2 %, 9.1 %, 77.0. Causes below. |
| 2 | Every design covered | [~] | `packages/reports/test/templates.ts` finds samples, layouts and kinds of building through their own lists; a home that cannot be measured fails the audit. Missing: the inventory with a state for each. |
| 3 | One engine | [~] | `space/`; the layouts of the wizard draw their rooms from the same kits as the samples (`wizard-rooms.ts`, `row-homes.ts`). |
| 4 | Floor accounting | [~] | `space/floor.ts` has every part of a floor once; `space/account.ts` adds it up by use: living, bedrooms, kitchen, bathrooms, storage, laundry and equipment, hallways, ways through rooms, stairs and landings, free without a use, too narrow, out of reach. Checked on every home the program offers against the finished floor (`account.test.ts`). Furniture, free floor to use things and outdoor areas stand beside it. |
| 5 | Targets | [~] | `space/efficiency.ts`, `efficiency.test.ts`: the bands of the directive for each floor and the whole home, with reasons from the design. A sofa put into a hall does not make the hall smaller (it did in the measure of the floor: 12.7 % to 3.9 % in the pinwheel home). Missing: shown in the app; other kinds of buildings. |
| 6 | No containers that are only halls | [~] | Hall 3 ft 9 in beside rooms; it stops at a room across the end of the wing; upstairs the end behind the stairs is a room; between plans of the same size the one with fewer bare halls. One floor, 27 combinations: halls 15 %, no use 14 % on average. Missing: two and three floors with few rooms (29 % and 40 % no use), pinwheel, square, side by side. |
| 7 | Room allocation | [~] | `settle()`: bedrooms by a bathroom, laundry by other water, spare length evened out, leftovers as laundry, dressing room or pantry; the same result every time. Missing: requested room sizes, daylight. |
| 8 | Rooms sized by their furniture | [~] | Kits. |
| 9 | The whole house together | [~] | `recover.ts` changes a wall, a door and a bed together. |
| 10 | E-shaped home | [~] | Alternative B is drawn (living and dining between the courtyards, main suite in one wing, two bedrooms in the other): halls 15 to 11 %, floor of no use 39 to 25 %, score 66 to 79, bedrooms 103, 91, 91 to 196, 252, 172 sq ft. Eight containers are more than its rooms need; the version with fewer is still to be measured. Missing: A and C, pictures. |
| 11 | Every sample redesigned | [~] | Every sample of build 100 is on the list, none skipped. The last three, `pinwheel-sixteen`, `courtyard-ten` and `three-storey-terrace`, are drawn anew. Open: the full drawing tests, and the look at every floor in plan and 3D. The number of containers differs from build 100 in six samples: l-shaped, three-bedroom, great-room-spa 3 to 4, spa-retreat 5 to 6, entertainer-two-storey 8 to 9 (a main suite), l-shaped-long-wings 8 to 6; the owner agreed on 2026-12-29. |
| 12 | Every wizard layout | [ ] | |
| 13 | Windows and furniture together | [ ] | |
| 14 | Bedrooms | [~] | `arrangeBedroom` compares arrangements. |
| 15 | Room to use furniture | [~] | `space/fit.ts`, 21 kinds; `space/operate.ts`: drawers, cabinet and appliance doors, chairs, seats, beds, service, door swing and reach to windows, each as an area of its own (`operate.test.ts`). The owner can enter 13 distances of their own (`Design.useDistances`, `use-distances.test.ts`); areas, fit, score and advice go by them; room for service stays with the manual of the product. Missing: the score knows comfortable, tight and too little, not how much is missing. |
| 16 | Anchoring and direction | [~] | `withoutBack` in `checks/livability.ts`, advice `livable.backs` with a correction, `backs.test.ts`: beds, dressers and basins have a wall or a cabinet behind them in every sample. Of about 220 homes tried, 2 wizard homes with a king bed at an end window still get the advice. A swapped basin keeps its direction. Advice `livable.glare` and `livable.tall-free`; in 109 televisions of about 110 homes each has a seat before it, 1.5 to 4 m away. Missing: 15 samples with a window across from the television or behind the desk, to be turned where there is a better place; bookcases before windows, a look at the direction of every piece in 3D. |
| 17 | Living rooms | [~] | No loveseat in halls any more; one seating group round a television; a reading corner at a window. Missing: `furnishEmptyRooms`, the older samples. |
| 18 | Kitchen and dining | [~] | |
| 19 | Bathroom and laundry | [~] | Laundry in the bathroom on the hall, one floor. |
| 20 | Storage and services | [~] | `checks/storage.ts`. |
| 21 | Neighbours and privacy | [~] | `space/near.ts`. |
| 22 | Ways on foot | [~] | `checks/ways.ts`, `blocked.ts`. |
| 23 | Several floors | [ ] | |
| 24 | Structure | [~] | `checks/steel.ts`; steel cut away counts in the score. |
| 25 | Daylight and views | [~] | |
| 26 | Several candidates | [~] | Optimize Design, ten goals. |
| 27 | Score | [~] | `space/score.ts`: the shares of the directive (storage 3 and pipes 2 for "storage and services"; "accessibility and movement" is getting around: narrow halls and doors, door swings, rooms reached outdoors), four bands, each storey and room, points by how much room is missing. Homes of build 100 are measured on the same scale for the comparison. Missing: other kinds of buildings, the list of reasons below 85. |
| 28 | Fewer containers, cost | [~] | `wizard-wishes.ts`. |
| 29 | Furnishing empty rooms | [ ] | |
| 30 | Auto-Correct, six levels | [~] | Three levels and whole new plans. |
| 31 | Corrections as a whole | [~] | |
| 32 | The owner's design protected | [~] | Preview, choose, undo, locks. Missing: protecting a part of the plan. |
| 33 | Wizard preferences | [~] | "Your wishes". |
| 34 | Alternatives in the wizard | [~] | Done: "Shorter wings" (L, T, U, E): 20 ft wings where the rooms fit, the same rooms and number of containers; `short-wings.test.ts`, 16 homes. Raw plans, floor without a use, two storeys and two bedrooms: L 27 to 12 %, T 19 to 2 %, U 45 to 24 %, E 36 to 22 %. To do: Z and H, and homes to compare side by side. |
| 35 | Overlay | [~] | Checks → Use of the floor: eight layers with a letter each, one room alone, the size of a place, what the floor is for by storey, compared with kept figures (`space-map.test.ts`, `space.spec.ts`). Looked at on the plan, two samples, and in 3D, one. A clicked area leads to a better use of it, a red problem to its line in the list with the correction. |
| 36 | The same everywhere | [~] | `everywhere.test.ts`, every sample and wizard home: place and size of furniture, doors and containers on the plan and in 3D, room areas, walkthrough, room views, schedules, quantities, and a file saved and opened again; it notices a view that is not up to date. The words of the samples agree with their homes. The finished PDF is read back by `pdf-inspect.ts` in the template gate. Samples are made by the program each time, no picture of them is stored in it. Missing: pictures of the README made again after the last change of the samples. |
| 37 | Tests | [~] | `efficiency.test.ts`; `layout-matrix.ts` looks at 81 combinations in a minute (no test yet). `docs/TEST-COVERAGE.md` says what is tested on which homes. New: `wizard-matrix.test.ts` (all 1,571 of the wizard list looked at once, on 584a685; the 37 homes with a fault pass after their correction), `named-homes.test.ts`, `everywhere.test.ts`. All 1,571 again on 2026-12-30, in 40 parts on 61a062a, the later parts with the outdoor unit correction of b022ccf: 1,567 passed; one had no outdoor unit (corrected), three homes of 24 containers passed the limit of 120 s (now 600 s). These four pass on 48ed122, the three large ones in 99 to 118 s each. The others were not run again after b022ccf, which acts only where no wall is free. Open: the island of `three-storey-terrace`. |
| 38 | Looked at | [~] | All 51 samples, 70 floors, looked at on 8539fa7 in plan and in 3D with the roof off (devices left out), and the 59 PDF pages of `courtyard-six`. Corrected from it: what is behind a wall counted as within reach; refrigerant lines across a courtyard; walk-in closets without a name. The samples on the list of 2026-12-30 were redrawn; the 32 that changed were looked at again on b4f5e66, finished, as the app opens them: no new fault to the eye. Open: the closet of Bedroom 2 in `e-shaped-three-bedroom` (275 mm before a fifth of its front), kitchens without a counter in three small homes, bedrooms without a closet in four, a gym without equipment (none in the catalog), and the three samples that wait for the owner's answer on their container counts. The wizard homes were tested, not looked at one by one. |
| 39 | Speed and gates | [~] | `audit:designs`. |
| 40 | Final report | [~] | [Report](ARCHITECTURAL-DESIGN-REPORT.md): every sample before and after with pictures, why 21 are below 85, wizard homes, Auto-Correct, tests, times and changed files. Missing: the owner’s answer on the container counts of three samples; furniture and window faults corrected, counted for each sample. |

Also asked for by the owner on the same day: a change wizard for an existing design, with Undo; storage containers and a secure room (branch `feature/storage-units`, done).

## Why the old plans waste floor

- `wizard-shapes.ts`: a wing is a whole container as a hall with one container of rooms beside it. That is half of each wing before a room is drawn.
- `stretches()`: a bedroom may grow by 900 mm; what is left after that is an "open area".
- `buildShape()` puts a loveseat into every hall, and `furnishEmptyRooms()` puts seats, desks and shelves into large rooms by how many things stand in them.
- A hall 3 ft 9 in wide beside one row of rooms is still a quarter of a wing two containers wide: the hall has to be short too, with rooms across the full width at the end of the wing.

## Rules that stay

- No fewer rooms, baths or beds and no smaller bed without saying so. No furniture to raise a score. What is locked stays.
- The same design gives the same result on every machine: work is limited by a count, not by time.
- A target that cannot be met is reported with the reason. A score is no statement about safety, a code or the structure.
- No release, no deployment and no change to saved designs without the owner's separate yes.
