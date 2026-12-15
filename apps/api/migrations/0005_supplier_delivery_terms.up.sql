-- Supplier delivery terms (directive §10) used for the delivered cost of approved products.
-- Validated by the API: fee, free-over threshold, minimum order, lead time, whether delivery is
-- taxed, where the terms came from (quote or user), when they were noted and until when valid.
ALTER TABLE supplier ADD COLUMN delivery_terms jsonb;
