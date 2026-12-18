/**
 * POST /api/matching: takeoff quantities → products, packs and prices by the price-source
 * priority; approvals come from the design. Suppliers, products, offers and prices are SYNTHETIC.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);

d('material matching', () => {
  let env: Env;
  let a: Client;
  let m: Client;
  let pid: string;
  const offers: Record<string, string> = {};
  const sids: Record<string, string> = {};
  const sheet = {
    unit: 'ea',
    coverage: { value: 32, unit: 'sf' },
    verification: { level: 'user', source: { kind: 'user', ref: 'synthetic: 4x8 sheet = 32 sf' } },
  };
  beforeAll(async () => {
    env = await createEnv();
    resetLoginLimiter();
    const admin = await addUser(env.db, 'admin', 'match-admin@example.test');
    const member = await addUser(env.db, 'member', 'match-member@example.test');
    a = await new Client(env.app).login(admin.email, admin.password);
    m = await new Client(env.app).login(member.email, member.password);
    pid = (
      await m.req('POST', '/api/products', {
        product: {
          category: 'envelope/drywall',
          manufacturer: 'Synthetic Gypsum',
          name: '1/2 in board 4x8',
          model: 'SG-48',
          verification: { level: 'user', source: { kind: 'user', ref: 'synthetic' } },
          synthetic: true,
        },
      })
    ).json().id;
    for (const name of ['Synthetic Supply A (test)', 'Synthetic Supply B (test)']) {
      const L = name.slice(17, 18);
      const sid = (await a.req('POST', '/api/suppliers', { name, kind: 'distributor', ...(L === 'A' ? { website: 'https://a.example.test' } : {}) })).json().id;
      if (L === 'A') {
        await a.req('POST', `/api/suppliers/${sid}/locations`, { name: 'A elsewhere (test)', zip: '10001' });
        await a.req('POST', `/api/suppliers/${sid}/locations`, { name: 'A Jacksonville (test)', address: '1 Test St', zip: '32202' });
      }
      sids[name.slice(17, 18)] = sid;
      offers[name.slice(17, 18)] = (
        await m.req('POST', `/api/products/${pid}/offers`, {
          supplierId: sid,
          supplierSku: `SG-${name.slice(17, 18)}`,
          ...(L === 'A' ? { url: 'https://a.example.test/p/sg-a' } : {}),
          sellUnit: sheet,
        })
      ).json().id;
    }
    // A: $15.00 user price; B: $14.00 user price and a $14.50 quote (all current, no ZIP)
    await m.req('POST', `/api/offers/${offers.A}/prices`, {
      basis: 'user',
      packPriceCents: 1500,
      observedAt: '2026-12-10T10:00:00Z',
      reference: 'Synthetic shelf tag A',
    });
    await m.req('POST', `/api/offers/${offers.B}/prices`, {
      basis: 'user',
      packPriceCents: 1400,
      observedAt: '2026-12-10T10:00:00Z',
      reference: 'Synthetic shelf tag B',
    });
    await m.req('POST', `/api/offers/${offers.B}/prices`, {
      basis: 'quote',
      packPriceCents: 1450,
      observedAt: '2026-12-11T10:00:00Z',
      expiresAt: '2099-01-01T00:00:00Z',
      reference: 'Synthetic quote Q-9',
    });
  });
  afterAll(() => env?.close());

  const items = [
    { itemKey: 'drywall.gypsum-board', label: 'Gypsum board', unit: 'sf', quantity: 1500 },
    { itemKey: 'steel.removal-beam', label: 'Beam', unit: 'lf', quantity: 20, confidence: 'preliminary-engineering' },
    { itemKey: 'paint.interior', label: 'Paint', unit: 'sf', quantity: 900 },
  ];

  it('suggests products with packs and prices, explains unmatched items, totals nothing until approved', async () => {
    const r = await m.req('POST', '/api/matching', { items });
    expect(r.statusCode).toBe(200);
    const [dw, beam, paint] = r.json().results;
    // 1500/32 = 46.875 → 47 sheets. A: 47 × $15.00 = $705.00. B (quote first): 47 × $14.50 = $681.50
    expect(dw.status).toBe('suggested');
    expect(dw.recommended).toMatchObject({
      offerId: offers.B,
      packs: 47,
      packPriceCents: 1450,
      extendedCents: 68150,
      supplierName: 'Synthetic Supply B (test)',
      price: { source: 'quote', rank: 1 },
    });
    expect(dw.options.map((o: { offerId: string }) => o.offerId)).toEqual([offers.B, offers.A]);
    expect(beam.status).toBe('engineering');
    expect(paint.status).toBe('no-candidates');
    expect(r.json().summary).toMatchObject({ items: 3, approved: 0, suggested: 1, approvedTotalCents: null });
  });

  it('approved products are priced as approved; the owner order and preferred suppliers apply', async () => {
    const approved = { 'drywall.gypsum-board': { productId: pid, offerId: offers.A } };
    const r = (await m.req('POST', '/api/matching', { items, approved })).json();
    expect(r.results[0]).toMatchObject({ status: 'approved', approved: { offerId: offers.A, extendedCents: 70500 } });
    expect(r.summary).toMatchObject({ approved: 1, priced: 1, approvedTotalCents: 70500, sourceMix: { user: 1 } });
    const s = (await a.req('GET', '/api/datasources/settings')).json().settings;
    try {
      await a.req('PUT', '/api/datasources/settings', {
        ...s,
        priorities: ['user'],
        preferredSuppliers: ['synthetic supply a (test)'],
      });
      const p = (await m.req('POST', '/api/matching', { items })).json().results[0];
      expect(p.recommended).toMatchObject({ offerId: offers.A, preferred: true, extendedCents: 70500 }); // preferred, though B is cheaper
      expect(p.options.find((o: { offerId: string }) => o.offerId === offers.B)).toMatchObject({
        packPriceCents: 1400,
        price: { source: 'user' },
      });
    } finally {
      await a.req('PUT', '/api/datasources/settings', s);
    }
  });

  it('delivered cost: supplier delivery terms and the settings tax rate, or open when unknown', async () => {
    const approved = { 'drywall.gypsum-board': { productId: pid, offerId: offers.A } };
    // no terms, no tax rate: subtotal only, the total stays open
    let r = (await m.req('POST', '/api/matching', { items, approved })).json();
    expect(r.delivered).toMatchObject({ subtotalCents: 70500, deliveryCents: null, taxCents: null, totalCents: null });
    expect(r.delivered.gaps.join(' ')).toMatch(/no delivery quote on record/);
    const terms = { feeCents: 7500, freeOverCents: 100000, minOrderCents: 10000, leadTimeDays: 2, taxDelivery: true, basis: 'user', reference: 'Synthetic: branch phone call', observedAt: '2026-12-15T09:00:00Z' };
    expect((await m.req('PUT', `/api/suppliers/${sids.A}/delivery-terms`, { terms })).statusCode).toBe(403);
    expect((await a.req('PUT', `/api/suppliers/${sids.A}/delivery-terms`, { terms: { ...terms, basis: 'quote' } })).statusCode).toBe(400); // a quote needs valid-until
    expect((await a.req('PUT', `/api/suppliers/${sids.A}/delivery-terms`, { terms: { ...terms, feeCents: -1 } })).statusCode).toBe(400);
    expect((await a.req('PUT', `/api/suppliers/${sids.A}/delivery-terms`, { terms })).statusCode).toBe(204);
    const s = (await a.req('GET', '/api/datasources/settings')).json().settings;
    try {
      await a.req('PUT', '/api/datasources/settings', { ...s, tax: { ratePercent: 7.5, note: 'synthetic test rate' } });
      r = (await m.req('POST', '/api/matching', { items, approved })).json();
      // 705.00 + 75.00 delivery = 780.00; tax 7.5 % = 58.50; total 838.50
      expect(r.delivered).toMatchObject({ subtotalCents: 70500, deliveryCents: 7500, taxCents: 5850, totalCents: 83850, gaps: [] });
      expect(r.delivered.orders[0]).toMatchObject({ supplierName: 'Synthetic Supply A (test)', leadTimeDays: 2 });
      expect(r.taxRate).toMatchObject({ rateBasisPoints: 750, zip: s.zip });
      expect(r.suppliers.find((t: { supplierId: string }) => t.supplierId === sids.A).delivery.source).toMatchObject({ kind: 'user', ref: 'Synthetic: branch phone call' });
      // pickup: no delivery; 705.00 × 7.5 % = 52.875 → 52.88
      r = (await m.req('POST', '/api/matching', { items, approved, fulfilment: 'pickup' })).json();
      expect(r.delivered).toMatchObject({ deliveryCents: 0, taxCents: 5288, totalCents: 75788, pickup: true });
    } finally {
      await a.req('PUT', '/api/datasources/settings', s);
    }
    expect((await a.req('PUT', `/api/suppliers/${sids.A}/delivery-terms`, { terms: null })).statusCode).toBe(204);
    expect((await a.req('GET', '/api/suppliers')).json().find((x: { id: string }) => x.id === sids.A).delivery_terms).toBeNull();
  });

  it('item requirements are checked against sourced specifications; bad requirements are refused', async () => {
    // the synthetic board states no thickness: a thickness requirement can only be "unknown", never met
    const req = { ranges: [{ key: 'thickness', min: 0.625, unit: 'in' }] };
    const r = (await m.req('POST', '/api/matching', { items: [{ ...items[0], requirement: req }] })).json().results[0];
    expect(r).toMatchObject({ status: 'no-eligible-candidate', recommended: null });
    expect(r.options[0].checks[0]).toMatchObject({ what: 'thickness', result: 'unknown' });
    for (const bad of [
      { ranges: [{ key: 'no-such-key', min: 1 }] },
      { ranges: [{ key: 'thickness', min: 1 }] }, // a length needs a unit
      { ranges: [{ key: 'thickness', min: 1, unit: 'gal' }] },
      { ranges: [{ key: 'r-value', min: 10, unit: 'in' }] },
      { ranges: [{ key: 'r-value' }] },
      { certifications: [{ scheme: 'made-up' }] },
    ])
      expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], requirement: bad }] })).statusCode).toBe(400);
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], requirement: { ranges: [{ key: 'r-value', min: 10 }] } }] })).statusCode).toBe(200);
  });

  it('shopping-list details: offer links and supplier contacts, branches at the ZIP first', async () => {
    const approved = { 'drywall.gypsum-board': { productId: pid, offerId: offers.A } };
    const r = (await m.req('POST', '/api/matching', { items, approved, zip: '32202' })).json();
    expect(r.results[0].approved).toMatchObject({ url: 'https://a.example.test/p/sg-a', supplierName: 'Synthetic Supply A (test)' });
    const a = r.contacts.find((c: { supplierId: string }) => c.supplierId === sids.A);
    expect(a).toEqual({
      supplierId: sids.A,
      website: 'https://a.example.test',
      locations: [
        { name: 'A Jacksonville (test)', address: '1 Test St', zip: '32202' },
        { name: 'A elsewhere (test)', zip: '10001' },
      ],
    });
    expect(r.contacts.find((c: { supplierId: string }) => c.supplierId === sids.B)).toEqual({ supplierId: sids.B, locations: [] });
  });

  it('syncs the providers of checked items: enabled syncing integrations are queued once, others listed with the reason', async () => {
    const add = async (sid: string, adapter: string, enable: boolean) => {
      const id = (await a.req('POST', `/api/suppliers/${sid}/integrations`, { adapter })).json().id;
      if (enable)
        expect(
          (await a.req('PATCH', `/api/integrations/${id}`, { enabled: true, acceptTerms: { version: 'synthetic terms (test)', permittedUses: ['estimating'] } })).statusCode,
        ).toBe(204);
      return id as string;
    };
    const es = await add(sids.A!, 'energystar', true);
    const manual = await add(sids.B!, 'manual', true);
    const off = await add(sids.B!, 'energystar', false);
    const other = (await a.req('POST', '/api/suppliers', { name: 'Synthetic Supply C (test)', kind: 'distributor' })).json().id;
    expect((await m.req('POST', '/api/matching/sync', { supplierIds: [sids.A] })).statusCode).toBe(403);
    expect((await a.req('POST', '/api/matching/sync', { supplierIds: [] })).statusCode).toBe(400);
    const r = (await a.req('POST', '/api/matching/sync', { supplierIds: [sids.A, sids.B, other, sids.A] })).json();
    expect(r.queued).toEqual([expect.objectContaining({ integrationId: es, supplierId: sids.A, alreadyQueued: false, jobId: expect.any(Number) })]);
    expect(r.skipped.map((x: { integrationId: string }) => x.integrationId).sort()).toEqual([manual, off].sort());
    expect(r.skipped.find((x: { integrationId: string }) => x.integrationId === off).reason).toMatch(/disabled/);
    expect(r.skipped.find((x: { integrationId: string }) => x.integrationId === manual).reason).toMatch(/no automatic sync/);
    expect(r.withoutIntegration).toEqual([other]);
    // asking again while it is pending returns the same job, not a second one
    const again = (await a.req('POST', '/api/matching/sync', { supplierIds: [sids.A] })).json();
    expect(again.queued).toEqual([expect.objectContaining({ jobId: r.queued[0].jobId, alreadyQueued: true })]);
    const jobId = r.queued[0].jobId;
    expect((await a.req('POST', '/api/matching/sync-status', { jobIds: [jobId] })).json()).toEqual([expect.objectContaining({ id: jobId, status: 'queued' })]);
    await env.db.query("UPDATE job SET status = 'done', result = $2 WHERE id = $1", [jobId, JSON.stringify({ status: 'ok', productsSeen: 3 })]);
    expect((await a.req('POST', '/api/matching/sync-status', { jobIds: [jobId] })).json()).toEqual([
      { id: jobId, status: 'done', last_error: null, result: { status: 'ok', productsSeen: 3 } },
    ]);
    expect((await m.req('POST', '/api/matching/sync-status', { jobIds: [jobId] })).statusCode).toBe(403);
    const logged = (await env.db.query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'integration.sync-requested' AND subject = $1", [`integration:${es}`])).rows[0].n;
    expect(logged).toBe(1);
  });

  it('availability per line: the latest stock report against the packs; an in-stock alternative is pointed at', async () => {
    const at = new Date(Date.now() - 3_600_000).toISOString(); // an hour ago: current
    await m.req('POST', `/api/offers/${offers.A}/prices`, {
      basis: 'user',
      packPriceCents: 1500,
      observedAt: at,
      reference: 'Synthetic shelf tag A, out of stock',
      availability: { status: 'out-of-stock' },
    });
    await m.req('POST', `/api/offers/${offers.B}/prices`, {
      basis: 'user',
      packPriceCents: 1400,
      observedAt: at,
      reference: 'Synthetic shelf tag B, 100 on hand',
      availability: { status: 'in-stock', qty: 100 },
    });
    const approved = { 'drywall.gypsum-board': { productId: pid, offerId: offers.A } };
    const r = (await m.req('POST', '/api/matching', { items, approved })).json();
    const dw = r.results[0];
    // still approved and priced as approved (47 × $15.00); availability changes nothing but the notice
    expect(dw).toMatchObject({ status: 'approved', approved: { offerId: offers.A, extendedCents: 70500, availability: { status: 'out-of-stock', level: 'problem' } } });
    expect(dw.availableAlternative).toMatchObject({
      offerId: offers.B,
      supplierName: 'Synthetic Supply B (test)',
      availability: { level: 'ok', covers: 'yes', qty: 100 },
    });
    expect(dw.availableAlternative.availability.text).toMatch(/^In stock: 100 available for 47 needed \(reported /);
    expect(r.summary.availability).toEqual({ ok: 0, attention: 0, problem: 1, unknown: 0 });
    expect(r.summary.approvedTotalCents).toBe(70500);
  });

  it('validates input and requires sign-in', async () => {
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], unit: 'furlong' }] })).statusCode).toBe(400);
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], quantity: -1 }] })).statusCode).toBe(400);
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], itemKey: 'Bad Key' }] })).statusCode).toBe(
      400,
    );
    expect((await new Client(env.app).req('POST', '/api/matching', { items })).statusCode).toBe(401);
  });

  it('door and window units by type and size are matchable item keys (MATERIAL-ESTIMATING.md §13)', async () => {
    const r = await m.req('POST', '/api/matching', {
      items: [
        { itemKey: 'opening.double-door.interior.72x80', label: 'Double Door, interior, 72 × 80 in', unit: 'ea', quantity: 2 },
        { itemKey: 'opening.window.36x48.p-w-b', label: 'Window, 36 × 48 in: W-B', unit: 'ea', quantity: 1 },
      ],
    });
    expect(r.statusCode).toBe(200);
    const [dd, w] = r.json().results;
    expect(dd.categories).toEqual(['doors/interior-prehung', 'doors/french']);
    expect(dd.status).not.toBe('not-matchable');
    expect(w.categories).toContain('windows/double-hung');
  });
});
