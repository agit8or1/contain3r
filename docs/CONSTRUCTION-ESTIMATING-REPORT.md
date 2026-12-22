# Construction estimating directive: completion report (2026-12-22)

Directive: [requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md](requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md) §20.
Item by item: [CONSTRUCTION-ESTIMATING-CHECKLIST.md](CONSTRUCTION-ESTIMATING-CHECKLIST.md).
**All ten milestones are delivered; 22 of 24 acceptance criteria are met and 2 are partial (section 7).**

## 1. Version

Contain3r 0.10.0-dev, build 64, commit `f6f7295`, on the development server.

## 2. Features

Partial wall removals and cut lists; cutting methods and steel cuts; labour and equipment rates; insulation
design with finished interior sizes; structural members, connections, welds and engineering documents;
waterproofing, sealing and corrosion protection; roofing, drainage and foundations; cost dashboard, change
preview and alternatives; construction checklist; contractor schedules (PDF, Word, Excel, CSV); construction
layers and inspector on the plan and in 3D. How each is calculated: `MATERIAL-ESTIMATING.md` §17–28.

## 3. Files and database

- About 270 source, test and document files changed since build 45 (26 commits), built bundles not counted. That
  includes work outside the directive, such as the design wizard.
- Database: one migration, `0007_ai_requests` (AI price check), with its way back. The estimating data is part of
  the design file. Every new field is optional, so older projects open unchanged.

## 4. Tests

| Suite | Result for build 64 |
|---|---|
| Unit and calculation | 6,819 passed, 3 failed in one full run; the 3 were wrong test inputs, corrected and passed on rerun |
| Browser | 163 passed, 1 failed, 13 skipped; the failure was a wait too short for software drawing, corrected, and its file passed (16 of 16) |
| Realistic 3D | 10 passed |
| Audit | 27 passed, 0 failed |

The browser performance suite (`npm run perf`) was **not** run for this report. There is no graphics benchmark
on real hardware.

## 5. Screenshots (validation project, live build 64)

[Insulation](screenshots/estimating/insulation.png) · [Structure](screenshots/estimating/structure.png) ·
[Weatherproofing](screenshots/estimating/weatherproofing.png) · [Roofing](screenshots/estimating/roofing.png) ·
[Foundation](screenshots/estimating/foundation.png) · [Cost](screenshots/estimating/cost.png) ·
[Checklist](screenshots/estimating/checklist.png) · [Inspector](screenshots/estimating/inspector.png)

## 6. Validation project: six 40′ high cubes round a courtyard

| | Expected | Calculated |
|---|---|---|
| Size | 72 × 40 ft | 21,944 × 12,192 mm (72.0 × 40.0 ft) |
| Gross enclosed | about 1,920 sf | 1,919.7 sf |
| Outer perimeter | about 224 lf | 224.0 lf |
| Courtyards, courtyard perimeter | 1, about 128 lf | 1, 128.0 lf |
| Shared joints | about 112 lf | 112.0 lf |
| Exposed wall | about 3,344 sf | 3,344.4 sf |

The other §19 calculations (wall passage, window, spray foam, rigid board) are automated tests:
`packages/engine/test/directive-19.test.ts` and `wall-modification.test.ts`.

With all four construction designs started and nothing else entered: 252 takeoff lines, 78 of them waiting for a
product or rate specification, 44 estimate lines that need a price and **none with one yet**.

## 7. Engineering, and what is still open

- An engineer has to supply member sizes, connections and welds, foundation supports and anchorage, wind-uplift
  attachment, and approval of every wall removal and stack. Contain3r never supplies or approves these.
- Partial: selecting a container wall in 3D; clearances and floor elevations against the finished faces.
- The cost preview before *every* edit is a setting, off by default.

## 8. Prices

There are no live supplier prices. Totals include only prices that were entered, quoted or approved; the rest
is listed as unpriced. The AI price check has not been tried with a real key.

## 9. Progress (`npm run status`)

Whole product: development 62%, testing 60%, release readiness 45%.

## 10. How to use it

1. Open or create a design, then the **Quantities** tab.
2. Start the insulation, weatherproofing, roofing and foundation designs; enter what the product data sheets and
   the engineer give.
3. Under **Structure**, enter members and attach the engineer's documents.
4. Enter labour and equipment rates, and approve products and prices.
5. Read the cost dashboard; turn on the change preview to compare an edit before applying it, or save it as an
   alternative.
6. Turn on the **construction inspector**, choose a preset and click a part on the plan or in 3D.
7. Work through the **checklist**, then export the contractor schedules under **Reports**.
