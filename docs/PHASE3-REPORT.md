# Phase 3 — Advanced 3D designer: progress report

- Date: 2026-12-12.
- Branch: `phase-3-3d-editor`, from the approved Phase 2 (local tag `phase-2-complete`).
  It is local only: nothing pushed, no PRs, no tags published, and nothing sent to the Oasis repository.
- Checkpoint before the work: `checkpoint/pre-phase-3-20261212`.
- Decisions: ADR 0011 (new editor is the default), 0012 (instanced 3D scene), 0013 (rooms),
  0014 (openings on interior walls), 0015 (vector drawing sheets).
- Status: **the first Phase 3 increment is complete and tested. Phase 3 continues** (§4).

## 1. Owner instructions

| Instruction | Status | Evidence |
|---|---|---|
| New editor becomes the default; original Oasis-derived editor kept at /legacy/ | Done | ADR 0011. Root `index.html` redirects to `apps/web/dist/`. E2E "the root URL opens the new editor, over http and from disk". The classic E2E suite and the audit run against `/legacy/` (audit 27 pass / 0 fail, unchanged) |
| Continue from the actual project state; don't repeat or overwrite work | Done | Baseline re-run on the Phase 2 branch before any change (lint, types, 222 unit, 62 E2E, audit 27/0). Phase 2 was tagged `phase-2-complete`, and Phase 3 branched from it |
| Maintain Git checkpoints | Done | `checkpoint/pre-phase-3-20261212`; local commits on `phase-3-3d-editor` |
| Don't push to the Oasis repository; don't publish without approval | Done | No remote operations |

## 2. Priorities

| # | Priority | Status | What was built | Evidence |
|---|---|---|---|---|
| 1 | Interactive 3D editing | **Done** | Click/Shift-click select (groups expand), drag on the level floor with face/corner snapping (active level and level below), move gizmo (x/z axes) and rotate ring, R / Delete / Ctrl+Z / Ctrl+Y in 3D, library drop or click placement with a ghost, Esc cancels | `tests/e2e/view3d.spec.ts` (12 tests) |
| 2 | Full 2D/3D synchronisation | **Done** | Both views edit through the same `EditorStore` commands. The 3D scene follows the change stream incrementally, including drag previews. Split view shows both live. Selection, active level and undo are shared | Unit: incremental = full rebuild under random edits; 2D/3D footprints agree within 1 mm for every element type. E2E: selection sync, split-view live preview, undo restores both |
| 3 | Multiple floors and large layouts | **Done** | Per-level instanced groups. Elevations follow spec changes. Level modes: all / up to active / active only. Clicking an item on another level activates that level | E2E level isolation, elevations. Perf at 16 → 1,000 containers (§3) |
| 4 | Interior walls and accurate room dimensions | **Done** | Rooms from spaces and interior walls (exact areas for rectilinear plans, 100 mm closure tolerance). Net area and W × D are shown on the plan, in the Rooms panel and on drawings. Irregular rooms and diagonal walls are reported | `rooms.test.ts` (8, including a property test: rooms + walls = floor). E2E: a wall splits a box into two rooms with exact areas |
| 5 | Doors, windows, stairs, architectural elements | **Done** (partial) | Doors and windows hosted on interior walls (face choice, slide, re-clamp, cascade). Stairs with riser count, riser height and going. New `opening-blocked` warning | `phase3.test.ts`, `architecture.spec.ts`. Not yet: railings, ramps, custom floor-to-floor heights |
| 6 | Container alignment and snapping | **Done** | Wall endpoints snap to container inner corners and faces, wall ends and wall lines, then the grid. Ortho by default, Shift = 15° polar, Ctrl+Shift = free. Exact snapped coordinates (no float residue). "Move by" offset command | Unit `snapWallPoint`, `polar`, `snapMove`. E2E polar wall, move-by |
| 7 | Structural visualisation | **Done** (screening) | Castings coloured by support status, load paths, ground support points, wall removals. Counts in a legend labelled "preliminary screen — not a structural analysis" | Unit: structure summary. E2E structure legend. No loads, members or foundation sizes: those stay engineering-dependent |
| 8 | Professional vector drawing exports | **Done** (plans) | Vector plan sheets at standard scales (ANSI B / A3): dimensions, rooms, openings, stairs, north arrow, scale bar, title block with notice and attribution. SVG export of the active level; the PDF plan pages are now vector and to scale | `drawing.test.ts` (scale accuracy: 40' = 254.000 mm at 1/4" = 1'-0"). E2E: SVG and PDF (MediaBox 1224 × 792 pt). Not yet: elevations, sections, DXF |
| 9 | Performance, 16–1,000 containers | **Done** | Instanced meshes (draw calls bounded by buckets × levels), incremental sync, on-demand rendering | §3 and `docs/perf/` |
| 10 | Automated tests and browser compatibility | **Partial** | Unit, E2E, perf and screenshot suites extended. Chromium is fully tested. Firefox/WebKit: see §3.2 | §3 |

## 3. Results

### 3.1 Test suites

All run on 2026-12-12 on this branch (Chromium):

| Suite | Result |
|---|---|
| Lint (ESLint, incl. no-unsanitized), typecheck, bundle freshness | clean |
| Unit and property tests | **259 pass** (222 in Phase 2). Coverage 94.2% lines / 86.2% branches (gate 90/85) |
| E2E | **81 pass**, 6 skipped (classic `fixme`, unchanged): editor 32, 3D 12, architecture 5, classic studio 32 |
| Performance | 7 sizes pass (16 → 1,000 containers), budgets asserted |
| Audit harness (classic studio at `/legacy/`) | **27 pass, 0 fail, 6 info**, the same as the Phase 2 baseline |
| Screenshots | `docs/screenshots/phase3/` (split view, structure overlay, section box, rooms, stairs, 1,000 containers in 3D) |

### 3.2 Browser compatibility

- **Chromium:** every suite above.
- **Firefox** (headless, this VM): 63 pass, 18 fail. 17 failures need WebGL, which headless
  Firefox here does not provide (the classic studio's 3D tests fail the same way). The other
  is the phone-drawer test, which also fails on Phase 2: Playwright does not support
  `isMobile` in Firefox, so this may be an emulation artefact. It is unverified on a real phone.
- **WebKit:** could not be launched on this VM (missing GStreamer and other system libraries).
- **Next step:** run `E2E_ALL_BROWSERS=1` in CI with `--with-deps`. CI installs only Chromium today.

### 3.3 Performance

Details: [`docs/perf/PHASE3-PERFORMANCE.md`](perf/PHASE3-PERFORMANCE.md). Software WebGL, headless Chromium.

| At 1,000 containers (5,525 items, 4 levels) | Result |
|---|---|
| 3D draw calls | 39 (bounded by element types × levels; 39 at 100 too) |
| GPU geometries | 6, unchanged by edits at every size |
| 3D first build / update after one edit | 38.6 ms / 6.2 ms |
| 3D drag of 771 items, frame p95 | 23.4 ms |
| 3D pick p95 | 11.1 ms |
| 2D drag of 771 items, frame p95 | 27 ms (Phase 2: 28.3) |
| Edit + recalculation | 38.1 ms (Phase 2: 28.4; rooms are now derived too) |

At 100 containers every 2D and 3D frame is under 6 ms.

## 4. Known issues and remaining Phase 3 work

1. **3D geometry is boxes.** No corrugation, door leaves, glazing or real stair treads. Materials
   are flat colours.
2. **No elevations or sections** in the drawing set, and no DXF/DWG export.
3. **Stairs are outdoor/free items.** They do not cut a floor opening in the level above, and
   level heights are still derived from the tallest container below (no custom floor-to-floor).
4. **Rooms ignore diagonal walls** (reported in the Rooms panel). Areas use typical,
   unverified container interior sizes and exclude wall thickness: planning figures, not
   measured or code floor areas.
5. **The structure overlay is geometric screening only.** It shows where boxes bear, not whether
   they can. Every wall removal and cantilever stays `preliminary-engineering`.
6. **3D gizmo:** move along plan x/z and rotate in quarter turns. There is no vertical move: a
   box changes level with "Move to level".
7. **Touch in 3D is untested.** It uses pointer events and OrbitControls' touch gestures, but no
   touch E2E exists yet.
8. Phase 2 known issues still open: panels are not dockable (4), quarter-turn rotations (6),
   no export to the classic format (8), and no undo across reloads (12).
9. **Commit-time recalculation at 1,000 containers is 38 ms** (Phase 2: 28 ms). Warnings, spaces and
   room floors are still re-scanned on each commit; rooms themselves are memoised per space.
10. **Vitest 5 on Node 20** cannot print failures (`Map.groupBy`); use Node 22 (DEVELOPMENT.md).

## 5. How to review

```bash
git switch phase-3-3d-editor
python3 -m http.server 8080      # http://localhost:8080/ (editor), /legacy/ (classic)
npm run ci                       # lint, types, unit, bundles, E2E, perf, audit
npm run screenshots              # docs/screenshots/phase3/
```

Screenshots: `docs/screenshots/phase3/`. Example sheet: File → Export plan sheet (SVG).
