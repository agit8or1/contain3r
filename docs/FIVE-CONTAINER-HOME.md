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
| Score of the use of space | 78.1 | 87.9 |
| Floor counted as hall | 1.5 % | 6.0 % |
| Floor of no use | 10.6 % | 0.3 % |
| Steel taken out between containers | 22.9 m | 25.1 m |
| Inner walls | 19.5 m | 36.3 m |
| Estimate of cost, all averages | $261,215 | $266,702 |

The hall share before is too low: the empty floor in the middle of the great room, about 15 by 24 ft, passed as living room. The last three lines were measured on the finished homes with circuits and heating drawn. The estimate is a rough average and not a quote. Every opening in the steel needs an engineer's design.

What is not met, and why:

- **Pantry room:** none. The kitchen has a tall pantry cabinet; a room of 25 sq ft would come out of the dining or living area.
- **The queen bed of one bedroom** has one long side at the wall and one nightstand. The directive asks for both sides free: not met. The room is 7′-4″ wide, and a queen bed in its middle leaves about 13 in on each side. Tried: the wall between the two bedrooms moved 17 in, which makes them about 94 and 139 sq ft and takes about 5 m more steel out. **Decided by the owner on 2026-12-30, for this home only: it stays as drawn.** For other homes two free long sides stay the aim, and where they are not reached the plan's notes say so.
- **The main bedroom is entered through its dressing room.** Tried: a short entry of its own with the closet behind it. The closet falls from 52 to 26 sq ft, with too little room to stand before the clothes, and 23 sq ft become hall. **Decided by the owner on 2026-12-30, for this home only: it stays as drawn.**
- **Dining:** a table for six with five chairs; its other long side is at the wall. Two of them have less than 1′-6″ behind to sit down and get up.
- **Heating and cooling:** no unit is drawn in the dressing room.
- **A door to a deck on the east side** opens from the theater.

- **Windows of the bedrooms between two others** are 2 ft wide, as in the wizard's other plans: the end wall is the only one outside, and the bed's head takes part of it. Whether such a window is large enough as a way out depends on the product; the checks ask for its clear opening.
- **A queen bed in a bedroom between two others** has no nightstand: beside it there is only the way to the window. A twin bed there has one, next to the pillow.

## Other rooms in five containers

The same plan is drawn for these, always with five containers, bedrooms of 114 sq ft or more, 6 % hall and at most 1 % floor of no use. Before, bedrooms had 84 sq ft and 9 to 15 % of the floor had no use.

| Rooms | Before | After |
|---|---:|---:|
| 3 bedrooms, 2 baths, theater | 74.9 | 86.8 |
| 3 bedrooms, 3 baths, theater | 77.8 | 87.3 |
| 4 bedrooms, 2 baths, laundry | 78.0 | 89.1 |
| 4 bedrooms, 3 baths | 77.8 | 88.6 |
| 4 bedrooms, 3 baths, laundry | 81.0 | 88.3 |

## Six containers

One container more behind the living room makes it two containers deep: the sofa faces the television, a table for six has chairs on both sides, and books and two seats stand by the front window. Beside the hall there is one small room more. Same containers and rooms as before; bedrooms of 182 and 114 sq ft in place of 84; hall 9.6 %.

| Rooms, all with a theater | Score before | after | No use before | after | Steel taken out before | after | Estimate before | after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 bedrooms, 2 baths, laundry | 74.0 | 87.4 | 18.6 % | 0.8 % | 27.7 m | 31.1 m | $297,842 | $303,870 |
| 4 bedrooms, 3 baths | 73.8 | 87.1 | 18.3 % | 0.8 % | 27.7 m | 31.1 m | $307,198 | $316,545 |
| 4 bedrooms, 3 baths, laundry | 76.5 | 87.8 | 14.5 % | 0.4 % | 27.7 m | 31.1 m | $310,122 | $314,345 |

Not covered: three bedrooms and three baths with theater and laundry, for which six containers have more room than its rooms need. It keeps the earlier plan.

## Four containers

Three bedrooms and two baths. Behind the living room there are two rows: the main bedroom takes both on the west side, with a shower room and a dressing room between it and the hall. The shared bathroom is beside the mouth of the hall; past it is the laundry, or a storage room, with its door at the dining table. Same containers and rooms as before.

| Rooms | Score before | after | No use before | after | Steel taken out before | after | Estimate before | after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 bedrooms, 2 baths | 80.9 | 87.8 | 8.4 % | 1.8 % | 14.4 m | 19.3 m | $221,992 | $218,987 |
| 3 bedrooms, 2 baths, laundry | 83.5 | 88.7 | 4.1 % | 0.4 % | 14.4 m | 19.3 m | $224,917 | $221,037 |

The main bedroom has 182 sq ft in place of 84, the others 114. The shared bathroom and the laundry have 42 sq ft each, less than the 55 and 50 aimed at. The laundry is within 5 ft of a bed in the next room: its machines are heard there. The main bathroom has a walk-in shower and one basin, the shared one the tub.

## Three containers

Two bedrooms and one bath. The main bedroom takes the last two containers at the east side and is entered from the living room; a short hall leads to the bathroom, the second bedroom and the back door; the laundry, or a storage room, is beside the kitchen. Same containers and rooms as before. Bedrooms of 176 and 111 sq ft in place of 84, both with a closet; the bathroom has 58 and the laundry 84 sq ft.

| Rooms | Score before | after | No use before | after | Steel taken out before | after | Estimate before | after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2 bedrooms, 1 bath | 85.4 | 89.6 | 1.6 % | 2.9 % | 9.6 m | 14.5 m | $171,210 | $170,176 |
| 2 bedrooms, 1 bath, laundry | 84.8 | 89.1 | 3.8 % | 2.9 % | 9.6 m | 14.5 m | $174,135 | $169,851 |

What is not met: the queen bed of the second bedroom has one long side at the wall. Decided by the owner on 2026-12-30: it stays as drawn. The door of the second bedroom opens near the table. The sample "Home with a separate workshop" uses this plan.

## The seats in the living room

With three, four and five containers the sofa stood along the wall and only the armchairs faced the screen. Now the sofa faces it, about 9 ft away, with the armchairs along the wall between. With six it was so already. The scores fall by about half a point; they stand in the tables as they are now.

## Decided for four and six containers

Decided by the owner on 2026-12-30 for these plans too: the main bedroom is entered through its dressing room, and the queen bed has one long side at the wall. For the samples and all other plans two free long sides and a way of its own into the main bedroom stay the aim, and where they are not reached it is said.

With "Keep more of the steel" chosen in the wizard, homes of three to six containers get the earlier plan: the new one takes out more steel.

The second and third bedroom may each have a queen or a twin bed. With other beds, special bathrooms, a study, a larger kitchen or living room, more storeys, or other numbers of containers the wizard still draws its earlier plan.
