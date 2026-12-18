-- AI assistance (HANDOFF 0b, ADR 0024): AI provider requests are metered like any other provider
-- request (limits, budgets, free-data-only mode) under their own purpose.
ALTER TABLE provider_request DROP CONSTRAINT provider_request_purpose_check;
ALTER TABLE provider_request ADD CONSTRAINT provider_request_purpose_check
  CHECK (purpose IN ('test','search','sync','lookup','import-url','ai'));
