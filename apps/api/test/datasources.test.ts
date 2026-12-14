/**
 * Data Sources & Integrations: settings (Jacksonville 32246 default, persisted), provider
 * connection with terms, access classes (public free vs administrator-funded, grants, anonymous
 * visitors), expense protection (free-data-only, budgets, atomic limits under concurrency,
 * blocked requests recorded, cache prevents repeat charges), universal search and URL import
 * refusal. External services are replaced by recorded/synthetic responses (stubbed fetch); the
 * SearchAPI response below is SYNTHETIC test input, not commercial data.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { metered, getDsSettings, type MeterTarget } from '../src/suppliers/metering.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);

const ES_ROW = { pd_id: '4720103', energy_star_partner: 'Synthetic Partner', outdoor_unit_brand_name: 'TRUENORTH', model_number: 'WLW09HQ19SDO', indoor_unit_model_number: 'WLW09HQ19SDI', product_type: 'HP - Mini or Multi Split', seer2_btu_wh: '19.50', eer2_btu_wh: '11.30', hspf2_btu_wh: '8.80', cooling_capacity_btu_h: '9100', date_certified: '2023-01-01T00:00:00.000' };
const HD_BODY = { products: [{ title: '2 in. x 4 in. x 8 ft. Stud (SYNTHETIC TEST)', brand: 'TestBrand', model_number: 'T-248', product_id: '999000111', price: 3.98, link: 'https://www.homedepot.com/p/999000111', thumbnail: 'https://images.example.test/a.jpg' }] };

let calls: string[] = [];
const stub = (async (url: string) => {
  calls.push(String(url));
  if (String(url).startsWith('https://data.energystar.gov/')) return new Response(JSON.stringify(String(url).includes('83eb-xbyy') ? [ES_ROW] : []), { status: 200, headers: { 'content-type': 'application/json' } });
  if (String(url).startsWith('https://www.searchapi.io/')) return new Response(JSON.stringify(HD_BODY), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('not found', { status: 404 });
}) as typeof fetch;

d('data sources and integrations', () => {
  let env: Env;
  let a: Client;
  let m: Client;
  let anon: Client;
  let esId: string;
  let hdId: string;
  beforeAll(async () => {
    env = await createEnv();
    resetLoginLimiter();
    const admin = await addUser(env.db, 'admin', 'ds-admin@example.test');
    const member = await addUser(env.db, 'member', 'ds-member@example.test');
    a = await new Client(env.app).login(admin.email, admin.password);
    m = await new Client(env.app).login(member.email, member.password);
    anon = new Client(env.app);
    vi.stubGlobal('fetch', stub);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await env?.close();
  });
  beforeEach(() => {
    calls = [];
  });

  it('settings default to Jacksonville 32246, free data only, and persist', async () => {
    const s = (await m.req('GET', '/api/datasources/settings')).json().settings;
    expect(s).toMatchObject({ zip: '32246', place: 'Jacksonville, FL', freeOnly: true, currency: 'USD', setupCompleted: false });
    expect(s.priorities[0]).toBe('quote');
    expect((await m.req('PUT', '/api/datasources/settings', { ...s, zip: '10001' })).statusCode).toBe(403);
    expect((await a.req('PUT', '/api/datasources/settings', { ...s, zip: 'abc' })).statusCode).toBe(400);
    expect((await a.req('PUT', '/api/datasources/settings', { ...s, radiusMiles: 40, priorities: ['price-file', 'quote'] })).statusCode).toBe(200);
    // stored in the database: a fresh read (as after a restart) returns it, priorities completed
    const again = await getDsSettings(env.db);
    expect(again.radiusMiles).toBe(40);
    expect(again.priorities.slice(0, 2)).toEqual(['price-file', 'quote']);
    expect(new Set(again.priorities).size).toBe(8);
  });

  it('connecting needs terms; free sources are public, paid ones private and off', async () => {
    expect((await a.req('POST', '/api/datasources/providers/energystar/connect', {})).statusCode).toBe(400);
    expect((await m.req('POST', '/api/datasources/providers/energystar/connect', { acceptTerms: true })).statusCode).toBe(403);
    const es = (await a.req('POST', '/api/datasources/providers/energystar/connect', { acceptTerms: true })).json();
    expect(es.enabled).toBe(true);
    esId = es.integrationId;
    const hd = (await a.req('POST', '/api/datasources/providers/searchapi-home-depot/connect', { acceptTerms: true })).json();
    expect(hd.enabled).toBe(false);
    hdId = hd.integrationId;
    const rows = (await env.db.query('SELECT provider, access_class, enabled, paid, terms_accepted_at FROM integration WHERE id = ANY($1) ORDER BY provider', [[esId, hdId]])).rows;
    expect(rows.map((r) => [r.provider, r.access_class, r.enabled, r.paid, !!r.terms_accepted_at])).toEqual([
      ['energystar', 'public-free', true, false, true],
      ['searchapi-home-depot', 'private-admin', false, true, true],
    ]);
    expect((await a.req('POST', '/api/datasources/providers/no-such/connect', { acceptTerms: true })).statusCode).toBe(404);
  });

  it('credentials are write-only: never in the provider list', async () => {
    expect((await a.req('PUT', `/api/integrations/${hdId}/credentials`, { values: { apiKey: 'sk-SYNTHETIC-searchapi-value' } })).statusCode).toBe(204); // gitleaks:allow synthetic test value
    const list = await a.req('GET', '/api/datasources/providers');
    expect(list.statusCode).toBe(200);
    expect(list.body).not.toContain('sk-SYNTHETIC');
    const hd = list.json().find((p: { key: string }) => p.key === 'searchapi-home-depot');
    expect(hd.integration.credentials.map((c: { name: string }) => c.name)).toEqual(['apiKey']);
    expect((await m.req('GET', '/api/datasources/providers')).statusCode).toBe(403);
  });

  it('universal search: public source for everyone, local prices hidden from anonymous visitors', async () => {
    const r = (await m.req('GET', '/api/search?q=mini%20split')).json();
    const es = r.results.filter((x: { source: string }) => x.source === 'energystar');
    expect(es.length).toBe(1);
    expect(es[0]).toMatchObject({ manufacturer: 'Synthetic Partner', brand: 'TRUENORTH', model: 'WLW09HQ19SDO + WLW09HQ19SDI', price: null });
    expect(r.sources.find((s: { source: string }) => s.source === 'energystar').status).toBe('ok');
    // the paid provider is invisible to a member without a grant: not searched, not named
    expect(r.sources.some((s: { source: string }) => s.source === 'searchapi-home-depot')).toBe(false);
    expect(calls.some((c) => c.includes('searchapi'))).toBe(false);
    // anonymous: the public source answers (from cache now), no paid source
    const pub = await anon.req('GET', '/api/search?q=mini%20split');
    expect(pub.statusCode).toBe(200);
    expect(pub.json().sources.find((s: { source: string }) => s.source === 'energystar')).toMatchObject({ status: 'ok', cached: true });
    expect(calls.filter((c) => c.includes('energystar')).length).toBe(13); // the member's first search only (13 datasets)
  });

  it('paid provider: free-only mode, no budget, then budget — each refusal recorded, nothing sent', async () => {
    await a.req('PATCH', `/api/integrations/${hdId}`, { enabled: true });
    const search = () => a.req('GET', '/api/search?q=2x4%20stud&sources=searchapi-home-depot');
    let r = (await search()).json();
    expect(r.sources[0]).toMatchObject({ status: 'skipped', message: expect.stringContaining('Free-data-only') });
    const s = (await a.req('GET', '/api/datasources/settings')).json().settings;
    await a.req('PUT', '/api/datasources/settings', { ...s, freeOnly: false, globalMonthlyBudgetCents: 1000 });
    r = (await search()).json();
    expect(r.sources[0].message).toContain('No monthly budget');
    expect(calls.some((c) => c.includes('searchapi'))).toBe(false);
    await a.req('PUT', `/api/integrations/${hdId}/limits`, { dailyLimit: 100, monthlyLimit: 1000, monthlyBudgetCents: 5, costPerRequestMicro: 15_000, categories: [] }); // 1.5 cents per request, 5 cents budget
    r = (await search()).json();
    expect(r.sources[0]).toMatchObject({ status: 'ok', count: 1 });
    expect(r.results[0]).toMatchObject({ sku: '999000111', price: { amountCents: 398, basis: 'live', zip: '32246' } });
    // same search again: cached, no second charge
    r = (await search()).json();
    expect(r.sources[0].cached).toBe(true);
    expect(calls.filter((c) => c.includes('searchapi')).length).toBe(1);
    const blocked = (await env.db.query("SELECT blocked, count(*)::int AS n FROM provider_request WHERE provider = 'searchapi-home-depot' AND blocked IS NOT NULL GROUP BY blocked ORDER BY blocked")).rows;
    expect(blocked.map((b) => b.blocked)).toEqual(['budget', 'free-only']);
  });

  it('limits hold under concurrent requests (expected cost reserved atomically)', async () => {
    const s = await getDsSettings(env.db);
    const t: MeterTarget = { integrationId: hdId, provider: 'searchapi-home-depot', paid: true, enabled: true, dailyLimit: null, monthlyLimit: null, monthlyBudgetCents: 5, costPerRequestMicro: 15_000 };
    let sent = 0;
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        metered(env.db, t, s, { purpose: 'lookup', userId: null }, async () => {
          sent++;
          await new Promise((r) => setTimeout(r, 20));
          return { data: {} };
        }),
      ),
    );
    // 5 cents budget, 1.5 cents each, one already spent above: exactly 2 more fit
    expect(sent).toBe(2);
    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(2);
    const spent = (await env.db.query("SELECT sum(cost_micro)::int AS c FROM provider_request WHERE integration_id = $1", [hdId])).rows[0].c;
    expect(spent).toBeLessThanOrEqual(50_000);
  });

  it('grants: a role grant lets members search the private provider; anonymous never', async () => {
    expect((await m.req('PUT', `/api/integrations/${hdId}/access`, { accessClass: 'public-free', grants: [] })).statusCode).toBe(403);
    expect((await a.req('PUT', `/api/integrations/${hdId}/access`, { accessClass: 'private-admin', grants: [{ subjectKind: 'role', subject: 'member', permissions: ['search'] }] })).statusCode).toBe(204);
    expect((await m.req('GET', `/api/integrations/${hdId}/my-permissions`)).json()).toEqual(['search']);
    const r = (await m.req('GET', '/api/search?q=2x4%20stud&sources=searchapi-home-depot')).json();
    expect(r.sources.map((s: { source: string }) => s.source)).toEqual(['searchapi-home-depot']);
    const pub = (await anon.req('GET', '/api/search?q=2x4%20stud&sources=searchapi-home-depot')).json();
    expect(pub.sources).toEqual([]);
    expect(pub.results).toEqual([]);
  });

  it('anonymous searches are rate limited; admin-only routes refuse anonymous visitors', async () => {
    let limited = false;
    for (let i = 0; i < 30 && !limited; i++) limited = (await anon.req('GET', `/api/search?q=fan${i}&sources=local`)).statusCode === 429;
    expect(limited).toBe(true);
    for (const url of ['/api/datasources/overview', '/api/datasources/providers', '/api/datasources/usage', '/api/datasources/history']) expect((await anon.req('GET', url)).statusCode).toBe(401);
  });

  it('overview counts products, prices, connections, usage and expenses', async () => {
    const o = (await a.req('GET', '/api/datasources/overview')).json();
    expect(o.integrations.connected).toBeGreaterThanOrEqual(2);
    expect(o.usage.requestsThisMonth).toBeGreaterThanOrEqual(3);
    expect(o.usage.estimatedCostThisMonthCents).toBeGreaterThan(0);
    expect(o.products.missingPrice).toBe(o.products.total - o.products.withCurrentPrice);
    expect(o.providers.working).toBeGreaterThanOrEqual(1);
  });

  it('saving an external record adds it to the local catalog', async () => {
    const r = (await m.req('GET', '/api/search?q=mini%20split&sources=energystar')).json();
    const rec = r.results[0].record;
    const saved = await m.req('POST', '/api/catalog/save-external', { record: rec });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().action).toBe('inserted');
    const local = (await m.req('GET', '/api/search?q=WLW09HQ19SDO&sources=local')).json();
    expect(local.results[0]).toMatchObject({ source: 'local', model: 'WLW09HQ19SDO + WLW09HQ19SDI', price: null, level: 'imported' });
  });

  it('URL import refuses private, loopback and metadata addresses', async () => {
    for (const url of ['http://127.0.0.1/p', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'file:///etc/passwd']) {
      const r = await m.req('POST', '/api/catalog/import-url', { url });
      expect(r.statusCode).toBe(200);
      expect(r.json()).toMatchObject({ ok: false });
    }
    expect((await anon.req('POST', '/api/catalog/import-url', { url: 'https://example.com/' })).statusCode).toBe(401);
  });
});
