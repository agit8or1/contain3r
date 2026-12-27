# Whole-house validation, layout and plans: checklist

Progress on [the owner's directive of 2026-12-27 in 32 sections](requirements/WHOLE-HOUSE-VALIDATION-DIRECTIVE-2026-12-27.md), which came from testing
a six-container courtyard home. Its exact words decide. Work on the 35 phases goes on in [AUTOCORRECT-CHECKLIST.md](AUTOCORRECT-CHECKLIST.md);
where both ask for the same, it is built once and noted in both.

- **Pending**, **In progress**, **Tested**, **Verified**, **Blocked**: as in that checklist. A section is Tested only when every item in it is.
- Line: two lines of work run side by side. A: rooms, routes, layouts. B: systems, plans, costs. -: not shared out yet.

| # | Section | Line | Status | What works, and what is missing |
|---|---|---|---|---|
| 1 | Replace object-only auto correct with whole-house validation | A | Pending |  |
| 2 | Fix room detection and classification | A | Pending |  |
| 3 | Implement real indoor circulation validation | A | Pending |  |
| 4 | Improve bedroom and privacy design | A | Pending |  |
| 5 | Fix bathroom generation and validation | B | In progress | Bathroom basins are counted by room and a kitchen sink is none of them. Open: utility, laundry and bar sinks as types, combined tub and shower, fixture groups, a proposed basin, the second bathroom. |
| 6 | Improve structural awareness | - | Pending |  |
| 7 | Foundation and site coordination | - | Pending |  |
| 8 | Plumbing routing and coordination | B | Pending |  |
| 9 | Electrical and equipment coordination | B | In progress | A device without a circuit, or a water heater without a supply, keeps the electrical check from passing. Open: an equipment record with energy type, voltage and clearances; the same answer in the estimate and every schedule. |
| 10 | Hvac, insulation and building envelope | B | In progress | Rooms served and not served, exhaust and condensate ends, measures for a load calculation. Open: envelope options, service cavities, thermal bridges. |
| 11 | Fix auto correct history and reporting | B | In progress | Each entry holds the parts, their places before and after, the changes, the state and what is still open. Open: cost of each step of a run, undo of one entry. |
| 12 | Improve floor plan and blueprint presentation | B | In progress | 3/8 in scale, upright sheets, landscaping on a sheet of its own. Open: other paper sizes, enlarged details, match lines, collision test for all lettering (two switches side by side still print over each other). |
| 13 | Reduce pdf bloat | B | In progress | Same design, same content: 81 → 63 pages (20 drawings in both). Profiles, summary, notes apart, bookmarks by part, sheets named with their page; `build-plans.spec.ts` checks page use and every bookmark. Open: the same openings are listed in three schedules, engineering points in three lists; the revision is on the cover, not on each sheet. |
| 14 | Improve estimate accuracy | B | Pending |  |
| 15 | Add design health dashboard | - | Pending |  |
| 16 | Improve the six-container courtyard template | A | Pending |  |
| 17 | Automated testing and regression prevention | - | Pending |  |
| 18 | Final acceptance requirements | - | Pending |  |
| 19 | Intelligent whole-house layout optimization | A | Pending |  |
| 20 | Preserve original design intent | A | Pending |  |
| 21 | Architectural practicality and livability | A | Pending |  |
| 22 | Furniture delivery and equipment replacement | A | Pending |  |
| 23 | Maintenance and service access | B | Pending |  |
| 24 | Natural lighting, ventilation and energy efficiency | B | Pending |  |
| 25 | Roof, waterproofing and drainage coordination | B | Pending |  |
| 26 | Accessibility and aging-in-place options | A | Pending |  |
| 27 | Auto correct preview and version control | A | Pending |  |
| 28 | Prevent false positives and false passes | B | Pending |  |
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
