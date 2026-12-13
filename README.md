# Contain3r

Self-hosted, open-source design and construction planning for shipping-container
homes. Contain3r is based on **Oasis Container Home Studio** by
[Oasis Engineering](https://oasisengineering.com)
([original repository](https://github.com/oasiseng/container_home_layout_tool)),
released under the MIT License. See [Licence and attribution](#licence-and-attribution).

> **Status (2026-12-13):** the new editor (2D and interactive 3D, levels, interior walls, rooms,
> doors, windows, stairs, vector drawing export; tested to 1,000 containers) is the default.
> The original studio is kept unchanged at `/legacy/`. Work is now on the platform foundation:
> the product catalog, pricing and purchasing domain (`packages/catalog`) is built and tested,
> with **no real product or price data yet**. Supplier connections, procurement, MEP, structural
> and code screening are planned in [ROADMAP.md](ROADMAP.md) and are not built.

## The new editor (Phases 2–3)

Open `apps/web/dist/index.html` (from disk or any static server).

- **Exact sizes.** ISO 668 container sizes (10′, 20′, 40′, 45′, standard and high cube) plus custom sizes.
  Lengths are stored in millimetres and shown in feet-inches to 1/16″ or metric. You can type
  `12'6"`, `3810mm` or `3.81 m`.
- **Snapping.** Containers snap face-to-face and corner-to-corner, then to the ½-ft grid.
  Hold Shift to constrain a move horizontally or vertically.
- **Selection and editing.** Multi-select, box select, groups, align, distribute,
  duplicate, rotate and lock, with full keyboard control.
- **Container operations.** **Combine** containers (shared wall removed, flagged for engineering),
  **stack** onto corner castings and add levels automatically.
- **Levels.** Add, rename, reorder and delete levels, with the level below shown as an underlay.
- **Spaces and checks.** Spaces with gross and net areas. Overlap, cantilever, bearing and broken-join checks.
- **Quantities** recalculated incrementally on every change. **Placeholder allowances** are
  clearly labelled, and anything without a placeholder shows "No price".
- **Undo/redo** for every change: 500 steps, and a drag is one step.
- **Projects.** Multiple projects autosaved in the browser (IndexedDB). Save/open files.
  Original studio files (v2/v3) import automatically.
- **Other.** Read-only 3D preview of all levels. PNG and PDF (drawing set) export.
  Light and dark themes. Phone layout. Accessibility checked with axe-core.

> **Planning tool only.** Contain3r does not do engineering, does not approve
> permits and does not give prices. Cutting container walls, stacking, foundations
> and anchorage must be designed by a licensed engineer. The dollar figures in the
> app are **unsourced placeholder allowances** inherited from the original tool.
> They are not estimates or quotes.

## The classic studio (Phase 1)

- **2D floor plan and 3D view**, kept in sync (Three.js r128 with shadows and orbit controls).
- **Real-world dimensions** in feet and inches, with a ½-ft snap, cursor readout and scale bar.
- **Four container types**: 20′ and 40′, standard (8.5′) and high cube (9.5′).
- **Doors and windows** (6 types) that attach to a container wall, slide along it and
  stay on it. In 3D they are cut out as openings.
- **Interior walls**, **32 furniture pieces**, plus **decks, patios, stairs and flat or pitched roofs**.
- **Multiple floors.** Each floor's elevation follows the tallest container on the floor below.
- **Overlap warnings.** Overlapping containers are highlighted, and their shared area
  is counted once in the footprint.
- **Placeholder allowances** that you can edit, are clearly labelled, and are saved with the design.
- **Save and open** JSON designs (v3, and the original v2 files load too),
  autosave in the browser, and full undo/redo.
- **Export to PNG and PDF.** The PDF has a plan page per floor, a 3D view and an
  allowance schedule, with attribution and disclaimers on every page.
- **Phone and tablet layout** with slide-out drawers, plus touch pan and pinch zoom.
- **Runs fully offline.** Every dependency is vendored, and the page makes no network requests.

## Run it

Open `index.html` in a browser; double-clicking the file works. Or serve the folder:

```bash
python3 -m http.server 8080        # then open http://localhost:8080/
# or, with Node installed:
npm run serve                      # http://127.0.0.1:8080/
```

The classic studio lives in `legacy/`, and the root `index.html` redirects there. The new
editor is at `apps/web/dist/index.html`.

## Develop

```bash
npm ci
npx playwright install chromium    # add --with-deps if you have sudo
npm run ci                         # lint, typecheck, unit tests, bundle checks, E2E, perf, audit
```

Calculations live in `packages/model` (TypeScript, unit- and property-tested). They are
bundled into `legacy/vendor/contain3r-model.js` with `npm run build:model`. See
[DEVELOPMENT.md](DEVELOPMENT.md) and [TESTING.md](TESTING.md).

## Documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Target architecture, domain model, decisions |
| [ROADMAP.md](ROADMAP.md) | Phases, acceptance tests and estimates |
| [DEVELOPMENT.md](DEVELOPMENT.md) / [TESTING.md](TESTING.md) | Setup, conventions and test strategy |
| [SECURITY.md](SECURITY.md) | Threat model and findings |
| [MATERIAL-ESTIMATING.md](MATERIAL-ESTIMATING.md), [SUPPLIER-INTEGRATIONS.md](SUPPLIER-INTEGRATIONS.md), [BUILDING-CODES.md](BUILDING-CODES.md) | Rules for quantities, prices and code screening |
| [docs/BASELINE-2026-12-13.md](docs/BASELINE-2026-12-13.md), [docs/design/DATA-MODELS.md](docs/design/DATA-MODELS.md) | Platform baseline and catalog/pricing/takeoff/procurement data models |
| [LICENSES.md](LICENSES.md) | Inherited versus independently developed components |
| [docs/PHASE2-REPORT.md](docs/PHASE2-REPORT.md), [docs/PHASE3-REPORT.md](docs/PHASE3-REPORT.md) | Phase completion reports, test results, known issues |
| [docs/perf/PHASE2-PERFORMANCE.md](docs/perf/PHASE2-PERFORMANCE.md), [docs/screenshots/phase2/](docs/screenshots/phase2/) | Performance results and screenshots |
| [docs/CHANGELOG.md](docs/CHANGELOG.md), [docs/adr/](docs/adr/) | Change history and decision records |
| [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md) | Bundled third-party software and licences |

## Licence and attribution

Contain3r is released under the [MIT License](LICENSE):
Copyright (c) 2025 Oasis Engineering. Contain3r's changes are offered under the same licence.

The original README said "Unlicensed". The repository's LICENSE file is MIT, and
that file governs. Contain3r is not affiliated with or endorsed by Oasis Engineering.
For engineered structural plans you can contact
[Oasis Engineering](https://oasisengineering.com/contact) or any licensed engineer.

Bundled third-party components (Three.js, jsPDF, Inter, zod) keep their own licences.
See [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md).
