# Calculation and data verification requirements

Applies to every quantity, price, product claim and cost Contain3r produces. Complements
TESTING.md (how tests run) and ADRs 0016, 0017 and 0019 (rules for prices, identity and data
quality).

## 1. Calculations

| # | Requirement | How it is checked |
|---|---|---|
| C1 | Every formula has at least one **hand-worked example** in its tests, written as the arithmetic a person would do | Unit test with the worked numbers in comments (e.g. 300 sf × 1.10 = 330 sf ÷ 32 sf/sheet = 10.3125 → 11 sheets) |
| C2 | Invariants hold for all inputs, not just examples | fast-check property tests (unit round-trips; purchased ≥ required, overage < one pack; totals = Σ lines) |
| C3 | **Money is integer cents**; quantities keep full precision until the pack-rounding step; float residue is cleaned only at defined points (`clean`) | Schema rejects fractional cents; property tests |
| C4 | Unit conversions use **definitional factors only**; anything product-specific needs a sourced coverage | Code review rule; `convert` returns null across dimensions |
| C5 | **Missing input → gap, never zero.** A total with any gap is `null` and lists the gaps | Tests for every gap kind |
| C6 | Each result carries its **steps** (formula text with values) for audit and display | `Purchase.steps`; `QuantityRecord.formula` and `inputs` (T1) |
| C7 | Engineering-dependent results are classed `preliminary-engineering` until an engineer supplies values; they are never labelled verified or safe | Schema enum; UI badge; checklist item |
| C8 | Browser and server compute with the **same implementation** (ADR 0018 proposed), or, if the backend differs, against shared golden fixtures run in CI on both | Golden fixture suite (T1) |
| C9 | Recalculation after any design change matches a full recompute from scratch | Incremental-vs-full equivalence test (exists for takeoff v1; extend in T1) |
| C10 | Tax and delivery use only recorded, dated rates and quotes; anything not modelled (e.g. per-item surtax limits) is stated in the result notes | `orderTotal` notes; tests |

## 2. Data

| # | Requirement | How it is enforced |
|---|---|---|
| D1 | Every product claim, certification, coverage value, price, tax rate and delivery fee has a **source** (kind, reference, date, URL or document) | Zod schemas; no source = rejected |
| D2 | Every product record and claim has a **verification level**. A requirement uses the weakest level among the claims it reads | `verificationSchema`, `checkRequirement` `minLevel` |
| D3 | Promotion to `verified-manufacturer` or `verified-supplier` needs a matching source document, a named verifier and a date. AI-sourced data can only be `ai-suggested` | Schema refinements (ADR 0019); `verification_event` audit (F2) |
| D4 | Data from public certification directories enters as `imported`. Values are copied verbatim; non-numeric values under numeric keys are kept as text, never coerced; missing fields are skipped | `fromEnergyStar*` mapper and tests |
| D5 | **Identity** only on valid GTIN or manufacturer + exact model. Systems are identified by their full combination; model families never prove identity; similar names go to review | `compareIdentity`, `groupIdentities` (ADR 0017) |
| D6 | Conflicting sources are kept side by side and make dependent checks *unknown* until a person resolves them | `numericSpec` conflict result |
| D7 | **Staleness**: re-verification periods per level (editable policy). Stale data is flagged in search, schedules and estimates | `isStale`; UI in C1/P1 |
| D8 | **Prices**: one basis per observation with required evidence; historical is derived; allowances never enter price totals; $0 or missing supplier prices are rejected at import | ADR 0016; schemas; adapter rule (SUPPLIER-SOURCES §3) |
| D9 | **Imports** are batches with a file hash, who and when, per-row errors, and no partial rows. Price files never create products | `importPriceFile` |
| D10 | **Synthetic data** is flagged `synthetic: true`, excluded from search and comparison with real data, and labelled if ever displayed | Search and comparison filters; tests |
| D11 | **Second-person verification** for transcribed regulatory values (FL approval, NOA, code rules): stays `user` level or draft until a second person checks the document | C1 workflow; BUILDING-CODES §1 |
| D12 | **Supplier terms**: data from an adapter is used only as that provider's terms allow (e.g. no price comparison from ABC's aggregator track) | Adapter registry records accepted terms (P1) |

## 3. Acceptance evidence per phase

Each phase report lists:
- the hand-worked examples and property tests added;
- coverage of the domain package (≥ 95% lines);
- which S9 checks moved;
- any data imported, with its source and batch id.
