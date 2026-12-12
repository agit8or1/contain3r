# Contain3r

Self-hosted, open-source design and construction planning for shipping-container
homes. Contain3r is based on **Oasis Container Home Studio** by
[Oasis Engineering](https://oasisengineering.com)
([original repository](https://github.com/oasiseng/container_home_layout_tool)),
released under the MIT License. See [Licence and attribution](#licence-and-attribution).

> **Status: Phase 1 (Stabilise and Foundation).** The app is still the original
> single-page browser studio, now hardened, tested and rebranded. The professional
> platform (takeoffs, supplier pricing, MEP, code screening and more) is planned in
> [ROADMAP.md](ROADMAP.md) and has not been built yet.

> **Planning tool only.** Contain3r does not do engineering, does not approve
> permits and does not give prices. Cutting container walls, stacking, foundations
> and anchorage must be designed by a licensed engineer. The dollar figures in the
> app are **unsourced placeholder allowances** inherited from the original tool.
> They are not estimates or quotes.

## What it does today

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

The app itself lives in `legacy/`. The root `index.html` redirects there.

## Develop

```bash
npm ci
npx playwright install chromium    # add --with-deps if you have sudo
npm run ci                         # lint, typecheck, unit tests, bundle check, E2E, audit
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
