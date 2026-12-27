# 3D engine and walkthrough checklist

Persistent progress list for the
[3D engine and walkthrough directive (2026-12-16)](requirements/3D-ENGINE-WALKTHROUGH-DIRECTIVE-2026-12-16.md).
Work happens on branch `feature/3d-walkthrough`. `[x]` = implemented and tested (evidence named),
`[~]` = partly done, `[ ]` = not started. Nothing is ticked without a test.

## First priority: a hollow, furnished, walkable home

- [x] Hollow containers: posts, rails, castings, recessed steel walls, lining, floor, roof and
      ceiling as separate parts (`packages/render3d/src/shell.ts`; `test/shell.test.ts`).
- [x] Clear interior dimensions from the spec (40' HC floor top 148 mm, room 11,904 × 2,224 mm;
      drawing values, not construction data).
- [x] Door and window openings cut into steel and lining; frames, leaves and glass; deleting an
      opening rebuilds the wall (`shell.test.ts`).
- [x] Joins remove the shared wall on both containers and connect the floors; unjoined
      neighbours keep both walls (`shell.test.ts`, `walk.test.ts`).
- [x] Interior stairs: openings in the ceiling, roof and the floor above; the flight rises one
      floor-to-floor height (`shell.test.ts`, `render3d.test.ts`).
- [x] Collision world from the same parts the renderer draws, per level elevation, with a
      uniform grid (`packages/render3d/src/walk.ts`).
- [x] Grounded walker: capsule in plan, wall sliding, bounded substeps (no tunnelling at 5 fps),
      gravity, step-up, stairs up and down, ceilings (`walk.test.ts`).
- [x] Closed doors, windows and furniture block; doors open and close with E or a click within
      3 m (view state only, the design is unchanged) (`walk.test.ts`, `tests/e2e/view3d.spec.ts`).
- [x] Walk start: a picked plan point when the body fits there, else outside the first ground
      floor exterior door; *Outside* returns there (`walk.test.ts`, `view3d.spec.ts`).
- [x] Fly mode kept separately (no collisions) (`view3d.spec.ts`); eased starts and stops, forward
  follows the view (pitch included), straight-down look, Space / C up and down, wheel speed
  (owner request 2026-12-18; `fly.test.ts`, `view3d.spec.ts`).
- [x] Lock button: navigation only in 3D (no drags, gizmo, placing or keyboard edits); Roof off
  and Ceilings off on the toolbar (owner request 2026-12-18; `view3d.spec.ts`).
- [x] Furnished demonstration home: kitchen with island and dining, living, office in a separate
      unjoined box, two bedrooms and two bathrooms, interior stair, porch, roof deck and outdoor
      stair (`packages/model/src/v4/samples.ts`; `samples.test.ts`, `tests/e2e/samples.spec.ts`).
      Lighting and finishes wait for §10.
- [x] Sample designs (owner request 2026-12-16): eleven furnished layouts from a studio to a
      six-box residence, File → Sample designs, the top-bar Samples button or the empty-plan
      start card (2026-12-17); each is validated, its furniture is checked
      against walls, stairs, open door leaves and other furniture, and every container and item
      must be reachable on foot from the front door in the collision world (`samples.test.ts`).

## Remaining by directive section

- §2 Open source: [x] evaluation of openPlan3D, three.js Octree/Capsule/PointerLockControls,
  navcat, three-mesh-bvh, Poly Haven, Kenney: licences checked (MIT; assets CC0), decisions and
  reasons in [design/3D-OPEN-SOURCE-EVALUATION.md](design/3D-OPEN-SOURCE-EVALUATION.md). Nothing
  new ships yet; Poly Haven and Kenney are candidates for §10 and §9.
- §3 Geometry: [~] corrugation is drawn as flat recessed panels (no profile yet); [ ] lining
  thickness from the chosen wall assembly; [ ] LOD beyond the full/simple detail switch.
- §4 Openings: [~] door and window types share one frame/leaf model; [ ] handles, sills, trim
  variants, sliding and double leaves animated; [ ] engineering warnings shown in walk mode.
- §5 Walkthrough: [x] keys, drag look, Shift, acceleration, gravity, Esc; [x] pointer lock
  (*Mouse look*, crosshair, click acts at the centre, Esc releases the mouse first); [x] touch
  joystick (analog, dead zone; automatic on touch screens); [x] walk settings: eye height
  1.0–2.0 m (sets the headroom body height), speed 0.3–3 m/s, field of view 40–100°, look
  sensitivity, invert, reduced motion (follows the system; caps 1 m/s, no running, eased starts);
  kept in the browser; [x] start point picked in the 2D plan (*Start from plan*; a point with no
  room to stand falls back to the entrance and says so) (`render3d/src/controls.ts`;
  `test/controls.test.ts`, `tests/e2e/walkcontrols.spec.ts`). [ ] Gamepad; touch look uses drag.
  Note: each frame advances at most 0.25 s, so below 4 fps walking slows down.
- §6 Multi-storey: [x] walking up and down interior stairs; [x] the active level follows the
  walker (with a notice); [ ] landings, handrails and guards as colliders, headroom checks,
  adjustable floor-to-floor heights.
- §7 Viewing modes: [x] orbit, walk, fly, section, level isolation, guided tours (§8); [x] 3D →
  *View*: presets (everything, no roof, dollhouse), seven element categories (roofs, ceilings,
  walls, floors and decks, doors and windows, furniture, stairs), wall see-through 0–85% (below
  50% opacity clicks pass through walls), perspective or orthographic orbit, exploded levels
  (3 m apart; editing pauses, clicking selects), mini-map while walking; view state only, kept in
  the browser; walking still collides with hidden parts (`render3d/src/viewmodes.ts`;
  `test/viewmodes.test.ts`, `tests/e2e/viewmodes.spec.ts`).
- §8 Automatic walkthroughs: [x] clearance-aware A* over the walker's collision world (floor
  height as third coordinate, so stairs and upper floors are found), smoothed, never partial;
  unreachable or blocked goals rejected with a reason; closed doors on the route open (view
  state); the route is walked by the same physics as the keys (`render3d/src/nav.ts`;
  `test/nav.test.ts`). [x] Double-click a floor to walk there. [x] Named viewpoints (save, go,
  rename, delete) and tours (ordered stops, wait per stop) saved in the design file, one undo step
  each, validated on load (`model/v4/walkthrough.ts`, `editor-core` commands;
  `walkthrough.test.ts`). [x] Play, pause, resume, stop, speed; walking keys pause; a tour with an
  unreachable stop does not start and names it (`render3d/src/tour.ts`; `tests/e2e/tours.spec.ts`).
  [x] Mini-map (north up, 16 m across, route drawn, click to walk there). [ ] Looping tours; room-to-room by room name (rooms are not modelled yet).
- §9 Furniture editing in 3D, GLB/glTF import: [ ]
- §10 PBR materials and lighting presets: [ ]
- §11 Export (PNG 1080p/4K, GLB, room views): [ ]
- §12 Performance at 16–1,000 containers with the hollow shells: [~] the existing perf budgets
  run in `npm run perf`; walk start time and frame times are not measured yet.
- §13 Demonstration home, 22-step journey, screenshots and recording: [~] the home and an E2E walk
  from its front door up the interior stair (`samples.spec.ts`); journey, screenshots, recording open.
