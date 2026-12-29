# Report on the whole-house and auto-correct work

State of 2026-12-29, after build 98, v1.0.0. Work goes on: this report is brought up to date with each build,
and it is final only when it says so here. The rows behind it, each with its test or its gap, are in
[AUTOCORRECT-CHECKLIST.md](AUTOCORRECT-CHECKLIST.md), [WHOLE-HOUSE-CHECKLIST.md](WHOLE-HOUSE-CHECKLIST.md) and
[SPACE-PLANNING-CHECKLIST.md](SPACE-PLANNING-CHECKLIST.md).

Contain3r makes preliminary plans. Nothing in it is engineering, a permit approval or a statement that a home meets a code.

## Root causes

| What was wrong | Why | What was done |
|---|---|---|
| Corrections solved one thing and broke another | Each item was looked at alone | Every correction is made on a copy, the whole home is checked again, and it is offered only when nothing new is wrong (`checks/correct.ts`, `correct-all.ts`) |
| Rooms had wrong names and uses | One piece of furniture decided | Everything in a room decides, and a use the owner chose comes first (`engine/src/room-use.ts`, `snapshot.ts`) |
| Rooms counted as reachable that were not | Walks outdoors counted as indoor ones | Indoor and outdoor ways are apart (`render3d/src/routes.ts`) |
| Homes of the wizard and the samples came with problems | They were shown as drawn, unchecked | One pipeline finishes, checks and corrects each of them (`checks/generate.ts`, `npm run gate:templates`) |
| Costs looked complete and were not | What has no price was silent | Counted, provisional and unpriced parts are apart, and what is left out is named (`costs.ts`) |
| Results were stated as facts | Planning values and code rules looked alike | Each finding has its source, how it was measured and whether a person compared the rule (`checks/findings.ts`, [CHECK-RULES.md](CHECK-RULES.md)) |

## The reference home

Counts, costs, corrections, floor plans before and after, and what is left: [REFERENCE-HOME.md](REFERENCE-HOME.md). In short:
what will not work goes from 3 to 0, what should be looked at from 9 to 4. The estimate from published averages rises from
$289,850 to $330,678, because the first plan had left out outlets, lights, heating, hot water and fans. The four that stay need the
owner to change the layout. An updated PDF of the home from the final build is still to be added.

## What works

| Part | State | Where |
|---|---|---|
| Whole-home checks, one status for each part | works, tested | `checks/findings.ts`, `health.ts` |
| Corrections with preview, cost, undo and locks | works, tested | `checks/correct.ts`, `take-back.test.ts`, `locked-rooms.test.ts` |
| Optimize Design: other plans for the same wishes | works, tested | `checks/optimize.ts`, `goals.ts` |
| Better use of the floor | works for bedrooms, one change at a time | `reports/src/space/` |
| Electrical, water, heating and air layouts | preliminary layouts, tested; no sizes | `engine/src/electrical.ts`, `plumbing.ts`, `hvac.ts` |
| Conflicts between trades | works, tested; ceiling framing is not in the drawing | `checks/conflicts.ts` |
| Building it: transport, crane, order, deliveries | works, tested; weights and method are for the companies | `checks/feasibility.ts`, `delivery.ts` |
| Materials, cutting plans, costs | works, tested; averages of published prices, not a quote | `engine/src/takeoff2/`, `sheets.ts`, `costs.ts` |
| Plans as PDF | works, tested; ceiling plans with lights are made when ticked | `buildplans.ts` |
| Building code | screening only: every rule is a draft until a person compared it | `checks/code.ts` |

## Limits

- Keeping steel leaves the short end walls between two wings open; the long ones stay behind partitions and open at doors.
- Furniture and containers turn by quarter turns only. Items are boxes of their real size.
- Findings are worked out anew after each change.
- The inside finish is one published sum, so a cheaper floor does not lower the estimate.
- A central heating system has no published rate on record, and is named as not in the total.
- The way in to the site and the place of the crane are entered, not measured.
- Pages are compared with stored pictures for one home; the other homes are checked by text and geometry.

## Decisions for people

- An engineer: every opening in container steel, beams where walls were removed, supports, tie-downs, wind and soil.
- Licensed trades: loads and sizes of heating and cooling, panel and circuits, drains, vents and gas.
- A person who compares the draft rules with the adopted code. Electrical protection (GFCI, AFCI) waits for the adopted
  electrical code, which is not held here.
- The owner: the site, the foundation, electric or gas, products, and the layout changes named above.

## Tests

| Run | On | Result |
|---|---|---|
| Unit tests | build 98, `2bcc480` | 11,725 passed, 2 failed, 1 skipped: a function name taken for a maker of designs (renamed), and pinwheel-sixteen over its 240 s on a busy machine |
| Template gate | build 98, `2bcc480` | 71 of 71 |
| Browser tests, 3D included | build 98, `2bcc480` | 273 passed, 2 failed, 21 skipped: two sets of plans have one page more than the stored pictures; the pages were looked at and stored |
| Audit | build 98, `2bcc480` | 27 passed, 0 failed, 6 for information |
| Run again after that | `91d4247` | all 41 samples, pinwheel-sixteen among them, within the same limit on a machine with less to do; the test on makers of designs passed |
| 3D unit tests | `b62cb11` | 8,516 passed |
| Browser: panels, checks, plans, pictures, 3D | `aad3c2c` | passed; three 3D tests only alone, on a machine that was busy |

## Commits

`git log --oneline v1.0.0..` lists them. [CHANGELOG.md](../CHANGELOG.md) says what each build changed for those who use the program.
