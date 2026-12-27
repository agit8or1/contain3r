DELETE FROM provider_request WHERE purpose = 'ai';
ALTER TABLE provider_request DROP CONSTRAINT provider_request_purpose_check;
ALTER TABLE provider_request ADD CONSTRAINT provider_request_purpose_check
  CHECK (purpose IN ('test','search','sync','lookup','import-url'));
