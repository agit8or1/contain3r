# ADR 0023 — Allowances become cited published averages

- Status: Accepted (owner, 2026-12-18: "search online and update pricing for containers, etc.
  average pricing, not low, not high"). Supersedes the rates (not the labelling rules) of
  [ADR 0002](0002-legacy-price-placeholders.md).
- Context: The 18 allowance rates (containers, doors and windows, walls, decks, patios, stairs,
  roofs, interior finish) were the original tool's unsourced figures. The owner asked for typical
  market prices instead. Project rules: never invent prices, tell estimates from quotes.
- Decision:
  1. Each rate is the **middle of the typical United States price** in published cost guides and
     dealer price lists read on 2026-12-18. Two research passes read the pages (sites that
     refused automated reading were not used, even where search snippets showed numbers).
     `MARKET_AVERAGES` in `packages/model/src/legacy/allowances.ts` keeps, per line: low, high,
     the rate, what it includes, how the middle was set, and every source with its stated date.
     Lines with one source or an interpolated size are marked `weak`.
  2. New source kind `market-average`. The UI, the PDF and the classic studio say *published
     average (date)*, show the range and sources, and keep "NOT a quote or a supplier price".
  3. Files from earlier versions: rates still marked `legacy-placeholder` are replaced by the
     averages on opening, with one notice; rates the owner edited (`user`) are kept.
  4. Hand-checked calculation tests keep the original rates, passed in explicitly
     (`LEGACY_PLACEHOLDER_DOLLARS`), so the arithmetic checks did not change.
  5. 2026-12-23: the build plans' cost pages add averages for the rest of a build (services, steel openings,
     foundation, delivery, kitchen, fees, connections), by the same method, in
     `packages/reports/src/cost-averages.ts` (the editor's size budget keeps them out of the model). The owner's
     own rates for them are stored in the design's allowances under `plan.*`. Pages were read with a tool that
     extracts figures; eight of the most used pages were read a second time and quoted. Foundation type (when none
     is designed), one crane visit and city water and sewer are assumptions, labelled as such.
- Consequences: Totals change (the classic demo design: $63,840 → $45,593). The averages are
  national and age: re-research them, with new dates and sources, rather than editing figures.
  They remain allowances, never supplier prices, quotes or approved-product prices.
