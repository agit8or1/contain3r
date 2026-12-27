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

## Current Status (updated 2026-12-14)
- **Read docs/HANDOFF.md first.** Workflow: docs/DEVELOPMENT-WORKFLOW.md. Requirements of the
  2026-12-14 master directive: docs/requirements/MASTER-DIRECTIVE-2026-12-14.md (earlier
  directives: ROADMAP.md ground rules and S9 table).
- GitHub: public repo `agit8or1/contain3r` (origin; public confirmed by the owner 2026-12-27), branch `main`. Authorised: push reviewed
  commits, branches, milestone tags, free CI. NOT authorised: purchases, paid
  services or API charges, external communications, orders. Never connect to the original Oasis
  repository (tag `oasis-original-import`). Scan for secrets before every push.
- Version: release.json; `npm run deploy` assigns build numbers (state in ~/contain3r-data).
  Progress: docs/status/acceptance.json (evidence-checked; development, testing and release
  readiness measured separately); after changing it run `npm run status:graphics`.
- Golden takeoff fixtures stay hand-checked: recompute new ones independently
  (docs/status/takeoff-golden-check.md).
- Editor: apps/web (React) on packages model/v4, geometry, editor-core, engine, render2d,
  render3d; build with `npm run build:web` and commit apps/web/dist. Classic studio: legacy/
  (calculations bundled by `npm run build:model`, commit the result). API: apps/api (PostgreSQL).
- `npm run ci` = lint + typecheck + unit tests + bundle checks + E2E + perf + audit.
- Catalog rules: product/price fixtures must be synthetic (`synthetic: true`); never ship invented
  products, prices, availability or specs. Products merge only on GTIN or manufacturer+model.
  AI-sourced data stays `ai-suggested`. Missing data yields a gap/unknown, never zero or a pass.
  Only legitimate sources (SUPPLIER-SOURCES.md): no scraping; adapters need owner accounts + accepted terms.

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
- docs/BASELINE-2026-12-13.md, docs/design/DATA-MODELS.md, LICENSES.md — platform baseline, data models, origin of components
- docs/design/REQUIREMENTS-TRACE.md, SUPPLIER-SOURCES.md, VERIFICATION.md, schema.sql — S1–S10 trace, data sources, verification rules, DB draft
- docs/PHASE2-REPORT.md, docs/PHASE3-REPORT.md, docs/perf/, docs/screenshots/ — phase results
- CHANGELOG.md, docs/adr/ — change history and decision records
- docs/THIRD-PARTY.md, THIRD_PARTY_NOTICES.md — components, data and licences
- docs/HANDOFF.md, docs/DEVELOPMENT-WORKFLOW.md, docs/requirements/ — handoff, workflow, directives
- docs/security/ — publication review, GitHub security features

## Working Rules for Agents
- Read the relevant doc above before changing an area; update it
  (and CHANGELOG.md) with any major change.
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
- LICENSE: keep the Oasis Engineering notice and the permission text verbatim (our line
  "Copyright (c) 2026 Dewey Straughn" was added 2026-12-14 at the owner's request).

- Upstream licence evidence (docs/legal/upstream/oasis-engineering/) is append-only: never edit
  a snapshot; add one with `npm run evidence:capture -- --archive <dir>` and append index.json.
  `npm run check:notices` must pass (CI enforces it).

## Security assurance

Follow [MSZ-SDS v1.0](SECURITY-ASSURANCE.md) alongside existing project engineering requirements. Do not weaken security gates or accept findings without documented scope, compensating controls and expiry. Treat AI-generated changes as untrusted until reviewed and tested. Record commit-specific evidence and disclose limitations; never claim independent certification or binary provenance from a source-only scan.
