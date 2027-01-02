<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/brand/contain3r-wordmark-dark.svg">
  <img src="docs/images/brand/contain3r-wordmark-light.svg" alt="Contain3r" width="440">
</picture>

### Design, quantify and price a shipping-container home on your own server.

Self-hosted, open-source 2D and 3D container-home design with source-linked material takeoffs,
real product records, supplier pricing and procurement planning.

**Self-hosted · MIT licensed · No accounts with us · Works offline · In active development**

[![Version](docs/status/badge-version.svg)](CHANGELOG.md)
[![Development](docs/status/badge-development.svg)](#development-status)
[![Testing](docs/status/badge-testing.svg)](#development-status)
[![Release readiness](docs/status/badge-readiness.svg)](#development-status)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![CI](https://github.com/agit8or1/contain3r/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/ci.yml)
[![Security](https://github.com/agit8or1/contain3r/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/security.yml)

[Features](#features) · [Development status](#development-status) · [Architecture](ARCHITECTURE.md) ·
[Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) ·
[Contributing](CONTRIBUTING.md) · [FAQ](#frequently-asked-questions) ·
[Acknowledgments](#acknowledgments--project-origins)

</div>

## Acknowledgments & Project Origins

Contain3r originated from the open-source [Container Home Layout Tool](https://github.com/oasiseng/container_home_layout_tool), originally developed by [Oasis Engineering](https://oasisengineering.com).

We sincerely appreciate Oasis Engineering for making their original work available to the open-source community and providing the foundation upon which Contain3r was built.

Contain3r has since evolved into an independently maintained project with expanded architectural design capabilities, construction estimating, material management, product sourcing, procurement planning, and backend infrastructure.

**Original Project:** Oasis Engineering

**Continued Development & Enhancements:** Dewey Straughn (agit8or1)

Contain3r is independently maintained and is not affiliated with or endorsed by Oasis Engineering.

[![The Contain3r editor in split view: the 2D floor plan of a container home on the left and the same home in the 3D view on the right](docs/screenshots/v1/01-split-view.png)](docs/screenshots/v1/)

<p align="center"><sub>The editor in split view, with a sample design. The pictures on this page show the application itself with generated sample data.</sub></p>

> [!IMPORTANT]
> **Planning tool, not engineering.** Contain3r does not engineer structures, approve permits or
> guarantee code compliance. Cutting container walls, stacking, foundations, anchorage and
> anything marked *preliminary engineering* must be designed by a licensed engineer. Prices are
> shown only with their source, date and location; missing prices are shown as missing, never
> as zero.

## What is Contain3r?

Contain3r is a design and construction-planning application for homes built from shipping
containers. You lay out 20 ft and 40 ft containers (and custom sizes) in a 2D plan and an
interactive 3D model, add levels, interior walls, doors, windows, stairs, kitchens, baths,
decks and roofs, or start from the design wizard or a sample home. Contain3r keeps a live, source-linked material takeoff of what it takes to
build: every quantity shows its formula, the measured inputs, the waste factor and where each
number came from.

The same design gives you a PDF of preliminary build plans, a check that lists problems and can
correct many of them, and an estimate that keeps entered prices, averages and unknowns apart.
You can attach real products and supplier prices for your location. The first location covered
is Jacksonville, Florida.

### Screenshots

| | |
|---|---|
| ![A container home from outside in the Realistic 3D view, with materials, sky and sunlight](docs/screenshots/v1/02-realistic-exterior.png)<br><sub>Realistic view, outside</sub> | ![A furnished room inside a container home in the Realistic 3D view](docs/screenshots/v1/03-realistic-interior.png)<br><sub>Realistic view, inside</sub> |
| ![The design wizard, with choices for the layout, rooms and construction of a new home](docs/screenshots/v1/04-wizard.png)<br><sub>Design wizard</sub> | ![A correction on trial in the Checks tab: the plan shows where the bathroom fixtures were and would be, the panel lists each move and the cost](docs/screenshots/v1/05-check-and-correct.png)<br><sub>Check and correct: a correction on trial, before it is applied</sub> |
| ![A sheet from the build plans PDF: a dimensioned drawing with a title block](docs/screenshots/v1/06-build-plan-sheet.png)<br><sub>Build plan sheet</sub> | ![An electrical plan sheet with outlets, switches, lights and circuits, marked preliminary](docs/screenshots/v1/07-electrical-sheet.png)<br><sub>Electrical sheet (preliminary)</sub> |
| ![The Quantities tab with allowances at published average prices, and a list of the items that have no price](docs/screenshots/v1/08-cost.png)<br><sub>Allowances at published averages, and what has no price</sub> | ![Project at a glance: money, the home, running costs and the way to building on one page, with what is not known](docs/screenshots/v1/09-at-a-glance.png)<br><sub>Project at a glance</sub> |
| ![Where the money goes: the plan colored by cost for each square foot, the cost of each room, and choices to try](docs/screenshots/v1/10-where-the-money-goes.png)<br><sub>Where the money goes</sub> | |

## Features

Status legend: **Available** (built and tested) · **In development** (partly built) ·
**Planned** · **Needs an external account** · **Needs professional review**.

| Area | What you get | Status |
|---|---|---|
| 2D plan editor | ISO 668 sizes and custom containers, snapping to faces and castings, multi-select, groups, align, combine and stack, levels with underlay, exact feet-inch or metric input, room names and finished room sizes on the plan, undo for every change | **Available** |
| 3D model | Synchronised with the plan, direct manipulation with a gizmo, first-person walks and saved tours, section box, structure overlay, 1,000-container designs; ten looks from Design and Realistic to Dollhouse and Wireframe, with corrugated containers, CC0 materials, sun and sky, furniture and finishes | **Available** · indoor light is an approximation, not ray tracing · editing roof shapes in 3D **planned** |
| Render pictures | Pictures up to 7680 × 4320 or a custom size as PNG, JPEG or WebP, from the current view, set views, each room or saved views; several at once, with progress, cancel and a transparent background (PNG, WebP) | **Available** · speed not measured on a real graphics card · placing pictures in the PDFs **planned** |
| Design wizard | A furnished home from your choices: 1 to 3 storeys, ten layouts, 20, 40 or 45 ft containers, 1 to 8 bedrooms, 1 to 5 bathrooms, porches, decks and balconies, style, electrical, heating and cooling, insulation, roof covering, sealing and, if you choose one, a foundation. The home is checked and corrected before it opens | **Available** · a starting point: **needs professional review** |
| Sample designs | More than 50 furnished homes and buildings, from a one-container studio to two-storey courtyard homes, checked and corrected in the same way | **Available** |
| Architecture | Doors and windows hosted on walls, sections cut out of any wall, interior walls, stairs with riser checks, rooms with net areas, furniture, kitchen and bath fixtures | **Available** |
| Check and correct | Findings are shown in the plan and 3D, with details and, where a correction exists, *Auto-Correct* and alternatives. You see the change, its measurements and cost before you apply it, and can undo it in one step. *Auto-Correct All* proposes a list you can edit. Locked items stay and nothing you placed is deleted | **Available** · more kinds of correction **in development** |
| What do I need to finish? | How complete the information is, area by area, with a button to each open point; approval by professionals is counted apart | **Available** |
| Build plans | One PDF: estimated cost, 3D views, dimensioned floor plans, foundation support plan (conceptual), roof plan and drainage, building elevations and sections, container sides with every cut, wall framing, electrical, plumbing and heating and cooling plans, riser diagrams, schedules, cut lists, bill of materials and a construction checklist. The first page says what is still open, and every sheet names the app version and build that made it | **Available** · preliminary: **needs professional review** |
| Design checks | Will it work as drawn (access, doors, furniture, services), conflicts between trades, and a geometric look at stacking and cut steel | **Available** · screening, not engineering |
| Code screening | 27 draft rules for each of the 8th and 9th Editions of the Florida Building Code, Residential, chosen by permit date and shown beside the design's measurements. A rule gives a result only after a person has compared it with its source. Check and correct uses some of the same limits as planning values, and says so | **Available** as **drafts** · no rule is verified by the project · never an approval · wind, flood, energy, accessibility and local amendments **planned** |
| Electrical planning | Outlets, switches, lights, alarms and panel placed by hand or laid out for the whole home, with circuits, a panel schedule and materials; no load calculation | **Available** · **needs professional review** |
| Plumbing planning | Fixtures counted, with schematic water and drain runs, usual pipe sizes, lengths and riser diagrams; vents, falls and pipe sizing are not designed | **Available** · **needs professional review** · editing pipe runs **planned** |
| Heating and cooling | Indoor and outdoor units, grilles, range hoods and hot water placed by hand or laid out, with line-set, duct and exhaust runs; nothing is sized | **Available** · **needs professional review** |
| Construction design | Insulation systems with finished room sizes, waterproofing and corrosion protection, roofing and drainage, foundations, steel members and connections from what you or your engineer enter, and site conditions with their source | **Available** · **needs professional review** |
| Engineering items | Wall-removal beams, opening frames, foundations and roof framing are flagged as preliminary placeholders with a checklist item | **Needs professional review** |
| Material takeoff | Versioned assemblies for container finishes, walls, openings, wall removals, floors, decks, patios, porches, roofs, bathrooms and kitchens, down to fasteners and sealants. Formula, inputs, waste and source for every number | **Available** |
| Takeoff settings | Edit waste factors, ratios and specifications per project, reset any setting, choose assemblies per project or per item, build and reuse custom assemblies | **Available** |
| Estimating | Cost by category, container, room, opening, phase and trade from approved products and entered rates, with unpriced items listed; budget and revisions, cost preview while changing the design, alternatives side by side. The build plans add an estimate from published average prices, with range and source. Quotes side by side, prices you collected (CSV, Excel, JSON), your own work, orders, bills and payments against the estimate | **Available** · averages are allowances, not quotes |
| Product catalog | Products with GTIN validation, per-claim sources and verification levels; genuine ENERGY STAR certification records; CSV import; search and comparison | **Available** |
| Supplier pricing | Manual quotes and price files with source, date and ZIP; delivered-cost comparison; credentials encrypted on the server | **Available** |
| Data sources & integrations | Administrator workspace: dashboard, setup wizard, a screen per provider with registration and documentation links, write-only encrypted keys, access classes (public, signed-in, private, granted), free-data-only mode, budgets and limits enforced atomically, usage and expenses | **Available** |
| Product search and URL import | Search the local catalog and enabled sources at once (live ENERGY STAR data works without an account); import a product page with SSRF protection and review | **Available** |
| Supplier connectors | SearchAPI (Home Depot listings) is built but not tested live: it needs a key. Most other suppliers researched offer no API to this kind of application or need partner approval | **Needs an external account** |
| Procurement | Purchase quantities with package rounding and minimums, shopping lists with boxes to tick, and requests for quotation per supplier. Nothing is sent or ordered | **In development** · purchase orders and order tracking **planned** |
| Optional AI price check | Points out odd, old or missing prices and possible supplier pages. It only suggests: it never sets, records or approves a price. Off by default; uses Anthropic, OpenAI or a local Ollama with your own key or server | **Available** · **not tested live** · **needs an external account**, except Ollama · reading documents with AI **planned** |
| Reports and exports | Bill of materials, construction schedules and shopping lists as PDF, Word, Excel or CSV; project report as PDF, Word or Excel; plan sheets to scale as SVG and PDF; plans at true size as DXF; the 3D model as GLB or OBJ; PNG | **Available** · report templates and IFC **planned** |
| Interior design | Rooms, finishes per room, furniture and fixtures in 2D and 3D, clearance checks | **In development** · real product models and cabinet runs **planned** |
| Scheduling | Every task with what it waits for, days of work, waiting, the longest chain and money by stage, in the app and the plans. Times are entered, worked out from hours, or an average; the rest is named as open | **Available** · lead times of suppliers **planned** |
| Server | Multi-user projects with roles, revisions and restore, verified backups, audit trail, PostgreSQL | **Available** · saving to the server is manual |

How designs, prices and checks are worked out, and where they end: [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

The editor also runs without the server, entirely in the browser, with projects stored
locally. It makes no requests to third parties.

## Development status

<!-- status:start (generated by scripts/status-graphics.mjs from docs/status/acceptance.json; do not edit) -->
<a href="docs/status/acceptance.json"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/status/dev-status-dark.svg">
  <img src="docs/status/dev-status.svg" width="900" alt="Development status by area. The same figures appear on the in-app development status page.">
</picture></a>
<!-- status:end -->

<sub>Development, testing and release readiness are measured separately from one dataset,
[docs/status/acceptance.json](docs/status/acceptance.json), which also drives the in-app status
page. A criterion counts as met only with a test or document as evidence; partly built work
counts half; planned work counts zero. Testing counts only criteria proven by automated tests.
Release readiness uses its own release criteria. CI fails if this graphic is out of date.</sub>

## Architecture

TypeScript throughout, organised as packages with one responsibility each:

| Package | Responsibility |
|---|---|
| `packages/model` | Versioned design schema (v4), validation and repair of imported files |
| `packages/geometry` | Container rectangles, shared faces, rooms and spaces |
| `packages/editor-core` | Command-based editing with undo, redo and change tracking |
| `packages/engine` | Takeoff: measured facts, versioned assemblies, quantity records, incremental recompute |
| `packages/catalog` | Products, offers, prices with provenance, purchase calculations |
| `packages/render2d`, `packages/render3d` | Plan canvas and drawings; three.js model |
| `packages/reports` | Build plans, checks and corrections, bill of materials, Word and Excel files |
| `apps/web` | React editor (works offline from static files) |
| `apps/api` | Node.js API on PostgreSQL: projects, roles, revisions, catalog, suppliers, backups |

Details: [ARCHITECTURE.md](ARCHITECTURE.md) and the decision records in [docs/adr/](docs/adr/).

## Requirements

- A current browser with WebGL for the 3D view. Chromium is tested automatically. Firefox has been
  tried only in part, without 3D, and Safari has not been tested.
- For the multi-user server: Linux (Debian 13 is the reference), Node.js 20 or later,
  PostgreSQL 17, nginx. Runs in an unprivileged container.

**To try the editor**, no build or server is needed. In a copy of this repository, run
`python3 -m http.server 8080` and open `http://localhost:8080/`. Projects are kept in your browser.

**Installation instructions for the multi-user server are not published yet.** The setup script
has not been tested on clean Debian and Ubuntu LTS systems; instructions will be added once those
tests pass. Developers can follow [DEVELOPMENT.md](DEVELOPMENT.md) and
[CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

Version 1.0.0 is the first full release. Work continues on validation and correction
([checklist](docs/AUTOCORRECT-CHECKLIST.md)), drawing accuracy
([checklist](docs/BLUEPRINT-ACCURACY-CHECKLIST.md)) and graphics
([checklist](docs/GRAPHICS-OVERHAUL-CHECKLIST.md)), followed by more supplier data, purchasing
and scheduling. See [ROADMAP.md](ROADMAP.md) for the longer plan.

## Frequently asked questions

**Does Contain3r give me prices?** Only prices that have a source: a supplier quote you enter,
a price file you import, or an authorised supplier connection. Each carries its source, date and
location; a product without one is shown as "No price". For early budgets, the build plans use
published average prices, shown as allowances with their range and source. They are not quotes.

**Are the products real?** Product records come from authorised sources, such as the ENERGY
STAR certified-product datasets, manufacturer data sheets you enter, and supplier connections.
Test fixtures that look like products are marked synthetic and never shown as real.

**Can it replace an engineer or architect?** No. It helps you plan, quantify and price a
design. Structural work, foundations and code compliance need licensed professionals.

**Does it need the internet?** No. The editor works offline. Supplier connections, live product
search, page imports and the AI price check use the internet only when you set them up or use them.

**Can I use it commercially?** Yes, under the MIT License.

## License

[MIT](LICENSE). Copyright (c) 2025 Oasis Engineering; Copyright (c) 2026 Dewey Straughn.
Third-party components keep their own licences: see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [LICENSES.md](LICENSES.md).

## Security assurance

[![Security checks](https://github.com/agit8or1/contain3r/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/security.yml) [![Source security evidence](https://github.com/agit8or1/contain3r/actions/workflows/msz-source-evidence.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/msz-source-evidence.yml)

See the [secure development standard](SECURITY-ASSURANCE.md), [vulnerability disclosure policy](SECURITY.md), and [CI evidence](https://github.com/agit8or1/contain3r/actions). Workflow badges report actual runs, not a guarantee of security or certification. Source SBOMs and attestations apply to their identified source snapshot, not separate release binaries.
