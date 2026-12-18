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
