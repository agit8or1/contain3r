# Architectural design: checklist

The owner's directive of 2026-12-29, 40 sections: [ARCHITECTURAL-DESIGN-DIRECTIVE-2026-12-29.md](requirements/ARCHITECTURAL-DESIGN-DIRECTIVE-2026-12-29.md).
It goes on from the space-planning directive of 2026-12-28 ([checklist](SPACE-PLANNING-CHECKLIST.md)) and uses the same engine,
`packages/reports/src/space/`; there is no second one. Marks: `[x]` built and tested, `[~]` partly, `[ ]` not started.
A row gets its `[x]` only with evidence: a test, a measurement or a plan somebody looked at. "Before" is version 1.0.0, build 100 (2c36c34).

| # | Section | State | Evidence, and what is missing |
|---|---|---|---|
| 1 | Audit and baseline | [~] | `npm run audit:designs` measures every home; causes below. Missing: the before-and-after table. |
| 2 | Every design covered | [~] | `packages/reports/test/templates.ts` finds samples, layouts and kinds of building through their own lists; a home that cannot be measured fails the audit. Missing: the inventory with a state for each. |
| 3 | One engine | [~] | `space/`; the layouts of the wizard draw their rooms from the same kits as the samples (`wizard-rooms.ts`, `row-homes.ts`). |
| 4 | Floor accounting | [~] | `space/floor.ts` has every part of a floor once. Missing: storage, utility, stairs and floor nobody can reach as kinds of their own; a test that the kinds add up to the finished floor of every home. |
| 5 | Targets | [ ] | Halls: 8, 12, 15, 20 %. Floor of no use: 3, 5, 10 %. For each floor and the whole home, with reasons for exceptions. |
| 6 | No containers that are only halls | [~] | Halls of 3 ft 9 in beside rooms in L, T, Z, U, H, E. Missing: wings with a short hall in the middle; line, square, pinwheel; upper floors. |
| 7 | Room allocation | [~] | `stretches()`: corners go to rooms. Missing: sharing out by need instead of 900 mm for each bedroom. |
| 8 | Rooms sized by their furniture | [~] | Kits. |
| 9 | The whole house together | [~] | `recover.ts` changes a wall, a door and a bed together. |
| 10 | E-shaped home | [ ] | Three alternatives compared, the best drawn, optional ones measured. |
| 11 | Every sample redesigned | [~] | Drawn on this branch, not final. Container count, rooms and identity stay; every sample stays on the list. |
| 12 | Every wizard layout | [ ] | |
| 13 | Windows and furniture together | [ ] | |
| 14 | Bedrooms | [~] | `arrangeBedroom` compares arrangements. |
| 15 | Room to use furniture | [~] | `space/fit.ts`, 21 kinds. Missing: drawers, window access. |
| 16 | Anchoring and direction | [ ] | |
| 17 | Living rooms | [ ] | The loveseat put in every hall goes. |
| 18 | Kitchen and dining | [~] | |
| 19 | Bathroom and laundry | [~] | Laundry in the bathroom on the hall, one floor. |
| 20 | Storage and services | [~] | `checks/storage.ts`. |
| 21 | Neighbours and privacy | [~] | `space/near.ts`. |
| 22 | Ways on foot | [~] | `checks/ways.ts`, `blocked.ts`. |
| 23 | Several floors | [ ] | |
| 24 | Structure | [~] | `checks/steel.ts`; steel cut away counts in the score. |
| 25 | Daylight and views | [~] | |
| 26 | Several candidates | [~] | Optimize Design, ten goals. |
| 27 | Score | [~] | `space/score.ts`, 0 to 100 with reasons. Missing: the shares of this directive, bands, each room and floor, reasons below 85. |
| 28 | Fewer containers, cost | [~] | `wizard-wishes.ts`. |
| 29 | Furnishing empty rooms | [ ] | |
| 30 | Auto-Correct, six levels | [~] | Three levels and whole new plans. |
| 31 | Corrections as a whole | [~] | |
| 32 | The owner's design protected | [~] | Preview, choose, undo, locks. Missing: protecting a part of the plan. |
| 33 | Wizard preferences | [~] | "Your wishes". |
| 34 | Alternatives in the wizard | [ ] | |
| 35 | Overlay | [~] | Checks → Use of the floor. |
| 36 | The same everywhere | [ ] | |
| 37 | Tests | [ ] | |
| 38 | Looked at | [ ] | Every plan, each floor, 2D and 3D. |
| 39 | Speed and gates | [~] | `audit:designs`. |
| 40 | Final report | [ ] | |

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
