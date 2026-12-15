# Supplier Integrations and Pricing

Status: **Proposed.** The legacy app has no supplier integration. Its prices are
hardcoded and unsourced ([docs/AUDIT-PHASE1.md §4](docs/AUDIT-PHASE1.md)).

## 1. Non-negotiable rules

1. **Never fabricate prices or availability.** If no price observation exists, the UI shows *No price*. It never shows $0, a guess, or an AI-generated number.
2. **Every price is a dated observation** with its source, location (ZIP or store), unit basis, retrieval method and expiry.
3. **Estimates are separate from verified quotes.** Each price observation has exactly one
   **basis** ([ADR 0016](docs/adr/0016-price-bases-and-provenance.md), which supersedes the earlier
   four-status table), shown everywhere it appears (line, subtotal, budget, PDF):

| Basis | Directive category | Required evidence (enforced by `packages/catalog`) |
|---|---|---|
| `live` | Verified live supplier price | authorised adapter, retrieval time, expiry (TTL), ZIP or store |
| `quote` | Dated supplier quote | supplier quote document/reference, quote date, valid-until |
| `catalog` | Imported catalog price | import batch (file name, SHA-256, who, when) |
| `user` | User-entered price | who entered it, when |
| `invoice` | Paid price | invoice or receipt document — evidence of past cost |
| `reference` | (licensed regional cost data) | dataset and period |
| `allowance` | Unverified allowance | labelled "not a price"; totalled separately; never in price totals |

   **Historical** prices are derived: an observation that has expired or been superseded by a
   newer one of the same offer and basis. History drives charts and "price changed" alerts.
   Stored per observation: current price (pack price + breaks), availability (status, quantity,
   lead time), ZIP/location, observed and expiry times, source. Delivery and tax are separate
   dated records (`DeliveryQuote`, `TaxRate`); **no tax rates or delivery fees are built in**.
   Subtotals show the basis mix, for example "62% quoted, 30% catalog, 8% no price".

4. **Only authorised data access.** We use official APIs, partner programs, licensed data, supplier-provided files, or user-entered quotes. We do **not** ship web scrapers for sites whose terms prohibit automated access. Adapters that fetch third-party data are disabled until an administrator configures credentials and accepts the provider's terms.
5. **Secrets stay server-side** (SECURITY.md). The browser never calls supplier APIs directly.

## 1a. Status of implementation (2026-12-13)

Built in `packages/catalog` (domain only, tested, no network code): price observations and
bases, `describePrice`, current/historical state, price history and change, price breaks,
purchase quantities with sourced pack coverage, delivery and tax totals with gaps, offer
comparison gated on requirements, single-supplier versus split baskets on delivered cost, and
CSV price-file import. **No supplier is connected and no real prices are stored.** Adapters
need authorised access; candidate sources to investigate with the owner (none verified yet):
supplier-provided price files and quotes from Northeast Florida suppliers, manufacturer data
sheets and product approval documents (for example the Florida Building Commission's product
approval system for wind-load and impact data), and partner or licensed APIs.

Research update (2026-12-13), with an integration matrix covering prices, specs, images and
availability for each source, Jacksonville suppliers, constraints from supplier terms, and the
fallback CSV, quote and manual workflows: **[docs/design/SUPPLIER-SOURCES.md](docs/design/SUPPLIER-SOURCES.md)**.

### Browser pricing screens (0.7.0-dev, 2026-12-14)

File → "Server, suppliers and catalog…" now covers the manual pricing workflow end to end
(`apps/web/src/ui/Pricing.tsx`):

- **Catalog → product → Suppliers and prices.** Link the product to a supplier (SKU, sell unit,
  product page). For each offer: its full price history (date, price and breaks, basis, source,
  state current / superseded / expired, valid-until), and "Record a quote or price…":
  - a **dated supplier quote** (`quote`) needs its reference and valid-until date;
  - a **user-entered price** (`user`) needs where it was seen;
  - both take optional ZIP, link, availability and lead time, a delivery fee and one quantity
    break. Prices are never edited or deleted; a newer one of the same basis supersedes the older.
- **Suppliers → supplier.** Linked products with their current price or "No price"; **price-file
  import**: choose or paste a CSV, map its columns (common headers such as "Item #" and "Net
  Price" are recognised), **Check file** (a dry run listing every rejected row; nothing saved),
  then **Import**. The import history (append-only) keeps the file's SHA-256, who imported it,
  rows, priced and every rejected row.
- **Catalog → Compare.** Tick 2–4 results: specifications side by side, every supplier's current
  price or "not sold here", and the lowest current price per sell unit. Products sold in
  different units are never ranked against each other. Delivery and tax are not included here
  (the delivered-cost basket comparison is still domain-only: `proc-1`).
- **ZIP rule.** A price recorded for a ZIP code applies only to that ZIP. Without a ZIP, the
  screens show only prices that apply everywhere; with one, those plus that ZIP's prices
  (`GET /api/products/:pid?zip=`, `GET /api/suppliers/:sid/offers?zip=`).
- New read endpoints: `GET /api/suppliers/:sid/offers` and `GET /api/suppliers/:sid/imports`.
- **Price-source priority (2026-12-15).** When an offer has several current prices, the server
  uses the administrator's order from Data sources → Settings (`selectPrice` in
  `packages/catalog/src/price.ts`). Each observation counts as one source: `quote` → quotation;
  `live` → authorised supplier API, or third-party pricing provider when its integration uses a
  `pricing` provider's adapter (SearchAPI); a `live` price older than the stale limit →
  previously verified price; `reference` → pricing provider; `catalog` → imported price list;
  `user` → user-entered. No basis maps to manufacturer pricing yet. Within a source the newest
  wins. Expired, superseded, invoice and allowance observations are never selected whatever
  their rank, so a missing price is still "No price". Every selected price carries `source`,
  `sourceLabel`, `rank`, `stale` and the current prices it beat (`alternatives`); the UI shows
  "used: … (priority n)" and a stale chip. Product pages, supplier lists and comparisons use it;
  estimate lines will use it once takeoff materials are matched to products.

## 2. Research findings (December 2026)

Findings come from web research on 2026-12-12. Items marked *unverified* must be
confirmed with the provider before we build against them.

| Supplier / source | Authorised programmatic access found? | Notes |
|---|---|---|
| **The Home Depot** | **No public pricing API found.** | Search results surfaced only third-party scraping services (SerpApi, Apify actors, Bright Data). We should not depend on them without confirming Home Depot's terms. Possible authorised routes, *unverified*: Pro Xtra or B2B account purchase-history exports and quotes, and the affiliate program. |
| **Lowe's** | *Unverified / conflicting.* | One API aggregator describes a Lowe's developer portal (Azure API Management) with Products, Inventory and Stores APIs, apparently for partners. A scraping vendor claims there is no public API. Requires contacting Lowe's partner/developer team. Pro accounts may provide quote and order exports. |
| **1build** | Yes, commercial (API key). | GraphQL API with county-level material, labour and equipment pricing for the US. Suitable for the `reference` tier. Rate limits and pricing need confirming. |
| **Craftsman (National Construction Estimator data)** | Yes, a licensing API for partners. | ZIP-code geographic modifiers. `reference` tier. |
| **Clear Estimates, PlanHub Cost Catalog** | API offerings advertised. | `reference` tier; evaluate coverage and licence terms. |
| **RSMeans (Gordian)** | Licensed data products. | `reference` tier; licence cost and redistribution terms apply. |
| **Electrical / plumbing / HVAC distributors** (e.g. Graybar, CED, Ferguson, Johnstone; local) | Typically account-based: customer pricing through B2B portals, EDI or cXML punchout, or price files. | Needs a trade account. Integrate through a price-file import first, then punchout or EDI per distributor. |
| **Local lumber, steel and roofing suppliers** | Rarely have APIs. | CSV/XLSX price sheets, emailed quotes, or manual entry. These are first-class workflows, not afterthoughts. |
| **Shipping container vendors** | No standard API found. | Quotes depend on location and grade (new, one-trip, cargo-worthy, WWT) and include delivery. Use structured quote entry; a vendor-specific adapter is possible if one publishes a feed. |

Sources for this research are listed at the end of this document.

## 3. Adapter framework

```python
class SupplierAdapter(Protocol):
    key: str                      # "csv-import", "1build", "lowes-partner", …
    capabilities: set[Capability] # SEARCH, PRICE, INVENTORY, DELIVERY, TAX, BULK, ORDER
    verification_status: Literal["reference","listed","quoted","invoiced"]

    async def search(self, query: ProductQuery, loc: Location) -> list[ProductCandidate]: ...
    async def price(self, skus: list[SupplierSku], loc: Location) -> list[PriceObservation]: ...
    async def availability(self, skus, loc) -> list[AvailabilityObservation]: ...
```

- Adapters run only in the **worker** (Procrastinate jobs), with per-adapter rate limits, retries with backoff, timeouts and circuit breakers.
- Adapters must not fetch arbitrary user-supplied URLs (SSRF; see SECURITY.md). Hostnames are allow-listed per adapter.
- Every response is stored raw (truncated and redacted) with a hash, for auditability.
- **Contract tests** use recorded fixtures. CI never calls live supplier APIs.

Built-in adapters, in delivery order:

1. `manual-quote`: structured entry plus PDF attachment (status `quoted`).
2. `price-file`: CSV/XLSX import with a column-mapping wizard and saved mappings per supplier (status `listed` or `quoted`).
3. `invoice`: receipt or invoice line capture, manual or OCR-assisted with user confirmation (status `invoiced`).
4. `1build` (or another licensed reference source chosen by the owner) (status `reference`).
5. Retail partner adapters (Lowe's / Home Depot), **only if authorised access is obtained**.
6. Distributor punchout (cXML) or EDI, per account.

## 4. Data model (PostgreSQL)

```
supplier(id, name, type[retail|distributor|lumber|steel|roofing|container|other],
         contact, account_no, adapter_key, terms_accepted_at, notes)
supplier_location(id, supplier_id, name, address, geom POINT, zip, delivery_radius_mi)
product(id, canonical_key, description, unit, csi_division, specs jsonb)
supplier_sku(id, supplier_id, product_id, sku, upc, mfr_part, url, pack_qty, unit, active)
price_observation(id, supplier_sku_id, location_id NULL, zip, price_cents, currency,
         unit, min_qty, bulk_breaks jsonb, observed_at, expires_at,
         status[reference|listed|quoted|invoiced], source_adapter, source_ref,
         raw_hash, quote_document_id NULL, entered_by)
availability_observation(id, supplier_sku_id, location_id, qty_on_hand NULL,
         status[in_stock|limited|out|special_order|unknown], lead_time_days, observed_at)
delivery_option(id, supplier_id, zip_from, zip_to, method, fee_cents, min_order_cents,
         lead_time_days, observed_at, status)
tax_rate(id, jurisdiction, zip, rate_bp, effective_from, source_ref)
line_price_selection(estimate_line_id, price_observation_id, selected_by, reason)
```

- **Price history** is the append-only `price_observation` table, giving charts per product and location over time.
- **Product identification:** quantity lines carry `itemKey`. Matching proposes candidate SKUs by attributes (e.g. `gypsum.1/2.4x8` → ½" 4×8 gypsum board), with UPC or manufacturer part number where available. The user confirms matches, and confirmed matches are remembered. AI can suggest matches but cannot confirm them.
- **Taxes:** rates come from a cited source per jurisdiction (Florida state sales tax plus county discretionary surtax) and are stored with an effective date. They are never hardcoded.
- **Bulk pricing:** `bulk_breaks` applies to the line quantity.
- **Freshness:** observations past `expires_at` are greyed out and excluded from "current" totals unless the user pins them.

## 5. Local supplier comparison

For a project location (ZIP or geocoded site):

1. Find suppliers whose locations are within a radius, or whose delivery covers the ZIP.
2. For each quantity line, take the latest non-expired observation per supplier.
3. Compare landed cost per line and per basket: `unit price × qty` + bulk adjustments + delivery + tax.
4. Show coverage (how many lines each supplier can fill), lead time, and verification status.
5. Optimise the purchase split: minimise landed cost subject to max suppliers, delivery dates, and the status floor (e.g. "only quoted or better"). This is deterministic, not AI.

## 6. UI rules

- A price badge always shows the status icon, the date, and the source on hover.
- A "refresh prices" job shows progress over SSE and records what changed.
- Exports (PDF, CSV) include the status column and observation dates, and carry the footer: *"Reference and listed prices are not quotes. Verify with suppliers before purchasing."*

## Sources (research 2026-12-12)

- [SerpApi — Home Depot Product API](https://serpapi.com/home-depot-product) (third-party; shows that no first-party API surfaced)
- [Apify — Home Depot API listing](https://apify.com/api/home-depot-api) (third-party)
- [apis.io — Lowe's provider profile](https://apis.io/providers/lowes/) (third-party description of a Lowe's developer portal; unverified)
- [Bright Data — Lowe's Price Scraper](https://brightdata.com/products/web-scraper/lowes/price) (third-party scraper; not an authorised source)
- [1build — YC launch: "Plaid for construction cost data"](https://www.ycombinator.com/launches/IQo-1build-plaid-for-construction-cost-data)
- [CostCertified uses 1build's live construction data API](https://prnewswire.com/news-releases/costcertified-taps-1builds-live-construction-data-api-to-power-autocost-301892139.html)
- [Craftsman — how cost data is developed](https://intercom.help/craftsman/en/articles/15382457-how-craftsman-cost-data-is-developed)
- [Clear Estimates vendor profile](https://cherre.com/vendors/clear-estimates/)
- [PlanHub Cost Catalog](https://knowledgebase.planhub.com/knowledge/creating-estimates-with-the-cost-catalog)
