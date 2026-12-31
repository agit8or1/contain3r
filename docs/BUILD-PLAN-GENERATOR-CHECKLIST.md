# Checklist: build plan generator, sections 1 to 65

From the briefs of the owner of 2026-12-31: [sections 1 to 28](requirements/BUILD-PLAN-GENERATOR-DIRECTIVE-2026-12-31.md) and [29 to 65](requirements/BUILD-PLAN-GENERATOR-DIRECTIVE-2026-12-31-ADDENDUM.md).

States: Not started, In progress, Implemented, Tested, Verified, Blocked, Requires external information. A section is only as far as its least finished requirement. That a related feature exists already is not a reason to call a requirement done: “Not compared yet” means that nobody has held the section against the program.

P0 comes first. Where the brief does not place a section in a priority group by name, the group is our reading of it.

## Sections

| No. | Section | Group | State |
| --- | --- | --- | --- |
| 1 | Unify the design and validation engines | P0 | In progress |
| 2 | Construction readiness dashboard | P0 | In progress |
| 3 | Fix room detection and classification | P0 | Not compared yet |
| 4 | Correct geometry and dimension calculations | P0 | Not compared yet |
| 5 | Improve automatic floor plan design | P1 | Not compared yet |
| 6 | Correct furniture placement and clearances | P1 | Not compared yet |
| 7 | Improve kitchen and dining design | P1 | Not compared yet |
| 8 | Bedroom egress, light and ventilation | P1 | Not compared yet |
| 9 | Structural container modifications | P1 | In progress |
| 10 | Foundation and site system | P1 | Not compared yet |
| 11 | Courtyard drainage and water management | P1 | Not compared yet |
| 12 | Roof design and weather protection | P1 | Not compared yet |
| 13 | Insulation and non-penetrating interior walls | P1 | Not compared yet |
| 14 | Interior framing and pocket doors | P1 | Not compared yet |
| 15 | Electrical system corrections | P1 | Not compared yet |
| 16 | Plumbing system corrections | P1 | Not compared yet |
| 17 | Hvac and ventilation corrections | P1 | Not compared yet |
| 18 | Multi-trade collision detection | P1 | Not compared yet |
| 19 | Florida building code screening | P1 | Not compared yet |
| 20 | Material takeoff and cutting optimizer | P0 | In progress |
| 21 | Cost estimator accuracy | P0 | In progress |
| 22 | Professional pdf redesign | P2 | Not compared yet |
| 23 | Improve architectural drawings | P2 | Not compared yet |
| 24 | Improve 3d rendering and walkthrough | P2 | Not compared yet |
| 25 | Automatic correction engine | P1 | In progress |
| 26 | Specific pinwheel sample redesign | P1 | Not compared yet |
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

## Requirements worked on

| Section | Requirement | State | Where |
| --- | --- | --- | --- |
| 1, 25 | Nothing is called correctable that only the owner can choose | Tested | `findings.ts`, `export-state.test.ts` |
| 1, 63 | Missing information is answered where it is listed, with what each choice settles and brings | Tested | `MissingAnswer.tsx`, `build-plans.spec.ts` |
| 20 | No strip of board thinner than 6 in where the piece before it can share its width | In progress | `shares.ts` |
| 20 | Interior walls that cross from one container into the next have the height of the container, not 8 ft | In progress | `takeoff2/engine.ts` |
| 20 | Board and baseboard follow the wall pieces between doors and removed walls | In progress | `wall-segments.ts` |
| 21 | A removed wall is priced by its length, from its two sources; the lengths they are taken at are stated as an assumption | Tested | `cost-averages.ts`, `costs.test.ts` |
| 21 | The total says it is incomplete, and work no source prices is named with its quantity, never as nothing | Tested | `costs.ts`, `costs.test.ts` |
| 21 | Cost per gross, finished, heated and habitable square foot, each with its area | Tested | `costs.ts`, `costs.test.ts` |
| 9 | Logical openings and physical cuts apart, each cut with its own ID, place, size and distance to the corner posts and the inside top | Tested | `snapshot.ts`, `snapshot.test.ts` |
| 9 | S5 to S7: the size drawn, each cut and what is open through both walls are printed apart | Tested | `buildplans.ts`, `snapshot.test.ts` |
| 9 | Rough and finished size of each opening, temporary support, corrugation, engineer's reference for each cut | Not started | |
| 64 | A deploy from another checkout puts the server program where the service runs it | Implemented | `scripts/deploy.mjs`; no deploy has used it yet |
