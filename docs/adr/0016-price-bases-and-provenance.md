# ADR 0016 — Seven price bases, historical as a derived state

- Status: Accepted for implementation in F1 (2026-12-13). Supersedes the four-status table in
  SUPPLIER-INTEGRATIONS.md §1 (reference / listed / quoted / invoiced).
- Context: The master directive requires every price to be one of: verified live supplier price,
  dated supplier quote, imported catalog price, user-entered price, historical price, unverified
  allowance, and to show its source and verification date. The earlier design also had licensed
  reference costs and invoiced (paid) prices, which are still needed.
- Decision:
  - `PriceObservation.basis` is one of `live`, `quote`, `catalog`, `user`, `invoice`,
    `reference`, `allowance`. Each basis has required evidence, enforced by the schema
    (DATA-MODELS §3.3). `live` requires an authorised adapter, retrieval time and expiry;
    `quote` requires supplier, reference/document, quote date and validity.
  - **Historical** is derived, not stored: expired, or superseded by a newer observation of the
    same offer and basis. Historical prices drive history and alerts, never current totals.
  - **Allowances are never prices.** They are totalled separately and labelled "unverified
    allowance — not a price". The legacy placeholder allowances (ADR 0002) are `allowance`.
  - Paid invoice prices are evidence of past cost, shown as historical for new purchases.
  - Every price shown carries `describePrice(obs, now)`: label, date, source, state.
  - Money is integer cents per sell unit (pack). Totals are computed from packs × pack price.
- Consequences: no fractional-cent arithmetic; an estimate always reports its basis mix; the UI
  cannot render a price without its description (enforced by a single price component and a
  crawl test in P1).
