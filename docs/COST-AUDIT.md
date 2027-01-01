# Audit of the cost code

Made on 2027-01-01 for the cost directive (section 1), on the code after build 107. Commit of build 107: `5ced8ba`.

## Two estimates side by side

| | Estimate of the build plans | Estimate of the project |
|---|---|---|
| Code | `packages/reports/src/costs.ts`, `cost-averages.ts` | `packages/engine/src/estimate.ts` |
| Quantities | its own counts, many of them by the piece or by floor area | takeoff v2, every item with its formula and sources |
| Prices | published averages with low, middle and high, or the owner's own rate | products, labour and equipment rates and contractors' prices entered in the project |
| Without a price | listed as not in the total | listed as not priced |
| Used by | plans, comparison, savings, roof options, health, ranking of generated homes | cost dashboard, purchase lists, exports |

The two never meet. So a home can have 254 sheets of board in its takeoff while its estimate takes $40 for each square foot of floor. That is the cause of most of what the directive finds.

## Broad allowances where the takeoff has quantities

| Line of build 107 | Amount | What the takeoff has |
|---|---|---|
| Interior finish, 2,559.4 sf at $40 | $102,374.80 | board, tape, compound, screws, primer and paint by area, flooring and underlayment, base, casing, furring, insulation board, caulk, shower tile and waterproofing |
| Interior walls, 153.7 lf at $35 | $5,378.38 | studs, plates, headers; the board on both faces is in the same board quantity as the rest |
| Wall removed, 4 at $14,000 and 3 at $5,500 | $72,500.00 | length of cut, panels to handle, feet of beam and post, supports while cutting |
| Openings cut, 12 by the piece | $21,510.00 | length of cut and feet of frame for each opening |
| Wiring, 2,559.4 sf at $5.25 | $13,436.69 | circuits, cable and devices |

## Work priced twice, or that may be

1. The price of an interior wall has board, tape and paint on both sides. The interior finish has wall linings and paint for the same floor. Found: an overlap, not settled before this directive.
2. The price of a removed wall says "with a beam". The engineer's steel can be entered beside it as a sum of its own.
3. The sources of the wiring price differ on fixtures; the panel is counted apart, which its text says.
4. The price for bathroom pipes is for a full bathroom and is taken for a half bathroom too (a toilet and a basin).
5. A container price entered with delivery in it still gets the delivery line, unless the transport is entered as 0.
6. Kitchen cabinets, by the foot: appliances are left out of the run, the countertop goes over the dishwasher. In order.

## Numbers that did not agree

- Gutters: 160.0 ft in the estimate, 166.0 ft in the takeoff. The estimate left out the ends at the overhang. Mended: both use `gutterFeet`.
- Roof covering: 3,049.96 sf and 3,050.25 sf. The estimate left out the corners of the overhang, and build 107 measured one corner less exactly. Mended: both use `roofAreaParts`.
- Roof covering and containers: 3,050 sf on 2,560 sf, 19.2% more. This is right: 320 ft of open edge (224 outside, 96 at the courtyard) with an overhang of 18 in is 480 sf, or 18.8%; the slope of 1 in 12 adds 0.35%.

## Where prices come from

- `packages/model/src/legacy/allowances.ts`, `MARKET_AVERAGES`: 18 prices, looked up 2026-12-18, national, with the page and date of each source.
- `packages/reports/src/cost-averages.ts`, `PLAN_AVERAGES`: looked up 2026-12-23 to 2026-12-30, the same way.
- `OWN_SUMS`: six sums only the owner can enter; without one the work is named as not in the total.
- `Design.conditions.costIndexPct`: one local index for everything, entered by the owner. None is built in.
- All are for the country. None is a quote. No price is for Jacksonville or any other place.

## Hard-coded in the estimate

- A piece of 5 ft and wider is a large opening; over 8 ft it is a removed wall.
- Removed walls between $5,500 at 8 ft and $14,000 at 40 ft, in a straight line: the lengths are an assumption, as the text of the price says.
- One crane visit, one permit, one engineer, one connection each for power, water and sewer.

## Where the other engines are

| Engine | Code |
|---|---|
| Design generation, rooms, containers | `packages/model/src/v4/wizard*.ts`, `packages/reports/src/checks/generate.ts` |
| Optimization, savings, redesign | `packages/reports/src/checks/{optimize,savings,redesign,space-map}.ts`, `packages/reports/src/background.ts` |
| Openings and steel | `packages/engine/src/{structure,structure-plan}.ts`, `packages/reports/src/checks/steel.ts` |
| Foundation | `packages/engine/src/foundation.ts` |
| Roof, roof joints | `packages/engine/src/{roofing,roof-joints}.ts` |
| Electrical, network | `packages/engine/src/{electrical,wiring,network}.ts` |
| Plumbing | `packages/engine/src/{plumbing,pipe-route}.ts` |
| Heating, cooling and air | `packages/engine/src/{hvac,served}.ts` |
| Insulation and envelope | `packages/engine/src/{insulation,layers,shell,control-layers}.ts` |
| Takeoff | `packages/engine/src/takeoff2/`, `packages/engine/src/linear.ts`, `sheets.ts` |
| Code screening | `packages/reports/src/checks/code.ts` |
| PDF | `packages/reports/src/buildplans.ts`, `pdf*.ts` |
| Plan editor, 3D | `packages/render2d`, `packages/editor-core`, `packages/render3d`, `apps/web` |
| Saving | `packages/model/src/v4/schema.ts`, `apps/api` |
| Tests | `packages/*/test`, `tests/e2e` |

These engines are read again when their phase of the directive comes; what is found goes into the checklist, `docs/COST-DIRECTIVE-MATRIX.md`.
