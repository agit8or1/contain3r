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
