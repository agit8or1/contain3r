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

[![The Contain3r editor in split view: a two-level residence of 40 ft high-cube containers in the 2D plan on the left and the interactive 3D model on the right, with a container selected and its properties, structure screening and engineering notice in the inspector](docs/screenshots/phase3/01-split-view-selection-gizmo.png)](docs/screenshots/)

<p align="center"><sub>The editor in split view, with a synthetic sample design. Every screenshot in this repository shows the real application with generated sample data.</sub></p>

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
decks and roofs, and Contain3r keeps a live, source-linked material takeoff of what it takes to
build: every quantity shows its formula, the measured inputs, the waste factor and where each
number came from.

From there the goal is a complete path from design to purchase: real manufacturer products
placed in the design, supplier offers and prices for your location (Jacksonville, Florida
first), shopping lists, and a budget that separates verified costs from allowances and
unknowns.

## Features

Status legend: **Available** (built and tested) · **In development** (partly built) ·
**Planned** · **Needs an external account** · **Needs professional review**.

| Area | What you get | Status |
|---|---|---|
| 2D plan editor | ISO 668 sizes and custom containers, snapping to faces and castings, multi-select, groups, align, combine and stack, levels with underlay, exact feet-inch or metric input, undo for every change | **Available** |
| 3D model | Synchronised with the plan, direct manipulation with a gizmo, walkthrough, section box, structure overlay, 1,000-container designs; Design, Realistic and Presentation modes with corrugated containers, CC0 materials, sky and sunlight, furniture models, finishes, camera views and image export | **Available** · roof editing, ambient occlusion **in development** |
| Architecture | Doors and windows hosted on walls, sections cut out of any wall, interior walls, stairs with riser checks, rooms with net areas, furniture, kitchen and bath fixtures | **Available** · elevations and sections in the build plans |
| Material takeoff | 32 versioned assemblies (container finish, walls, openings, wall removals, decks, patios, porches, roofs, bathrooms, kitchens): drywall, insulation, framing, paint and primer, tile, grout, thin-set, waterproofing, trim, sealants, fasteners, anchors, cabinets, countertops, gutters. Formula, inputs, waste and source for every number | **Available** |
| Build plans | One PDF: estimated cost with breakdown, 3D views (roof on and off, every floor), dimensioned plans, building elevations and sections, container sides with every cut, wall framing, electrical, plumbing and heating and cooling plans with schedules, cut lists and bill of materials | **Available** · **Needs professional review** |
| Design checks | With the build plans: will it work as drawn (access, doors, furniture, services), a structural look at stacking and cut steel, and Florida residential code sections beside the design's measurements | **Available** · code rules are **drafts** until a person compares them · never an approval |
| Heating and cooling | Indoor and outdoor units, grilles, range hoods and hot water placed by hand or laid out, with line-set, duct and exhaust runs; nothing is sized | **Available** · **Needs professional review** |
| Electrical planning | Outlets, switches, lights, alarms and panel placed by hand or laid out for the whole home, with circuits and materials | **Available** · **Needs professional review** |
| Takeoff settings | Edit waste factors, ratios and specifications per project, reset any setting, choose assemblies per project or per item, build and reuse custom assemblies | **Available** |
| Engineering items | Wall-removal beams, opening frames, foundations and roof framing are flagged as preliminary placeholders with a checklist item | **Needs professional review** |
| Product catalog | Products with GTIN validation, per-claim sources and verification levels; genuine ENERGY STAR certification records; CSV import; search and comparison | **Available** |
| Supplier pricing | Manual quotes and price files with source, date and ZIP; delivered-cost comparison; credentials encrypted on the server | **Available** |
| Data sources & integrations | Administrator workspace: dashboard, setup wizard, a screen per provider with verified registration and documentation links, write-only encrypted keys, access classes (public, signed-in, private, granted), free-data-only mode, budgets and limits enforced atomically, usage and expenses | **Available** |
| Product search and URL import | Search the local catalog and enabled sources at once (live ENERGY STAR data works without an account); import a product page with SSRF protection and review | **Available** |
| Supplier connectors | SearchAPI (Home Depot listings) built and awaiting the owner's key; Lowe's, Home Depot, Ferguson, Grainger, Amazon Business and others researched: most offer no API to this kind of application or need partner approval | **Needs an external account** |
| Procurement | Purchase quantities with package rounding and minimums; shopping lists, exports and order tracking | **In development** |
| Estimating | Construction estimate from your approved products and entered rates: cost by category, container, room, opening, phase and trade; known, estimated and unpriced apart; budget and revisions; cost preview while changing the design; alternatives side by side | **Available** · actuals and variance **planned** |
| MEP | Electrical, plumbing and HVAC layout and quantities | **Planned** (plumbing fixtures counted today) |
| Code screening | Florida, Jacksonville and Duval County preliminary screening with sources and editions | **Planned** |
| Scheduling | Construction phases, dependencies, Gantt chart, lead times | **Planned** |
| Exports | Vector plan sheets to scale (SVG, PDF), PNG, takeoff CSV | **Available** · full PDF, editable DOCX and Excel reports **planned** |
| Server | Multi-user projects with roles, revisions and restore, verified backups, audit trail, PostgreSQL | **Available** |
| Interior design studio | Room-by-room interior design in 2D and 3D, first-person editing, furniture and fixture library, real product models, clearance checks | **In development** (interior walls, rooms and furniture available) |
| Optional AI | Product identification and document extraction with evidence and human review; everything works without it | **Planned** |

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
| `apps/web` | React editor (works offline from static files) |
| `apps/api` | Node.js API on PostgreSQL: projects, roles, revisions, catalog, suppliers, backups |

Details: [ARCHITECTURE.md](ARCHITECTURE.md) and the decision records in [docs/adr/](docs/adr/).

## Requirements

- A current browser (Chromium-based browsers are tested automatically; Firefox and Safari are
  checked manually).
- For the multi-user server: Linux (Debian 13 is the reference), Node.js 20 or later,
  PostgreSQL 17, nginx. Runs in an unprivileged container.

**Installation instructions are not published yet.** The installer is being tested on clean
Debian and Ubuntu LTS systems; instructions will be added once those tests pass. Developers can
follow [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

Current milestone: **T1, material takeoffs** (assemblies, settings, golden fixtures), followed by
real product sourcing and supplier connectors, procurement, the estimating workspace, MEP (T2),
code screening and scheduling. See [ROADMAP.md](ROADMAP.md).

## Frequently asked questions

**Does Contain3r give me prices?** Only prices that have a source: a supplier quote you enter,
a price file you import, or an authorised supplier connection. Each price carries its source,
date and location. Anything else is shown as "No price".

**Are the products real?** Product records come from authorised sources, such as the ENERGY
STAR certified-product datasets, manufacturer data sheets you enter, and supplier connections.
Test fixtures that look like products are marked synthetic and never shown as real.

**Can it replace an engineer or architect?** No. It helps you plan, quantify and price a
design. Structural work, foundations and code compliance need licensed professionals.

**Does it need the internet?** No. The editor works offline. Supplier connections and data
imports use the internet only when you configure them.

**Can I use it commercially?** Yes, under the MIT License.

## License

[MIT](LICENSE). Copyright (c) 2025 Oasis Engineering; Copyright (c) 2026 Dewey Straughn.
Third-party components keep their own licences: see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [LICENSES.md](LICENSES.md).

## Security assurance

[![Security checks](https://github.com/agit8or1/contain3r/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/security.yml) [![Source security evidence](https://github.com/agit8or1/contain3r/actions/workflows/msz-source-evidence.yml/badge.svg?branch=main)](https://github.com/agit8or1/contain3r/actions/workflows/msz-source-evidence.yml)

See the [secure development standard](SECURITY-ASSURANCE.md), [vulnerability disclosure policy](SECURITY.md), and [CI evidence](https://github.com/agit8or1/contain3r/actions). Workflow badges report actual runs, not a guarantee of security or certification. Source SBOMs and attestations apply to their identified source snapshot, not separate release binaries.
