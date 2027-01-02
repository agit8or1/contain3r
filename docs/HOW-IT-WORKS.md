# How Contain3r works things out

What stands behind the designs, the prices and the checks, and where they end. The unreleased features are marked in the
[changelog](../CHANGELOG.md); what is done, tested and open, section by section, is in the
[checklist](COST-DIRECTIVE-MATRIX.md).

## How a design is made

1. The design wizard draws a home from the rooms, the layout and the containers you choose.
2. Electrical, heating and cooling, insulation, roof covering and sealing are added as starting choices.
3. The home is checked and corrected before it opens. What is left is listed, not hidden.
4. **Optimize Design** tries other plans and shows up to five that really differ, each the best at one goal: lowest
   estimated cost, least steel cut, most usable floor, privacy, storage, shortest pipes and others. A goal that cannot be
   measured from a drawing, such as resale value, is not offered.

The searches use no chance: the same wishes give the same plans. Your design changes only when you apply something, and
one undo takes it back. Locked items stay.

## Where a price comes from

The estimate looks for each line in this order: a quote for this home, a price you collected for the place, its state or
the country, then a published average with its source and range. The published averages can be taken at a local cost index
that you enter with its source; your own prices are not changed by it.

- Work without a price is listed and is **not** in the total. It is never counted as nothing.
- Two prices that may have the same work in them are shown for you to settle. Nothing is taken off by itself.
- A quote takes the place of the estimate for its parts, once.
- Overhead, profit, tax and reserve are separate lines, and count only when you enter them.
- Every figure in the cost tables says how sure it is, by rules printed beside the table.

**Limits of the sources.** Published averages are for planning. They are not quotes, most are for the whole country, and
they age. The pages they were read from, with dates, are in
[PRICE-RESEARCH-2027-01-01.md](PRICE-RESEARCH-2027-01-01.md).

### Setting up local prices

1. Under **Building site**, enter the location, the distance to the container depot and, if you have them, local indexes.
2. Open **Prices, budget, offers and payments** (Ctrl+K, then type "price"). Download the price list, fill in the lines
   you know, and read it in again as CSV, Excel or JSON. You see each row before it is used.
3. Enter quotes as they come, with what they include and leave out.

### Doing the work yourself

Under **Quantities → Rates of the estimate**, choose who does the work. For your own work only the material is counted, and
only where a source gives its price apart from the labor. Other work you do yourself stays at a contractor's price and is
named. Your own hours are not in the total, and the estimate says so.

## How material is counted

Every quantity shows its formula, the sizes it was worked out from, the waste and the source of each number. See
[MATERIAL-ESTIMATING.md](../MATERIAL-ESTIMATING.md).

## Structure: a look, not a design

The program measures how much of each container's wall is cut away, which openings are wide, and where posts stand over
nothing. It sizes no beam, post, weld or foundation. Member sizes appear only when you enter them from your engineer. Most
openings in container walls need a structural engineer.

## Roofs

The containers' original steel roofs can be the finished roof. No second roof is drawn, asked for or priced unless you
choose one. **Compare roofs** sets seven kinds side by side with their added cost, what has no price, height, upkeep and
moisture. The state of an original roof is what you enter after looking at it.

## Energy

**Heating and cooling in a year** multiplies the areas of the drawing by the insulation you entered and the degree days of
your climate, and adds leaks and, when entered, the sun through the windows. Without a figure there is no result that
needs it. It compares plans. It does not choose the size of equipment: that takes a load calculation (ACCA Manual J) by a
contractor.

## What professionals have to do

Structure, foundation, wiring, plumbing, heating and cooling, energy code and permit belong to licensed people where you
build. **What do I need to finish?** keeps four things apart: design, price, review and permit. A review or a permit is
shown only when you record it, and a later change to the design says that the record is for an older state.

The code rules are drafts for two editions of the Florida Building Code, Residential. None is verified by this project.
For other states the program says that it has no rules.

## Files you can take out

| File | For |
|---|---|
| PDF | Build plans in packages for one reader each, reports |
| Word, Excel, CSV | Material lists, schedules, costs, comparison of designs |
| DXF | Plans at true size for CAD |
| GLB, OBJ | The 3D model |
| SVG, PNG, JPEG, WebP | Plan sheets and pictures |
| JSON | The whole design; the only one that can be opened again |

There is no IFC or DWG export.

## Known limits

- Framed rooms between containers, garage doors and garage slabs cannot be drawn as such.
- A side-by-side home with one or two bedrooms has no bedroom with room to turn a wheelchair. The wizard says so and offers
  plans that have it. Grab bars and the way in without steps are left for you to plan.
- A single 20 ft container holds one full or twin bed beside its kitchen.
- Vents, falls of drains, pipe and wire sizes, and duct sizes are not designed.
- Without a graphics card the first 3D picture of the build plans can hold the page for several seconds. Measured times:
  [PERFORMANCE-PLANS-2027-01-02.md](PERFORMANCE-PLANS-2027-01-02.md).
- Chromium is tested on every change; Firefox and Safari are not.

## Updating a server

Back up first. Saved designs of older versions are read by newer ones; a newer design opened in an older version can lose
what that version does not know. Database changes run in order at the start of the server. How to run the tests is in
[TESTING.md](../TESTING.md).
