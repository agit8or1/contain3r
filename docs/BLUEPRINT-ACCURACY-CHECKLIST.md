# Blueprint accuracy checklist

Progress on [requirements/BLUEPRINT-ACCURACY-DIRECTIVE-2026-12-26.md](requirements/BLUEPRINT-ACCURACY-DIRECTIVE-2026-12-26.md)
(23 sections). `[x]` done and tested, `[~]` partly, `[ ]` open.

- [~] **1 One source of geometry**: `engine/src/snapshot.ts`. Read by the floor plans, all schedules, container elevations' marks, the plan and
  code checks, cost per square foot and the 3D linings' thickness. Open: takeoff, electrical and HVAC layouts find rooms themselves (same
  function, inside the steel); the 3D lining does not follow an insulation design.
- [x] **2 Dimensions and rounding**: 1/8 in on drawings and schedules (metric: whole mm), exact positions in every string, openings from a named
  corner in the schedule and along the outer walls on the plan. The precision is chosen in the Build plans dialog.
- [x] **3 Areas and rooms**: area schedule, room schedule with finished and inside-steel areas, names and where they come from, zones of open rooms,
  narrowest width, courtyards outside every area, cost per square foot of footprint and of finished floor.
- [~] **4 Finished interior sizes**: `geometry/src/finish.ts`; schedules say when the lining is assumed. Open: 3D with an insulation design; local
  ceiling reductions.
- [~] **5 Structural openings**: S marks on the layout, container elevations and schedule; openings told apart from cuts; what is left of each wall;
  rails; status. Open: marks in the cut list; documents per modification.
- [~] **6 Foundation and site**: `supportPlan` in `engine/src/foundation.ts`; sheet S-201 with grid and support schedule, marked assumed,
  preliminary or documented; no size given. Site conditions with their source (`model/src/v4/conditions.ts`). Open: utility entries and drainage on the drawing.
- [~] **7 Roofing and drainage**: sheet A-151 (`roofsheet.ts`): roofs, slope, drainage, gutters, courtyards; says so when nothing is designed.
  Open: downspouts and openings have no place, roof sections, flashing details.
- [~] **8 Insulation and envelope**: default foam and board are an allowance, not measured. Open: envelope sections and details.
- [~] **9 Doors, windows, egress, accessibility**: a unit size can fail an egress or ventilation rule but never pass it; picture windows count for
  neither. Open: clear openings from products, landings, accessible routes.
- [~] **10 Electrical**: equipment that waits for a product and unassigned devices are listed beside the panel schedule; cable lengths say they are
  schematic; the layout keeps off pocket-door cavities. Open: load calculation, service, subpanels, bonding, CO alarms.
- [~] **11 Plumbing**: water and drain riser diagrams (`riser.ts`), vents marked as not designed. Open: cleanouts, condensate, fall.
- [ ] **12 HVAC**
- [~] **13 Code engine**: explicit states (pass, fail, missing information, professional review, not verified, not applicable) and a count of each.
  Open: rule fields, jurisdiction, coverage report.
- [~] **14 PDF quality**: embedded font (Arimo), read back with a PDF reader in the tests: no character replaced;
  3D pictures at medium quality or better, lit from the camera's side. Labels and dimensions placed clear of each other
  (tested), turned text centred, headings never split inside a word. Open: revision block, detail references.
- [~] **15 Drawing package**: the cover tells drawing sheets from PDF pages. Open: missing sheets, packages by discipline.
- [ ] **16 Takeoff and cut lists** / [ ] **17 Costs**
- [~] **18 Conflicts**: `reports/src/checks/conflicts.ts`: pocket doors against devices, pipes, openings and wall ends; panel space; fixtures and
  ducts on beam lines; drains against supports and rails; furniture, doors and windows. Open: stairs headroom, roof penetrations, proposed fixes.
- [x] **19 Readiness dashboard**: File → What do I need to finish? (`checks/readiness.ts`, `ui/ReadinessContent.tsx`).
- [ ] **20 Setup wizard**
- [ ] **21 Tests and fixtures** / [ ] **22 Performance and old projects** / [ ] **23 Final 15-item report**
