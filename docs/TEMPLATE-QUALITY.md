# Quality of the templates

Written by `npm run gate:templates`; do not edit. Every sample, and every layout and kind of building of the design wizard, is
made, finished and put through fifteen steps: rooms, geometry, furniture, ways through, utilities, Auto-Correct, Auto-Correct once more, saving and reading, the 2D plans, the 3D parts, a whole PDF of the build plans, materials, costs and the whole check.

**86 templates, none with a failed step.**

A pass is about the drawing. No template is an engineered design: *for a professional* and *not entered* count what stays open in each
one, and *may stay* names problems that wait for an answer of the owner, with the reasons in `packages/reports/test/may-stay.ts`.

| Template | Result | Problems as drawn | Corrections | Problems left | For a professional | Not entered | May stay | Sheets |
|---|---|---:|---:|---:|---:|---:|---|---:|
| Backyard ADU (`sample:backyard-adu`) | Passed | 5 | 0 | 0 | 8 | 8 | `electrical.no-circuit` | 12 |
| Cabin with sleeping loft (`sample:cabin-loft`) | Passed | 5 | 1 | 0 | 9 | 8 | `electrical.no-circuit` | 18 |
| Cantilevered two-storey (`sample:cantilever`) | Passed | 5 | 0 | 0 | 11 | 8 | `electrical.no-circuit`, `structure.support.none` | 14 |
| Cantilevered studio (`sample:cantilever-studio`) | Passed | 4 | 0 | 0 | 11 | 8 | `electrical.no-circuit`, `structure.support.none` | 12 |
| Courtyard pavilions (`sample:courtyard`) | Passed | 5 | 1 | 0 | 10 | 8 | `electrical.no-circuit` | 12 |
| Courtyard home with a main suite (`sample:courtyard-main-suite`) | Passed | 5 | 2 | 0 | 24 | 8 | `electrical.no-circuit` | 14 |
| Courtyard home (6 containers) (`sample:courtyard-six`) | Passed | 5 | 1 | 0 | 23 | 9 | `electrical.no-circuit` | 14 |
| Courtyard home, four bedrooms (6 containers) (`sample:courtyard-six-four`) | Passed | 4 | 2 | 0 | 21 | 9 | `electrical.no-circuit` | 15 |
| Courtyard home, three bedrooms (6 containers) (`sample:courtyard-six-three`) | Passed | 4 | 2 | 0 | 21 | 9 | `electrical.no-circuit` | 15 |
| Two-storey courtyard home (10 containers) (`sample:courtyard-ten`) | Passed | 4 | 0 | 0 | 35 | 9 | `electrical.no-circuit` | 21 |
| Demonstration home (`sample:demonstration-home`) | Passed | 6 | 2 | 0 | 19 | 8 | `electrical.no-circuit` | 20 |
| E-shaped three-bedroom home (`sample:e-shaped-three-bedroom`) | Passed | 5 | 2 | 0 | 27 | 8 | `electrical.no-circuit` | 14 |
| Entertainer’s two-storey home (`sample:entertainer-two-storey`) | Passed | 4 | 1 | 0 | 31 | 8 | `electrical.no-circuit` | 20 |
| Two-storey family home (`sample:family-four-bedroom`) | Passed | 5 | 1 | 0 | 23 | 8 | `electrical.no-circuit` | 15 |
| Four-bedroom single-storey home (`sample:four-bedroom-ranch`) | Passed | 5 | 1 | 0 | 20 | 8 | `electrical.no-circuit` | 14 |
| Garden studio (`sample:garden-studio`) | Passed | 5 | 0 | 0 | 7 | 8 | `electrical.no-circuit` | 13 |
| Great-room home with a main suite (`sample:great-room-spa`) | Passed | 4 | 0 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Main house and guest house (`sample:guest-house`) | Passed | 5 | 0 | 0 | 11 | 8 | `electrical.no-circuit` | 12 |
| Three-bedroom home with a gym (`sample:gym-studio-four`) | Passed | 5 | 1 | 0 | 20 | 8 | `electrical.no-circuit` | 14 |
| H-shaped home with two wings (`sample:h-shaped-two-wings`) | Passed | 5 | 2 | 0 | 22 | 8 | `electrical.no-circuit` | 14 |
| Home with a separate workshop (`sample:home-and-workshop`) | Passed | 4 | 1 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Chef’s kitchen, large home theater and four bedrooms (7 containers) (`sample:kitchen-theater-seven`) | Passed | 4 | 2 | 0 | 25 | 8 | `electrical.no-circuit` | 15 |
| Chef’s kitchen and home theater (6 containers) (`sample:kitchen-theater-six`) | Passed | 4 | 1 | 0 | 21 | 8 | `electrical.no-circuit` | 14 |
| L-shaped home (`sample:l-shaped`) | Passed | 5 | 0 | 0 | 17 | 8 | `electrical.no-circuit` | 13 |
| L-shaped home with a long wing (`sample:l-shaped-long-wings`) | Passed | 5 | 3 | 0 | 22 | 8 | `electrical.no-circuit` | 14 |
| Large residence (`sample:large-residence`) | Passed | 5 | 1 | 0 | 23 | 8 | `electrical.no-circuit` | 15 |
| Live-work shop and apartment (`sample:live-work`) | Passed | 6 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 17 |
| Two-storey long house (45′) (`sample:long-house-45`) | Passed | 5 | 1 | 0 | 11 | 8 | `electrical.no-circuit` | 12 |
| Long house in a line (`sample:long-line-house`) | Passed | 5 | 2 | 0 | 22 | 8 | `electrical.no-circuit` | 14 |
| Home office and guest suite (`sample:office-guest`) | Passed | 4 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 12 |
| One-bedroom home (`sample:one-bedroom`) | Passed | 5 | 0 | 0 | 7 | 8 | `electrical.no-circuit` | 12 |
| Pinwheel courtyard home (8 containers) (`sample:pinwheel-eight`) | Passed | 4 | 0 | 0 | 25 | 9 | `electrical.no-circuit` | 14 |
| Pinwheel courtyard home A: easier to live in (`sample:pinwheel-eight-a`) | Passed | 4 | 1 | 0 | 35 | 6 | `electrical.no-circuit` | 14 |
| Pinwheel courtyard home B: less steel cut (`sample:pinwheel-eight-b`) | Passed | 4 | 1 | 0 | 35 | 6 | `electrical.no-circuit` | 14 |
| Pinwheel courtyard home C: laid out for less energy and upkeep (`sample:pinwheel-eight-c`) | Passed | 4 | 1 | 0 | 35 | 6 | `electrical.no-circuit` | 14 |
| Pinwheel courtyard home, corrected (`sample:pinwheel-eight-corrected`) | Passed | 4 | 0 | 0 | 25 | 9 | `electrical.no-circuit` | 14 |
| Pinwheel courtyard home F: entry hall, gallery and a theater of its own (`sample:pinwheel-eight-f`) | Passed | 4 | 0 | 0 | 35 | 6 | `electrical.no-circuit` | 14 |
| Two-storey pinwheel courtyard home (16 containers) (`sample:pinwheel-sixteen`) | Passed | 4 | 0 | 0 | 49 | 9 | `electrical.no-circuit` | 18 |
| Two-storey home with roof terrace (`sample:roof-terrace`) | Passed | 6 | 1 | 0 | 14 | 8 | `electrical.no-circuit` | 18 |
| Two-bedroom home of 20′ containers (`sample:short-container-home`) | Passed | 6 | 2 | 0 | 21 | 8 | `electrical.no-circuit` | 13 |
| Side-by-side duplex (`sample:side-by-side-duplex`) | Passed | 5 | 0 | 0 | 9 | 8 | `electrical.no-circuit` | 12 |
| Spa retreat (`sample:spa-retreat`) | Passed | 4 | 1 | 0 | 21 | 8 | `electrical.no-circuit` | 14 |
| Stacked duplex (`sample:stacked-duplex`) | Passed | 5 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 17 |
| Studio over living with roof deck (`sample:studio-roof-deck`) | Passed | 6 | 0 | 0 | 12 | 8 | `electrical.no-circuit` | 17 |
| T-shaped two-bedroom home (`sample:t-shaped-two-bedroom`) | Passed | 5 | 2 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Three-bedroom family home (`sample:three-bedroom`) | Passed | 5 | 0 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Three-storey home (`sample:three-storey`) | Passed | 5 | 1 | 0 | 19 | 8 | `electrical.no-circuit` | 24 |
| Three-storey home with terrace (`sample:three-storey-terrace`) | Passed | 4 | 2 | 0 | 18 | 8 | `electrical.no-circuit` | 23 |
| Tiny home (`sample:tiny-home`) | Passed | 6 | 1 | 0 | 7 | 8 | `electrical.no-circuit` | 13 |
| Tiny home (45′ high cube) (`sample:tiny-home-45`) | Passed | 5 | 0 | 0 | 8 | 8 | `electrical.no-circuit` | 12 |
| Stacked townhouse (`sample:townhouse`) | Passed | 5 | 0 | 0 | 9 | 8 | `electrical.no-circuit` | 13 |
| Two-bedroom home (`sample:two-bedroom`) | Passed | 5 | 2 | 0 | 9 | 8 | `electrical.no-circuit` | 13 |
| U-shaped courtyard home (`sample:u-shaped-courtyard`) | Passed | 4 | 0 | 0 | 20 | 8 | `electrical.no-circuit` | 12 |
| Two-bedroom home planned for a wheelchair (`sample:wheelchair-home`) | Passed | 5 | 2 | 0 | 17 | 9 | `accessible.entry`, `electrical.no-circuit` | 13 |
| Workshop and cabin (`sample:workshop-cabin`) | Passed | 5 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 12 |
| Z-shaped garden home (`sample:z-shaped-garden-home`) | Passed | 5 | 3 | 0 | 23 | 8 | `electrical.no-circuit` | 14 |
| Wizard, e, one floor (`wizard:e-1`) | Passed | 4 | 1 | 0 | 25 | 8 | `electrical.no-circuit` | 14 |
| Wizard, e, two floors (`wizard:e-2`) | Passed | 4 | 2 | 0 | 31 | 8 | `electrical.no-circuit` | 19 |
| Wizard, h, one floor (`wizard:h-1`) | Passed | 4 | 2 | 0 | 20 | 8 | `electrical.no-circuit` | 14 |
| Wizard, h, two floors (`wizard:h-2`) | Passed | 4 | 3 | 0 | 26 | 8 | `electrical.no-circuit` | 19 |
| Wizard, l, one floor (`wizard:l-1`) | Passed | 4 | 1 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Wizard, l, two floors (`wizard:l-2`) | Passed | 4 | 2 | 0 | 23 | 8 | `electrical.no-circuit` | 19 |
| Wizard, line, one floor (`wizard:line-1`) | Passed | 4 | 1 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Wizard, line, two floors (`wizard:line-2`) | Passed | 4 | 2 | 0 | 22 | 8 | `electrical.no-circuit` | 17 |
| Wizard, pinwheel, one floor (`wizard:pinwheel-1`) | Passed | 4 | 3 | 0 | 25 | 8 | `electrical.no-circuit` | 14 |
| Wizard, pinwheel, two floors (`wizard:pinwheel-2`) | Passed | 4 | 3 | 0 | 31 | 8 | `electrical.no-circuit` | 19 |
| Wizard, side, one floor (`wizard:side-1`) | Passed | 4 | 1 | 0 | 14 | 8 | `electrical.no-circuit` | 13 |
| Wizard, side, two floors (`wizard:side-2`) | Passed | 6 | 1 | 0 | 20 | 8 | `electrical.no-circuit` | 19 |
| Wizard, square, one floor (`wizard:square-1`) | Passed | 4 | 3 | 0 | 26 | 8 | `electrical.no-circuit` | 14 |
| Wizard, square, two floors (`wizard:square-2`) | Passed | 4 | 3 | 0 | 32 | 8 | `electrical.no-circuit` | 19 |
| Wizard, square, two floors, narrowest courtyard (`wizard:square-court-16`) | Passed | 4 | 3 | 0 | 31 | 8 | `electrical.no-circuit` | 19 |
| Wizard, square, two floors, widest courtyard (`wizard:square-court-32`) | Passed | 4 | 3 | 0 | 32 | 8 | `electrical.no-circuit` | 19 |
| Wizard, t, one floor (`wizard:t-1`) | Passed | 4 | 1 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Wizard, t, two floors (`wizard:t-2`) | Passed | 4 | 2 | 0 | 22 | 8 | `electrical.no-circuit` | 19 |
| Wizard, Two homes (`wizard:type-duplex`) | Passed | 4 | 2 | 0 | 23 | 9 | `electrical.no-circuit` | 14 |
| Wizard, Home and guest house (`wizard:type-guest`) | Passed | 4 | 1 | 0 | 17 | 8 | `electrical.no-circuit` | 13 |
| Wizard, Family home (`wizard:type-home`) | Passed | 4 | 1 | 0 | 14 | 8 | `electrical.no-circuit` | 13 |
| Wizard, Home and separate office (`wizard:type-office`) | Passed | 4 | 1 | 0 | 17 | 8 | `electrical.no-circuit` | 13 |
| Wizard, Tiny home or studio (`wizard:type-tiny`) | Passed | 5 | 0 | 0 | 6 | 8 | `electrical.no-circuit` | 12 |
| Wizard, Home and workshop (`wizard:type-workshop`) | Passed | 4 | 1 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Wizard, u, one floor (`wizard:u-1`) | Passed | 4 | 1 | 0 | 22 | 8 | `electrical.no-circuit` | 14 |
| Wizard, u, two floors (`wizard:u-2`) | Passed | 4 | 2 | 0 | 28 | 8 | `electrical.no-circuit` | 19 |
| Wizard, u, two floors, narrowest courtyard (`wizard:u-court-16`) | Passed | 4 | 2 | 0 | 27 | 8 | `electrical.no-circuit` | 19 |
| Wizard, u, two floors, widest courtyard (`wizard:u-court-32`) | Passed | 4 | 2 | 0 | 28 | 8 | `electrical.no-circuit` | 19 |
| Wizard, z, one floor (`wizard:z-1`) | Passed | 4 | 2 | 0 | 20 | 8 | `electrical.no-circuit` | 14 |
| Wizard, z, two floors (`wizard:z-2`) | Passed | 4 | 3 | 0 | 27 | 8 | `electrical.no-circuit` | 19 |
