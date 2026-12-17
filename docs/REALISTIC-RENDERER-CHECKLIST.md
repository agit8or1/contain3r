# Realistic renderer checklist

Progress on [requirements/REALISTIC-RENDERER-DIRECTIVE-2026-12-17.md](requirements/REALISTIC-RENDERER-DIRECTIVE-2026-12-17.md).
Branch `feature/realistic-threejs-renderer` (from `feature/3d-walkthrough`). `[x]` done with
evidence, `[~]` partly, `[ ]` open. Measurements: `docs/perf/render-*.json` (software WebGL:
comparable with each other only). Screenshots: `docs/screenshots/renderer/<label>/`.

## How the detail is built (architecture)

The shell boxes of `shell.ts` / `parts.ts` stay the authoritative geometry: collision, navigation,
picking bounds (`entityBoxMm`), the 2D/3D consistency tests and every quantity use them. A
drawing layer, `render3d/src/detail.ts` (pure), turns those boxes into **visual parts** with a
shape; `render3d/src/shapes.ts` holds one shared BufferGeometry per shape, inside the unit box, so
an instance matrix scales it like the plain box. `DesignScene` keeps one InstancedMesh per
level × bucket × shape (`meshKey`), so draw calls still grow with levels and shapes, never with
items, and incremental sync is unchanged. Decorative pieces that reach past an opening (casings,
sills, flashing) are flagged `decor` and left out of the entity's bounds. Above
`DETAIL_CONTAINER_LIMIT` (200) containers every part is drawn as its box.

## Phase 1 — Foundation

- [x] Existing renderer inspected (scene manager `scene.ts`, parts and shells, `Viewport3D`
  camera/lights/controls, walk/nav collision from the same parts, interaction and picking).
- [x] Baseline measured: `docs/perf/render-baseline.json` (2–500 containers: load, sync, frame
  time, draw calls, triangles, geometries, textures, instances); benchmark and screenshot spec
  `tests/e2e/render-bench.spec.ts` (`RENDER_BENCH=<label>`, `RENDER_SHOTS=<label>`).
- [x] Before screenshots: `docs/screenshots/renderer/before/`.
- [x] Branch created; architecture above.
- [x] Procedural corrugation: trapezoidal ISO profile (pitch 278, crest 72, valley 68, depth 36
  mm; roof 230/60/60/20; configurable `CorrugationProfile`), one period per instance on a shared
  geometry, outer face only (10 triangles; see below), flat normals at the folds, UVs per period,
  flush with the outer face and never past it; flat fillers at panel ends.

## Phase 2 — Container detail

- [x] Every spec (10/20/40/45 ft, standard and high cube) and custom sizes, all four rotations:
  visual parts inside the external envelope (`test/detail.test.ts`, 32 spec × rotation cases).
- [x] Corrugated sides, ends and roof; folded corner posts turned to their corners; ISO corner
  castings with oval apertures on every face; rails kept as boxes.
- [x] Cargo doors on the door end (local +x): two leaves with frames, corrugated panels,
  gaskets, four hinges each, four locking bars with cam keepers and guides, handles; the end
  stays corrugated wall when an opening or join is cut into it.
- [~] Doors and windows: sash frames, centre mullions (> 1.1 m clear), transoms (> 1.7 m), interior
  stools and exterior sills, casings (inside; both faces on interior walls), steel flashing on
  container faces, raised door panels, lever handles on both faces, hinges, thresholds, sliding
  door frames and pulls; open doors carry their hardware. [ ] Door opening animation (doors snap
  open, as before); [ ] reflective glass (Phase 3–4 materials).
- [ ] Cargo doors opening in presentation and walk modes.

Cost (headless, `docs/perf/render-phase2.json` vs baseline): triangles per 20' container about
10,000 at first; reduced by drawing only the outer face of the sheets (the lining covers them from
inside) and coarser casting apertures, and by keeping detail shapes out of the shadow pass.
Frame time in software WebGL is higher with detail; distance-based LOD is Phase 8.

## Phase 3 — Materials and assets: [ ]
## Phase 4 — Lighting: [ ]
## Phase 5 — Interiors and furniture: [ ]
## Phase 6 — Site: [ ]
## Phase 7 — Presentation and cameras: [~] orthographic, section, level isolation, walkthrough and
tours exist (3D walkthrough branch); [ ] rendering modes, view presets, smooth transitions,
high-resolution screenshots.
## Phase 8 — Optimisation and validation: [ ]

## Integrity (§14)

- Shell boxes, collision, navigation, takeoff and quantities are untouched by the detail layer
  (`detail.test.ts`: shell parts identical before and after; takeoff does not read render3d).
- Corrugation, castings, hardware and trim sizes are drawing values, not engineering data.
