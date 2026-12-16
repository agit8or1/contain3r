# 3D open-source evaluation (directive 2026-12-16, §2)

What the [3D engine and walkthrough directive](../requirements/3D-ENGINE-WALKTHROUGH-DIRECTIVE-2026-12-16.md)
asked us to evaluate, what each one is licensed under, and what Contain3r does with it.
Licences were checked on 2026-12-16 from each project's own LICENSE file (GitHub licence API) or
licence page. Contain3r's constraints are the deciding factors: self-hosted, works offline and
from `file://`, no CDN, no paid API, no telemetry, and rendering, collision and navigation computed
from the same parts (§3).

| Component | Licence | Redistribution | Decision |
|---|---|---|---|
| openPlan3D (laanlabs/openPlan3D; SvelteKit + three.js floor-plan editor) | MIT | Allowed with the copyright notice | **Reference only, no code copied.** |
| three.js `Octree`, `Capsule` (examples/jsm/math, the `games_fps` example) | MIT (three.js 0.187.0, already bundled) | Already covered by the three.js notice | **Not used.** |
| three.js `PointerLockControls` | MIT (as above) | as above | **Not used**; pointer lock is called directly. |
| navcat (isaac-mason/navcat; JS recast/detour-style navmesh) | MIT | Allowed with the notice | **Not used**; own planner on the collision world. |
| three-mesh-bvh (gkjohnson) | MIT | Allowed with the notice | **Deferred** to §9/§12 (imported GLB picking, large scenes). |
| Poly Haven textures, HDRIs, models | CC0 (no relicensing, no claim of authorship) | Allowed; a credit is requested, not required | **Candidate** for §10 materials, vendored, never fetched at run time. |
| Kenney furniture kit and other Kenney packs | CC0 | Allowed; credit optional | **Candidate** for §9 furniture, vendored, labelled as generic models. |

Nothing in this list is added to the bundle by this evaluation; `THIRD-PARTY.md` and
`THIRD_PARTY_NOTICES.md` change only when a component or asset actually ships.

## openPlan3D

The modules the directive names exist in its source (`src/lib/utils/savedViews.ts`,
`polygonCut.ts`, `projectStairOpenings.ts`, `stairOpeningDraw.ts`, `components/viewer3d/
SavedViewsPanel.svelte`) and it documents its walkthrough timing work. It is a different stack
(Svelte, its own plan model and its own 3D builder); adopting its code would mean a second
floor-plan model, which §1 forbids. We read it as prior art for the feature set: saved views
with names, stair openings projected from the stair footprint, polygon cuts of slabs. Contain3r's
equivalents are written against `packages/model/v4` and `packages/render3d/src/shell.ts`. Its
`MODEL_SOURCES.md` points at the same CC0 sources (Kenney, Poly Haven) assessed below.

## three.js Octree, Capsule, PointerLockControls

`Octree.fromGraphNode` builds a triangle octree from rendered meshes and the `games_fps` example
moves a `Capsule` through it. Contain3r's walker (`packages/render3d/src/walk.ts`) instead keeps
simplified box colliders per architectural part (wall panels between openings, door leaves,
furniture, stair treads) in a uniform plan grid, built from the same calculations as the shell
geometry. Reasons: door leaves toggle per entity without rebuilding a triangle tree; level
elevations and instance transforms are applied once in millimetres; tests run in Node without a
scene graph; and the 1,000-container budget would mean millions of triangles in an octree.
`PointerLockControls` is a thin wrapper; the walk view calls `requestPointerLock` itself because
it also needs the Esc sequence (release the mouse first, then leave walk), the click-at-centre
action and a drag fallback.

## navcat (and recast/detour)

navcat builds a navigation mesh from triangle input by voxelisation. It would be a second
geometric model of the home that can disagree with what stops the walker (a navmesh edge that
the capsule cannot pass, or a door that is open in one and closed in the other). The §8 planner
(`packages/render3d/src/nav.ts`) therefore searches A* over a plan lattice anchored at the
start, asking the collision world the same questions as the walker: does the body fit here
(radius plus a margin), what floor is under it (at most one step up), is there headroom between
two spots. Floor height is the third coordinate, so stairs, decks and upper floors need no
special case. Paths are smoothed with segment checks, never partial, and a follower drives them
through the same `walkStep` physics as the keyboard (`nav.test.ts` walks planned routes with it).
If lattice search becomes too slow at large scale, navcat stays the first alternative: MIT,
pure JavaScript, no WASM, works offline.

## three-mesh-bvh

Speeds up raycasts against large meshes. Current picking uses instanced, simple geometry and
meets the perf budgets, so it is not needed yet. It becomes relevant when imported GLB furniture
(§9) is picked or collided against per triangle, and for §12 measurements with hollow shells at
1,000 containers.

## Poly Haven and Kenney assets

Both are CC0 and downloadable once, so they can be vendored and served from the app (no CDN).
Conditions we will keep when they ship: record each file with its source URL and licence in
`THIRD-PARTY.md`; label Kenney models as generic, not products (catalog rules); size limits and
lazy loading so the core bundle does not grow (§12); textures resized for FAST/BALANCED/
PRESENTATION presets (§10). Poly Haven forbids relicensing its assets, so they stay CC0 inside
the MIT project and are listed separately.
