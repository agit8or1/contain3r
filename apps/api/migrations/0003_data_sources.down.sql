DROP TABLE provider_cache;
DROP TABLE provider_request;
DROP TABLE integration_grant;
ALTER TABLE integration
  DROP COLUMN provider, DROP COLUMN paid, DROP COLUMN daily_request_limit, DROP COLUMN monthly_request_limit,
  DROP COLUMN monthly_budget_cents, DROP COLUMN cost_per_request_micro, DROP COLUMN last_test_at,
  DROP COLUMN last_test_ok, DROP COLUMN last_test_message, DROP COLUMN categories,
  DROP CONSTRAINT integration_personal_owner, DROP COLUMN access_class, DROP COLUMN owner_user_id;
DROP TABLE datasource_settings;
