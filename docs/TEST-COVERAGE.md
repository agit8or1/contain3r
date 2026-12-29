# What is tested, and on which homes

For section 37 of the owner's directive of 2026-12-29. `tests/unit/test-coverage.test.ts` checks that every file named here exists and holds the words given with it. A test that is not in this table may still exist; what is in it does.

**Homes.** “Every sample” is `SAMPLE_DESIGNS`, “every template” adds each wizard layout on one and two floors and each kind of building (`packages/reports/test/templates.ts`): a new one is in by itself. “Wizard list” is `wizardCombinations()`, chosen answers for every layout, kind, length and number of floors. It is not every combination there could be, and no test claims that.

## Each step

| Step | Homes | Test | Words in it |
|---|---|---|---|
| Made, raw and finished; rooms, geometry, furniture, utilities | every template | `packages/reports/test/template-gate.ts` | `'Made', 'Rooms', 'Geometry'` |
| Finished without an avoidable problem | every sample | `packages/reports/test/generated-samples.test.ts` | `samples are finished homes` |
| Use of the floor | every template | `packages/reports/test/account.test.ts` | `the uses add up to the finished floor` |
| Room to use furniture | every template | `packages/reports/test/operate.test.ts` | `templates()` |
| Auto-Correct, and again | every template | `packages/reports/test/template-gate.ts` | `misdeeds(d, true)` |
| Auto-Correct twice, turned and not | every fourth sample | `packages/reports/test/correct-twice.test.ts` | `i % 4 === 1` |
| Saved, opened again, valid | every template | `packages/reports/test/everywhere.test.ts` | `saved and opened again` |
| Plan, 3D, walkthrough, schedules, quantities agree | every template | `packages/reports/test/everywhere.test.ts` | `the same home everywhere` |
| PDF, material, costs | every template | `packages/reports/test/template-gate.ts` | `'PDF', 'Materials', 'Costs'` |
| Every home goes through the space engine | every sample, layout and kind | `packages/reports/test/every-home-optimized.test.ts` | `every home goes through the space engine` |

## The wizard

| What | Homes | Test | Words in it |
|---|---|---|---|
| Rooms and containers as asked, same answers same home, nothing hanging, nothing that cannot work | wizard list: every 16th on each run, all with `MATRIX=all` | `packages/reports/test/wizard-matrix.test.ts` | `i % 16 === 0` |
| Every pair of answers and construction choices | a quarter on each run, all with `PAIRS=all` | `packages/reports/test/pairwise.test.ts` | `PAIRS === 'all'` |
| Every layout and kind, finished | chosen | `packages/reports/test/generated-wizard.test.ts` | `wizard homes are finished homes` |
| Decks, porches and yards | wizard list | `packages/model/test/wizard-outdoor.test.ts` | `in every combination` |
| Answers that cannot be built | five | `packages/reports/test/named-homes.test.ts` | `answers that cannot be built` |
| Made at random, the same each time | a few on each run, more with `RANDOM_DESIGNS` | `packages/reports/test/random-designs.test.ts` | `the same seed is the same design` |

## Cases the directive names

| Case | Test | Words in it |
|---|---|---|
| E-shaped three-bedroom home, long houses | every step above | |
| Six-container courtyard home | `packages/reports/test/courtyard-sizes.test.ts` | `courtyard-six` |
| Ten-container courtyard home, pinwheel homes, oversized hallways | `packages/reports/test/efficiency.test.ts` | `'pinwheel-eight', 'courtyard-ten'` |
| Narrow bedrooms; queen with dresser; king with window; twin with storage; kitchens with an island | `packages/reports/test/named-homes.test.ts` | `a queen bed and a dresser` |
| Stairs and landings on several floors | `packages/reports/test/named-homes.test.ts` | `stairs in homes of several floors` |
| Requested empty rooms | `packages/reports/test/generated-wizard.test.ts` | `a room the owner wants open stays empty` |
| Rotated homes | `packages/reports/test/turned.test.ts` | `a home turned a quarter` |
| Mirrored homes | `packages/reports/test/mirrored.test.ts` | `a home and its mirror image` |
| Excessive container quantities | `packages/reports/test/named-homes.test.ts` | `containers: 400` |
| Locked objects | `packages/reports/test/locked-rooms.test.ts` | `no correction changes it` |
| Existing owner projects | `packages/reports/test/courtyard-r2.test.ts` | `the courtyard home of export R2` |

## Not covered

- Wizard answers outside the list and outside the pairs: three or more unusual choices together are met by chance only.
- A wing turned or mirrored on its own: whole homes are, and the layouts themselves hold wings each way.
- How a home looks: that is section 38, done by eye.
