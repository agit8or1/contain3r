# The home of the directive of 2026-12-30: floor before and after, and the targets

Five 40′ high cubes side by side, three bedrooms, two baths, laundry and theater (`packages/reports/test/five-side-home.ts`), as the wizard draws it. Areas are finished floor, measured in the model with the assumed linings. The new plan is in `packages/model/src/v4/wizard-core.ts`; designs already saved keep theirs.

| Room | Before, sq ft | After, sq ft | Target, sq ft |
|---|---:|---:|---:|
| Primary bedroom | 84 | 182 | 165 |
| Its closet (dressing room) | none | 52 | 45 |
| Bedroom 2, with closet | 84 | 114 | 115 |
| Bedroom 3, with closet | 84, no closet | 114 | 115 |
| Bath of the main suite | 84, not joined to a bedroom | 87 | 75 |
| Shared bath | 84 | 53 | 55 |
| Laundry | 84 | 52 | 50 |
| Theater | 176 | 176 | 155 |
| Kitchen, dining, living, hall | 778 | 587 | 650 (155 + 110 + 235 + 150) |
| Pantry | none | a pantry cabinet in the kitchen | 25 |
| Other storage | none | 28 | 30 |
| **All** | **1,457** | **1,446** | **1,480** |

| Measure | Before | After |
|---|---:|---:|
| Score of the use of space | 78.1 | 88.9 |
| Floor counted as hall | 1.5 % | 6.0 % |
| Floor of no use | 10.6 % | 0.4 % |
| Steel taken out between containers | 22.9 m | 25.1 m |
| Inner walls | 19.5 m | 36.3 m |
| Estimate of cost, all averages | $261,215 | $266,702 |

The hall share before is too low: the empty floor in the middle of the great room, about 15 by 24 ft, passed as living room. The last three lines were measured on the finished homes with circuits and heating drawn. The estimate is a rough average and not a quote. Every opening in the steel needs an engineer's design.

What is not met, and why:

- **Pantry room:** none. The kitchen has a tall pantry cabinet; a room of 25 sq ft would come out of the dining or living area.
- **The queen bed of one bedroom** has one long side at the wall and one nightstand. The directive asks for both sides free: not met. The room is 7′-4″ wide, and a queen bed in its middle leaves about 13 in on each side. Tried: the wall between the two bedrooms moved 17 in, which makes them about 94 and 139 sq ft and takes about 5 m more steel out. A smaller bed or this wall is the owner's choice.
- **The main bedroom is entered through its dressing room.** Tried: a short entry of its own with the closet behind it. The closet falls from 52 to 26 sq ft, with too little room to stand before the clothes, and 23 sq ft become hall. This too is the owner's choice.
- **Dining:** a table for six with five chairs; its other long side is at the wall. Two of them have less than 1′-6″ behind to sit down and get up.
- **Heating and cooling:** no unit is drawn in the dressing room.
- **A door to a deck on the east side** opens from the theater.

This plan is drawn for exactly these rooms with the wizard's own choice of beds and baths. With other choices the wizard still draws its earlier plan.
