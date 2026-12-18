# Takeoff v2 golden fixtures: independent check (2026-12-14)

The golden fixtures in `packages/engine/test/takeoff-v2.golden.test.ts` (G01–G32) were worked by
hand from the millimetre geometry. A second, independent worker then recomputed them from a
written brief: the container and opening sizes, the assembly formulas, the parameter defaults
and 20 scenario descriptions. That worker had no access to the code or to the expected values.

**Result: all 76 recomputed values agree** with the fixtures to 4 decimal places, and every
rounded quantity is identical.

The check found one inconsistency, which has been fixed. The wall-removal record "panels removed"
used the external shared length (2 × 19.875 ft × 7.851 ft = 312.08 sf). Each container's interior
wall area deducted only the panel between its corner posts (2 × 151.92 = 303.84 sf). The corner
posts are not removed, so the record now uses the interior lengths: (La + Lb) × Hc = 303.84 sf
(G20). The beam keeps the external length Lr plus bearing.

Notes from the check, kept as documented behaviour:
- A selected product's rough opening drives the cut and installation quantities (G31). The
  container's interior wall area deducts the opening's own size in the design.
- Joint compound, sill pan and linear steel items are not rounded. They are converted to packs
  by the purchase step from the chosen product's sourced coverage.
- Studs are a count (ceiling of spacing) and then rounded up again after waste.
- Bathroom wall tile makes no deduction for doors (stated as an assumption on the record).
- Every ratio and waste factor is an editable default tagged "contain3r default — verify".

## Floor systems and room floors (F01–F12, 2026-12-18)

`packages/engine/test/takeoff-v2.floors.test.ts` was worked by hand from millimetres, then
recomputed by an independent worker from a written brief (sizes, formulas, waste, rounding and
nine scenario descriptions) with no access to the code or the expected values. **All 23
recomputed values agree** to 4 decimal places, and every rounded quantity is identical (e.g. the
carpeted room left of a 100 mm wall: 73.3932 sf → 81 sf, tack strip 34.4554 → 35 lf; vinyl on the
rest of the container 75.9248 → 84 sf).

Points the check raised, kept as documented behaviour:
- Rooms are measured to the wall's face (interior wall thickness excluded), as the Rooms panel
  states. The strip under an interior wall stays with the container's floor (2.53 sf here), a
  small overcount on the side of buying enough.
- Tack strip runs on the room's whole perimeter, including along interior walls.
- Lines without waste still round up (thin-set and grout 149.32 → 150 sf).

## Door types and options (D01–D10, 2026-12-18)

`packages/engine/test/takeoff-v2.doors.test.ts` was worked by hand from millimetres, then
recomputed by an independent worker from a written brief (door sizes, facts, parameters, line
formulas, default finishes and seven scenarios) with no access to the code or the expected values.
**Every recomputed value agrees** to 4 decimal places, and every rounded quantity is identical
(e.g. barn track 2 × (3 + 4/12) = 6.6667 → 7 lf; barn leaf 45.5556 sf → stain 46, clear coat 92;
French pair weatherstrip 18.3333 → 19 lf, threshold 5 lf unrounded).

Points the check raised:
- The barn overlap was stated twice: a fixed 50.8 mm in the leaf area and an editable parameter in
  the track. **Fixed**: one value (2 in, `BARN_LEAF_OVERLAP_MM`) gives a `leafW` fact that both
  the track and the leaf area use; the parameter is gone.
- The single door's leaf area is 40.00000000000001 sf in floating point; the engine's rounding
  tolerance gives 40, not 41 (D09 pins it).
- Pocket, barn and bifold doors in a container wall also get weatherstrip and threshold
  (documented: "not needed when the unit comes with its own").
- Door stops and the lockset follow hinged leaves only (one lockset per opening), as intended.

## Construction estimating directive §19 and cut lists (2026-12-18)

The validation project (`validationCourtyardSix()`: six 40hc round a courtyard), the §19 spray
foam, rigid board and window cases, and the linear stock cut lists were recomputed by an
independent worker by hand from a written brief (positions, sizes, the 2 mm touch tolerance,
the cutting rule and kerf), with no access to the code or the expected values. **Every
recomputed value agrees** with `packages/geometry/test/envelope.test.ts`,
`packages/engine/test/directive-19.test.ts` and `packages/engine/test/linear.test.ts`:
gross 178,344,576 mm² (1,919.69 sf); courtyard 12,192 × 7,316 mm, 89,196,672 mm² (960.10 sf),
perimeter 39,016 mm; outer perimeter 68,272 mm; shared 34,136 mm; exposed wall 310,706,048 mm²
(3,344.41 sf); courtyard open at a 10 mm gap, closed at 1 mm; with a 20 ft box in the middle
74,427,268 mm² and 56,008 mm; foam 2,500 / 2,750 bf, 6 kits; board 35 sheets, 9 bundles of 4,
4 of 10, 69 for two layers; window 16 sf, 16 lf, tape 19 lf; cut lists 2, 3, and 7/6/6/4/4
sticks (8–16 ft) for the baseboard, 12 ft above its bound of 5.

Point the check raised: with zero kerf, five 5 ft pieces buy least as 10 ft sticks (3); with the
1/8 in kerf Contain3r uses, two 5 ft pieces no longer fit a 10 ft stick and 16 ft wins. The kerf
is stated in the cut list's assumptions.

## Cutting and fabrication (2026-12-18)

The cut quantities of `packages/engine/test/cutting.test.ts` and `packages/geometry/test/steel-cuts.test.ts`
were recomputed by hand by an independent worker from a written brief (the charging rules, the
test rates and the geometry), with no access to the code or the expected values. **Every
recomputed value agrees**: the §19 passage with plasma at 10 lf/hr, crew 2: 192 sf, 80 lf,
8 crew-hours, 16 labour-hours, 2 tip sets, 2 discs (1.6 rounded up), 4 grinding hours,
1 handling hour, 384 lb; a 3 ft × 80 in door 20 sf, 19.3333 lf; the same door half inside a
removal through both walls 20 sf, 19.3333 lf, 1.9333 crew-hours; a second overlapping door
10 sf, 9.6667 lf; the two-earlier-cuts case 2,000,000 mm², 5,000 mm.
