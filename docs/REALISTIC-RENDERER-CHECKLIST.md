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
  door frames and pulls; open doors carry their hardware. [x] Door opening animation: how far a
  door is open is a view state (0 … 1, `PartsContext.doorAmount`); hinged leaves move to the
  swing face while turning about the hinge (rigid, `swingLeafPart`), panels and handles go with
  the leaf, sliding panels slide; 0.7 s eased, none with reduced motion. Collision changes at
  once to the target state and never sees the in-between leaf (`test/doors.test.ts`).
  [x] Reflective glass (physical material, Phase 3).
- [x] Cargo doors open in every mode (View panel *Open / Shut cargo doors*, *Open / Shut doors*
  for all hosted doors; in walk mode a click on a container's door end within 3 m): both leaves
  swing out about hinges just outside the corner posts to 270°, folded back along the side walls
  (1.8 s), and the end wall shows behind them. View state only: the design, the shell boxes,
  collision and the container's bounds do not change (`test/doors.test.ts`,
  `tests/e2e/realistic.spec.ts`). Screenshots: `docs/screenshots/renderer/doors/`.
  Open cargo leaves are drawn only: walking does not collide with them.
- [x] Fixed: corrugated sheets on the minY and minX faces faced inwards (single-sided), so from
  outside those faces showed the lining; sheets now face out on every face (ray test per face
  and rotation in `test/detail.test.ts`). The cargo-door gasket is a rim, not a plate.

Cost (headless, `docs/perf/render-phase2.json` vs baseline): triangles per 20' container about
10,000 at first; reduced by drawing only the outer face of the sheets (the lining covers them from
inside) and coarser casting apertures, and by keeping detail shapes out of the shadow pass.
Frame time in software WebGL is higher with detail; distance-based LOD is Phase 8.

## Phase 3 — Materials and assets

- [x] Finish catalog in the model (`model/src/v4/finishes.ts`): about 45 finishes by category
  (exterior, interior, flooring, roofing, site, other), the surfaces each is offered for, and
  which are paintable. Containers, interior walls and outdoor items carry optional `finishes`
  per surface (`exterior`, `interiorWalls`, `floor`, `ceiling`, `roof`); a bad choice in a file is
  dropped with a warning, never the item.
- [x] PBR material library (`render3d/src/materials.ts`): one spec per finish (roughness,
  metalness, texture set, real-world tile size); world-projected UVs compiled into the standard
  shader, so instanced boxes of any size tile at true scale without per-instance UVs; paintable
  finishes use neutral-grey maps tinted by the instance colour (selection highlight unchanged);
  glass is a physical material (IOR 1.5, environment reflections). One material per finish ×
  bucket, cached; switching modes swaps them in place and disposes the old ones.
- [x] Vendored CC0 assets: 32 texture sets from ambientCG and Poly Haven (colour, normal,
  roughness; 512 px JPEG) and 2 Poly Haven HDR skies (day, dusk): 7.3 MB in `apps/web/assets/`,
  served beside the app, never fetched from the internet at runtime. Manifest with source,
  asset id, URL, retrieval date and SHA-256 for every file, checked by
  `render3d/test/materials.test.ts`. Asphalt shingles and standing seam drawn by code.
  Each finish's mean texture colour is measured and used when textures are off.
- [x] Finishes in the inspector (§13): one dropdown per surface plus a colour for paintable
  finishes, one undo step each (`editor-core` `setFinish`, validated); the 3D view redraws only
  that item. Finishes never change a takeoff quantity (`editor-core/test/finishes.test.ts`).
- [x] Finish schedule in reports: the project report's *Finish schedule* section (its own part,
  can be left out) lists, per level and surface, the finish the 3D view draws, its colour, the
  items (by label or type, with counts), and whether it was chosen or is the default; the site
  ground last. Defaults come from the renderer's own table (`render3d/src/finishSchedule.ts`,
  `finishSchedule.test.ts`), so the schedule and the view agree. No prices, brands or
  quantities: a finish is a selection (`reports/test/project.test.ts`, `tests/e2e/server.spec.ts`).
- [x] Material browser with swatches (§13): a swatch button beside each surface's finish
  dropdown in the inspector opens the finishes offered for that surface as tiles, grouped by
  category (Exterior, Interior walls, Flooring, …) with a search box and a *Default* tile. A
  swatch is the finish's own vendored colour map, tinted by its colour for paintable finishes,
  else its measured or finish colour, with a sheen for metals (`render3d` `finishSwatch`, the same
  map, tint and colour the 3D view uses). A pick is one undo step, like the dropdown; Escape
  closes it and focus returns to the button; the chosen tile is marked (`aria-pressed`).
  Swatches load from this server only (`materials.test.ts`, `tests/e2e/realistic.spec.ts`
  *material browser*). Screenshots: `docs/screenshots/renderer/materials/`. GLB furniture: Phase 5.

## Phase 4 — Lighting

- [x] Physically based output: ACES filmic tone mapping, sRGB output, exposure setting.
- [x] HDR environment lighting (PMREM from the vendored sky) and sky background in Realistic
  and Presentation; hemisphere fill reduced when it is on; falls back to the hemisphere light
  if the sky cannot load.
- [x] Sun from the time of day and site north (equinox path at 32° latitude: an impression,
  not a solar study), warmer and dimmer when low; Day or Dusk sky chosen by the time of day.
- [x] Shadows: map size and softness by quality (Low 1024 hard … Ultra 4096 soft; Presentation
  doubles), bias tuned for the corrugation; off by setting.
- [x] Lighting panel in the 3D toolbar: quality (Auto from the GPU: software renderers Low,
  integrated GPUs Medium, others High), time of day, north, sun, sky light, fill, exposure, sky,
  shadows; kept in the browser, never in the design.
- [x] Ambient occlusion (`apps/web/src/view3d/ao.ts`): three's GTAO with its Poisson denoise,
  reach about 0.5 m, in Presentation at High and Ultra and in Realistic at Ultra; never in Design
  or at Low (so never the software-WebGL default). The scene is drawn to the canvas as without
  it, then the occlusion is multiplied on top: an EffectComposer was tried first and dropped,
  because resolving a multisampled HDR target before tone mapping turned the specular glints on
  the corrugation into bright streaks. The shadow map is not redrawn for GTAO's normal pass;
  orthographic views get their own pass; off while walls are see-through (it would shade what is
  seen through a wall). *Ambient occlusion* in the Lighting panel turns it off
  (`materials.test.ts`, `tests/e2e/realistic.spec.ts`: on/off, a real picture, only darker).
  Screenshots: `docs/screenshots/renderer/ao/`. Not measured on a GPU.

## Phase 10 of the directive — rendering modes: [x] Design (flat colours, grid, no environment,
fast), Realistic (textures, sky, environment, grass ground), Presentation (largest soft shadows,
no editing handles); switch in the 3D toolbar (`tests/e2e/realistic.spec.ts`).
## Phase 5 — Interiors and furniture

- [x] Room finishes: interior walls, floor and ceiling per container, interior wall finish
  (Phase 3 inspector).
- [x] Furniture models: 10 CC0 Poly Haven models (sofa, loveseat, armchair, coffee table,
  nightstand, dresser, bookshelf, dining chair, desk, TV stand), 4.0 MB, packed into GLB by
  `scripts/assets/fetch-models.mjs`, manifest checked by `render3d/test/models.test.ts`. Loaded
  on demand for the types in the design, in Realistic and Presentation; baked into the unit box
  and drawn in the same instanced meshes (picking, selection colour, categories, bounds
  unchanged); footprint from the design, long side along the long side, height in the model's
  proportions; Design mode and types without a model keep the box. Collision still uses the box.
- [x] Pipeline documented ([ASSET-PIPELINE.md](ASSET-PIPELINE.md)), including the optional
  Blender / glTF Transform steps. [ ] Blender and glTF Transform are not installed here: no
  model has been made or optimised with them.
- [x] Models for beds, kitchen and bathroom items, office chair and the rest: Poly Haven has no
  close CC0 match, so 22 types are **built in code** (`render3d/src/furnishings.ts`): beds with
  upholstered headboards, mattress, folded duvet, pillows and throw; wardrobe; fridge (French
  doors, freezer drawer, dispenser), range (glass top, burners, cast-iron grates, oven window,
  knobs), base cabinets with shaker drawers and bar handles under a quartz top, island with
  waterfall ends, sink with undermount basin and gooseneck faucet, dishwasher; dining tables;
  toilet, glass shower with rain head, alcove bath, vanity with vessel basin and mirror; office
  chair, filing cabinet; front-loading washer and dryer, water heater, outdoor HVAC unit. PBR
  materials (stainless, chrome, enamel, porcelain, glass, quartz, painted fronts, wood, fabric),
  one part per material, 1–10 parts and at most a few thousand triangles each; built at the
  catalog size, baked by `normaliseModel` like a GLB, so placement, picking, bounds and
  collision are unchanged. A missing GLB falls back to its procedural model
  (`render3d/test/furnishings.test.ts`, `tests/e2e/realistic.spec.ts`). Screenshots:
  `docs/screenshots/renderer/furnishings/`.
- [x] Facing: an item's front is fixed by the renderer (rotation 0 faces plan −y; elongated
  items whose model front is on the long side are turned a quarter; footprints within 15 % of
  square never turn: `furnitureTurned`). The samples choose rotations so fronts face away from
  the wall behind them and chairs face their table (`render3d/test/samples.test.ts`).
- [x] Interior lights: a row of flush ceiling fixtures in every container (about one per 3.2 m,
  off interior walls and stair openings; `render3d/src/fixtures.ts`) drawn in Realistic and
  Presentation, their diffusers glowing; *Interior lights* in the Lighting panel turns the glow
  off. Drawing only: not entities, never picked, not an electrical plan. **Point lights removed
  (owner, 2026-12-17)**: the warm, unshadowed point lights at the nearest fixtures shone through
  walls and tinted the neighbouring rooms red in the walkthrough. No interior point lights at any
  quality (`furnishings.test.ts`, `tests/e2e/realistic.spec.ts` counts none in the scene).
  Lighting rooms properly would need shadowed lights or baked light, not planned.
  The red tint the owner still saw after that (only on the room next to the walker) was the
  *Structure* overlay's translucent red panel in each removed wall; wall removals are now a red
  outline (`render3d.test.ts`, `docs/screenshots/renderer/structure-tint/`).

## Phase 6 — Site

- [x] Site ground in the design (`site.ground`: grass, gravel, soil, paving, asphalt, concrete),
  validated on load, undoable (`setSiteGround`), chosen under Design in the inspector, drawn with
  its texture in Realistic and Presentation; never a quantity.
- [x] HDR sky background (day, dusk) and textured grass by default.
- [x] Site and landscaping catalog (`model/v4/catalog.ts`, kind `site`): shade tree, conifer,
  palm, shrub, hedge, garden bed, privacy and picket fences, driveway, walkway, post light; in
  the library's *Site and landscaping* group, resizable, rotatable, undoable; changing type stays
  within the group. Drawing only: the takeoffs skip them (`site.test.ts` compares both takeoff
  engines with and without the demonstration home's landscaping), never foundations or
  elevations; the inspector says so. Plan symbols in the editor (`render2d/renderer.ts`) and the
  drawings (`drawing.ts`). 3D (`render3d/src/site.ts`): fences are posts (at most every 8 ft),
  rails and boards or pickets at any length, finish under *Exterior walls* (timber cladding and
  vinyl by default); driveways and walkways a 40 mm slab with a floor finish (asphalt and paving
  stones by default), in the finish schedule; trees and shrubs a trunk and canopy, growing with
  their canopy (`siteItemHeightMm`). Realistic and Presentation draw models built in code
  (`render3d/src/landscape.ts`: jittered low-poly canopies, tiered conifer, ringed palm with
  arching fronds, trimmed hedge, edged bed with shrubs and flowers, lantern post light), seeded so
  every load is the same. *Landscaping* view category. Screenshots:
  `docs/screenshots/renderer/site/`.
- [~] Terrain and slopes: not supported; the ground is flat at the design's datum (the directive
  asks for them "where supported"). Grading needs survey data and engineering.

## Phase 7 — Presentation and cameras

- [x] Rendering modes (Design, Realistic, Presentation) — see Phase 10 below.
- [x] Camera presets (3D, top with north up, front/south, back/north, left/west, right/east)
  framing the design for the field of view (`render3d/src/cameras.ts`, `cameras.test.ts`);
  smooth eased transitions that orbit around the target (none with reduced motion; the user's
  drag takes over); *Fit selection*; in the View panel.
- [x] High-resolution image: *Save image* at screen size, 2× or 4× (as the GPU allows), PNG,
  without editing handles (`tests/e2e/realistic.spec.ts` checks the PNG's size).
- [x] Orthographic, section, level isolation, exploded levels, walkthrough and tours (3D
  walkthrough branch).
- [x] Ambient occlusion pass (Phase 4).
- [x] Keyboard shortcuts for camera views: **4** 3D, **5** top, **6** front, **7** back, **8**
  left, **9** right (1–3 already switch plan / 3D / split), main row or number pad, wherever a 3D
  view is shown (3D or split; ignored in the plan alone and while typing); **Shift+F** frames
  the selection. Same animated move as the View panel's buttons, whose tooltips show the key; in
  the help dialog. Camera only, the design never changes (`render3d/test/cameras.test.ts`
  `CAMERA_PRESET_KEYS`, `tests/e2e/realistic.spec.ts` *camera keys*).

## Phase 8 — Optimisation and validation

- [x] Detail level by quality: containers above Low 60 / Medium 150 / High 250 / Ultra 600 are
  drawn as plain boxes (no corrugation or castings); the scene's default stays 200.
- [x] Low quality: no textures, no image-based light or sky (hemisphere and sun only), pixel
  ratio 1 — the Auto choice for software renderers.
- [x] Benchmarks re-run, headless Chromium with software WebGL (SwiftShader), 1600×900 —
  relative numbers only, not what a GPU does:

  | Containers | 2 | 10 | 50 | 100 | 250 | 500 |
  |---|---|---|---|---|---|---|
  | Baseline (boxes), frame ms | 568 | 657 | 1,281 | 2,365 | 2,810 | 3,398 |
  | Phase 3, app default (Auto → Low), frame ms | 749 | 1,069 | 2,781 | 1,952 | 2,433 | 3,076 |
  | Phase 3, Realistic + High, frame ms | 2,969 | 4,033 | 9,517 | not measured | not measured | not measured |
  | Draw calls (default / High) | 50 / 50 | 50 / 94 | 96 / 184 | 76 / – | 76 / – | 76 / – |

  `render-phase3-default.json`, `render-phase3-realistic-high.json`. At Realistic + High the
  100-container run exceeded the 5-minute test limit in software rendering (frames of 15 s and
  more), so 100–500 containers at High have **not** been measured; a GPU measurement is still
  needed before any performance target can be claimed. Low draws above 60 containers as boxes,
  which is why 100 containers are faster than the baseline.
- [x] Distance-based level of detail (`DesignScene.updateLod`, called before each frame): past
  a distance from the eye (Low 40 m, Medium 60 m, High 90 m, Ultra 150 m; Presentation 1.5×)
  containers are drawn as their shell boxes, without their doors' and windows' hardware, and
  furniture models and doors and windows in walls as boxes. A ±10 % band keeps items from
  switching back and forth at the threshold; at most 60 items are redrawn per frame, nearest
  first, and the next frame continues. Orthographic views use one distance for everything (the
  perspective distance that shows the same width). Drawing only: the shell boxes, collision,
  bounds, picking and quantities are the same at either level, and coming back near draws
  exactly what a fresh build draws (`render3d/test/lod.test.ts`, `tests/e2e/realistic.spec.ts`).
  Not measured on a GPU.
- [x] Full validation: typecheck, lint, unit tests, E2E, audit (results in the milestone report).

## Integrity (§14)

- Shell boxes, collision, navigation, takeoff and quantities are untouched by the detail layer
  (`detail.test.ts`: shell parts identical before and after; takeoff does not read render3d).
- Corrugation, castings, hardware and trim sizes are drawing values, not engineering data.
