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
- Phase 0 (audit) complete — see docs/AUDIT-PHASE1.md.
- Major development is ON HOLD until the owner approves the
  architecture and roadmap. Phase 1 (Stabilize & Foundation) is
  the recommended next step.
- The app is still the single-file legacy app: index.html + vendor/
  (Three.js r128, jsPDF 2.5.1, unused html2canvas 1.4.1).
  Serve it over HTTP (`python3 -m http.server`); file:// is broken
  until Phase 1.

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

## Working Rules for Agents
- Read the relevant doc above before changing an area; update it
  (and docs/CHANGELOG.md once it exists) with any major change.
- Run `tests/audit/audit.js` (see TESTING.md) before and after
  changes to the legacy app; never reduce the passing count.
- Price display: only with a price observation record carrying
  source, date, location and status (reference|listed|quoted|invoiced).
  Otherwise show "No price". The legacy hardcoded prices in
  index.html are unsourced placeholders (audit §4).
- Code rules: every rule needs source, edition, jurisdiction,
  effective date and verification; draft rules never run.
  FBC 9th Edition (2026) takes effect 2026-12-31; edition is chosen
  by permit application date.
- Engineering-dependent quantities are classed
  `preliminary-engineering` until replaced by engineer-specified data.
- Tag a checkpoint before risky changes:
  `git tag checkpoint/pre-<change>-YYYYMMDD`.
- Do not modify LICENSE or remove the Oasis Engineering copyright notice.
