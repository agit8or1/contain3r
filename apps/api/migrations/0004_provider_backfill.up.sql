-- Integrations created before migration 0003 (the ENERGY STAR preset) have no provider key, so
-- universal search and the provider screens would not find them. ENERGY STAR is public US EPA
-- data: public-free. Anything else created earlier stays private to administrators.
UPDATE integration SET provider = 'energystar', access_class = 'public-free', paid = false
 WHERE adapter = 'energystar' AND provider IS NULL;
