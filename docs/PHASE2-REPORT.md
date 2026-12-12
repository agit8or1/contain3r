# Phase 2 — Editor core: completion report

- Date: 2026-12-12.
- Branch: `phase-2-editor-core` (local only; nothing pushed, no PRs, no tags published).
- Checkpoint before the work: `checkpoint/pre-phase-2-20261212`.
- Status: **ready for owner review. Phase 3 has not been started.**

The new editor runs at `apps/web/dist/index.html`, opened from disk or any static server. The
classic studio is unchanged and still opens from the root URL (ADR 0010).

## 1. Feature completion

### Owner requirements (Phase 2 approval message)

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1–2 | Work locally; nothing pushed to GitHub or the Oasis repository | Done | Local commits and local tags only |
| 3 | Preserve existing functionality | Done | Classic studio untouched. Its E2E (32 pass) and audit (26/0) are unchanged |
| 4 | Keep MIT licence and attribution | Done | `LICENSE` untouched. About dialog, PDF footer, HTML comment and bundle banner credit Oasis Engineering |
| 5 | 16–100+ containers | Done | Perf suite at 16/32/48/100/250/1,000 containers; all budgets met (§4) |
| 6 | Performance, accurate positioning, multiple floors, undo/redo, save/load, reliable persistence | Done | §1.2; E2E `editor.spec.ts`; property tests |
| 7 | Material calculations separate from the visual editor | Done | `packages/engine` has no UI code and is driven only by the store's change stream (ARCHITECTURE §13) |
| 8 | Every design change can trigger accurate recalculation | Done | Every change is a patch with dirty ids → incremental takeoff. A property test shows incremental = full over 1,000 random edit sequences |
| 9 | Automated tests for every major feature | Done | 222 unit/property, 30 E2E for the new editor, perf and screenshot suites (§2) |
| 10 | Test existing functionality before replacing components | Done | Phase 1 baseline re-run on this branch before any change: lint, types, 84 unit, 32 E2E, audit 26/0 |
| 11 | Git checkpoints, architecture documented | Done | Checkpoint tag; ADR 0006–0010; ARCHITECTURE, ROADMAP, TESTING, DEVELOPMENT, MATERIAL-ESTIMATING, SECURITY, THIRD-PARTY, README, CHANGELOG updated |
| 12 | No paid services or dependencies | Done | New runtime dependencies: React, Immer, RBush, three.js (all MIT/ISC). Dev only: fake-indexeddb (Apache-2.0), axe-core (MPL-2.0). No services |

### ROADMAP Phase 2 work items

| Work item | Status | Notes |
|---|---|---|
| Parametric container specs | **Done** | 10/20/40/45, standard and high cube, ISO 668 external sizes (source recorded), interior sizes labelled "typical, unverified", custom sizes with limits |
| Command system | **Done** (deviation) | Own `EditorStore` with Immer patches instead of Zustand (ADR 0007). Undo/redo is 500 steps and a drag is one step. Autosave to IndexedDB, multiple projects |
| Canvas 2D renderer | **Done** (partial) | R-tree culling and a static layer cached during drags. No dirty-rectangle redraw: a full frame is cheap enough (1.7 ms p95 at 100 containers) |
| Snapping | **Done** (partial) | Face-to-face, corner/casting alignment, ½-ft grid, ortho (Shift). Wall drawing is orthogonal by default, Shift for free angle. **No polar (15°/45°) snap** |
| Editing | **Done** | Multi-select (Shift-click, box select, Ctrl+A), groups, align ×6, distribute ×2, typed dimensions (`12'6"`, `3810mm`, `3.81 m`), duplicate, rotate, nudge, lock |
| Container operations | **Done** (partial) | Combine (wall removal, flagged `preliminary-engineering`), separate, stack onto castings (creates the next level), move to level, collision and support checks. **No dedicated "offset" command**: use typed X/Y or arrow nudges |
| Levels | **Done** | Add, rename, reorder, delete (with undo); dashed underlay of the level below; elevations derived from the tallest box below |
| Spaces | **Done** (partial) | Spaces = containers joined by combine, with use types, gross and net area. **Interior walls do not split spaces yet**. Net area uses typical, unverified interior sizes |
| Professional UI shell | **Done** (partial) | Fixed side panels with tabs, light/dark themes, SVG icons, status bar, phone drawers. **Panels are not dockable or resizable** |
| Legacy v2 import | **Done** | v2/v3 files and the classic autosave import with identical container, opening, wall, furniture and outdoor counts (E2E). Every classic feature is reachable (§1.3) |

### Classic studio features in the new editor (parity)

| Classic feature | New editor |
|---|---|
| 20'/40' standard and high cube containers | Yes, plus 10', 45' and custom |
| Doors and windows on walls, sliding along them | Yes; they follow their container when it moves, rotates or is resized |
| Interior walls, furniture (32), decks, patios, stairs, roofs | Yes (same catalogue) |
| Multiple floors with derived elevations | Yes, plus reorder and underlay |
| Overlap warnings, footprint counting overlaps once | Yes, plus cantilever, bearing and broken-join checks |
| Placeholder allowances, editable and labelled | Yes; items without a placeholder show "No price" |
| Save/open JSON, autosave, undo/redo | Yes; IndexedDB with multiple projects |
| 3D view | Yes, read-only (as in the classic studio). Editing in 3D is Phase 3 |
| PNG and PDF export with attribution | Yes |
| Phone layout, touch pan and pinch | Yes |
| Offline, no network requests | Yes (tested) |

## 2. Automated test results (final run, 2026-12-12)

| Suite | Command | Result |
|---|---|---|
| Lint | `npm run lint` | clean |
| Types | `npm run typecheck` | clean |
| Unit and property tests | `npm test` | **222 passed, 0 failed**; coverage 95.6% lines and 86.0% branches (gate 90/85) |
| E2E — new editor | `npm run e2e` | **30 passed**, also run twice in a row with no flakes |
| E2E — classic studio | `npm run e2e` | **32 passed**, 6 skipped (5 done in the new editor, 1 is Phase 3) |
| Performance | `npm run perf` | **6 passed** (16/32/48/100 with budgets; 250 and 1,000 measured) |
| Screenshots | `npm run screenshots` | 16 images |
| Audit — classic studio | `npm run audit` | **26 pass, 0 fail, 3 info** (unchanged) |
| Build freshness | `npm run check:bundle`, `check:web` | builds are deterministic |

Unit tests by package: model 141, geometry 19, editor-core 41, engine 8, render2d 8, layout
fixtures 5. Property suites run 10,000 cases each by default.

Key accuracy checks:
- 10 × 20' end to end = 60,580 mm = 198'-9 1/16", within 1/16".
- A typed `10'` puts the edge at exactly 3,048 mm (E2E).
- A snapped second container lands exactly 2,438 mm from the first (E2E).
- Stacked boxes share the same centre to the millimetre (E2E).

E2E coverage of the new editor:
- **Load and placement.** Load (http and file://), offline check, attribution, drag-place with exact snapping, click and
  Shift-place, keyboard placement.
- **Building elements.** Openings attaching to and sliding along walls and following their container, the wall
  tool, furniture and outdoor items.
- **Editing.** Typed dimensions (imperial, metric, invalid input), drag = one undo step, undo/redo by button
  and keyboard, rotate/duplicate/select-all/box-select/group/delete, keyboard-only selection
  and nudge, combine with engineering flags.
- **Levels and 3D.** Stacking on castings, the level manager, 3D syncing with edits.
- **Persistence and files.** Autosave + reload, multiple projects, save/open round trip, classic file import parity,
  malicious file, non-design file, first-run classic autosave import.
- **Quantities and export.** Quantities and allowances with "No price", PDF content, PNG.
- **Settings, mobile and accessibility.** Theme and units persistence, phone layout with touch, and axe-core
  (zero serious or critical violations: empty, populated, light theme, dialog).

## 3. Known issues and limitations

**Functional gaps (deliberately deferred or partial)**
1. The 3D view is a **read-only preview**. Selecting and editing in 3D, and walk mode, are Phase 3.
2. **Interior walls do not split spaces.** Space areas follow container boundaries and joins.
3. **No polar snap** for walls (ortho or free only) and **no dedicated offset command**.
4. **Panels are fixed**, not dockable or resizable. Only the phone drawers collapse.
5. **PDF plans are raster images** (sharp at print size, but not vector). Vector drawing sets are Phase 11.
6. **Rotations are quarter turns only** (ADR 0008).
7. **Level heights are derived** from the tallest container below. Custom floor-to-floor heights are not supported.
8. **No export back to the classic format.** The classic studio cannot open v4 files.
9. **Classic imports keep each box's centre.** A row of classic 20' boxes therefore shows the
   real 1½" gap per box: the classic studio used nominal 20'-0" lengths, ISO is 19'-10½". The import notes explain this.
10. Openings can be placed on a wall that is shared with a combined or adjacent container; this is not flagged yet.
11. **Touch:** one finger on empty space pans, so box-select and add-to-selection are mouse/keyboard only.
12. **Undo history is not kept across reloads.** If the same project is open in two tabs, the
    last save wins (no locking).

**Performance**

13. At **1,000 containers**, dragging the whole ground level (about 770 items) runs at
    20 ms p50 / 28 ms p95. That meets the ROADMAP budget (≤ 33 ms) but is below 60 fps.
    Design warnings and space detection still re-scan the whole design on every committed change
    (about 20 ms at 1,000 boxes; under 2 ms at 100). Quantities are already incremental.
14. The editor bundle is **1.0 MB minified**, mostly three.js, loaded up front (ADR 0006).
15. Performance was measured in headless Chromium with **software WebGL** on a VM, not on the
    TESTING.md reference machine. 3D numbers on real GPUs will be better.

**Process**

16. E2E ran in **Chromium only**. Firefox and WebKit are configured (`E2E_ALL_BROWSERS=1`) but need
    system packages this host does not have.
17. 10', 45' and custom containers, and wall removals, have **no placeholder allowance** and show
    "No price". This is by design (never invent prices); quotes are Phase 6.
18. The root URL still opens the classic studio (ADR 0010). **Owner decision needed:** make the new
    editor the default?

## 4. Performance (16, 32, 48 and 100 containers)

Full table, method and 250/1,000 results: [docs/perf/PHASE2-PERFORMANCE.md](perf/PHASE2-PERFORMANCE.md).

| Containers (levels) | 16 (2) | 32 (3) | 48 (3) | 100 (4) |
|---|---:|---:|---:|---:|
| Open design (ms) | 58 | 80 | 79 | 71 |
| Drag frame p95 (ms), whole ground level | 2.0 | 2.4 | 2.7 | **4.0** |
| Undo (ms) | 1.7 | 2.7 | 4.3 | 5.7 |
| Single edit incl. recalculation (ms) | 0.6 | 1.1 | 1.3 | 2.2 |
| Save to IndexedDB (ms) | 1.2 | 1.6 | 7.6 | 2.8 |
| 3D build / incremental update (ms) | 4 / 1.2 | 5 / 1.6 | 6 / 1.1 | 10 / 1.4 |

The classic studio at 100 containers takes 42 ms per drag frame. The new editor takes 4 ms.

## 5. Screenshots

All in [docs/screenshots/phase2/](screenshots/phase2/):

| File | Shows |
|---|---|
| `01-start-empty.png` | First start: library, inspector, status bar |
| `02-16-containers-plan-selected.png` | 16-container home (2 levels), container selected with dimensions, ISO data, structure screen |
| `03-16-containers-level-2-underlay-levels.png` | Level 2 with the ground level as an underlay, level manager |
| `04-placing-with-snap-guides.png` | Placing a container with snap guides |
| `05-quantities-and-placeholder-allowances.png` | Quantities, placeholder allowances, "No price" |
| `06-16-containers-3d.png` | 3D preview |
| `07-48-containers-plan-spaces.png` | 48 containers (3 levels), spaces with gross and net area |
| `08-100-containers-plan.png`, `09-100-containers-3d.png` | 100 containers (4 levels) in 2D and 3D |
| `10-design-checks.png` | An overlapping container flagged in red; the Checks tab counts the overlap and the cantilevered upper box |
| `11-light-theme-opening-properties.png` | Light theme, opening properties |
| `12-file-menu.png`, `13-projects.png` | File menu, project list |
| `14-classic-file-import.png` | Classic file import notes |
| `15-phone-plan.png`, `16-phone-library-drawer.png` | Phone layout |

## 6. How to review

```bash
git switch phase-2-editor-core
npm ci && npx playwright install chromium
open apps/web/dist/index.html          # or: npm run serve → http://127.0.0.1:8080/apps/web/dist/index.html
npm run ci                             # every check in §2
```
