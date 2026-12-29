# Quality of the templates

Written by `npm run gate:templates`; do not edit. Every sample, and every layout and kind of building of the design wizard, is
made, finished and put through fifteen steps: rooms, geometry, furniture, ways through, utilities, Auto-Correct, Auto-Correct once more, saving and reading, the 2D plans, the 3D parts, a whole PDF of the build plans, materials, costs and the whole check.

**71 templates, none with a failed step.**

A pass is about the drawing. No template is an engineered design: *for a professional* and *not entered* count what stays open in each
one, and *may stay* names problems that wait for an answer of the owner, with the reasons in `packages/reports/test/may-stay.ts`.

| Template | Result | Problems as drawn | Corrections | Problems left | For a professional | Not entered | May stay | Sheets |
|---|---|---:|---:|---:|---:|---:|---|---:|
| Backyard ADU (`sample:backyard-adu`) | Passed | 5 | 0 | 0 | 8 | 8 | `electrical.no-circuit` | 11 |
| Cabin with sleeping loft (`sample:cabin-loft`) | Passed | 5 | 1 | 0 | 9 | 8 | `electrical.no-circuit` | 16 |
| Cantilevered two-storey (`sample:cantilever`) | Passed | 6 | 1 | 0 | 11 | 8 | `electrical.no-circuit`, `structure.support.none` | 12 |
| Cantilevered studio (`sample:cantilever-studio`) | Passed | 4 | 1 | 0 | 11 | 8 | `electrical.no-circuit`, `structure.support.none` | 12 |
| Courtyard pavilions (`sample:courtyard`) | Passed | 5 | 1 | 0 | 10 | 8 | `electrical.no-circuit` | 11 |
| Courtyard home (6 containers) (`sample:courtyard-six`) | Passed | 5 | 6 | 0 | 22 | 9 | `electrical.no-circuit` | 13 |
| Courtyard home, four bedrooms (6 containers) (`sample:courtyard-six-four`) | Passed | 4 | 2 | 0 | 21 | 9 | `electrical.no-circuit` | 14 |
| Courtyard home, three bedrooms (6 containers) (`sample:courtyard-six-three`) | Passed | 4 | 2 | 0 | 21 | 9 | `electrical.no-circuit` | 14 |
| Two-storey courtyard home (10 containers) (`sample:courtyard-ten`) | Passed | 6 | 4 | 0 | 31 | 9 | `electrical.no-circuit` | 18 |
| Demonstration home (`sample:demonstration-home`) | Passed | 7 | 3 | 0 | 19 | 8 | `electrical.no-circuit` | 18 |
| E-shaped three-bedroom home (`sample:e-shaped-three-bedroom`) | Passed | 5 | 2 | 0 | 30 | 8 | `electrical.no-circuit` | 13 |
| Entertainer’s two-storey home (`sample:entertainer-two-storey`) | Passed | 5 | 1 | 0 | 27 | 8 | `electrical.no-circuit` | 17 |
| Four-bedroom two-storey family home (`sample:family-four-bedroom`) | Passed | 6 | 0 | 0 | 15 | 8 | `electrical.no-circuit` | 16 |
| Four-bedroom single-storey home (`sample:four-bedroom-ranch`) | Passed | 7 | 6 | 0 | 17 | 8 | `electrical.no-circuit` | 12 |
| Garden studio (`sample:garden-studio`) | Passed | 5 | 0 | 0 | 7 | 8 | `electrical.no-circuit` | 12 |
| Great-room home with spa bath (`sample:great-room-spa`) | Passed | 6 | 2 | 0 | 15 | 8 | `electrical.appliance`, `electrical.no-circuit` | 12 |
| Main house and guest house (`sample:guest-house`) | Passed | 5 | 0 | 0 | 11 | 8 | `electrical.no-circuit` | 11 |
| Two-bedroom home with a gym (`sample:gym-studio-four`) | Passed | 4 | 0 | 0 | 16 | 8 | `electrical.no-circuit` | 12 |
| Chef’s kitchen and home theater (6 containers) (`sample:kitchen-theater-six`) | Passed | 4 | 0 | 0 | 19 | 8 | `electrical.no-circuit` | 13 |
| L-shaped home (`sample:l-shaped`) | Passed | 5 | 1 | 0 | 15 | 8 | `electrical.no-circuit` | 11 |
| L-shaped home with long wings (`sample:l-shaped-long-wings`) | Passed | 5 | 2 | 0 | 29 | 8 | `electrical.no-circuit` | 21 |
| Large residence (`sample:large-residence`) | Passed | 7 | 5 | 0 | 19 | 8 | `electrical.no-circuit` | 17 |
| Live-work shop and apartment (`sample:live-work`) | Passed | 6 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 15 |
| Two-storey long house (45′) (`sample:long-house-45`) | Passed | 6 | 1 | 0 | 11 | 8 | `electrical.no-circuit` | 11 |
| Home office and guest suite (`sample:office-guest`) | Passed | 4 | 0 | 0 | 10 | 8 | `electrical.no-circuit` | 11 |
| One-bedroom home (`sample:one-bedroom`) | Passed | 6 | 1 | 0 | 7 | 8 | `electrical.no-circuit` | 11 |
| Pinwheel courtyard home (8 containers) (`sample:pinwheel-eight`) | Passed | 7 | 5 | 0 | 28 | 9 | `electrical.no-circuit` | 13 |
| Two-storey pinwheel courtyard home (16 containers) (`sample:pinwheel-sixteen`) | Passed | 9 | 9 | 0 | 49 | 9 | `electrical.no-circuit` | 17 |
| Two-storey home with roof terrace (`sample:roof-terrace`) | Passed | 7 | 2 | 0 | 14 | 8 | `electrical.no-circuit` | 16 |
| Side-by-side duplex (`sample:side-by-side-duplex`) | Passed | 5 | 0 | 0 | 9 | 8 | `electrical.no-circuit` | 11 |
| Spa retreat (`sample:spa-retreat`) | Passed | 4 | 0 | 0 | 16 | 8 | `electrical.no-circuit` | 13 |
| Stacked duplex (`sample:stacked-duplex`) | Passed | 6 | 1 | 0 | 10 | 8 | `electrical.no-circuit` | 15 |
| Studio over living with roof deck (`sample:studio-roof-deck`) | Passed | 6 | 0 | 0 | 12 | 8 | `electrical.no-circuit` | 15 |
| Three-bedroom family home (`sample:three-bedroom`) | Passed | 6 | 4 | 0 | 13 | 8 | `electrical.no-circuit` | 12 |
| Three-storey home (`sample:three-storey`) | Passed | 7 | 2 | 0 | 18 | 8 | `electrical.no-circuit` | 21 |
| Three-storey home with terrace (`sample:three-storey-terrace`) | Passed | 4 | 1 | 0 | 18 | 8 | `electrical.no-circuit` | 20 |
| Tiny home (`sample:tiny-home`) | Passed | 6 | 1 | 0 | 7 | 8 | `electrical.no-circuit` | 12 |
| Stacked townhouse (`sample:townhouse`) | Passed | 6 | 1 | 0 | 9 | 8 | `electrical.no-circuit` | 12 |
| Two-bedroom home (`sample:two-bedroom`) | Passed | 6 | 3 | 0 | 9 | 8 | `electrical.no-circuit` | 12 |
| U-shaped courtyard home (`sample:u-shaped-courtyard`) | Passed | 4 | 0 | 0 | 20 | 8 | `electrical.no-circuit` | 11 |
| Workshop and cabin (`sample:workshop-cabin`) | Passed | 7 | 2 | 0 | 10 | 8 | `electrical.no-circuit` | 11 |
| Wizard, e, one floor (`wizard:e-1`) | Passed | 5 | 1 | 0 | 27 | 6 | `electrical.no-circuit` | 13 |
| Wizard, e, two floors (`wizard:e-2`) | Passed | 6 | 3 | 0 | 33 | 6 | `electrical.no-circuit` | 17 |
| Wizard, h, one floor (`wizard:h-1`) | Passed | 5 | 1 | 0 | 22 | 6 | `electrical.no-circuit` | 13 |
| Wizard, h, two floors (`wizard:h-2`) | Passed | 6 | 3 | 0 | 28 | 6 | `electrical.no-circuit` | 17 |
| Wizard, l, one floor (`wizard:l-1`) | Passed | 5 | 1 | 0 | 18 | 6 | `electrical.no-circuit` | 12 |
| Wizard, l, two floors (`wizard:l-2`) | Passed | 6 | 4 | 0 | 25 | 6 | `electrical.no-circuit` | 17 |
| Wizard, line, one floor (`wizard:line-1`) | Passed | 5 | 1 | 0 | 18 | 6 | `electrical.no-circuit` | 12 |
| Wizard, line, two floors (`wizard:line-2`) | Passed | 6 | 2 | 0 | 24 | 6 | `electrical.no-circuit` | 15 |
| Wizard, pinwheel, one floor (`wizard:pinwheel-1`) | Passed | 5 | 2 | 0 | 26 | 6 | `electrical.no-circuit` | 13 |
| Wizard, pinwheel, two floors (`wizard:pinwheel-2`) | Passed | 6 | 3 | 0 | 32 | 6 | `electrical.no-circuit` | 17 |
| Wizard, side, one floor (`wizard:side-1`) | Passed | 4 | 0 | 0 | 14 | 6 | `electrical.no-circuit` | 11 |
| Wizard, side, two floors (`wizard:side-2`) | Passed | 7 | 2 | 0 | 21 | 6 | `electrical.no-circuit` | 17 |
| Wizard, square, one floor (`wizard:square-1`) | Passed | 5 | 1 | 0 | 27 | 6 | `electrical.no-circuit` | 13 |
| Wizard, square, two floors (`wizard:square-2`) | Passed | 6 | 3 | 0 | 34 | 6 | `electrical.no-circuit` | 17 |
| Wizard, square, two floors, narrowest courtyard (`wizard:square-court-16`) | Passed | 6 | 4 | 0 | 32 | 6 | `electrical.no-circuit` | 17 |
| Wizard, square, two floors, widest courtyard (`wizard:square-court-32`) | Passed | 6 | 4 | 0 | 33 | 6 | `electrical.no-circuit` | 17 |
| Wizard, t, one floor (`wizard:t-1`) | Passed | 5 | 1 | 0 | 18 | 6 | `electrical.no-circuit` | 12 |
| Wizard, t, two floors (`wizard:t-2`) | Passed | 6 | 3 | 0 | 24 | 6 | `electrical.no-circuit` | 17 |
| Wizard, Two homes (`wizard:type-duplex`) | Passed | 4 | 0 | 0 | 23 | 7 | `electrical.no-circuit` | 13 |
| Wizard, Home and guest house (`wizard:type-guest`) | Passed | 5 | 0 | 0 | 17 | 6 | `electrical.no-circuit` | 12 |
| Wizard, Family home (`wizard:type-home`) | Passed | 4 | 0 | 0 | 14 | 6 | `electrical.no-circuit` | 11 |
| Wizard, Home and separate office (`wizard:type-office`) | Passed | 5 | 0 | 0 | 17 | 6 | `electrical.no-circuit` | 12 |
| Wizard, Tiny home or studio (`wizard:type-tiny`) | Passed | 5 | 0 | 0 | 7 | 6 | `electrical.no-circuit` | 11 |
| Wizard, Home and workshop (`wizard:type-workshop`) | Passed | 4 | 0 | 0 | 16 | 6 | `electrical.no-circuit` | 12 |
| Wizard, u, one floor (`wizard:u-1`) | Passed | 5 | 1 | 0 | 23 | 6 | `electrical.no-circuit` | 13 |
| Wizard, u, two floors (`wizard:u-2`) | Passed | 6 | 3 | 0 | 30 | 6 | `electrical.no-circuit` | 17 |
| Wizard, u, two floors, narrowest courtyard (`wizard:u-court-16`) | Passed | 6 | 3 | 0 | 28 | 6 | `electrical.no-circuit` | 17 |
| Wizard, u, two floors, widest courtyard (`wizard:u-court-32`) | Passed | 6 | 3 | 0 | 29 | 6 | `electrical.no-circuit` | 17 |
| Wizard, z, one floor (`wizard:z-1`) | Passed | 5 | 1 | 0 | 22 | 6 | `electrical.no-circuit` | 14 |
| Wizard, z, two floors (`wizard:z-2`) | Passed | 6 | 3 | 0 | 29 | 6 | `electrical.no-circuit` | 18 |
