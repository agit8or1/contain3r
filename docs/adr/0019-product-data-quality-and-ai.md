# ADR 0019 — Product data quality levels; AI suggestions never become verified silently

- Status: Accepted for implementation in F1 (2026-12-13).
- Context: The supplement requires every product record to say whether it is verified
  manufacturer data, verified supplier data, imported, user-entered, AI-suggested or unverified,
  and forbids AI-generated information from silently becoming verified.
- Decision:
  - Records and individual claims (specs, certifications, sell-unit coverage) carry
    `verification: { level, lastVerifiedAt?, verifiedBy?, source }`.
  - Promotion to `verified-manufacturer` or `verified-supplier` requires a non-AI source
    document or authorised feed and a human (or the authorised feed itself) as `verifiedBy`. The
    schema rejects a verified level whose source kind is `ai`.
  - A record's effective level is the weakest level among the claims a requirement uses.
  - Re-verification periods per level make data *stale*; stale, discontinued and unavailable
    states are shown in search, schedules and estimates.
  - Every change of level is an audit event (who, when, from, to, source).
- Consequences: AI can draft product records and matches, but they stay visibly `ai-suggested`
  until a person checks them against a real source.
