# Phase 3 — performance results (2D and the instanced 3D editor)

Measured on 2026-12-12 by `npm run perf` (`tests/e2e/perf.spec.ts`). Raw numbers are in
[`phase3-results.json`](phase3-results.json). The Phase 2 results are kept for comparison
([`PHASE2-PERFORMANCE.md`](PHASE2-PERFORMANCE.md)).

**Environment:** same as Phase 2. Headless Chromium (Playwright) on a Linux VM, 1600×1000.
WebGL is **software-rendered (SwiftShader)**, so the 3D figures are pessimistic.

**Designs:** `tests/support/layouts.ts`, now also at 500 containers. Every box has windows,
doors, a partition wall (so every box is split into rooms) and furniture. Decks are on the ground level.

New 3D measurements (step 7 of the spec):
- **3D drag frame:** every item on the ground level (up to 771) is moved by drag-preview patches,
  30 times. Each frame is the store patch, the incremental instance update and one render.
- **3D pick:** a raycast through the canvas centre, with instance picking.
- **Draw calls, instances, triangles, GPU geometries:** from `renderer.info` after a frame.
  Geometries are compared before and after 1 + 30 + 10 edits (must be equal).

## Results

| Metric | 16 | 32 | 48 | 100 | 250 | 500 | 1,000 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Levels | 2 | 3 | 3 | 4 | 4 | 4 | 4 |
| Entities | 89 | 179 | 266 | 559 | 1384 | 2767 | 5525 |
| Open (ms) | 76.5 | 80.6 | 47.1 | 114.8 | 128.9 | 167 | 252.9 |
| Full 2D redraw p95 (ms) | 1 | 2.5 | 2.2 | 3.5 | 2.7 | 4.6 | 165.7 |
| Items dragged | 25 | 34 | 50 | 78 | 195 | 386 | 771 |
| 2D drag frame p50 (ms) | 1.1 | 1.4 | 1.9 | 2.7 | 5.2 | 10.4 | 20 |
| 2D drag frame p95 (ms) | 2.3 | 2.3 | 2.9 | 5.9 | 7.7 | 14.4 | 27 |
| Drag commit (ms) | 6.3 | 9.4 | 14.7 | 20.5 | 51.5 | 110.1 | 200.7 |
| Undo (ms) | 7.2 | 5.5 | 4.7 | 6.6 | 19 | 32 | 60.3 |
| Edit + recalc (ms) | 1.8 | 1.7 | 2.4 | 4.1 | 12.2 | 19.3 | 38.1 |
| Items recalculated | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Save (ms) | 1.5 | 2.1 | 2.3 | 2.9 | 6.2 | 10.9 | 22.6 |
| 3D first build (ms) | 7.8 | 9.4 | 11.1 | 14.1 | 23.5 | 25.8 | 38.6 |
| 3D frame p50 (ms) | 1.1 | 1.2 | 1.3 | 1.4 | 1.4 | 1.3 | 1.4 |
| 3D update after one edit (ms) | 0.7 | 1.1 | 1.2 | 1.3 | 2.5 | 3.4 | 6.2 |
| 3D drag frame p50 (ms) | 1.6 | 1.6 | 1.9 | 2.6 | 5.2 | 11 | 19.7 |
| 3D drag frame p95 (ms) | 2.5 | 3.1 | 3.8 | 4.9 | 7.7 | 13.7 | 23.4 |
| 3D pick p95 (ms) | 3.6 | 2.8 | 2.9 | 3.3 | 4.7 | 6.8 | 11.1 |
| 3D instances | 77 | 156 | 230 | 487 | 1198 | 2395 | 4777 |
| 3D draw calls | 25 | 32 | 32 | 39 | 39 | 39 | 39 |
| 3D triangles | 2466 | 4002 | 5490 | 10494 | 24570 | 48186 | 95262 |
| GPU geometries (constant) | 6 | 6 | 6 | 6 | 6 | 6 | 6 |
| JS heap (MiB) | 11.35 | 11.35 | 12.78 | 12.11 | 13.64 | 16.31 | 20.69 |

## Budgets (asserted)

- At 16/32/48/100: 2D drag p95 < 16.7 ms, open < 2 s, undo < 100 ms, edit < 50 ms,
  save < 1 s, incremental takeoff ≤ 2 items, **3D update after one edit < 16.7 ms**.
- At every size: **3D draw calls ≤ 300** and **GPU geometry count unchanged by edits**.

ROADMAP Phase 3 acceptance:

| Criterion | Budget | Measured |
|---|---|---|
| Draw calls at 500 containers | ≤ 300 | 39 |
| GPU geometry count after edits | constant (±1 %) | constant (6 at every size); a unit test checks 1,000 random edits |
| 3D frame at 500 containers | ≥ 30 fps orbit (≤ 33 ms) | 1.3 ms per frame (p50, software WebGL) |
| 3D selection = 2D and inspector selection | E2E | `view3d.spec.ts` |
| 2D/3D footprints agree within 1 mm, every element type | unit | `render3d.test.ts` |

## Change from Phase 2

| Metric at 1,000 containers | Phase 2 | Phase 3 |
|---|---:|---:|
| Edit + recalc (ms) | 28.4 | 38.1 |
| Undo (ms) | 42.1 | 60.3 |
| Drag commit (ms) | 173.4 | 200.7 |
| 2D drag frame p95 (ms) | 28.3 | 27 |
| 3D update (ms) | 6.8 | 6.2 |
| Open (ms) | 235.3 | 252.9 |

Rooms are recomputed after every committed change. A first version made a single edit
at 1,000 containers cost about 320 ms. Two fixes brought it back down:
- index joins and wall obstacles once per pass;
- memoise each space's floor split by its geometry signature, so an edit only re-splits the
  spaces it touches.

What remains is a full re-scan of warnings, spaces and room floors on each commit (about 35 ms at
1,000 boxes, under 5 ms at 100). Making those incremental is the next optimisation target.
