# Master directive, 2026-12-14 (summary of mandatory requirements)

The owner's master development and GitHub migration directive (three messages, 2026-12-14). It
adds to the 2026-12-13 directives summarised in ROADMAP.md. Each requirement is tracked as an
acceptance criterion in [docs/status/acceptance.json](../status/acceptance.json) (source
"Master directive 2026-12-14 §n").

## Project and publication

- Independent private repository `agit8or1/contain3r` (not a fork); MIT licence with the
  original Oasis notice verbatim plus "Copyright (c) 2026 Dewey Straughn"; acknowledgment of
  Oasis Engineering; no affiliation implied.
- Pre-publication review of the tree and history (gitleaks, redacted, findings reviewed one by
  one); no secrets, runtime data, databases, private projects, internal addresses or restricted
  supplier data in Git. Sanitised example configuration.
- Professional README in the style of the owner's other repositories; real screenshots of
  synthetic sample designs only; feature status as Available / In development / Planned /
  Needs external integration / Needs professional review; no installation instructions until
  clean-install tests pass.
- Generated SVG progress graphics from the single status dataset (development, testing and
  release readiness measured separately; never invented); regenerated at each milestone; the
  in-app status page uses the same data.
- GitHub Actions (least privilege, actions pinned to commit hashes, no deployment to the private
  host): clean install, lockfile, builds, typecheck, lint, unit, integration, browser,
  migrations, backup and restore, performance, bundle size, vulnerability scan, gitleaks,
  SBOM, licences, actionlint, docs and progress-graphic validation. Dependabot. Paid GitHub
  features only with authorisation; free alternatives documented.

## Product (mandatory core)

- **Real products and prices**: Lowe's Developer API (official), Home Depot official programmes
  plus optional SearchAPI connector (third-party observed prices labelled), ENERGY STAR
  datasets, NFRC, Florida Product Approval and Miami-Dade NOA research, every listed supplier
  researched (API, account, costs, alternatives), Jacksonville FL 32246 default market.
- Settings → Integrations → Suppliers with status classes (connected and verified, awaiting
  credentials, import only, awaiting approval, unavailable, planned), test, sync schedules,
  usage, quota, cost; credentials encrypted on the server and never exposed.
- Universal product lookup and import (name, MPN, SKU, UPC/EAN/GTIN, phone barcode scan, URL
  with SSRF protection, PDF, CSV, Excel, quotes, invoices, receipts, manual) with review before
  saving; normalised product with many offers; variants never merged on descriptions.
- Optional AI (OpenAI, Anthropic, Ollama, OpenAI-compatible) with evidence, human review,
  prompt-injection isolation and consent; core works without AI.
- Price intelligence: schedules, history, notifications, frozen versus current estimates,
  overrides, quotes, preferred suppliers, thresholds, purchased tracking; price classes
  (verified quote, API, third-party observed, imported, user, allowance, expired, missing);
  missing never counts as zero.
- Product-to-design workflow for windows, doors, cabinets, countertops, appliances, fixtures,
  lighting, HVAC, electrical and plumbing equipment; validation; approval before substitution;
  never silently change geometry.
- Takeoff (T1 complete, then T2): editable waste, ratios and assemblies, overrides, custom
  reusable assemblies, broad coverage (see the directive list), every calculation documented,
  incremental, never inventing engineering quantities.
- Purchasing conversion and cutting optimisation with diagrams (heuristic vs optimal labelled).
- Procurement workspace, quote and receipt processing, RFQ drafts (never sent automatically).
- Budget and Estimating workspace with scenarios, coverage and variance; incomplete estimates
  never shown as complete.
- Architecture and 3D (corrugation, materials, roofs, ceilings, elevations, sections, layers,
  workspaces), no container limit.
- Florida / Jacksonville / Duval code screening with sources and editions; readiness dashboard
  linked to components.
- Construction scheduling (phases, dependencies, Gantt, critical path, lead times).
- First-run setup wizard (ownership verification kept), administration, tested installer for
  Debian and Ubuntu LTS including unprivileged LXC.
- Performance: regression review, workers, caching, indexes, full-text search, pagination,
  cancellation, lazy loading, synthetic catalogs of 10k / 100k / 1M products.

## Not authorised

Making the repository public, purchases, paid subscriptions, provider charges, external
communications, orders, deleting project data, publishing credentials, destroying history.
