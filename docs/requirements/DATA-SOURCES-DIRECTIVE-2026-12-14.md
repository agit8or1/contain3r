# Data sources, product discovery and pricing directive, 2026-12-14

The owner's high-priority directive on real product information and prices. It adds to the
[master directive](MASTER-DIRECTIVE-2026-12-14.md). Every point is tracked as an acceptance
criterion in [docs/status/acceptance.json](../status/acceptance.json) (area `datasources`,
source "Data sources directive §n"). Placeholder connectors never count as complete.

1. **Settings → Data Sources & Integrations** (administrators). Tabs: Overview, Product
   databases, Retail suppliers, Manufacturers, Local suppliers, Pricing providers, AI providers,
   Import center, Synchronization history, API usage and expenses. The Overview dashboard shows:
   total products, products with verified specifications, with current prices, missing prices,
   connected and disconnected suppliers, stale pricing, failed synchronisations, last successful
   update, scheduled updates, API usage and estimated API expenses.
2. **First-run wizard**: country, ZIP, purchasing radius, preferred stores, units, currency, tax,
   preferred suppliers, automatic updates, free sources, optional paid providers, optional AI.
   Development default Jacksonville, FL 32246. Configure now / later, test connection, enable
   available free sources. Paid integrations are never required.
3. **One screen per provider**: description, products supported, data, price availability,
   account requirements, free/paid, official registration and API documentation links,
   step-by-step instructions saying exactly where credentials come from, only that provider's
   credential fields, test connection, enable/disable, sync now, refresh interval, categories,
   geographic restrictions, last connection, last results, errors, troubleshooting.
4. **Free sources first**: ENERGY STAR, authorised manufacturer catalogs, public specification
   datasets, government certification databases, NFRC (authorised), Florida product approval,
   Miami-Dade NOA, manufacturer documents, downloadable catalogs. Identify more legally usable
   free sources. Document redistribution, storage and attribution limits. Enable individually or
   from the wizard; terms acceptance required.
5. **Retail connectors** that actually work where authorised: Lowe's, Home Depot (authorised),
   SearchAPI Home Depot, Ferguson, HD Supply, Grainger, Fastenal, Builders FirstSource, Alibaba,
   Amazon Business; investigate other pricing APIs (price, free tier, coverage, inventory, limits,
   storage rights, commercial use, complexity), with findings shown in the admin UI. A credential
   field is not an integration; unimplemented connectors are never shown as working.
6. **Universal product search** across all enabled providers and the local cache, with photo
   (where authorised), manufacturer, model, MPN, SKU, GTIN, dimensions, specifications, supplier,
   price, availability, distance, delivery, URL and last-verified date; filter, sort, compare.
7. **Automatic material matching** from takeoff quantities (e.g. 1,500 sf drywall): suitable
   products, specification checks, coverage, waste, purchase quantities, sheet sizes, supplier
   and delivered cost comparison, recommendations; substitutions only with approval; preferred
   products and suppliers; design and certification constraints kept.
8. **Pricing fallbacks** in an administrator-defined order: approved quotes, supplier API,
   third-party pricing provider, imported price lists, manufacturer pricing, verified cached
   prices, user prices, labelled preliminary allowances, missing. No silent substitution of
   older, lower-quality or incompatible prices; every price shows origin, confidence, location,
   currency, purchase unit and verification date.
9. **Product URL import**: extract (where authorised) name, manufacturer, part number, SKU,
   specifications, dimensions, price, images, installation and warranty documents; review before
   saving; authorised refresh later; assisted manual entry when extraction is not possible;
   URL and document security.
10. **Local suppliers**: company, contacts, address, service area, website, categories,
    delivery charges, minimum orders, contractor discounts, tax, lead times, notes, account
    numbers, quote uploads, price lists; reusable import mappings; authorised scheduled feeds.
11. **AI assistance** (optional OpenAI, Anthropic, Ollama, local OpenAI-compatible), configured in
    the web UI, for matching, quote/receipt/specification extraction, catalog normalisation,
    equivalents and missing materials. AI never invents prices or specifications; evidence kept.
12. **Pricing update controls**: update all / selected, find missing prices, alternative
    suppliers, lower prices, delivered cost comparison, availability refresh, freeze estimate,
    compare with previous; progress, cancel, and a summary (searched, matched, updated, up,
    down, missing, failed, total budget change).
13. **Expense protection**: free-data-only mode; paid integrations disabled by default; daily
    and monthly request limits, spending limits, per-provider budgets, caching, duplicate lookup
    prevention, usage notifications, automatic cutoff. No charges without authorisation.
14. **Security and privacy**: encrypted credentials never in responses, logs, GitHub or exports;
    administrators only; HTTPS; integration audit log; only product identifiers (never whole
    designs) sent to external providers.
15. **Acceptance**: real product retrieval from at least one authorised external source; real
    prices wherever credentials or public access permit; CSV price imports and manual quotes;
    matching against design quantities; price changes update estimates; missing prices stay
    visible; settings survive application and server restarts; a per-supplier report
    (implementation, live test, credentials, registration URL, expected cost, products and
    prices retrieved, blockers).
16. **Continuous development**: on the roadmap permanently; version, build, README, changelog,
    docs and graphics updated; repository stays private; verified changes deployed.
