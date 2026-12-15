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
      const sid = (await a.req('POST', '/api/suppliers', { name, kind: 'distributor' })).json().id;
      offers[name.slice(17, 18)] = (
        await m.req('POST', `/api/products/${pid}/offers`, {
          supplierId: sid,
          supplierSku: `SG-${name.slice(17, 18)}`,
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

  it('validates input and requires sign-in', async () => {
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], unit: 'furlong' }] })).statusCode).toBe(400);
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], quantity: -1 }] })).statusCode).toBe(400);
    expect((await m.req('POST', '/api/matching', { items: [{ ...items[0], itemKey: 'Bad Key' }] })).statusCode).toBe(
      400,
    );
    expect((await new Client(env.app).req('POST', '/api/matching', { items })).statusCode).toBe(401);
  });
});
