# Checklist: build plan generator, sections 1 to 85

From the briefs of the owner of 2026-12-31: [sections 1 to 28](requirements/BUILD-PLAN-GENERATOR-DIRECTIVE-2026-12-31.md), [29 to 65](requirements/BUILD-PLAN-GENERATOR-DIRECTIVE-2026-12-31-ADDENDUM.md) and [66 to 85, Design My Home](requirements/DESIGN-MY-HOME-DIRECTIVE-2026-12-31.md).

States: Not started, In progress, Implemented, Tested, Verified, Blocked, Requires external information. A section is only as far as its least finished requirement. That a related feature exists already is not a reason to call a requirement done: “Not compared yet” means that nobody has held the section against the program.

P0 comes first. Where the brief does not place a section in a priority group by name, the group is our reading of it.

## Sections

| No. | Section | Group | State |
| --- | --- | --- | --- |
| 1 | Unify the design and validation engines | P0 | In progress |
| 2 | Construction readiness dashboard | P0 | In progress |
| 3 | Fix room detection and classification | P0 | Tested |
| 4 | Correct geometry and dimension calculations | P0 | In progress |
| 5 | Improve automatic floor plan design | P1 | Not compared yet |
| 6 | Correct furniture placement and clearances | P1 | In progress |
| 7 | Improve kitchen and dining design | P1 | In progress |
| 8 | Bedroom egress, light and ventilation | P1 | In progress |
| 9 | Structural container modifications | P1 | In progress |
| 10 | Foundation and site system | P1 | Not compared yet |
| 11 | Courtyard drainage and water management | P1 | In progress |
| 12 | Roof design and weather protection | P1 | Not compared yet |
| 13 | Insulation and non-penetrating interior walls | P1 | Not compared yet |
| 14 | Interior framing and pocket doors | P1 | In progress |
| 15 | Electrical system corrections | P1 | Not compared yet |
| 16 | Plumbing system corrections | P1 | In progress |
| 17 | Hvac and ventilation corrections | P1 | In progress |
| 18 | Multi-trade collision detection | P1 | In progress |
| 19 | Florida building code screening | P1 | Not compared yet |
| 20 | Material takeoff and cutting optimizer | P0 | In progress |
| 21 | Cost estimator accuracy | P0 | In progress |
| 22 | Professional pdf redesign | P2 | Not compared yet |
| 23 | Improve architectural drawings | P2 | Not compared yet |
| 24 | Improve 3d rendering and walkthrough | P2 | Not compared yet |
| 25 | Automatic correction engine | P1 | In progress |
| 26 | Specific pinwheel sample redesign | P1 | In progress |
| 27 | Automated regression testing | P1 | Not compared yet |
| 28 | Implementation and completion requirements | All | Not compared yet |
| 29 | Construction sequence and buildability | P1 | Not compared yet |
| 30 | Delivery, crane and site logistics | P3 | Not compared yet |
| 31 | Container condition and inspection | P2 | Not compared yet |
| 32 | Factory cargo doors | P2 | Not compared yet |
| 33 | Container joints and floor transitions | P1 | Not compared yet |
| 34 | Material and equipment installation access | P1 | Not compared yet |
| 35 | Maintenance and future serviceability | P1 | Not compared yet |
| 36 | Water intrusion and condensation analysis | P1 | Not compared yet |
| 37 | Acoustic design | P2 | Not compared yet |
| 38 | Energy and operating cost estimator | P2 | Not compared yet |
| 39 | Solar, battery and backup power | P2 | Not compared yet |
| 40 | Low-voltage and smart home planning | P2 | Not compared yet |
| 41 | Accessibility and aging in place | P2 | Not compared yet |
| 42 | Design value engineering | P2 | Not compared yet |
| 43 | Container versus conventional construction | P2 | Not compared yet |
| 44 | Supplier and contractor quote packages | P3 | Not compared yet |
| 45 | Purchase and procurement management | P3 | Not compared yet |
| 46 | Budget versus actual cost tracking | P3 | Not compared yet |
| 47 | Revision control and design comparison | P3 | Not compared yet |
| 48 | Construction progress mode | P3 | Not compared yet |
| 49 | As-built and homeowner documentation | P3 | Not compared yet |
| 50 | Application performance and user experience | P2 | Not compared yet |
| 51 | Independent final quality control | P1 | Not compared yet |
| 52 | Automatic design optimization engine | P2 | Not compared yet |
| 53 | Wasted-space and floor plan efficiency | P2 | Not compared yet |
| 54 | Property-specific design and site planning | P2 | Not compared yet |
| 55 | Real-world material and product library | P2 | Not compared yet |
| 56 | Material substitution and compatibility | P1 | Not compared yet |
| 57 | Construction tolerances and field measurements | P1 | Not compared yet |
| 58 | Standardization and prefabrication | P2 | Not compared yet |
| 59 | Advanced material optimization | P2 | Not compared yet |
| 60 | Hybrid construction and expansion | P2 | Not compared yet |
| 61 | Weather, regional and resilience design | P2 | Not compared yet |
| 62 | Drawing export and interoperability | P3 | Not compared yet |
| 63 | Usability, guided design and explanations | P2 | Not compared yet |
| 64 | Software quality, data integrity and security | P0 | Not compared yet |
| 65 | Implementation, testing and completion requirements | All | Not compared yet |
| 66 | Intelligent design wizard | P1 | Not compared yet |
| 67 | Automatic five-design generation engine | P1 | Not compared yet |
| 68 | Budget-aware generation and feasibility | P1 | Not compared yet |
| 69 | Five-design comparison dashboard | P1 | Not compared yet |
| 70 | Interactive design refinement | P2 | Not compared yet |
| 71 | Design generation progress | P1 | Not compared yet |
| 72 | Reverse budget design | P2 | Not compared yet |
| 73 | Interactive what-if simulator | P2 | Not compared yet |
| 74 | Inspiration photo and floor plan import | P3 | Not compared yet |
| 75 | Existing container and material inventory mode | P2 | Not compared yet |
| 76 | Automatic property placement and orientation | P2 | Not compared yet |
| 77 | Room relationship and privacy intelligence | P2 | Not compared yet |
| 78 | Design scoring and explainability | P1 | Not compared yet |
| 79 | Hybrid and alternative construction generation | P2 | Not compared yet |
| 80 | Phased construction and future expansion | P3 | Not compared yet |
| 81 | User preference learning and design discovery | P3 | Not compared yet |
| 82 | Design search depth and optimization modes | P2 | Not compared yet |
| 83 | Complete generated design package | P1 | Not compared yet |
| 84 | Required end-to-end acceptance tests | All | Not compared yet |
| 85 | Implementation and completion requirements | All | Not compared yet |

Sections 66 to 85 have their own priority groups (section 85); their P0 is the P0 above.

## Requirements worked on

| Section | Requirement | State | Where |
| --- | --- | --- | --- |
| 1, 25 | Nothing is called correctable that only the owner can choose | Tested | `findings.ts`, `export-state.test.ts` |
| 1, 63 | Missing information is answered where it is listed, with what each choice settles and brings | Tested | `MissingAnswer.tsx`, `build-plans.spec.ts` |
| 3 | Storage and closets are not screened as habitable; plans and checks share one meaning | Tested | `snapshot.ts`, `checks/code.ts`, `room-types.test.ts` |
| 3 | Room types a person chooses come before the furniture and stay in the file; types can be kept | Tested | `types.ts`, `commands.ts`, `room-types.test.ts` |
| 3 | Areas by what they count as add up to the finished floor, in all samples; each room says its habitable part | Tested | `floorClasses`, `room-types.test.ts` |
| 3 | No part of a room is “not known”; a room without a use says so on the plan | Tested | `buildplans.ts`, `room-types.test.ts` |
| 4 | One fraction for every length in a set of plans, selectable; whole millimetres in metric | Tested | `units.ts`, `one-precision.test.ts` |
| 4 | Printed dimensions and strings checked against the measured total, on every sheet of all samples | Tested | `dimensionFaults`, `dimension-strings.test.ts`, `lettering.test.ts` |
| 4 | A recess does not make a usable room narrow | Tested | `mainPart`, `main-part.test.ts` |
| 26 | Three versions of the Pinwheel beside the unchanged first one, compared on one basis | Tested | `pinwheel-variants.ts`, `pinwheel-versions.test.ts`, `docs/PINWHEEL-VERSIONS.md` |
| 8 | An escape window into a closed courtyard is not taken for a way out; whole-unit sizes stay unproven until a data sheet is entered | Tested | `checks/code.ts`, `room-types.test.ts` |
| 8 | Product data of windows and outside doors: operation, clear opening, air, glass, safety glass, screen, pressure, impact, approval, installation; missing ones named in the plans | Tested | `opening-clear.ts`, `unitSheets`, `opening-clear.test.ts` |
| 8 | The figures themselves | Requires external information | they are those of the units bought |
| 6 | A way between furniture is an aisle, not a hallway, before a code rule is applied; seat rows have a target | Tested | `checks/code.ts`, `livability.ts`, `room-types.test.ts` |
| 6, 7 | Targets for the kitchen triangle (27 ft unless you enter another), kitchen aisles, dining chairs and seat rows can be set; they are comfort values, apart from code rules | Tested | `use-distances.ts`, `use-distances.test.ts` |
| 6 | Every kind of furniture has the floor it is used from, or is named as one that needs none; shown as “Room to use things” in the space map | In progress | `operate.ts`, `operate.test.ts` |
| 7 | Bins at the front door are remarked on | Tested | `livability.ts` |
| 21 | A removed wall is priced by its length, from its two sources; the lengths they are taken at are stated as an assumption | Tested | `cost-averages.ts`, `costs.test.ts` |
| 21 | The total says it is incomplete, and work no source prices is named with its quantity, never as nothing | Tested | `costs.ts`, `costs.test.ts` |
| 21 | Cost per gross, finished, heated and habitable square foot, each with its area | Tested | `costs.ts`, `costs.test.ts` |
| 9 | Logical openings and physical cuts apart, each cut with its own ID, place, size and distance to the corner posts and the inside top | Tested | `snapshot.ts`, `snapshot.test.ts` |
| 9 | S5 to S7: the size drawn, each cut and what is open through both walls are printed apart | Tested | `buildplans.ts`, `snapshot.test.ts` |
| 9 | Rough and finished size of each opening, temporary support, corrugation, engineer's reference for each cut | Not started | |
| 64 | A deploy from another checkout puts the server program where the service runs it | Implemented | `scripts/deploy.mjs`; no deploy has used it yet |
| 20 | No strip of board thinner than 6 in where the piece before it can share its width | Tested | `shares.ts` |
| 20 | Interior walls that cross from one container into the next have the height of the container, not 8 ft | Tested | `takeoff2/engine.ts` |
| 20 | Board and baseboard follow the wall pieces between doors and removed walls | Tested | `wall-segments.ts` |
| 20 | Pieces in the cutting lists carry the number of their wall; measured area, waste and sheets are explained | Tested | `buildplans.ts`, `cutting-lists.test.ts` |
| 20 | On interior walls every joint of the board is on the middle of a stud; boards side by side end 16 in or more apart | Tested | `shares.ts`, `sheets.ts`, `board-joints.test.ts` (all samples) |
| 20 | Joints of a container's lining and of ceilings on what they are fastened to | Not started | the design has no studs there; the plans say so |
| 20 | Narrowest piece and shortest offcut to keep can be entered; diagrams, sheets to buy and plans follow them | Tested | `board-cutting.ts`, `sheets.ts`, `board-cutting.test.ts`, `takeoff.spec.ts` |
| 20 | Stock at hand, offcuts used on other walls | Not started | |
| 20 | No sample cuts the same steel twice | Tested | `steel-cut-once.test.ts` (all samples) |
| 20 | The same in designs people draw: two openings in one place, one in each container, are pointed out, and one can be taken out | Tested | `openingsTwice()`, `steel-cut-once.test.ts`, `each-correction.test.ts` |
| 1 | No part of a home shows a pass while notes on it are open; “Unverified” and “Advice open” are states of their own | Tested | `health.ts`, `health.test.ts` (all samples) |
| 1 | In the plans, what is not confirmed and what is advice are two lists; neither is called settled | Tested | `export-state.ts`, `export-state.test.ts` |
| 1 | Narrow and low places, door swings and faults of the measured geometry are findings with a name, a room, a place and a size | Tested | `measured.ts`, `measured.test.ts` (all samples) |
| 2 | One table of settled and applicable points for the screen and the plans, without a percentage | Tested | `readiness.ts`, `readiness.test.ts`, `checks.spec.ts` |
| 2 | Five kinds of document, and what is open before the next one | Tested | `documentClass()`, `readiness.test.ts` |
| 2 | Unresolved points on the cover and in the summary, by trade, with the drainage of the courtyard and the steel by name | Tested | `openBlockers()`, `cover-open.test.ts` |
| 14 | One framing model for the drawing, the stud schedule and the takeoff: height of the container, spacing and plates of the chosen assembly | Tested | `framing.ts`, `buildplans.test.ts`, `takeoff-v2.golden.test.ts` |
| 14 | The pocket of a pocket door is kept free of studs, has a header over it, and is checked for its length; walls that end against it are named | Tested | `framing.ts`, `buildplans.ts`, `buildplans.test.ts` |
| 14 | Corner and intersection studs, blocking and backing for cabinets and fixtures, stud cutting list | Not started | |
| 14 | Rough opening of the pocket kit chosen | Requires external information | product data |
| 21 | Separate low, expected and high totals for building work, things bought, delivery and crane, site, utilities, fees and tax; unknown ones have no figure | Tested | `costs.ts`, `costs.test.ts` |
| 21 | Materials and labor apart | Requires external information | the published prices have both in one figure |
| 21 | Owner-builder, subcontracted and general-contractor scenarios; optional improvements apart | Not started | |
| 11 | Courtyard: surface, step below the sills, fall, drains, overflow, cleaning opening and who sized it can be entered; gallons per inch of rain, roof water and doors onto it are worked out; what is missing or cannot work is a finding and on the roof plan | Tested | `courtyard-water.ts`, `courtyard-water.test.ts`, `weatherproofing.test.ts` |
| 11 | Sizes of drains and pipes | Requires external information | needs the rainfall of the place and the height of the outlet |
| 11 | Price of the courtyard's drainage | Requires external information | no published rate on record; named in the estimate as not in the total |
| 11 | Courtyard section detail, waterproofing at the walls, low point and direction of the fall, rainfall as a figure of its own, 576 against 575.8 sq ft explained | Not started | |
| 17 | Outdoor units and what each serves are chosen for the shortest longest line set; the Pinwheel's goes from 72 to under 55 ft | Tested | `hvac.ts`, `line-sets.test.ts` |
| 17 | Each line set with its length and rise, the longest named, and what one more outdoor unit would change; no limit of equipment is claimed | Tested | `buildplans.ts`, `line-sets.test.ts` |
| 17 | Floor area beside each unit is that of the room schedule | Tested | `hvac.ts`, `line-sets.test.ts` |
| 17 | Limits of length and height, pairing and capacity | Requires external information | equipment data |
| 17 | Fall of condensate lines, humidity control, whole-house ventilation rate | Not started | |
| 16 | Elevation of the sewer or septic inlet and its distance can be entered; the fall there is and the fall needed are worked out, and too little is a finding | Tested | `conditions.ts`, `drain-space.ts`, `surroundings.test.ts` |
| 16 | Vents, condensate and recirculation drawn; crossings of rails and joists with an approved provision | Not started | |
| 14 | Studs stand with their middle on the spacing, so that two boards meet on one stud; none overlap | Tested | `framing.ts`, `framing.test.ts` |
| 18 | Each conflict has its kind; a sketched route is not counted as a clash of built parts | Tested | `clash-kinds.ts`, `readiness.test.ts` |
| 18 | The plans list what is tested, tested in part and not tested | Tested | `clash-kinds.ts`, `buildplans.ts` |
| 14, 18 | A wall that meets the pocket of a pocket door is pointed out | Tested | `conflicts.ts`, `readiness.test.ts` |
| 18 | Studs, floor framing and roof penetrations are compared; heights of pipes and cables | Not started | listed in the plans as not tested |
