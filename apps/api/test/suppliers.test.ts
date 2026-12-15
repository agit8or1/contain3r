/**
 * Supplier integration framework and catalog: encrypted credentials (never returned), terms
 * before enabling, honest "skipped" syncs, the public ENERGY STAR import on recorded real
 * records, identity merging, lookup by GTIN/model/SKU, quotes with required evidence, price
 * files, history, pricing coverage and "No price". Suppliers, offers and prices here are
 * SYNTHETIC test input; product records come from the real recorded ENERGY STAR snapshot.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CredentialVault } from '../src/secrets.js';
import { runSync } from '../src/suppliers/sync.js';
import { scheduleDue } from '../src/scheduler.js';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);
const SNAP = JSON.parse(readFileSync(join(__dirname, '../../../packages/catalog/test/sourced/energystar-heat-pumps-2026-12-13.json'), 'utf8'));

/** Replays the recorded dataset response instead of calling data.energystar.gov. */
const recordedFetch = (async (url: string) => {
  if (!String(url).startsWith('https://data.energystar.gov/resource/83eb-xbyy.json')) return new Response('[]', { status: 200 });
  return new Response(JSON.stringify(SNAP.rows), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

d('supplier integrations and catalog', () => {
  let env: Env;
  let a: Client;
  let m: Client;
  let supplierId: string;
  beforeAll(async () => {
    env = await createEnv();
    resetLoginLimiter();
    const admin = await addUser(env.db, 'admin', 'sup-admin@example.test');
    const member = await addUser(env.db, 'member', 'sup-member@example.test');
    a = await new Client(env.app).login(admin.email, admin.password);
    m = await new Client(env.app).login(member.email, member.password);
    supplierId = (await a.req('POST', '/api/suppliers', { name: 'Synthetic Supply Co (test)', kind: 'distributor' })).json().id;
  });
  afterAll(() => env?.close());

  it('credentials are stored encrypted, bound to their row, and never returned', async () => {
    const i = (await a.req('POST', `/api/suppliers/${supplierId}/integrations`, { adapter: 'partner-api', settings: { accountNumber: 'A-1' } })).json();
    expect((await a.req('PUT', `/api/integrations/${i.id}/credentials`, { values: { apiKey: 'sk-test-SECRET-123' } })).statusCode).toBe(204); // gitleaks:allow synthetic test value, checks it is never stored in plain text
    expect((await a.req('PUT', `/api/integrations/${i.id}/credentials`, { values: { notAField: 'x' } })).statusCode).toBe(400);
    expect((await m.req('PUT', `/api/integrations/${i.id}/credentials`, { values: { apiKey: 'x' } })).statusCode).toBe(403);
    const row = (await env.db.query('SELECT * FROM integration_credential WHERE integration_id = $1', [i.id])).rows[0];
    expect(row.ciphertext.toString('utf8')).not.toContain('SECRET');
    expect(env.vault.open({ ciphertext: row.ciphertext, iv: row.iv, tag: row.tag, keyId: row.key_id }, `${i.id}:apiKey`)).toBe('sk-test-SECRET-123');
    // copied to another row (different associated data) it does not decrypt
    expect(() => env.vault.open({ ciphertext: row.ciphertext, iv: row.iv, tag: row.tag, keyId: row.key_id }, `other:apiKey`)).toThrow();
    // a different key file cannot open it
    const { mkdtempSync } = await import('node:fs');
    const other = new CredentialVault(mkdtempSync('/tmp/c3vault-'));
    expect(() => other.open({ ciphertext: row.ciphertext, iv: row.iv, tag: row.tag, keyId: row.key_id }, `${i.id}:apiKey`)).toThrow(/different key/);
    const list = await m.req('GET', `/api/suppliers/${supplierId}/integrations`);
    expect(list.body).not.toContain('SECRET');
    expect(list.json()[0].credentials.map((c: { name: string }) => c.name)).toEqual(['apiKey']);
    const audit = (await env.db.query("SELECT detail FROM audit_log WHERE action = 'integration.credentials-set'")).rows;
    expect(JSON.stringify(audit)).not.toContain('SECRET');
  });

  it('an integration is enabled only after its terms are accepted; a partner API without an adapter reports "skipped"', async () => {
    const [i] = (await a.req('GET', `/api/suppliers/${supplierId}/integrations`)).json();
    expect((await a.req('PATCH', `/api/integrations/${i.id}`, { enabled: true })).statusCode).toBe(409);
    expect((await a.req('PATCH', `/api/integrations/${i.id}`, { enabled: true, acceptTerms: { version: 'Supplier API terms 2026-01', permittedUses: ['own-purchasing'] } })).statusCode).toBe(204);
    const r = await runSync(env.db, env.vault, i.id);
    expect(r.status).toBe('skipped');
    expect(r.message).toMatch(/No adapter implementation/);
    const sup = (await m.req('GET', '/api/suppliers')).json().find((s: { id: string }) => s.id === supplierId);
    expect(sup).toMatchObject({ integrations_enabled: 1, last_successful_sync: null, product_count: 0, pricing_coverage: null });
    expect(sup.last_sync.status).toBe('skipped');
  });

  it('ENERGY STAR import maps the recorded real records verbatim, merges on identity, and re-syncs without duplicates', async () => {
    const es = (await a.req('POST', '/api/suppliers', { name: 'US EPA ENERGY STAR', kind: 'data-source', website: 'https://www.energystar.gov' })).json().id;
    const i = (await a.req('POST', `/api/suppliers/${es}/integrations`, { adapter: 'energystar', settings: { datasets: ['heatPumps'], limit: 10 } })).json();
    await a.req('PATCH', `/api/integrations/${i.id}`, { enabled: true, acceptTerms: { version: 'data.energystar.gov open data', permittedUses: ['catalog'] }, refreshIntervalHours: 168 });
    const r1 = await runSync(env.db, env.vault, i.id, { fetch: recordedFetch });
    expect(r1).toMatchObject({ status: 'ok', productsSeen: SNAP.rows.length, pricesRecorded: 0 });
    const n1 = (await env.db.query('SELECT count(*)::int AS n FROM product')).rows[0].n;
    expect(n1).toBe(SNAP.rows.length);
    const r2 = await runSync(env.db, env.vault, i.id, { fetch: recordedFetch });
    expect(r2.status).toBe('ok');
    expect((await env.db.query('SELECT count(*)::int AS n FROM product')).rows[0].n).toBe(n1);
    // values are copied as published, at the "imported" level, from the certification directory
    const row = SNAP.rows[0];
    const found = (await m.req('GET', `/api/products?q=${encodeURIComponent(row.brand_name ?? '')}`)).json();
    expect(found.length).toBeGreaterThan(0);
    const p = (await m.req('GET', `/api/products/${found[0].id}`)).json();
    expect(p.level).toBe('imported');
    expect(p.record.verification.source.kind).toBe('certification-directory');
    expect(p.record.verification.source.retrievedAt).toBeDefined();
    expect(p.offers).toEqual([]); // no prices from a certification directory
    const sup = (await m.req('GET', '/api/suppliers')).json().find((s: { id: string }) => s.id === es);
    expect(sup.product_count).toBe(n1);
    expect(sup.last_successful_sync).not.toBeNull();
    // the provenance batch is append-only
    await expect(env.db.query("UPDATE import_batch SET rows = 0")).rejects.toThrow(/append-only/);
  });

  it('manual product entry validates claims, looks up by GTIN, model and SKU, and never merges on name alone', async () => {
    const product = {
      category: 'doors/exterior-entry',
      manufacturer: 'Synthetic Doors Co',
      name: 'Test entry door',
      model: 'SD-3068',
      gtins: ['036000291452'],
      verification: { level: 'user', source: { kind: 'user', ref: 'typed from a synthetic data sheet' } },
      synthetic: true,
    };
    const bad = await m.req('POST', '/api/products', { product: { ...product, gtins: ['036000291453'] } });
    expect(bad.statusCode).toBe(400); // check digit
    const ok = (await m.req('POST', '/api/products', { product })).json();
    expect(ok.action).toBe('inserted');
    // same manufacturer + model = same product
    expect((await m.req('POST', '/api/products', { product: { ...product, gtins: [], name: 'Renamed' } })).json()).toMatchObject({ action: 'updated', id: ok.id });
    // same name, different model = different product
    expect((await m.req('POST', '/api/products', { product: { ...product, gtins: [], model: 'SD-3080' } })).json().action).toBe('inserted');
    // members cannot record verified levels
    const v = await m.req('POST', '/api/products', { product: { ...product, model: 'SD-9', gtins: [], verification: { level: 'verified-manufacturer', source: { kind: 'manufacturer-document', ref: 'x' }, verifiedBy: 'me', lastVerifiedAt: '2026-12-13T00:00:00Z' } } });
    expect(v.statusCode).toBe(403);
    expect((await m.req('GET', '/api/products?gtin=036000291452')).json().map((x: { id: string }) => x.id)).toEqual([ok.id]);
    expect((await m.req('GET', '/api/products?gtin=036000291453')).statusCode).toBe(400);
    expect((await m.req('GET', '/api/products?model=sd-3068&manufacturer=synthetic%20doors%20co')).json()).toHaveLength(1);
    const offer = (await m.req('POST', `/api/products/${ok.id}/offers`, { supplierId, supplierSku: 'SYN-100', sellUnit: { unit: 'ea' } })).json();
    expect((await m.req('GET', '/api/products?sku=syn-100')).json()[0]).toMatchObject({ id: ok.id, supplier_sku: 'SYN-100' });
    // without a price observation the offer says "No price"
    const p = (await m.req('GET', `/api/products/${ok.id}`)).json();
    expect(p.offers[0]).toMatchObject({ noPrice: true, price: null });
    // a quote needs its reference and valid-until date
    const q0 = await m.req('POST', `/api/offers/${offer.id}/prices`, { basis: 'quote', packPriceCents: 45000, observedAt: '2026-12-10T10:00:00Z', reference: 'Q-1' });
    expect(q0.statusCode).toBe(400);
    const q1 = (await m.req('POST', `/api/offers/${offer.id}/prices`, { basis: 'quote', packPriceCents: 45000, observedAt: '2026-12-10T10:00:00Z', expiresAt: '2099-01-10T10:00:00Z', reference: 'Quote Q-1 (synthetic)', zip: '32202', availability: { status: 'special-order', leadTimeDays: 21 } })).json();
    expect(q1.description).toMatchObject({ state: 'current' });
    expect((await m.req('POST', `/api/offers/${offer.id}/prices`, { basis: 'user', packPriceCents: 0, observedAt: '2026-12-10T10:00:00Z', reference: 'x' })).statusCode).toBe(400);
    // observations are append-only
    await expect(env.db.query('UPDATE price_observation SET pack_price_cents = 1')).rejects.toThrow(/append-only/);
    const p2 = (await m.req('GET', `/api/products/${ok.id}?zip=32202`)).json();
    expect(p2.offers[0].noPrice).toBe(false);
    expect(p2.offers[0].price.observation).toMatchObject({ basis: 'quote', packPriceCents: 45000, zip: '32202' });
    expect(p2.offers[0].price.description.label).toBeDefined();
    // a ZIP-specific price is not offered as the price for anywhere else, or for no ZIP at all
    for (const q of ['', '?zip=99501']) {
      const other = (await m.req('GET', `/api/products/${ok.id}${q}`)).json();
      expect(other.offers[0]).toMatchObject({ noPrice: true, price: null });
    }
  });

  it('price files price linked SKUs only, report every rejected row, keep history and update pricing coverage', async () => {
    const pid = (await m.req('POST', '/api/products', { product: { category: 'doors/exterior-entry', manufacturer: 'Synthetic Doors Co', name: 'Second door', model: 'SD-2', verification: { level: 'user', source: { kind: 'user', ref: 'synthetic' } }, synthetic: true } })).json().id;
    await m.req('POST', `/api/products/${pid}/offers`, { supplierId, supplierSku: 'SYN-200', sellUnit: { unit: 'ea' } });
    const csv = 'SKU,Price,Date\nSYN-100,455.00,2026-12-12\nSYN-200,99.50,2026-12-12\nNOPE-1,10.00,2026-12-12\nSYN-200,1.00,2026-12-12\n';
    const dry = (await m.req('POST', `/api/suppliers/${supplierId}/price-file`, { text: csv, sourceName: 'Synthetic price sheet Dec 2026', mapping: { sku: 'SKU', price: 'Price', effectiveDate: 'Date' }, defaultExpiresAt: '2099-01-01T00:00:00Z', dryRun: true })).json();
    expect(dry).toMatchObject({ dryRun: true, rows: 4, accepted: 2 });
    expect((await env.db.query("SELECT count(*)::int AS n FROM import_batch WHERE kind = 'price-file'")).rows[0].n).toBe(0);
    const r = (await m.req('POST', `/api/suppliers/${supplierId}/price-file`, { text: csv, sourceName: 'Synthetic price sheet Dec 2026', mapping: { sku: 'SKU', price: 'Price', effectiveDate: 'Date' }, defaultExpiresAt: '2099-01-01T00:00:00Z' })).json();
    expect(r.accepted).toBe(2);
    expect(r.errors.map((e: { row: number }) => e.row)).toEqual([3, 4]);
    const offerId = (await env.db.query("SELECT id FROM offer WHERE supplier_sku = 'SYN-100'")).rows[0].id;
    const hist = (await m.req('GET', `/api/offers/${offerId}/prices`)).json();
    expect(hist.map((h: { observation: { basis: string } }) => h.observation.basis).sort()).toEqual(['catalog', 'quote']);
    const sup = (await m.req('GET', '/api/suppliers')).json().find((s: { id: string }) => s.id === supplierId);
    expect(sup).toMatchObject({ offer_count: 2, priced_offer_count: 2, pricing_coverage: 100, product_count: 2 });
    // the import history keeps the file hash and every rejected row; dry runs leave no trace
    const imports = (await m.req('GET', `/api/suppliers/${supplierId}/imports`)).json();
    expect(imports).toHaveLength(1);
    expect(imports[0]).toMatchObject({ kind: 'price-file', source_name: 'Synthetic price sheet Dec 2026', rows: 4, accepted: 2 });
    expect(imports[0].file_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(imports[0].errors.map((e: { row: number }) => e.row)).toEqual([3, 4]);
    // the supplier's linked products each carry their current price with its basis, or "No price"
    const offers = (await m.req('GET', `/api/suppliers/${supplierId}/offers`)).json();
    expect(offers.map((o: { offer: { supplierSku: string } }) => o.offer.supplierSku)).toEqual(['SYN-100', 'SYN-200']);
    for (const o of offers) {
      expect(o.noPrice).toBe(false);
      expect(o.price.description.text).toContain('Synthetic price sheet Dec 2026');
    }
    expect(offers[1].price.observation).toMatchObject({ basis: 'catalog', packPriceCents: 9950 });
    expect((await m.req('GET', `/api/suppliers/${supplierId}/offers?zip=123`)).statusCode).toBe(400);
    expect((await m.req('POST', `/api/suppliers/${supplierId}/price-file`, { text: 'A,B\n1,2', sourceName: 'x', mapping: { sku: 'SKU', price: 'Price' } })).statusCode).toBe(400);
  });

  it('the saved price-source priority decides which current price is shown, with its source and rank', async () => {
    // SYN-100 at ZIP 32202 has a synthetic quote ($450.00, 12-10) and a price-file price ($455.00, 12-12)
    const priced = async () => (await m.req('GET', `/api/suppliers/${supplierId}/offers?zip=32202`)).json().find((o: { offer: { supplierSku: string } }) => o.offer.supplierSku === 'SYN-100').price;
    const s = (await a.req('GET', '/api/datasources/settings')).json().settings;
    try {
      const def = await priced();
      expect(def).toMatchObject({ source: 'quote', rank: 1, sourceLabel: 'Current approved supplier quotation', stale: false });
      expect(def.observation).toMatchObject({ basis: 'quote', packPriceCents: 45000 });
      expect(def.alternatives).toEqual([expect.objectContaining({ source: 'price-file', packPriceCents: 45500 })]);
      // the owner puts imported price lists first: the newer, dearer file price is used, never mixed
      expect((await a.req('PUT', '/api/datasources/settings', { ...s, priorities: ['price-file', 'quote'], staleAfterDays: 1 })).statusCode).toBe(200);
      const file = await priced();
      expect(file).toMatchObject({ source: 'price-file', rank: 1, stale: true });
      expect(file.observation).toMatchObject({ basis: 'catalog', packPriceCents: 45500 });
      // the product page agrees with the supplier list
      const pid = (await env.db.query("SELECT product_id FROM offer WHERE supplier_sku = 'SYN-100'")).rows[0].product_id;
      expect((await m.req('GET', `/api/products/${pid}?zip=32202`)).json().offers[0].price).toMatchObject({ source: 'price-file', rank: 1 });
      // the saved order kept every source exactly once
      expect((await a.req('GET', '/api/datasources/settings')).json().settings.priorities).toHaveLength(8);
    } finally {
      await a.req('PUT', '/api/datasources/settings', s);
    }
    expect((await priced()).source).toBe('quote');
  });

  it('scheduled refresh runs only for enabled, schedulable integrations that are due, and is never queued twice', async () => {
    const jobs = async () => (await env.db.query("SELECT payload->>'integrationId' AS i FROM job WHERE kind = 'supplier-sync' AND status = 'queued'")).rows.map((r) => r.i);
    const es = (await env.db.query("SELECT id FROM integration WHERE adapter = 'energystar'")).rows[0].id;
    const partner = (await env.db.query("SELECT id FROM integration WHERE adapter = 'partner-api'")).rows[0].id;
    await scheduleDue(env.db);
    expect(await jobs()).toEqual([]); // ENERGY STAR ran moments ago; the partner API has no interval
    await env.db.query("UPDATE sync_run SET started_at = now() - interval '8 days' WHERE integration_id = $1", [es]);
    await scheduleDue(env.db);
    await scheduleDue(env.db);
    expect(await jobs()).toEqual([es]);
    // a manual adapter cannot be scheduled; a disabled integration is not refreshed
    const man = (await a.req('POST', `/api/suppliers/${supplierId}/integrations`, { adapter: 'manual' })).json().id;
    expect((await a.req('PATCH', `/api/integrations/${man}`, { refreshIntervalHours: 24 })).statusCode).toBe(400);
    await a.req('PATCH', `/api/integrations/${partner}`, { enabled: false });
    await env.db.query("UPDATE job SET status = 'done' WHERE kind = 'supplier-sync'");
    await a.req('PATCH', `/api/integrations/${es}`, { enabled: false });
    await scheduleDue(env.db);
    expect(await jobs()).toEqual([]);
  });

  it('suppliers with history cannot be deleted', async () => {
    expect((await a.req('DELETE', `/api/suppliers/${supplierId}`)).statusCode).toBe(409);
    const empty = (await a.req('POST', '/api/suppliers', { name: 'Empty (test)', kind: 'retail' })).json().id;
    expect((await a.req('DELETE', `/api/suppliers/${empty}`)).statusCode).toBe(204);
  });
});
