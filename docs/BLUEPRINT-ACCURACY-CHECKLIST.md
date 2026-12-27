# Blueprint accuracy checklist

Progress on [requirements/BLUEPRINT-ACCURACY-DIRECTIVE-2026-12-26.md](requirements/BLUEPRINT-ACCURACY-DIRECTIVE-2026-12-26.md)
(23 sections). `[x]` done and tested, `[~]` partly, `[ ]` open.

- [~] **1 One source of geometry**: `engine/src/snapshot.ts` built and tested. Open: plans, 3D, reports, checks and costs do not read it yet.
- [~] **2 Dimensions and rounding**: shared length formatting. Open: opening dimensions from a datum on the plans.
- [~] **3 Areas and rooms**: gross, finished and room areas in the snapshot. Open: reports show them; cost per finished sq ft.
- [~] **4 Finished interior sizes**: `geometry/src/finish.ts`. Open: 3D and sheets still use their own wall constants. (3D no longer draws
  wall ends and indoor devices through the outside steel: `render3d/test/through-steel.test.ts`.)
- [ ] **5 Structural openings**: marks shared by plan, schedule and cut list; IDs on structural items.
- [ ] **6 Foundation and site**: an assumed foundation is labelled as assumed.
- [ ] **7 Roofing and drainage**
- [ ] **8 Insulation and envelope**: spray foam is called measured without a design for it.
- [ ] **9 Doors, windows, egress, accessibility**: egress uses unit sizes, not clear openings.
- [ ] **10 Electrical**: the tankless heater has no circuit.
- [ ] **11 Plumbing** / [ ] **12 HVAC**
- [ ] **13 Code engine**: result states (never turn missing information into a pass).
- [~] **14 PDF quality**: embedded font (Arimo), read back with a PDF reader in the tests: no character replaced;
  3D pictures at medium quality or better, lit from the camera's side. Open: label collisions, small dimension text on large sheets.
- [ ] **15 Drawing package**: sheet count against page count.
- [ ] **16 Takeoff and cut lists** / [ ] **17 Costs** / [ ] **18 Conflicts**
- [ ] **19 Readiness dashboard** / [ ] **20 Setup wizard**
- [ ] **21 Tests and fixtures** / [ ] **22 Performance and old projects** / [ ] **23 Final 15-item report**
