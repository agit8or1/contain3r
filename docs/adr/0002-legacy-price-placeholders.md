# ADR 0002 — Legacy prices become "unsourced placeholder allowances"

- Status: Accepted (owner, 2026-12-12). Rates superseded by [ADR 0023](0023-allowances-published-averages.md) (2026-12-18): published averages; the labelling rules stand.
- Context: The original tool hardcoded dollar rates (for example $6,500 per 40′ high cube and
  $80/sq ft interior finish) with no source, date or location. Project rules say never to invent
  prices and to tell estimates apart from quotes. Removing the figures would take away a feature people use.
- Decision: Keep the original rates verbatim as **allowances**:
  - Every allowance carries `source: 'legacy-placeholder'` and can be edited. An edited one
    becomes `source: 'user'` with `updatedAt`, and a reset button restores the placeholders.
  - The UI, PDF and saved files label them "Unsourced placeholder allowances — not an estimate
    or a quote".
  - Allowances are never shown as prices, and never as estimate- or quote-tier values.
  - Money is stored as integer cents. Each line is rounded on its own, so the lines add up to the total.
- Consequences: Phase 6 replaces allowances with price observation records
  (SUPPLIER-INTEGRATIONS.md). Until then no supplier price exists anywhere in the app.
