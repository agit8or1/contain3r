# Drawing space and sheet layout: checklist

Progress on [the owner's directive of 2026-12-28 in 8 sections](requirements/SHEET-LAYOUT-DIRECTIVE-2026-12-28.md). Its exact words decide.
Nothing here is tied to one design: scales, paper and arrangement are worked out from what is drawn.

| # | Section | Status | What works, and what is missing |
|---|---|---|---|
| 1 | Enlargement scale | Tested | An enlarged plan is made only where the plan itself is smaller than 1/4 in to the foot (1:50), and is at least 1.5 times as large, at the fewest sheets and then the largest standard scale (`findSplit` in `packages/reports/src/buildplans.ts`). Dimensions are measured in the finished file and compared with the scale. |
| 2 | Content-aware bounds | Tested | `planParts` and `UNDER_MM` in `packages/render2d/src/drawing.ts`: parts are as large as what stands in them, wings that do not touch are parts of their own, courtyards and other floors are left out, each enlarged sheet has a key plan and match lines that name part and sheet. |
| 3 | Sheet optimization | Tested | Floors that fit on one sheet at the same scale share it, in every trade; a test holds every sample home and wizard layout to that. `packages/render2d/src/compose.ts` tries both ways round of each paper, every standard scale and several arrangements. Plans of a floor go to 3/4 in to the foot at most, so a very small home can take less than 75 % of its sheet. |
| 4 | Detail packing | Tested in parts | Wall framing, container sides, elevations, sections, risers and container layouts are packed as rectangles, at one scale for all of a kind, and shared out evenly over the sheets. Schedules are text pages, two columns where they fit. There are no drawings of connections or fabricated openings yet: they need an engineer's details. |
| 5 | 3D pictures | Tested | Each picture has the shape the building has from there; the first is printed alone over a 17 × 11 page at twice the pixels, the others up to four on a page in even rows (`packages/reports/src/picture-pages.ts`). |
| 6 | Page count | Tested in parts | Tables in two columns also where cells wrap, a column that says the same in every row is said once, equal boards are one line, pipes, fittings and steel openings are listed once, rows closer together when a page would hold only a few lines. |
| 7 | Quality control of the PDF | Tested | Twenty-seven points on the finished file (`packages/reports/src/pdf-inspect.ts`), seven of them new: use of each sheet, frame crossed, enlargement ratio, smallest lettering, repeated sheets, pages of pictures, nearly empty pages. Lettering that does not fit leads to larger paper, a nearly empty page to closer rows, and the file is made and read again. Whitespace is judged by the width and height that a drawing takes, not as a share of the area. |
| 8 | Regression tests | Tested in parts | `packages/reports/test/sheet-layout.test.ts`: every sample, every wizard layout with two storeys in metric, three homes on 17 × 11 paper, and the ten-container home with its own limits. `tests/e2e/pdf-look.spec.ts` damages a file in every way the check should notice. |

## Before and after: the ten-container, two-storey courtyard home

The same design with wiring, plumbing and heating, all parts, letter and 34 × 22 or 17 × 11 in paper. Every page of both files was rendered and looked at.

| | Build 91 | Now |
|---|---|---|
| Pages | 110 | 71 |
| Drawing sheets | 48 | 17 |
| Enlarged plans smaller than the plan they belong to | all of them (0.67 times) | none; the plans themselves are at 3/8 in to the foot |
| Sheets whose drawing takes under 75 % of both width and height | 17 | 0 |
| Width or height taken by the drawing, average (least) | 83 % (30 %) | 95 % (87 %) |
| Area of the sheet taken by the drawing and its notes, average | 56 % | 82 % |
| Smallest lettering on a sheet | 4.3 points | 5.9 points |
| Dimensions measured on the paper that agree with the scale | 357 of 357 | 357 of 357 |
| Text over text, drawings across the frame | 0, 0 | 0, 0 |

Measured on the finished files with 34 × 22 in and 17 × 11 in paper. The owner's own file had 119 pages; the 110 are the same home made again with build 91.

## Known limits

- On letter, legal and A4 paper chosen by hand, a few marks can still stand on each other in the largest homes. The check of the PDF names them.
- An outline of the floor below is not drawn further than 2 ft from the floor above.
