# Cost directive of 2027-01-01: where each section stands

Made by `node scripts/directive-matrix.mjs` from `docs/requirements/cost-directive-matrix.json`: change that file, not this one.
The text of the directive is in `docs/requirements/COST-DIRECTIVE-2027-01-01.md`.

Begun on 2027-01-01. Implementation, testing and verification are three separate states: open, partial or done. Verified means looked at in the finished app or plans, not only in a test. Where an entry names the R3 checklist, its text comes from there.

| | Open | Partial | Done |
|---|---|---|---|
| implementation | 0 | 77 | 8 |
| testing | 1 | 19 | 65 |
| verification | 20 | 5 | 60 |

| Section | Title | Implementation | Testing | Verification |
|---|---|---|---|---|
| 1 | Audit the existing implementation | partial | open | open |
| 2 | Reproduce the current build 107 example | done | done | done |
| 3 | Rebuild the cost estimation engine | partial | partial | open |
| 4 | Eliminate double counting | partial | done | done |
| 5 | Interior finishing overhaul | partial | done | done |
| 6 | Structural steel pricing overhaul | partial | done | done |
| 7 | Container purchasing options | partial | done | done |
| 8 | Regional and local pricing | partial | done | done |
| 9 | Pricing source quality | partial | done | done |
| 10 | Labor estimation | partial | done | done |
| 11 | DIY and owner-builder modes | partial | done | done |
| 12 | Materials and purchasing optimization | done | done | done |
| 13 | Complete project cost categories | done | done | done |
| 14 | Estimate presentation and accuracy | done | done | done |
| 15 | Pricing confidence and uncertainty | partial | done | partial |
| 16 | Cost layers and construction milestones | done | done | done |
| 17 | Automatic value engineering | partial | done | done |
| 18 | Project budget wizard | partial | done | done |
| 19 | Generate five genuinely different designs | partial | partial | open |
| 20 | Smart design generation pipeline | partial | partial | open |
| 21 | Automatic design correction | partial | partial | open |
| 22 | Structural steel preservation | partial | partial | open |
| 23 | Alternative structural systems | partial | done | done |
| 24 | Architectural layout intelligence | partial | partial | open |
| 25 | Reference floor plan corrections | partial | done | done |
| 26 | Room size and space efficiency | partial | partial | open |
| 27 | Furniture and real-world clearances | partial | partial | open |
| 28 | Kitchen design intelligence | partial | partial | open |
| 29 | Bathroom design intelligence | partial | partial | open |
| 30 | Storage and mechanical allocation | partial | partial | open |
| 31 | Doors and windows | partial | partial | open |
| 32 | Accessibility and aging in place | partial | partial | open |
| 33 | Configurable roof systems | partial | partial | open |
| 34 | Roof geometry and quantity corrections | partial | done | done |
| 35 | Roof cost and lifecycle comparison | partial | partial | open |
| 36 | Courtyard design and drainage | partial | done | partial |
| 37 | Site and property model | partial | done | done |
| 38 | Delivery and crane planning | partial | done | partial |
| 39 | Foundation intelligence | partial | done | done |
| 40 | Foundation and plumbing coordination | partial | done | done |
| 41 | Plumbing system overhaul | partial | done | done |
| 42 | Electrical system overhaul | partial | done | done |
| 43 | Low-voltage and smart home options | partial | done | done |
| 44 | HVAC system optimization | partial | done | done |
| 45 | Humidity and ventilation | partial | done | done |
| 46 | Building envelope and insulation | partial | done | done |
| 47 | Fastening and assembly validation | partial | done | done |
| 48 | Waterproofing and corrosion | partial | done | done |
| 49 | Energy performance engine | partial | done | done |
| 50 | Building shape and compactness | partial | done | done |
| 51 | Solar orientation and passive design | partial | done | done |
| 52 | Solar, battery and backup power | partial | done | partial |
| 53 | Maintenance and lifecycle costs | partial | done | done |
| 54 | Acoustic design | partial | done | done |
| 55 | Fire and life safety screening | partial | done | done |
| 56 | Building code engine | partial | done | partial |
| 57 | Florida-specific design profile | partial | done | done |
| 58 | Professional engineering workflow | partial | done | done |
| 59 | Unified 3D coordination and clash detection | partial | done | done |
| 60 | Penetration schedule | partial | done | done |
| 61 | Construction sequencing | partial | done | done |
| 62 | Project dashboard | partial | done | done |
| 63 | Design comparison dashboard | partial | done | done |
| 64 | Interactive cost explorer | partial | done | done |
| 65 | Bid and quote management | partial | done | done |
| 66 | Actual versus estimated costs | done | done | done |
| 67 | Professional 2D drawings | partial | done | done |
| 68 | 3D visualization | partial | done | done |
| 69 | PDF report redesign | partial | done | done |
| 70 | Report consistency and terminology | partial | done | done |
| 71 | Design status and readiness | done | done | done |
| 72 | Issue management and auto-fix center | partial | done | done |
| 73 | Versioning and alternative designs | partial | done | done |
| 74 | Export and interoperability | partial | done | done |
| 75 | User experience and guided workflows | partial | done | done |
| 76 | Single source of truth | partial | partial | open |
| 77 | Performance and reliability | partial | done | done |
| 78 | Security and data protection | partial | done | done |
| 79 | Automated testing | partial | partial | open |
| 80 | Required cost regression tests | done | done | done |
| 81 | Reference design acceptance test | partial | done | done |
| 82 | Additional sample projects | partial | done | done |
| 83 | Documentation and GitHub | partial | done | done |
| 84 | Implementation order | partial | partial | open |
| 85 | Final acceptance criteria | partial | partial | open |

## 1 Audit the existing implementation

- There: docs/COST-AUDIT.md: the cost code, every price source and every broad allowance
- Missing, and remaining limits: the other engines are audited as their phase comes
- Files: none yet
- Tests: none yet

## 2 Reproduce the current build 107 example

- There: the estimate of build 107 is kept line by line as a fixture, made by the code of that build
- Missing, and remaining limits: none known
- Files: `packages/reports/test/fixtures/pinwheel-c-build107.json`
- Tests: `packages/reports/test/cost-directive.test.ts`

## 3 Rebuild the cost estimation engine

- There: every line says how its amount was got; the interior and the outside walls come from the material list
- Missing, and remaining limits: the full record of each line (location, checked date, inclusions, overrides) as one export; one model for this and the project estimate
- Files: `packages/reports/src/costs.ts`, `packages/reports/src/costing/interior.ts`
- Tests: `packages/reports/test/cost-directive.test.ts`

## 4 Eliminate double counting

- There: overlaps found and shown with the money at stake, settled by the owner, undone like any change: interior walls, casing, shower walls, recessed lights, engineer’s steel, delivery, deck over patio, percentages
- Missing, and remaining limits: HVAC connections and contractors’ quotes with overhead in them; the project estimate has its own check
- Files: `packages/reports/src/costing/overlaps.ts`, `apps/web/src/ui/CostChoices.tsx`
- Tests: `packages/reports/test/cost-directive.test.ts`, `tests/e2e/cost-choices.spec.ts`

## 5 Interior finishing overhaul

- There: framing, lining, insulation, board, paint, floors, tile, base and casing from the material list at sourced prices; the price for the floor as a choice and for comparison; six levels; floors and tile by what is chosen
- Missing, and remaining limits: air sealing, subfloor repair, door paint, transition strips and primer have no price of their own (named); own specifications by own rates only
- Files: `packages/reports/src/costing/interior.ts`, `packages/reports/src/costing/finish-averages.ts`, `packages/model/src/v4/costing.ts`
- Tests: `packages/reports/test/cost-directive.test.ts`, `packages/reports/test/costs.test.ts`, `tests/e2e/cost-choices.spec.ts`

## 6 Structural steel pricing overhaul

- There: the steel by cuts, hours and pounds at the shop’s figures, in the place of the prices by the opening; lengths from the material list, weights from the engineer’s members or as entered; what has no figure is named; minimum charge and scrap
- Missing, and remaining limits: weld lengths by the joint, trips and crane time for the steel, a fabricator’s quote compared line by line; the prices by the opening stay the default
- Files: `packages/reports/src/costing/steel.ts`, `apps/web/src/ui/CostChoices.tsx`
- Tests: `packages/reports/test/cost-directive.test.ts`, `tests/e2e/cost-choices.spec.ts`

## 7 Container purchasing options

- There: eleven kinds and conditions with price, transport and nine items of making ready; published prices by condition and size to start from; how much repair a used one can take before a new one costs no more
- Missing, and remaining limits: condition for each single container; share of a load; crane sharing; prices for inspection and refurbished ones could not be read
- Files: `packages/model/src/v4/container-supply.ts`, `packages/reports/src/costing/container-prices.ts`, `apps/web/src/ui/ContainerSupply.tsx`
- Tests: `packages/editor-core/test/container-supply.test.ts`, `tests/e2e/container-supply.spec.ts`

## 8 Regional and local pricing

- There: prices read from CSV, Excel and JSON with supplier, date, place, tax, delivery and quantity step; a quote for the home, then the place, its state and the country; a list to fill in for asking again; an index for all work and one for materials alone; the way to the depot sets the delivery price; Jacksonville is only in a test
- Missing, and remaining limits: other currencies; wages by place come with the labor engine; no supplier offers an open price service that could be used
- Files: `packages/model/src/v4/price-notes.ts`, `packages/reports/src/costing/price-list.ts`, `apps/web/src/ui/PriceNotes.tsx`
- Tests: `packages/reports/test/price-list.test.ts`, `tests/e2e/price-notes.spec.ts`

## 9 Pricing source quality

- There: each published price with title, address, date, what it includes, its weakness and the day it was read; collected prices show their age against a number of days you set, their end, and differing prices for the same work
- Missing, and remaining limits: sample size and median beside each published price
- Files: `packages/model/src/v4/price-notes.ts`, `packages/reports/src/costing/price-list.ts`, `apps/web/src/ui/PriceNotes.tsx`, `docs/PRICE-RESEARCH-2027-01-01.md`
- Tests: `packages/reports/test/price-list.test.ts`, `tests/e2e/price-notes.spec.ts`

## 10 Labor estimation

- There: hours from the quantities by trade, stage and project, with low and high by the sources; wage, burden once or a full rate, and own pace for each; never added to the installed prices; work without hours is named
- Missing, and remaining limits: crew size, minimum charge, travel, overtime and shop against site for each trade: only the steel has them; hours for wiring, pipes, framing in wood and siding were not found
- Files: `packages/reports/src/costing/labor.ts`, `apps/web/src/ui/CostChoices.tsx`
- Tests: `packages/reports/test/labor.test.ts`, `tests/e2e/cost-choices.spec.ts`

## 11 DIY and owner-builder modes

- There: eight ways to have it built; only the material is counted where a source prices it; own hours and their value apart from what is paid; engineer, permits, inspections and equipment stay
- Missing, and remaining limits: differences in time; which trades need a licence where the home stands (nothing verified is on record)
- Files: `packages/model/src/v4/costing.ts`, `packages/reports/src/costing/labor.ts`, `apps/web/src/ui/CostChoices.tsx`
- Tests: `packages/reports/test/labor.test.ts`, `tests/e2e/cost-choices.spec.ts`

## 12 Materials and purchasing optimization

- There: packs, minimums, price breaks, cutting layouts with leftovers, delivery and tax for each supplier; the approved items as chosen, from one supplier or split, the lower prices set against one more delivery, approved in one step; orders and payments kept with the design
- Missing, and remaining limits: grouping a list by room or delivery date; package prices for one and the same supplier only as entered
- Files: `packages/catalog/src/order-plans.ts`, `packages/catalog/src/purchase.ts`, `packages/catalog/src/sheet-purchase.ts`, `packages/engine/src/linear.ts`, `apps/web/src/ui/OrderPlans.tsx`, `packages/reports/src/costing/job.ts`
- Tests: `packages/catalog/test/order-plans.test.ts`, `packages/catalog/test/sheet-purchase.test.ts`, `packages/catalog/test/price-purchase.test.ts`, `tests/e2e/server.spec.ts`

## 13 Complete project cost categories

- There: 66 parts of a project, each with one of eight states; a quote, an allowance, already there, left out or not needed can be said for each; nothing without a price counts as nothing
- Missing, and remaining limits: none known
- Files: `packages/reports/src/costing/scopes.ts`, `packages/model/src/v4/costing.ts`, `apps/web/src/ui/CostScopesPanel.tsx`
- Tests: `packages/reports/test/cost-scopes.test.ts`, `tests/e2e/cost-scopes.spec.ts`

## 14 Estimate presentation and accuracy

- There: every total apart, incomplete where work has no price, for each square foot of four kinds, bedroom and container, by trade, part, stage and room; rooms and the rest come to the total to the cent
- Missing, and remaining limits: none known
- Files: `packages/reports/src/costing/scopes.ts`, `packages/reports/src/costing/rooms.ts`
- Tests: `packages/reports/test/cost-scopes.test.ts`, `packages/reports/test/job-money.test.ts`, `tests/e2e/job-money.spec.ts`

## 15 Pricing confidence and uncertainty

- There: how sure each part is, by rules that are written beside the table; the low and high totals are called a test of how far prices lie apart, not a likely range
- Missing, and remaining limits: source age and distance in the rule; no percentages of likelihood are shown, for nothing on record supports them
- Files: `packages/reports/src/costing/scopes.ts`
- Tests: `packages/reports/test/cost-scopes.test.ts`

## 16 Cost layers and construction milestones

- There: twelve stages with the cost of each, up to each, and what has no price yet at each
- Missing, and remaining limits: none known
- Files: `packages/reports/src/costing/scopes.ts`, `apps/web/src/ui/CostScopesPanel.tsx`
- Tests: `packages/reports/test/cost-scopes.test.ts`, `tests/e2e/cost-scopes.spec.ts`

## 17 Automatic value engineering

- There: nine kinds of proposal (used containers, original roofs, doors, windows, steel walls, floors, siding, level, own work), each the whole home changed, checked and priced again, with what it gives up; several worked out together and tried before they are kept; none takes a room or brings a problem
- Missing, and remaining limits: fewer or shorter containers, smaller courtyard and other layouts are in Optimize Design, not in this list; simpler foundations, shared wet walls, fewer heads of the air conditioning and standard cabinets have no proposal
- Files: `packages/reports/src/checks/value.ts`, `apps/web/src/ui/SaveMoney.tsx`
- Tests: `packages/reports/test/value.test.ts`, `tests/e2e/save-money.spec.ts`

## 18 Project budget wizard

- There: budget for the building or all in, reserve, money at hand; short, open or within, never within while work has no price; what could be different, without taking it
- Missing, and remaining limits: asked before a home is made (the wizard has the budget and compares it after); occupants, style and priorities are asked in the wizard, not here; how long it takes is not worked out
- Files: `packages/reports/src/checks/value.ts`, `apps/web/src/ui/SaveMoney.tsx`
- Tests: `packages/reports/test/value.test.ts`, `tests/e2e/save-money.spec.ts`

## 19 Generate five genuinely different designs

- There: see section 10 of the R3 checklist: see section 3 of the directive of 2026-12-31 (five meaningful design options); see section 83 of the directive of 2026-12-31 (design diversity and optimization quality)
- Missing, and remaining limits: profiles for duration, resale, maintenance, storm resilience, expansion and off-grid: named as not measurable, not offered; accessibility and privacy as measured by remarks; energy by outside surface only; offset, clustered, pavilion and hybrid layouts; difference by utilities or construction approach; stored optimization history; Pareto-style tradeoff view
- Files: none yet
- Tests: none yet

## 20 Smart design generation pipeline

- There: see section 32 of the R3 checklist: see section 1 of the directive of 2026-12-31 (constraint-aware design generation); see section 82 of the directive of 2026-12-31 (automatic floor plan generation from requirements)
- Missing, and remaining limits: moisture, transport/assembly and property as ranking measures; energy is only a surface ratio; the nine issue classes are not separated as listed (no optimization-opportunity or product-specific class); conversational input, optional and excluded classes, needs for pantry, suite, area, no-drill; interpreted-requirements review; saved requirement profiles
- Files: none yet
- Tests: none yet

## 21 Automatic design correction

- There: see section 8 of the R3 checklist: see section 68 of the directive of 2026-12-31 (automatic correction engine)
- Missing, and remaining limits: the explicit A to D classes (the code has "asks", "professional" and status values); label fixes, measurement reconciliation and material grouping as corrections
- Files: none yet
- Tests: none yet

## 22 Structural steel preservation

- There: see section 24 of the R3 checklist: see section 2 of the directive of 2026-12-31 (real steel-cut optimization); see section 80 of the directive of 2026-12-31 (structural efficiency and container value)
- Missing, and remaining limits: ranking by reinforcement, welding, finishing or temporary support; alternatives by moved rooms, cargo doors, orientation, connectors, walkways, preserved containers; insulation and lining frame as shares of their own (the published finish price does not part them); reinforcement by member; a drawn hybrid alternative
- Files: none yet
- Tests: none yet

## 23 Alternative structural systems

- There: the shell in containers, as the estimate has it, against a wood-framed one of the same floor by a survey of builders; container by container where half or more of the walls are gone; what differs besides the price; light steel, structural steel and panels named without a figure because their published prices do not say what they are for
- Missing, and remaining limits: framed rooms cannot be drawn, so a hybrid has no plan or total; duration; a switch for containers only is not needed while every design is made of containers
- Files: `packages/reports/src/costing/systems.ts`, `apps/web/src/ui/SystemsPanel.tsx`
- Tests: `packages/reports/test/framed-shell.test.ts`, `tests/e2e/framed-shell.spec.ts`

## 24 Architectural layout intelligence

- There: see section 33 of the R3 checklist: see section 5 of the directive of 2026-12-31 (room adjacency and privacy)
- Missing, and remaining limits: closet or storage buffers as a deliberate correction; a preference does not change the score; new homes are not yet laid out by these wishes
- Files: none yet
- Tests: none yet

## 25 Reference floor plan corrections

- There: home F drawn to answer the listed points, each measured beside home C in docs/PINWHEEL-ROOM-CORRECTIONS.md: entry hall, gallery to the theater, study with a door, second closet, shelves in the laundry
- Missing, and remaining limits: sound between theater and study: no tested wall is chosen; circulation is not less, the gallery is a hall of its own
- Files: `packages/model/src/v4/pinwheel-variants.ts`, `docs/PINWHEEL-ROOM-CORRECTIONS.md`
- Tests: `packages/reports/test/pinwheel-rooms.test.ts`

## 26 Room size and space efficiency

- There: see section 34 of the R3 checklist: see section 4 of the directive of 2026-12-31 (room sizing and space efficiency)
- Missing, and remaining limits: cabinet movement not confirmed; largest usable rectangle and "constrained area" not reported as named; no recorded evaluation of the sample's great room and 279 sq ft study against a program
- Files: none yet
- Tests: none yet

## 27 Furniture and real-world clearances

- There: see section 34 of the R3 checklist: see section 4 of the directive of 2026-12-31 (room sizing and space efficiency)
- Missing, and remaining limits: cabinet movement not confirmed; largest usable rectangle and "constrained area" not reported as named; no recorded evaluation of the sample's great room and 279 sq ft study against a program
- Files: none yet
- Tests: none yet

## 28 Kitchen design intelligence

- There: see section 37 of the R3 checklist: see section 54 of the directive of 2026-12-31 (kitchen designer)
- Missing, and remaining limits: a kitchen designer; peninsula, microwave, separate wall oven or cooktop, wall cabinets; kitchen elevations; cabinet and countertop schedule with cut-outs; hood airflow
- Files: none yet
- Tests: none yet

## 29 Bathroom design intelligence

- There: see section 36 of the R3 checklist: see section 55 of the directive of 2026-12-31 (bathroom designer)
- Missing, and remaining limits: wet-room and curbless concepts; placeable grab bars; drain position and floor slope; bathroom-specific enlarged plans and interior elevations (enlarged sheets are made only where a plan is too dense); waterproofing detail records
- Files: none yet
- Tests: none yet

## 30 Storage and mechanical allocation

- There: see section 41 of the R3 checklist: free floor in front of water heaters, air handlers and outdoor units (packages/engine/src/service.ts); whether equipment can be carried in and out again (packages/reports/src/checks/delivery.ts); places to keep reachable on the plumbing sheets; storage checks and the storage room generator (checks/storage.ts, storage-room.ts)
- Missing, and remaining limits: network cabinets, cleaning and linen storage as planning tools of their own; clearances from an entered data sheet; homeowner manual, intervals, installation dates, warranty and service records
- Files: none yet
- Tests: none yet

## 31 Doors and windows

- There: see section 43 of the R3 checklist: see section 18 of the directive of 2026-12-31 (opening coordination); see section 78 of the directive of 2026-12-31 (material performance and product library)
- Missing, and remaining limits: reinforced and finished openings as own sizes; threshold, landing, flashing and screening coordination per opening; density, acoustic and moisture-limit spec keys; I did not find dedicated adhesive or acoustic categories in the part of categories.ts I read; no seeded library of construction materials
- Files: none yet
- Tests: none yet

## 32 Accessibility and aging in place

- There: see section 44 of the R3 checklist: see section 61 of the directive of 2026-12-31 (accessibility and aging in place); the wizard offers plans with room to turn where the chosen one has none
- Missing, and remaining limits: threshold heights as data; shower entry and size; knee space, kitchen reach and controls beyond switches/outlets; a future-improvement plan (one grab-bar note only); a named reduced-mobility profile
- Files: `packages/model/src/v4/wizard-wishes.ts`
- Tests: `packages/reports/test/easier-plans.test.ts`

## 33 Configurable roof systems

- There: see section 17 of the R3 checklist: see section 11 of the directive of 2026-12-31 (roof design)
- Missing, and remaining limits: hip, green, deck, canopy and partial roofs; a different system for one container, wing or zone (shape can differ, system not); a picture of each kind; openings placed on the plan
- Files: none yet
- Tests: none yet

## 34 Roof geometry and quantity corrections

- There: one sum of roof area and gutter length for the takeoff and the estimate; its steps, seen from above, overhang, openings, slope and courtyard, in the plans and under Compare roofs
- Missing, and remaining limits: overlap, cutting loss and spare pieces as figures beside them; joined roof planes over several containers; the slope against the installation sheet of a chosen product
- Files: `packages/reports/src/shape.ts`
- Tests: `packages/reports/test/shape.test.ts`, `packages/reports/test/cost-directive.test.ts`, `tests/e2e/roof-area.spec.ts`

## 35 Roof cost and lifecycle comparison

- There: see section 81 of the R3 checklist: see section 11 of the directive of 2026-12-31 (roof design); see section 22 of the directive of 2026-12-31 (cost estimation)
- Missing, and remaining limits: own figures for inspection, repair, coating and seams one by one
- Files: none yet
- Tests: none yet

## 36 Courtyard design and drainage

- There: catchment from sky and known roofs, several surfaces in one courtyard, step at the sills, fall, drains, outlet height and pipe length with the fall they allow, pump with what follows from it, overflow, blocked-drain depths for four storms, gallons a minute at the rainfall entered with its source, access for cleaning, destination, and prices for surface, drains and pipe
- Missing, and remaining limits: spot heights drawn on the plan; how much soaks into permeable ground (counted as running off); rainfall is entered, not looked up; prices for pump, planting, pool and overflow; partly enclosed courtyards
- Files: `packages/engine/src/courtyard-water.ts`, `packages/reports/src/roofsheet.ts`, `apps/web/src/ui/Weatherproofing.tsx`, `packages/reports/src/costs.ts`
- Tests: `packages/reports/test/courtyard-concept.test.ts`, `packages/reports/test/courtyard-water.test.ts`, `tests/e2e/courtyards.spec.ts`

## 37 Site and property model

- There: lot of any shape drawn by clicks or read from points or the calls of a deed with its closing error, kinds of sides, setbacks, cover and height, buildings, trees, easements, septic, well, protected ground, flood area, driveway, utilities, crane, truck and staging places and ground heights, each with its source; ground inside every limit; places where the home fits in four directions; a site plan sheet; what nobody has confirmed
- Missing, and remaining limits: curved sides; import of a survey drawing (DXF, GeoJSON); areas other than boxes that lie north and south; contours; views, noise and sun as a score of each place
- Files: `packages/model/src/v4/property.ts`, `packages/engine/src/property.ts`, `packages/reports/src/propertysheet.ts`, `apps/web/src/ui/PropertyContent.tsx`
- Tests: `packages/engine/test/property.test.ts`, `packages/reports/test/property.test.ts`, `tests/e2e/property.spec.ts`

## 38 Delivery and crane planning

- There: ways to set the containers, visits and loads as offered, distance from the depot, widths and heights on the way in, places for crane, truck and staging on the site plan, reach to every container with an order, farthest first and floor by floor, and what it passes over; courtyard work before it is closed
- Missing, and remaining limits: route of the truck with its turning space; prices for a tilt-bed, side-loader, forklift, standby and escorts; time of the set-up
- Files: `packages/engine/src/property.ts`, `packages/model/src/v4/costing.ts`, `packages/reports/src/costs.ts`, `packages/reports/src/checks/feasibility.ts`, `apps/web/src/ui/CostChoices.tsx`
- Tests: `packages/engine/test/property.test.ts`, `packages/reports/test/property.test.ts`

## 39 Foundation intelligence

- There: five kinds of foundation side by side with what speaks for and against each on this site; supports in three classes that are never added up, with the places of posts at removed walls on the plan and the counted supports that carry more; flood, frost, slope, courtyard and crawlspace entries; the average price named for the counted supports only
- Missing, and remaining limits: mixed systems under one home; posts under upper floors followed down to the ground; prices for footings, piles and grade beams
- Files: `packages/reports/src/checks/heights.ts`, `packages/reports/src/checks/foundation-options.ts`, `packages/engine/src/foundation.ts`
- Tests: `packages/reports/test/heights.test.ts`

## 40 Foundation and plumbing coordination

- There: one set of heights from the finished floor over frame, ground and drain to the inlet and flood water, from the same entries as the drains; the lowest floor at which waste runs by itself, with 1/4 and 1/8 in per foot outdoors, and at which the drain hangs clear; what a foot less of drain gives
- Missing, and remaining limits: other places for fixtures tried by itself for more fall; proposed ground apart from existing ground; each pipe against each support
- Files: `packages/reports/src/checks/heights.ts`, `packages/reports/src/checks/drain-space.ts`, `packages/reports/src/buildplans.ts`
- Tests: `packages/reports/test/heights.test.ts`, `packages/reports/test/surroundings.test.ts`

## 41 Plumbing system overhaul

- There: cold, hot and drain runs with lengths, sizes, fittings and valves, routes that stay inside and pass the supports, riser diagrams, cleanouts, shut-offs, main inlet; hot water waiting time for each basin and shower against the WaterSense limit; traps grouped for shared vents by the distances of the International Plumbing Code; sewer or septic heights; notices that it is schematic; outdoor faucets, filter, recirculation, leak shut-off and rainwater tank as optional upgrades
- Missing, and remaining limits: vent pipes drawn and priced; the same upgrades drawn as pipes; heights of supply pipes; access panels drawn
- Files: `packages/engine/src/plumbing.ts`, `packages/engine/src/plumbing-more.ts`, `packages/engine/src/service-points.ts`, `packages/reports/src/buildplans.ts`, `packages/model/src/v4/upgrades.ts`, `packages/reports/src/costing/upgrades.ts`, `apps/web/src/ui/UpgradesPanel.tsx`
- Tests: `packages/engine/test/plumbing-more.test.ts`, `packages/reports/test/upgrades.test.ts`, `tests/e2e/upgrades.spec.ts`

## 42 Electrical system overhaul

- There: panel and circuit schedules with breakers, cables and lengths from the routes drawn, outlets, lights and switches placed, protection to decide by place, equipment with its energy, circuit and what is open (one list for plans, checks and costs, so the water heater is never electric in one and gas in another), a load inventory, a preliminary load calculation by the optional method from the ratings entered, against the service entered, clear floor in front of the panel when it is placed, crossings of cables with steel and pocket doors
- Missing, and remaining limits: pool and workshop loads as equipment; grounding and bonding as an own list; spare breaker spaces; other places for the panel compared
- Files: `packages/engine/src/electrical.ts`, `packages/engine/src/wiring.ts`, `packages/engine/src/equipment.ts`, `packages/engine/src/load-estimate.ts`
- Tests: `packages/engine/test/load-estimate.test.ts`, `tests/e2e/systems.spec.ts`

## 43 Low-voltage and smart home options

- There: network cabinet, access points, cameras, doorbell, door reader, alarm panel and speakers as devices; a cable to each with its length and the steel walls it meets; Wi-Fi room by room from the reach or readings entered; every item of the directive as an optional upgrade with what it needs for space, air and power, priced apart from the home
- Missing, and remaining limits: cable ways drawn on the plan; fiber as a kind of its own; published prices for the cabinet, access points, alarm, audio and sensors; placing by itself
- Files: `packages/engine/src/network.ts`, `packages/reports/src/systems-sheets.ts`, `packages/model/src/v4/upgrades.ts`, `packages/reports/src/costing/upgrades.ts`, `apps/web/src/ui/UpgradesPanel.tsx`
- Tests: `packages/reports/test/upgrades.test.ts`, `tests/e2e/upgrades.spec.ts`, `tests/e2e/systems.spec.ts`

## 44 HVAC system optimization

- There: units, line sets, condensate, ducts and exhausts laid out with their lengths; rooms with and without air of their own, with what was decided for them; six ways side by side (as drawn, fewer indoor units, one pair for each, central with ducts, small ducted, mixed) with published prices, rooms served and limits; heat through the shell on design days; what a load calculation needs, room by room
- Missing, and remaining limits: loads of each room, sun, people and damp air apart; capacity and part load; running costs of each way; noise of outdoor units; a price for small ducted units
- Files: `packages/engine/src/hvac.ts`, `packages/engine/src/served.ts`, `packages/reports/src/costing/climate-ways.ts`, `apps/web/src/ui/ClimatePanel.tsx`
- Tests: `packages/reports/test/climate-ways.test.ts`, `tests/e2e/climate.spec.ts`

## 45 Humidity and ventilation

- There: fresh air for the home, bathrooms and kitchen by ASHRAE 62.2 (source read), rooms where damp air has no way out drawn or decided, warmth of the first cold face against the dew point of the room in winter and of outdoors in summer for each build-up, the humidity up to which it stays dry, a dehumidifier as an optional upgrade, condensate and exhaust ends on outside walls
- Missing, and remaining limits: amounts of moisture from people, cooking and laundry; pressure between rooms; cavities without heat; drying
- Files: `packages/engine/src/moisture.ts`, `packages/reports/src/buildplans.ts`, `apps/web/src/ui/ClimatePanel.tsx`
- Tests: `packages/engine/test/moisture.test.ts`, `tests/e2e/climate.spec.ts`

## 46 Building envelope and insulation

- There: build-ups for every kind of surface, outside, inside or both, with depth, nominal R, finished inside sizes, air, water and vapor layers place by place, condensation and bridges named, quantities; whether the insulation goes round the whole home, with the open side named and the words energy optimized refused until it does; price of each layer for a square foot at the rates of the estimate
- Missing, and remaining limits: effective R with bridges (no value is made up); corner posts, rails and returns as surfaces of their own; kitchen and acoustic walls as build-ups of their own
- Files: `packages/engine/src/envelope-check.ts`, `apps/web/src/ui/Insulation.tsx`, `packages/reports/src/construction.ts`, `packages/reports/src/costing/layers.ts`
- Tests: `packages/reports/test/envelope-check.test.ts`, `tests/e2e/insulation.spec.ts`

## 47 Fastening and assembly validation

- There: cause found: the furring of the service cavity has no entry for how it is held, the check presumes screws into the steel, and the policy that holds where none is chosen allows them only with a reviewed exception; now each cause by itself (policy, water, air, corrosion, bridge, screws, hold, backing, movement, maker, review), wrong as entered apart from presumed and from missing, with the next step and the longest screw that fits; exceptions, policies and maker documents entered
- Missing, and remaining limits: attachment places set against pipes, cables and ducts one by one; incompatible materials in the walls (they are checked at joints and coatings)
- Files: `packages/engine/src/envelope-check.ts`, `apps/web/src/ui/Insulation.tsx`, `packages/reports/src/construction.ts`
- Tests: `packages/reports/test/envelope-check.test.ts`, `tests/e2e/insulation.spec.ts`

## 48 Waterproofing and corrosion

- There: joints, flashing, sealants, membranes, coatings, drains, penetrations and exposure with quantities and faults between materials; every place where water and rust start with amount, what is entered, what is missing and what to look for; hidden cavities asked for a way to dry; life of sealant and paint from one published chart, paint in the cost over the years
- Missing, and remaining limits: prices for sealing and coating by joint; intervals of the makers
- Files: `packages/engine/src/envelope-check.ts`, `apps/web/src/ui/Insulation.tsx`, `packages/reports/src/construction.ts`, `packages/engine/src/weatherproofing.ts`
- Tests: `packages/reports/test/envelope-check.test.ts`, `tests/e2e/insulation.spec.ts`

## 49 Energy performance engine

- There: basic screening by degree days: shell by surface, windows, leaks and sun, design-day heat, electricity in a year for heating, cooling, hot water, light, appliances and fans, energy for each square foot, cost at the price entered with $0.14 as an example to choose, what fresh air takes along, what would lower it; method and limits named, no claim of efficiency or compliance
- Missing, and remaining limits: hours and seasons (a detailed simulation); orientation and shading of each window; damp air; people and equipment schedules; export to recognized software; electrical peak over the day
- Files: `packages/engine/src/energy-use.ts`, `packages/engine/src/energy-year.ts`, `apps/web/src/ui/EnergyUse.tsx`
- Tests: `packages/engine/test/energy-year.test.ts`, `packages/engine/test/energy-use.test.ts`, `tests/e2e/energy.spec.ts`

## 50 Building shape and compactness

- There: outside and courtyard perimeter, a square of the same size, walls and roof for each foot of floor, what the finish of the longer walls costs and what a courtyard gives, in the plans; 224, 96 and 58% for the reference home as the directive has them
- Missing, and remaining limits: the effect on energy in a year, which needs figures that are not entered; the same figures in the comparison of plans
- Files: `packages/reports/src/shape.ts`
- Tests: `packages/reports/test/shape.test.ts`, `packages/reports/test/cost-directive.test.ts`, `tests/e2e/roof-area.spec.ts`

## 51 Solar orientation and passive design

- There: facing entered with the site, sun and shadows in the 3D view for place, date and hour, shade over each window by roofs and decks, warning for glass to the west, daylight and openings of rooms, sixteen ways to turn and mirror the home compared by the glass toward low sun
- Missing, and remaining limits: energy of each turning; trees as shade; wind and cross ventilation; the generator turning a home within the setbacks by itself for the sun
- Files: `packages/engine/src/turnings.ts`, `packages/render3d/src/solar.ts`, `packages/reports/src/checks/shade.ts`
- Tests: `packages/engine/test/turnings.test.ts`, `tests/e2e/climate.spec.ts`

## 52 Solar, battery and backup power

- There: panels, battery, generator and transfer switch entered and drawn; watts, area against the open roofs, hours the battery lasts for the chosen circuits; prices for panels, battery and generator as optional upgrades
- Missing, and remaining limits: panels drawn on roof, canopy or ground; shading; conflicts with joints and vents; cable ways; yield in a year
- Files: `packages/engine/src/power.ts`, `packages/reports/src/systems-sheets.ts`, `packages/model/src/v4/upgrades.ts`, `packages/reports/src/costing/upgrades.ts`, `apps/web/src/ui/UpgradesPanel.tsx`
- Tests: `packages/reports/test/upgrades.test.ts`, `tests/e2e/upgrades.spec.ts`

## 53 Maintenance and lifecycle costs

- There: 5, 10, 20 and 30 year totals and their value today; service of heating, pest prevention, electricity, water and other yearly amounts; replacement of heating units, water heater, appliances, paint, floors, roof and alarms at the prices of the estimate and the lives of one published chart; rise of prices and of electricity, discount rate, lives and yearly amounts of the owner; what to lay aside a year; what has no figure named; no design is called the cheapest to keep
- Missing, and remaining limits: prices for sealing joints again, drain cleaning, filters and rust repair (none could be read); taking out what is replaced; two designs side by side over the years
- Files: `packages/reports/src/costing/lifecycle.ts`, `apps/web/src/ui/LifePanel.tsx`, `packages/model/src/v4/costing.ts`
- Tests: `packages/reports/test/lifecycle.test.ts`, `tests/e2e/life.spec.ts`

## 54 Acoustic design

- There: ways of noise from theater, laundry, kitchen, living room and bathroom into bedrooms, with doors, outlets, ducts and screws in the steel that lead it past; measures chosen per wall or floor, test reports compared by a person kept apart from ideas; rain; outdoor units near bedrooms, indoor units in them, drains over their ceilings; price and lost floor of mineral wool and one more layer of board; mat for ringing steel with its documents
- Missing, and remaining limits: prices for clips, a second row of framing, sealed doors and pads (none on record); quiet rooms other than bedrooms; rooms rearranged for quiet by the generator; conflict map in color
- Files: `packages/engine/src/acoustics.ts`, `packages/engine/src/noise-sources.ts`, `packages/reports/src/costing/quiet-ways.ts`, `apps/web/src/ui/Sound.tsx`
- Tests: `packages/reports/test/acoustics.test.ts`, `packages/reports/test/noise-sources.test.ts`, `tests/e2e/sound.spec.ts`

## 55 Fire and life safety screening

- There: seventeen subjects with look first, information missing, nothing stands out or not in the design: escape openings, exit doors, ways out with length and rooms passed, way to the bedrooms, smoke and CO alarms, safety glass, stairs, handrails, guards, garage, machines, fuel, cover of foam, hidden spaces, lot line, what is built on; a drawn size is never taken for a clear opening; limits with sources in the code check; places selected on the plan
- Missing, and remaining limits: ways out with a door locked or a room on fire; distances of fuel equipment (they are in the data of the maker); fire rating of walls near a lot line
- Files: `packages/reports/src/checks/fire-screen.ts`, `packages/reports/src/checks/code.ts`, `apps/web/src/ui/DesignCheckContent.tsx`
- Tests: `packages/reports/test/fire-screen.test.ts`, `packages/reports/test/checks.test.ts`, `tests/e2e/design-check.spec.ts`

## 56 Building code engine

- There: each rule with section, edition, source, effective date, how it was read, who compared it, what is measured and on which object; results for pass, fail, missing information, missing product data, not applicable, not verified and professional review; edition by the day of the application; outside Florida a comparison is a hint and never a result; who decides at the place; local changes entered and printed, never applied by themselves
- Missing, and remaining limits: rules of other states; local changes as rules of their own; history of reviews; a person has to compare each rule with its source before one can pass or fail
- Files: `packages/reports/src/checks/place-profile.ts`, `packages/reports/src/checks/code.ts`, `apps/web/src/ui/Site.tsx`
- Tests: `packages/reports/test/place-profile.test.ts`, `packages/reports/test/other-state.test.ts`, `packages/reports/test/checks.test.ts`

## 57 Florida-specific design profile

- There: profile of the place: building department, edition, local changes, wind, exposure, flying debris, hurricane zone, flood zone, flood elevation and height above it, salt water, ground, termites, rain water, products, energy rules, utilities; each with why, from whom and who said it; Jacksonville apart from other places in Florida; links to the official pages that could be read
- Missing, and remaining limits: links for wind by address, termites and the hurricane zone (the official pages could not be read); values are never looked up
- Files: `packages/reports/src/checks/place-profile.ts`, `packages/reports/src/checks/code.ts`, `apps/web/src/ui/Site.tsx`
- Tests: `packages/reports/test/place-profile.test.ts`, `packages/reports/test/other-state.test.ts`, `packages/reports/test/checks.test.ts`

## 58 Professional engineering workflow

- There: open questions in ten disciplines beside their documents; ten kinds of document with title, responsible person, date, revision, what it says and the file by fingerprint; a change to what a document covers makes it out of date, in its own discipline only, and a confirmation brings it back; no document changes a finding, a cost or the state of another discipline; structural design with members, connections, documents and approvals of its own takes the place of provisional steel; questions saved as text
- Missing, and remaining limits: provisional quantities of foundation, drains and circuits replaced from a document by entries of their own
- Files: `packages/model/src/v4/reviews.ts`, `packages/reports/src/checks/review-workspace.ts`, `apps/web/src/ui/ReviewsPanel.tsx`, `packages/model/src/v4/structure.ts`
- Tests: `packages/editor-core/test/reviews.test.ts`, `tests/e2e/reviews.spec.ts`

## 59 Unified 3D coordination and clash detection

- There: furniture with walls, stairs, open doors and each other in the 3D model; devices and equipment with doors, windows, corner posts, furniture and each other in all three directions; pocket cavities; drains with supports, rails, beams, ducts, stairs and the height of rooms at their slope; ducts, pipes and cables with beams, posts and stairs; room in front of the panel; pipes over each other; each with its nature (intersection, clearance, installation, maintenance, missing, unverified route, required penetration) and a list of what is and is not tested; shown in the plan and in 3D; drains, pipes and cables led around supports and posts
- Missing, and remaining limits: studs, cross members, roof penetrations and the steel an engineer designs are not in the design and are named as not tested; ducts are not led around obstacles
- Files: `packages/reports/src/checks/volumes.ts`, `packages/reports/src/checks/conflicts.ts`, `packages/reports/src/checks/clash-kinds.ts`
- Tests: `packages/reports/test/volumes.test.ts`, `packages/reports/test/readiness.test.ts`

## 60 Penetration schedule

- There: one register from the drawings of all trades: mark, service, what needs it, container, side or floor, place, height, pipe size, near posts and rails; for each the hole, sleeve, water, air, rust and fire protection, state, who and when, in one step for all of them where wanted; holes used together are checked for services that do not go together and for places apart; a hole smaller than its pipe and a place that moved since are named; entries without their fixture are shown; one drawing for all trades and a table in the plans, the same in the construction schedules; crossings between containers by place
- Missing, and remaining limits: vents and flues through the roof (no place is known); pipes and ducts between floors; places of crossings moved by hand
- Files: `packages/engine/src/passage-register.ts`, `packages/engine/src/crossing-state.ts`, `packages/model/src/v4/crossings.ts`, `apps/web/src/ui/Crossings.tsx`, `packages/reports/src/buildplans.ts`
- Tests: `packages/editor-core/test/crossings.test.ts`, `packages/reports/test/passage-register.test.ts`, `tests/e2e/crossings.spec.ts`

## 61 Construction sequencing

- There: construction checklist with dependencies, hold points, open points and professionals, now from survey, permit, purchase, orders ahead, site preparation and utilities to fixtures and testing; days of work entered, from known hours or a published average, waiting before a task, people and days a week, led by a contractor or the owner, start date; longest chain, slack, bars, what may hold a task up, money by stage with the task that reaches it; national averages for the whole as a yardstick; in the app and in the plans; unknown times are counted and the total says at least
- Missing, and remaining limits: crews by trade and work of one crew on two tasks at once; materials named by task; shop fabrication as a task of its own
- Files: `packages/model/src/v4/schedule.ts`, `packages/reports/src/costing/schedule.ts`, `apps/web/src/ui/ScheduleContent.tsx`, `packages/engine/src/checklist.ts`
- Tests: `packages/reports/test/schedule.test.ts`, `tests/e2e/schedule.spec.ts`, `packages/engine/test/checklist.test.ts`

## 62 Project dashboard

- There: one page with the state of the design, the five things that matter most, priced total with range, added percentages, work without a price, budget and what is left, containers, finished and conditioned floor, rooms, steel kept and openings, electricity and its cost in a year, what to lay aside, hours of work, faults, missing entries, documents by discipline and place; bars where there is a whole to compare with; every figure leads to its source; unknown is never zero; time to build
- Missing, and remaining limits: list of the latest changes on the page itself
- Files: `packages/reports/src/checks/dashboard.ts`, `apps/web/src/ui/DashboardContent.tsx`
- Tests: `packages/reports/test/dashboard.test.ts`, `tests/e2e/dashboard.spec.ts`

## 63 Design comparison dashboard

- There: the plans found and the own design side by side: plan, 3D, rooms, containers, gross, finished, served and free floor, halls and their share, outer walls, steel cut away and its share, longest opening, foundation, roof, services, conflicts, costs by part with range, hours known, unpriced work, time to build, electricity, upkeep, cost over the years, budget, points for professionals; order by five goals with reasons for each plan, and again with other weights from the same figures; a sum that leaves work out is not ranked as the lower one; printed as a report
- Missing, and remaining limits: labor and material apart (the published prices do not part them)
- Files: `packages/reports/src/comparison.ts`, `apps/web/src/ui/OptimizeContent.tsx`, `apps/web/src/ui/RankAgain.tsx`
- Tests: `packages/reports/test/comparison.test.ts`, `tests/e2e/optimize.spec.ts`

## 64 Interactive cost explorer

- There: plan to click with rooms colored by cost for each square foot; the cost of any room, container, wall, opening or item as what the estimate falls by without it, line by line with quantity, range and source, and what has no price with it; cost by room, container, trade, part and stage; work without a price; what if for containers, level of finish, who does the work, floor, upgrades and price of electricity, with the difference line by line, electricity and upkeep in a year, new unpriced work and new points in the checks, tried before it is kept; roof, hinged doors, windows and steel under Save money; conflicts of prices with the price notes
- Missing, and remaining limits: hours of a single thing; its alternatives beside it; confidence of a single line as a word
- Files: `packages/reports/src/costing/explorer.ts`, `packages/reports/src/costing/rooms.ts`, `apps/web/src/ui/ExplorerContent.tsx`
- Tests: `packages/reports/test/explorer.test.ts`, `tests/e2e/explorer.spec.ts`

## 65 Bid and quote management

- There: several quotes for a part compared on the same parts, what one leaves out with the estimate for it, what it does not state asked, validity, warranty, terms, lead time; a chosen one takes the place of the estimate once; request lists by trade under Reports
- Missing, and remaining limits: the paper itself is not kept in the design, only where it is; the request list does not carry the drawings with it
- Files: `packages/model/src/v4/job-money.ts`, `packages/reports/src/costing/job.ts`, `apps/web/src/ui/JobMoneyPanel.tsx`
- Tests: `packages/reports/test/job-money.test.ts`, `tests/e2e/job-money.spec.ts`

## 66 Actual versus estimated costs

- There: orders, changes, bills, receipts, deposits, payments, hours, quantities and days finished; first, present, ordered, paid, forecast and what is left of the budget; a unit price paid becomes the owner’s own price only when taken over, and stays in the design
- Missing, and remaining limits: none known
- Files: `packages/model/src/v4/job-money.ts`, `packages/reports/src/costing/job.ts`, `apps/web/src/ui/JobMoneyPanel.tsx`
- Tests: `packages/reports/test/job-money.test.ts`, `tests/e2e/job-money.spec.ts`

## 67 Professional 2D drawings

- There: site plan of the lot, floor plans with furniture, dimensioned plans, containers with their marks, steel as it came and what is taken out, container elevations with every cut, foundation, roof, elevations, sections, wall and edge details, kitchens, bathrooms and laundries enlarged with each wall from inside, electrical, ceilings with lights, plumbing with risers, heating and cooling, services through steel, cutting diagrams, schedules; standard scales, ANSI, ARCH and ISO sheets, whole floors drawn again in parts when too small; lettering is tested not to overlap, and the finished PDF is read back for scale, overlap, size of lettering and sheet numbers
- Missing, and remaining limits: plans of insulation and waterproofing (both are tables, details and 3D layers); a revision table on the sheets
- Files: `packages/reports/src/roomsheets.ts`, `packages/reports/src/buildplans.ts`, `packages/render2d/src/drawing.ts`
- Tests: `packages/reports/test/roomsheets.test.ts`, `tests/e2e/extra-plans.spec.ts`, `tests/e2e/pictures.spec.ts`

## 68 3D visualization

- There: outside, inside, walking, flying and tours; floors pulled apart; roofs, ceilings and every kind of part on and off; sections in three directions; original, removed and added steel, supports, foundation, insulation, waterproofing, flashing and warnings as layers; now water, drains at their slope, ducts, line sets and cables as layers, and rooms in colors by cost; room to stand and use; sun and shadow by place and hour; materials, wall thickness, door swings; saved viewpoints; pictures in high resolution. What has no place in the design is listed as without a place, not drawn
- Missing, and remaining limits: a view of the courtyard of its own; stages of the building work; sizes and heights of ducts, water pipes and cables are symbols because nothing designs them
- Files: `packages/engine/src/service-layers.ts`, `packages/engine/src/layers.ts`, `apps/web/src/ui/ConstructionInspector.tsx`, `apps/web/src/ui/CostColors.tsx`
- Tests: `packages/engine/test/layers.test.ts`, `packages/reports/test/cost-colors.test.ts`, `tests/e2e/construction-inspector.spec.ts`

## 69 PDF report redesign

- There: twelve packages: homeowner summary, budget, contractor bidding, architectural, structural, electrical, plumbing, heating and cooling, purchasing, engineering coordination, the full set, and plans side by side as a report of its own; the homeowner summary begins with the home, its picture and plans, then money, strengths, what matters most, advice, upkeep and next steps, and has the long lists last; cover, contents with links, bookmarks, page numbers, repeated table heads, list of drawings, revision and model state, paper sizes in inches and ISO
- Missing, and remaining limits: links from text and tables to the sheets they name; one list of all issues (conflicts, readiness and findings are separate lists)
- Files: `packages/reports/src/brief.ts`, `packages/reports/src/buildplans.ts`
- Tests: `packages/reports/test/brief.test.ts`, `tests/e2e/homeowner-summary.spec.ts`

## 70 Report consistency and terminology

- There: floor, roof, wall and ground areas come from the same measurements in the area table, the estimate, the shape of the building, the roof plan and the use of the floor; checked on every sample; halls are named for what they count (whole rooms in the table of areas, without stairs and closets in the use of the floor); bathrooms as full, with a shower only, and half; cost rows and groups add up to the total to the cent; the steps from the roof seen from above to the covering that is priced are shown; repeated notes are said once in each table
- Missing, and remaining limits: the material list and the estimate of walls are not compared with the outline by a test; no list of all legitimate differences in one place
- Files: `packages/reports/src/checks/counts.ts`, `packages/reports/src/costs.ts`, `packages/reports/src/space/account.ts`
- Tests: `packages/reports/test/measures.test.ts`

## 71 Design status and readiness

- There: four separate standings with steps, the rule of each step and what is open before the next: design (concept, preliminary, geometry coordinated, systems coordinated, ready for professional review, pending approval), price (partly, substantially complete, based on offers), review by professionals (documents recorded for the design as it is), permit (application, permit, issued documents, as a person recorded them); no percentage for the whole; open faults stand first; a permit or document for an earlier state of the design is not counted; in the dialog and in the build plans
- Missing, and remaining limits: none known
- Files: `packages/reports/src/checks/standing.ts`, `packages/reports/src/checks/readiness.ts`, `packages/model/src/v4/permit.ts`, `apps/web/src/ui/StandingPanel.tsx`
- Tests: `packages/reports/test/standing.test.ts`, `packages/reports/test/readiness.test.ts`, `tests/e2e/standing.spec.ts`

## 72 Issue management and auto-fix center

- There: one list with lasting numbers, subject, severity, parts and place, text, reason, what is missing, correction with its cost on trial, whether the program or a professional settles it, state and notes with dates, corrections applied with their cost and a way back; filters by what it is, by subject, by room, container and floor; prices, code and documents in the same list; shown on the plan and in 3D; correcting several at once and checking again; the same problem in several places grouped with each place to click
- Missing, and remaining limits: the revision in which a finding first appeared (the date of its notes is kept); files attached to a finding; the cost of a correction before it is tried
- Files: `packages/reports/src/checks/subjects.ts`, `packages/reports/src/checks/check.ts`, `apps/web/src/ui/DesignCheckContent.tsx`
- Tests: `packages/reports/test/subjects.test.ts`, `tests/e2e/issue-subjects.spec.ts`, `tests/e2e/design-check.spec.ts`

## 73 Versioning and alternative designs

- There: named versions kept with the design, opened, renamed, duplicated and removed; a copy is kept before automatic correction and before Optimize Design; revisions on the server after each save, restored and compared; two versions drawn over each other with every change in words; the difference in cost by kind of work, in material, sizes, rooms, steel and systems at the same prices, and the findings only one of them has; estimates kept as they were with the prices of their day; optimized plans by lowest cost, least steel and other goals beside the original
- Missing, and remaining limits: names for revisions on the server; a revision table on the sheets (section 67); a longer history in a browser without a server
- Files: `packages/reports/src/version-difference.ts`, `apps/web/src/ui/VersionsContent.tsx`
- Tests: `packages/reports/test/version-difference.test.ts`, `tests/e2e/versions.spec.ts`

## 74 Export and interoperability

- There: PDF plans and reports, CSV, Excel, Word, JSON design files, SVG sheets, material lists and quote requests; plans as DXF at true size with a layer for each kind of part on each storey, and the 3D model as GLB and OBJ, each with the id of every part, an export version and a list of what it does not carry. DXF of all 56 samples read without a fault by ezdxf 1.4.5, GLB of all without error or warning by the Khronos glTF validator (2027-01-02)
- Missing, and remaining limits: IFC (not offered: nothing here could be validated as a building model yet); input files for energy programs; import of surveys, DXF, IFC and supplier schedules. Not opened in AutoCAD or another commercial program
- Files: `packages/render2d/src/dxf.ts`, `packages/render3d/src/modelfile.ts`, `apps/web/src/ui/ExportContent.tsx`
- Tests: `packages/reports/test/dxf.test.ts`, `packages/render3d/test/modelfile.test.ts`, `tests/e2e/export-files.spec.ts`

## 75 User experience and guided workflows

- There: project at a glance, guided steps with what is done and what comes next, wizard, find by typing for every window, section, room and container, undo and redo, automatic saving, keyboard shortcuts with a list, layout for phones and tablets, panels that fold away, explanations for three kinds of reader, long work in the background with the step it is at and a way to stop it, no invented percentages
- Missing, and remaining limits: the recommended order of navigation as one bar (functions stand in the File menu, the tabs and Find); runs on tablets are thinly tested
- Files: `apps/web/src/places.ts`, `apps/web/src/ui/FindContent.tsx`, `apps/web/src/steps.ts`
- Tests: `packages/editor-core/test/places.test.ts`, `tests/e2e/find.spec.ts`, `tests/e2e/plans-stop.spec.ts`

## 76 Single source of truth

- There: see section 3 of the R3 checklist: see section 73 of the directive of 2026-12-31 (unified project data model); see section 31 of the directive of 2026-12-31 (change propagation)
- Missing, and remaining limits: site, building, room, assembly, utility, penetration, issue, task and review as related records (rooms are derived and keyed by container; issues are recomputed); a dependency graph; a schema migration chain beyond the legacy import; object-level dependency graph; dependents table explains corrections rather than driving recalculation; no costs, siding or cabinetry nodes; foundation and roof engineering ticks survive changes; no test covering the whole insulation-change chain
- Files: none yet
- Tests: none yet

## 77 Performance and reliability

- There: checks, corrections, generated homes, comparisons and the drawings of the plans run in a worker, with the step they are at and a way to stop; without workers the same work runs on the page in steps; a worker that hangs or fails is ended, said so, and the design is untouched; what is worked out of a design is remembered by its identity and dropped when it changes; results come home only when asked for, so a search that was left cannot change saved work; measured before and after
- Missing, and remaining limits: the first 3D picture holds the page where there is no graphics card; a generation log the user can see (the searches use no chance, so the same wishes give the same homes)
- Files: `packages/reports/src/background.ts`, `apps/web/src/background.ts`, `apps/web/src/buildPlans.ts`, `apps/web/src/reportPdf.ts`, `docs/PERFORMANCE-PLANS-2027-01-02.md`
- Tests: `tests/e2e/plans-stop.spec.ts`, `tests/e2e/build-plans.spec.ts`, `tests/e2e/perf.spec.ts`, `packages/reports/test/check-speed.test.ts`

## 78 Security and data protection

- There: projects, files, offers and prices only for members of the project with the role it takes; every route states who may use it and a test holds them to it; sign-in limits, secrets encrypted and outside the source, scans before each push; stored documents: size limit, content checked against the type, no Office macros, kept by fingerprint, sent only as attachments, removed with the project; addresses of product pages checked before they are fetched; designs and prices from files validated and limited; formulas neutralised in every CSV, workbooks hold text and numbers only; backups with checksums and a restore test; migrations run in order and are tested on a copy
- Missing, and remaining limits: separate permissions for each kind of export; a written review against OWASP ASVS
- Files: `apps/api/src/file-content.ts`, `apps/api/src/routes/projects.ts`, `apps/api/src/safe-fetch.ts`, `packages/reports/src/docx.ts`
- Tests: `apps/api/test/file-content.test.ts`, `apps/api/test/files.test.ts`, `apps/api/test/safe-fetch.test.ts`, `packages/reports/test/reports.test.ts`

## 79 Automated testing

- There: see section 96 of the R3 checklist: see section 74 of the directive of 2026-12-31 (expanded testing and acceptance)
- Missing, and remaining limits: inaccessible joints, contradictory sequences, invalid confidence claims, irregular-polygon input, tablet runs; Firefox/WebKit only on request; mobile is thinly covered
- Files: none yet
- Tests: none yet

## 80 Required cost regression tests

- There: all 22, in cost-directive.test.ts and job-money.test.ts; 20 found that Optimize Design did not notice a change of prices: put right
- Missing, and remaining limits: none known
- Files: `packages/reports/src/costing/job.ts`
- Tests: `packages/reports/test/cost-directive.test.ts`, `packages/reports/test/job-money.test.ts`, `tests/e2e/job-money.spec.ts`

## 81 Reference design acceptance test

- There: docs/PINWHEEL-COST-SCENARIOS.md: A to I worked out from the drawing, each step from $443,423.32 in one kind of change and adding up to the cent, with the figures side by side
- Missing, and remaining limits: J, hybrid: a framed part has no walls, roof or price here; running cost in a year: the energy figures are not entered
- Files: `docs/PINWHEEL-COST-SCENARIOS.md`
- Tests: `packages/reports/test/pinwheel-cost-scenarios.test.ts`

## 82 Additional sample projects

- There: all nineteen projects are made, go through the fifteen steps of the template gate and through thirty-one other functions (reports, estimate, schedule, energy, steel, value ideas, comparison) without a stop or a value left out; the narrow, sloped, flood, low-budget and Florida projects show what makes them so; what stays open is named project by project
- Missing, and remaining limits: the hybrid home is a container home compared with a framed shell: framed parts are not drawn as rooms of their own; the garage is a room called so, without a garage door or a slab; not offered as samples in the program
- Files: `packages/reports/test/nineteen-projects.ts`, `packages/reports/test/nineteen-functions.ts`, `packages/model/src/v4/wizard-buildings.ts`, `packages/geometry/src/buildings.ts`
- Tests: `packages/reports/test/nineteen-projects-1.test.ts`, `packages/reports/test/nineteen-projects-2.test.ts`, `packages/reports/test/nineteen-projects-3.test.ts`

## 83 Documentation and GitHub

- There: README with features, screenshots and status; how designs, prices, material, roofs, energy and checks are worked out with their limits, local prices, own work, exports, updating (docs/HOW-IT-WORKS.md); the three checklists with implementation, testing and verification apart; attribution and licences checked at each change
- Missing, and remaining limits: installation of the server for others is not published (the setup script is not tested on clean systems); the development status graphic is of 2026-12-29
- Files: `README.md`, `docs/HOW-IT-WORKS.md`, `docs/COST-DIRECTIVE-MATRIX.md`
- Tests: `scripts/check-docs.mjs`, `scripts/check-notices.mjs`

## 84 Implementation order

- There: followed
- Missing, and remaining limits: not looked at yet
- Files: none yet
- Tests: none yet

## 85 Final acceptance criteria

- There: see section 100 of the R3 checklist: see section 100 of the directive of 2026-12-31 (final implementation and delivery requirements)
- Missing, and remaining limits: the matrix for sections 1 to 99 with the required columns; docs/ has none at this commit
- Files: none yet
- Tests: none yet
