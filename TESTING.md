# Testing Strategy

The project rule is *"Test all calculations."* No calculation ships without
tests, whether it is geometry, a quantity, a price roll-up, a code check or a
schedule.

## 1. Current state (Phase 3, 2026-12-12)

| Suite | Command | Result |
|---|---|---|
| Unit and property tests, all `packages/*` and `tests/unit` | `npm test` (`npx vitest run --coverage`) | **339 tests** (2026-12-13, incl. 72 in `packages/catalog` and 7 product-selection tests in `packages/editor-core`); gate 90% lines / 85% branches |
| `packages/catalog` only | `npx vitest run packages/catalog --coverage --coverage.include='packages/catalog/src/**'` | 72 tests; 99.4% lines, 96.2% branches. Fixtures in `packages/catalog/test/fixtures.ts` are synthetic (`synthetic: true`, GTINs in the GS1 restricted prefix 020). Sourced records: `packages/catalog/test/sourced/*.json` (unmodified ENERGY STAR rows with dataset id, query and retrieval time; refresh with `scripts/fetch-energystar-snapshot.mjs`) |
| E2E, product selection (`products.spec.ts`) | `npm run e2e` | **1 pass**: data-sheet entry, fit check, schedule, "No price", undo |
| E2E, editor (`editor.spec.ts`) | `npm run e2e` | **32 pass**, including the root redirect (ADR 0011) and SVG/PDF sheet exports |
| E2E, 3D editor (`view3d.spec.ts`) | `npm run e2e` | **12 pass**: selection sync, drag + snap, gizmo, shortcuts, library drop, levels, split view, section box, structure overlay, walk mode |
| E2E, architecture (`architecture.spec.ts`) | `npm run e2e` | **5 pass**: rooms split by walls, polar walls, doors on interior walls, stairs, move-by |
| E2E, classic studio at `/legacy/` (`features.spec.ts`) | `npm run e2e` | 32 pass, 6 `fixme` (unchanged) |
| Performance, 16/32/48/100 (+250/500/1000) containers, 2D and 3D | `npm run perf` | 7 pass; results in `docs/perf/` |
| Screenshots | `npm run screenshots` | `docs/screenshots/phase2/` (record) and `docs/screenshots/phase3/` |
| Audit harness, classic studio | `npm run audit` | **27 pass, 0 fail, 6 info** (unchanged) |
| Lint, types, bundle freshness | `npm run lint`, `npm run typecheck`, `npm run check:bundle`, `npm run check:web` | clean |

**Other browsers** (`E2E_ALL_BROWSERS=1`). Firefox on the development VM: 63 pass, 18 fail.
17 failures need WebGL, which headless Firefox on that VM does not provide, even with Mesa
and forced preferences; the classic studio's 3D tests fail the same way. The 18th is the phone
drawer test, which fails identically on Phase 2 (Playwright does not support `isMobile` in
Firefox). WebKit could not be launched there (it needs GStreamer and other system libraries).
CI currently installs only Chromium. The recommended next step is a CI job with
`npx playwright install --with-deps firefox webkit` and `E2E_ALL_BROWSERS=1`; it is not added yet.

Unit tests per package (Phase 2 baseline): model 141 (57 for v4), geometry 19, editor-core 41, engine 8,
render2d 8, layout fixtures 5. Phase 3 added render3d 11, rooms 9, Phase 3 commands and snapping 10, drawing sheets 7. Property suites run 10,000 cases by default (`PROP_RUNS`
overrides): undo/redo round-trips, incremental takeoff = full takeoff, geometry symmetry and
invariance, length parsing/formatting round-trips.

`packages/render2d/src/renderer.ts` (Canvas 2D painting) is excluded from unit coverage because
it needs a browser; it is exercised by every E2E, perf and screenshot run.

`npm run ci` runs all of these, and so does `.github/workflows/ci.yml`.

### Audit harness

`tests/audit/audit.js` drives the real `legacy/index.html` in headless Chromium.
Check IDs are stable from Phase 0, so you can compare runs with
`docs/audit/phase1-results.json`. Phase 1 changed the harness as follows:

- Paths and internal names follow the app (`legacy/`, `undoStack`, the `contain3r-autosave` key).
- Checks that previously mutated `state` directly (`floor-elevation-stale`,
  `opening-off-wall-accepted`) now go through the real property panel.
- Former "info" findings that Phase 1 fixed are now assertions: free openings in
  3D, PDF per floor, and blank 3D at 500 containers.
- New checks: `sec.unreadable-autosave-recovers` and `compat.legacy-autosave-migrated`.
- Every page runs offline. Requests to anything except the local server are aborted and fail `load.http`.

```bash
npx playwright install chromium          # add --with-deps if you have sudo
npm run audit                            # output in tests/audit/out/ (git-ignored)
AUDIT_SCALE=10,100 npm run audit         # quicker scale pass
```

On hosts without root, where Chromium is missing system libraries, download
the `.deb`s with `apt-get download`, extract them with `dpkg-deb -x` into a
local folder, and set `LD_LIBRARY_PATH` to its `usr/lib/x86_64-linux-gnu`
(see DEVELOPMENT.md). WebGL runs on SwiftShader (`--use-gl=swiftshader`).

### Calculation tests in `packages/model`

- `calculations.test.ts`: hand-calculated expected values. For example, the demo
  layout's allowance total is 6,384,000¢ and its footprint is 480 sq ft.
- `properties.test.ts`: fast-check properties. The union area is checked against a
  raster oracle, overlaps against brute force, and import is checked for idempotence
  and invariants. A non-vacuity check makes sure the generators produce overlaps.
- `import.test.ts`: hostile and malformed input, and v2 → v3 migration.
- `html.test.ts`: escaping and the `SafeHtml` contract.

## 2. Test pyramid for the new architecture

| Layer | Tool | Scope | Gate |
|---|---|---|---|
| Unit | Vitest | `packages/model`, `geometry`, `engine`, `render2d` (display list) | ≥ 90% line and ≥ 85% branch coverage for `geometry` and `engine` |
| Property-based | fast-check | Geometry invariants: adjacency symmetry, rotation/translation invariance, no lost area in space detection, incremental = full recompute | ≥ 10,000 cases per property per CI run; failures shrink to a minimal fixture that is committed |
| Golden fixtures | Vitest snapshot of *quantity lines* | Each assembly and each takeoff category; reference projects (1, 4, 12, 40, 100 containers; 2-storey; wall removals) | Expected values **hand-calculated and reviewed by a second person**, never generated by the engine and then frozen |
| Rule packs | Custom validator + Vitest | Every code rule: citation fields present; ≥ 1 pass and ≥ 1 fail fixture; draft rules cannot run | 100% of active rules |
| API | pytest + httpx | Every endpoint; route × role authorisation matrix; schema conformance against OpenAPI | 100% of routes in the matrix |
| Adapter contract | pytest with recorded fixtures | Supplier, GIS and AI adapters; no live network in CI | Each adapter |
| E2E | Playwright | User workflows in Chromium, Firefox and WebKit | Critical-path suite on each PR; full suite nightly |
| Visual regression | Playwright screenshots | 2D plan, 3D views, PDF pages (light and dark themes) | Pixel diff threshold reviewed per change |
| Performance | Playwright + `performance.now()` traces | Budgets in ROADMAP (drag p95, load time, 3D fps, GPU geometry stability, recompute time) | Fails CI on regression > 10% vs baseline |
| Accessibility | axe-core in Playwright | All panels and dialogs | Zero serious or critical issues |

## 3. Calculation testing rules

1. **Independent oracle.** Expected values come from hand calculation, a spreadsheet stored in `tests/fixtures/*/calc.xlsx`, or a published worked example. They never come from the code under test.
2. **Units.** Each test states its units. Inputs in ft-in are converted through the same parser that users use, which is tested separately.
3. **Tolerances.** Lengths ±1/16" (1.5875 mm); areas ±0.01 sf; money exact in integer cents. Floating-point money is forbidden (lint rule).
4. **Rounding and waste.** Tests cover raw quantity, quantity after waste, and quantity after rounding separately.
5. **Edge cases.** Zero-size entities, coincident containers, openings at side ends, maximum counts (1,000+ containers), rotated (non-90°) placement, multi-level stacks with offsets.
6. **Engineering-dependent lines.** Tests assert these are classed `preliminary-engineering` and raise an issue. A test fails if such a line is ever classed `measured`.
7. **Prices.** Tests assert that no estimate line has a price without an observation id, and that totals report the correct status mix.

## 4. Test data

- `tests/fixtures/legacy/`: legacy v2 JSON files (demo, multi-floor, edge cases, and the malicious `evil.json`).
- `tests/fixtures/projects/`: reference projects in the new schema, with hand-calculated takeoffs.
- `tests/fixtures/rules/`: per-rule pass and fail fact documents.
- `tests/fixtures/suppliers/`: recorded and redacted adapter responses.

## 5. Reference machine for performance budgets

Until real hardware is designated, the baseline is the CI runner (Linux,
6 vCPU, Chromium headless, SwiftShader WebGL). Budgets measured there are
conservative; a mid-range GPU laptop should do considerably better.
Phase 2/3 add a GPU-backed nightly run.

## 6. Security tests

- An XSS corpus loaded as design files, project names, room names and supplier data must not execute (E2E).
- Malformed and oversized files are rejected with an error and no crash.
- The authorisation matrix (API) and IDOR probes on every object route.
- Upload tests: polyglot files, wrong extensions, oversized files, path traversal in filenames.
- SSRF: adapters refuse non-allow-listed hosts and private IPs.
- A prompt-injection corpus for AI features.
- Dependency audits (`npm audit`, `pip-audit`) fail CI on high or critical vulnerabilities without a documented exception.
