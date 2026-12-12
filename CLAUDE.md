# Contain3r

A self-hosted FOSS shipping container home design
and construction planning application.

## Starting Point
Based on the Oasis Container Home Studio project.
Preserve original MIT license and attribution.

## Primary Objective
Develop a professional container home design platform
for large residential projects with unlimited practical
container layouts and multiple stories.

## Major Requirements
1. 2D and 3D design.
2. Unlimited practical container placement.
3. Complete material takeoffs.
4. Live supplier pricing and product identification.
5. Local supplier comparisons.
6. Electrical and plumbing planning.
7. HVAC planning.
8. Structural and foundation planning.
9. Location-specific building code screening.
10. Permit and construction checklists.
11. Project budgets and purchasing.
12. AI-assisted design and optimization.

## Development Rules
- Preserve existing functionality.
- Maintain Git checkpoints.
- Test all calculations.
- Never invent material prices.
- Distinguish estimates from verified quotes.
- Identify engineering-dependent calculations.
- Never claim automated code screening is permit approval.
- Keep the application self-hostable.
- Document all major changes.

## Current Status (updated 2026-12-12)
- Phases 0 and 1 are complete. Owner decisions are in docs/adr/0001-0003 (Python/FastAPI backend;
  legacy prices kept as editable "unsourced placeholder allowances"; rebrand with Oasis
  attribution). Licensed cost data is deferred to Phase 6.
- Phase 2 (editor core) was approved by the owner on 2026-12-12 (local tag `phase-2-complete`).
- Phase 3 (advanced 3D designer) is approved and in progress on branch `phase-3-3d-editor`
  (checkpoint `checkpoint/pre-phase-3-20261212`). Report: docs/PHASE3-REPORT.md. Decisions:
  docs/adr/0011-0015. Do not push, open PRs or publish tags without approval.
- New editor (the default; the root index.html redirects to it, ADR 0011): apps/web (React) on
  packages model/v4, geometry, editor-core, engine, render2d and render3d. Build with
  `npm run build:web` and commit apps/web/dist (it opens from file://).
- Classic studio: legacy/ (the original Oasis-derived editor, unchanged), served at /legacy/.
  Its calculations come from packages/model, bundled to legacy/vendor/contain3r-model.js
  (`npm run build:model`, commit the result).
- `npm run ci` = lint + typecheck + unit tests + bundle checks + E2E + perf + audit.

## Documentation Map
- ARCHITECTURE.md — proposed stack, domain model, data flow, open decisions
- ROADMAP.md — phases, dependencies, acceptance tests, estimates
- DEVELOPMENT.md — setup, conventions, git checkpoints, definition of done
- TESTING.md — test strategy, calculation-test rules, audit harness
- SECURITY.md — open findings, threat model, controls
- MATERIAL-ESTIMATING.md — takeoff pipeline, formulas, confidence classes
- SUPPLIER-INTEGRATIONS.md — price provenance, verification status, adapters
- BUILDING-CODES.md — rule schema, FL/Jacksonville scope, automation levels
- docs/AUDIT-PHASE1.md — legacy app audit with evidence
- docs/PHASE2-REPORT.md, docs/PHASE3-REPORT.md, docs/perf/, docs/screenshots/ — phase results
- docs/CHANGELOG.md, docs/adr/ — change history and decision records
- docs/THIRD-PARTY.md — vendored components and licences

## Working Rules for Agents
- Read the relevant doc above before changing an area; update it
  (and docs/CHANGELOG.md) with any major change.
- Run `npm run audit` (see TESTING.md) before and after changes to the
  legacy app; never reduce the passing count (27 pass / 0 fail at the start of Phase 3).
- All HTML goes through the `html` tag / `setHtml` from packages/model;
  never assign innerHTML directly (eslint no-unsanitized enforces it).
- Price display: only with a price observation record carrying
  source, date, location and status (reference|listed|quoted|invoiced).
  Otherwise show "No price". The legacy rates are kept only as
  allowances labelled "unsourced placeholder" (ADR 0002). Never show them as estimates.
- Code rules: every rule needs source, edition, jurisdiction,
  effective date and verification; draft rules never run.
  FBC 9th Edition (2026) takes effect 2026-12-31; edition is chosen
  by permit application date.
- Engineering-dependent quantities are classed
  `preliminary-engineering` until replaced by engineer-specified data.
- Tag a checkpoint before risky changes:
  `git tag checkpoint/pre-<change>-YYYYMMDD`.
- Do not modify LICENSE or remove the Oasis Engineering copyright notice.
