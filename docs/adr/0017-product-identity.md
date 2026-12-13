# ADR 0017 — Product identity: GTIN or manufacturer + model, never names

- Status: Accepted for implementation in F1 (2026-12-13).
- Context: The same product is sold by several suppliers under different SKUs and names. The
  directive forbids merging products because their names look similar.
- Decision:
  - Two records are the same product only if they share a valid GTIN (check digit verified), or
    their normalised manufacturer and normalised model are equal. Normalisation is case-folding
    and whitespace collapsing only.
  - Punctuation-only differences (`ABC-123` vs `ABC123`) and similar names are reported as
    *possible matches* for a person to confirm. Supplier SKUs never establish identity.
  - A shared GTIN with different manufacturers is a *conflict* and blocks a merge.
- Consequences: some duplicates stay separate until a person confirms them; no silent merges.

## Amendment (2026-12-13, from real ENERGY STAR data)

- **Systems** certified as combinations (e.g. a mini-split outdoor unit with a specific indoor
  unit) are identified by the full combination: the model is `outdoor + indoor`. Two systems
  that share an outdoor unit are different products.
- **Model families** (listings with `*` wildcards, e.g. `RE2H50S*-*****`) never prove identity.
  A specific model inside the family is a *possible* match for review; two different families are
  different. A UPC published on a family listing is kept as a claim, not used as a GTIN.
