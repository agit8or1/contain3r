# Supplier and product-data sources (research 2026-12-13)

Scope: legitimate sources for prices, product specifications, images and availability, with
Jacksonville and Northeast Florida first. The findings come from public web pages read on
2026-12-13, plus one live test of the ENERGY STAR open-data API. **No supplier account, key or
agreement exists, and no supplier is connected.** Each "access" entry says what has to happen
before an adapter can be built. Rules: SUPPLIER-INTEGRATIONS.md §1 and ADR 0016.

Status values used below:
- **working**: tested from this machine and implemented;
- **documented**: an official API or program exists, but needs an account or agreement;
- **partner-only**: only through approved software partners;
- **none**: no legitimate programmatic route found, so use files or manual quotes.

## 0. Update 2026-12-13: open certification datasets in use

The data.energystar.gov catalog was listed through Socrata's public catalog API. These datasets
are imported, specifications only:

| Dataset | Id | Records (2026-12-13) | Imported scope |
|---|---|---|---|
| Heat pumps | 83eb-xbyy | 292,626 | Single-zone mini-splits, 9,000–24,000 Btu/h |
| Water heaters | pbpq-swnu | 1,379 | all |
| Dehumidifiers | mgiu-hu4z | 598 | all |
| Ventilating fans | 8dv7-nngq | 1,155 | all |
| Ceiling fans | 2te3-nmxp | 1,470 | all |
| Storm windows | qaxz-ikcb | 30 | all |

**Primary windows and doors have no open dataset.** ENERGY STAR publishes certified windows only
through its product finder (NFRC-certified), not as data. The data.energystar.gov catalog has
storm windows but no primary windows, doors or skylights. So the authorised routes for real
window and door records are:
- the manufacturer's data sheet or Florida Product Approval document, entered at user level with
  its source;
- a supplier's price/catalog file;
- a supplier partner API under its terms.

Other relevant datasets were seen but not yet mapped: central air conditioners (tyr2-hhgu),
mini-split air conditioners (qj64-j3bn), heat-pump water heaters (v7jr-74b4), downlights
(ej6d-wb4c) and insulation (kphf-22jd). The insulation dataset has no record ids or model
numbers, so it is not usable as product identity.

## 1. Integration matrix

| Source | Prices | Specs | Images | Availability | Access route | Status | Notes and constraints |
|---|---|---|---|---|---|---|---|
| **ENERGY STAR open data** (US EPA, data.energystar.gov) | — | ✔ (efficiency, capacity, dimensions for some types) | — | — | Public Socrata SODA API; no key needed for low volume, free app token for regular use | **working** (2026-12-13): mapper for heat pumps `83eb-xbyy` and water heaters `pbpq-swnu`; snapshot script | Updated daily per EPA. Certification and specs only. Using the ENERGY STAR mark needs EPA permission (we don't use it). Some water-heater rows publish UPCs, but only on model-family listings |
| **DOE Compliance Certification Database** (regulations.doe.gov) | — | ✔ (federally certified ratings) | — | — | Public lookup with a JSON-style query by model or AHRI number | documented (not tested) | Useful to cross-check HVAC and water-heater ratings |
| **AHRI Directory** | — | ✔ (matched-system ratings) | — | — | Free web lookup; paid Data Subscription with CSV export. AHRI says there is **no API** | none (CSV via paid subscription) | The licence governs reuse; owner decision whether to subscribe |
| **NFRC Certified Products Directory** (windows, doors, skylights) | — | ✔ (U-factor, SHGC, VT) | — | — | Web search; batch export for participants; data copyrighted, Terms of Use apply | none (manual lookup) | Use for spot verification against manufacturer data |
| **Florida Product Approval** (floridabuilding.org, Florida Building Commission) | — | ✔ (approval number, design pressures, impact, installation documents) | — | — | Web search only; no export found | none (manual lookup) | Florida wind-load and impact evidence for openings, roofing and panels. Store the FL number and document as a `fl-product-approval` certification |
| **Miami-Dade Product Control (NOA)** | — | ✔ (NOA documents, design pressures) | — | — | Web search by file number, applicant, category | none (manual lookup) | NOA can support Florida approval in several categories |
| **EPA WaterSense** | — | ✔ (flow, flush volumes) | — | — | Product Search with a downloadable full list | documented (download; not tested) | Daily refresh per EPA; EPA warns some products are wrongly advertised as labelled |
| **GS1 (Verified by GS1)** | — | basic (brand, description, image URL, net content) | ✔ (URL) | — | Free web lookup; API through a GS1 member organisation | documented (membership) | Identity confirmation for GTINs (ADR 0017) |
| **ABC Supply** (roofing, siding, windows; NE FL branches) | ✔ (Pricing API, per account and branch) | ✔ (Product API, ~200k items) | ✔ | ✔ (per branch) | ABC Partner Developer Portal: sandbox auto-provisioned; production on request; **single-customer** (own account) or **aggregator** track | documented | **Aggregator terms forbid using the APIs to build direct price-comparison tools.** Only the single-customer track (the owner's own ABC account, own business) fits. Discontinued items can return a $0 price: the adapter must reject $0 (§3) |
| **Beacon (QXO)** (roofing, siding, waterproofing) | ✔ (Pricing API) | ✔ (Product API) | ? | ✔ (order and delivery tracking) | API Services: contact Beacon; existing integrations need Beacon PRO+ credentials | documented (contact needed) | No public terms found; read them before building |
| **SRS Distribution** (roofing; Home Depot owned) | ✔ (branch pricing via Roof Hub) | ✔ | ? | ✔ (branch inventory) | Through partners (ServiceTitan, Roofr, JobNimbus); no public developer API found | partner-only | Ask SRS whether direct Roof Hub API access is possible for an own-account integration |
| **Ferguson** (plumbing, HVAC, lighting; Jacksonville branches) | ✔ (in PunchOut or system-to-system) | ✔ | ✔ | ✔ | PunchOut (cXML/OCI, free per Ferguson) and system-to-system ordering on request; EDI X12 (850/855/856/810) | documented (account + request) | PunchOut needs a procurement system: Contain3r would act as the buyer system (P2). Contact: Ferguson Technology Solutions |
| **The Home Depot / Home Depot Pro** (Jacksonville stores and Pro Desks) | in partner software only | ✔ | ✔ | ✔ | developer.homedepot.com is listed by third-party directories but not verified; trade pricing appears inside partner software (e.g. Houzz Pro); no self-serve API confirmed | partner-only (unconfirmed) | **Third-party "Home Depot APIs" (Apify, SerpApi, Bright Data and others) are scrapers, not Home Depot programs: excluded** |
| **Lowe's / Lowe's Pro** (Jacksonville 32205, 32256 and more) | partner-only | partner-only | partner-only | partner-only | Lowe's Developer Hub (partner registration); no public pricing API | partner-only | Third-party scrapers excluded, as above |
| **1build** (licensed cost data) | ✔ (county-level material, labour and equipment rates, `reference` basis) | partial | — | — | GraphQL API with key; commercial licence | documented (paid) | Deferred to licensed-data decision (ADR 0001 §4 / roadmap P1). Prices are regional references, never quotes |
| **Local yards and dealers** (Durham Building Materials, Builders FirstSource, 84 Lumber, Carolina Lumber, Hood Distribution and others in Jacksonville; container dealers, ready-mix plants, steel service centres) | ✔ via quote or price file | partial | — | ✔ via quote | Request a written quote or a customer price file (CSV/XLSX) | none (files and quotes) | Directory listings only; nothing verified by contact. Container, steel and concrete pricing in NE Florida is almost always quote-based |

## 2. What this means

- **Specifications** for HVAC and water heaters can come from public certification datasets
  (ENERGY STAR now; DOE and AHRI later). These records are `imported`, and promotion needs the
  manufacturer data sheet.
- **Window, door and roofing wind-load data** comes from Florida Product Approval and Miami-Dade
  NOA documents. These are manual lookups: Contain3r stores the approval number, document and
  extracted values as sourced claims, entered by a person.
- **Prices and availability** come only from:
  1. supplier quotes;
  2. supplier price files (CSV, already built);
  3. own-account supplier APIs (ABC Supply single-customer, Beacon, Ferguson), after the owner
     opens accounts and accepts their terms;
  4. licensed reference data (1build), if purchased.

  **Big-box retail prices have no legitimate self-serve API; we will not scrape them.**
- **Images** come from the manufacturer or supplier with licence terms, or from GS1 image URLs.
  None are stored without licence information (`images[].license`).
- **Tax**: Florida state sales tax is 6%. Duval County's discretionary surtax was reported as
  1.5% by several secondary sources for 2026. The authoritative source is Florida DOR form
  DR-15DSS for the calendar year: an administrator enters the rate from it as a `TaxRate` with
  that source. The per-item surtax limit is not modelled; verify it against DOR guidance before
  relying on surtax totals.

## 3. Adapter requirements (P1)

- One adapter per source, disabled until an administrator configures credentials and records
  acceptance of the provider's terms (who, when, terms version).
- Each response is stored raw (for audit) and mapped to observations. Rejected outright:
  - $0 or missing prices (ABC's discontinued-item behaviour);
  - unknown units;
  - items not linked to a catalog product.
- Respect rate limits; cache within the provider's allowed period; record `expiresAt` from the
  provider's terms or a configured TTL.
- Branch or ZIP is part of every observation (ABC and SRS price per branch).
- Comparison features must respect each provider's terms. ABC's aggregator track forbids price
  comparison, so ABC data enters comparisons only through the owner's single-customer account,
  for their own purchasing.

## 3a. Supplier directory (links only, 2026-12-16)

`packages/catalog/src/directory.ts` lists well-known US suppliers with their website and, where it
was confirmed, the address of their own site search. Quantity lines show "Search at" links that
open the supplier's site in a new tab when the user clicks; administrators can add directory
suppliers to the server (name, kind, website, a note). This is not an integration: nothing is
requested, scraped or stored from those sites, and no product, price or availability comes from
the directory. Prices still come only from quotes, price files, or accounts under the supplier's
terms. Evidence per link: docs/design/research/supplier-directory-2026-12-16.md.

## 4. Fallback workflows (no API)

| Workflow | What the user does | What Contain3r stores | Built? |
|---|---|---|---|
| Supplier price file | Import CSV with column mapping | `catalog` observations per row; file SHA-256; per-row errors | **Domain logic built** (`importPriceFile`); UI in P1 |
| Written quote | Upload PDF or email; enter lines (supplier, SKU or product, packs, price, valid-until) | `quote` observations linked to the document; quote number | Schema built; UI and file storage in F2/P1 |
| Manual price | Enter price with where and when it was seen | `user` observation with `enteredBy` | Schema built; UI in P1 |
| Invoice or receipt | Upload; enter lines | `invoice` observations (history) and ledger entries | Schema built; P2 |
| Certification lookup (FL approval, NOA, NFRC) | Enter the approval number, attach the document, transcribe values | `certification` claims at `user` level until a second person verifies | Schema built; UI in C1 |
| Public dataset import (ENERGY STAR) | Run snapshot script or (later) scheduled job | `imported` products from `certification-directory` | **Mapper and script built**; scheduled import in F2 |

## Sources

- ABC Supply developer guide: [apidocs.abcsupply.com](https://apidocs.abcsupply.com), [Getting started](https://apidocs.abcsupply.com/getting-started/), [Third-party aggregator track](https://apidocs.abcsupply.com/third-party-aggregator-integration-track/), [Product API](https://apidocs.abcsupply.com/get-item/)
- Beacon: [API services](https://becn.com/customapi), [integrations](https://becn.com/integrations)
- SRS: [ServiceTitan SRS integration setup](https://help.servicetitan.com/docs/set-up-your-account-for-the-srs-integration), [Roofr–SRS real-time pricing](https://roofr.com/blog/roofr-and-srs-distribution-partner-to-streamline-material-ordering-with-real-time-pricing-integration)
- Ferguson: [PunchOut](https://www.ferguson.com/punchout), [system-to-system ordering](https://www.ferguson.com/content/pro-services/online-services/eprocurement-services/system-to-system-ordering)
- Home Depot: [Houzz Pro Home Depot catalog integration](https://pro.houzz.com/pro-help/r/home-depot-catalog-integration-in-houzz-pro), [API directory listing (third party)](https://apis.io/providers/home-depot/)
- Lowe's: [API directory listing (third party)](https://apis.io/providers/lowes/)
- 1build: [Cost Data API reference](https://developer.1build.com/1build-api-reference)
- ENERGY STAR: [Water heaters dataset (data.gov)](https://catalog.data.gov/dataset/energy-star-certified-water-heaters), [Heat pumps dataset (data.gov)](https://catalog.data.gov/dataset/energy-star-certified-heat-pumps), [ENERGY STAR API user essentials](https://www.energystar.gov/products/spec/energy_star_api_user_essentials_pd), [Windows, doors and skylights criteria](https://www.energystar.gov/products/res_windows_doors_skylights/key-product-criteria)
- AHRI: [License AHRI Directory data](https://ahrinet.org/certification/license-ahri-directory-data), [Directory](https://ahrinet.org/certification/directory)
- DOE: [product lookup](https://www.regulations.doe.gov/product-lookup/llms.txt)
- NFRC: [Certified Products Directory](https://nfrc.org/certified-product-directory/), [search](https://search.nfrc.org/search/Searchdefault.aspx)
- Florida Building Commission product approval reports: [statistics report (Sept 2026)](https://www.floridabuilding.org/fbc/commission/FBC_1026/Product_Approval/Statistics_Report_2023.pdf)
- Miami-Dade: [Product Approval](https://www.miamidade.gov/building/product-approval.asp), [search](https://www.miamidade.gov/building/pc-search_app.asp?class_id=6)
- WaterSense: [Product Search](https://lookforwatersense.epa.gov/), [data refresh](https://lookforwatersense.epa.gov/WaterSense-Data-Refresh-Information.html)
- GS1: [Verified by GS1](https://gs1.org/verified-by-gs1), [what information is available](https://support.gs1.org/support/solutions/articles/43000734119-what-information-is-available-in-verified-by-gs1-)
- Florida tax: [DOR local option surtax](https://floridarevenue.com/taxes/taxesfees/Pages/local_option.aspx), [DR-15DSS (2026)](https://floridarevenue.com/Forms_library/current/dr15dss_26.pdf), [Avalara Duval County (secondary)](https://www.avalara.com/us/en/taxrates/state-rates/florida/counties/duval-county.html)
- Jacksonville suppliers (directory listings, unverified): [BBB building materials, Jacksonville](https://bbb.org/us/fl/jacksonville/category/building-materials), [Lowe's 32205 lumberyard](https://www.lowes.com/store/1691-jacksonville-fl/lumberyard), [Home Depot Lane Ave Pro Desk](https://homedepot.com/l/Jacksonville-Lane-Ave/FL/Jacksonville/32205/6346/pro-desk)
