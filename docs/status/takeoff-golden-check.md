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
