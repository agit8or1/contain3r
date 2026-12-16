/**
 * Availability per line. Offers and stock reports are SYNTHETIC; the pack arithmetic is checked
 * by hand: 1,500 sf of 4×8 board (32 sf a sheet) = 46.875 → 47 sheets.
 */
import { describe, expect, it } from 'vitest';
import {
  latestAvailability,
  lineAvailability,
  matchItem,
  PRICE_SOURCES,
  summariseMatches,
  type Candidate,
  type CategoryPath,
  type MatchContext,
  type MatchResult,
} from '../src/index.js';
import { NOW, obs, offer, product, ver } from './fixtures.js';

// NOW = 2026-12-13T12:00Z
const avail = (
  status: 'in-stock' | 'limited' | 'out-of-stock' | 'special-order' | 'unknown',
  extra: { qty?: number; leadTimeDays?: number; observedAt?: string } = {},
) => ({
  status,
  observedAt: '2026-12-12T08:00:00Z',
  ...extra,
});

describe('availability of one offer', () => {
  it('no report: not reported, level unknown, nothing assumed', () => {
    const a = lineAvailability('o1', [obs({ id: 'p' })], 47, NOW);
    expect(a).toMatchObject({
      status: 'not-reported',
      level: 'unknown',
      covers: 'unknown',
      stale: false,
      text: 'Availability not reported',
    });
  });

  it('in stock with enough: ok and covers the 47 sheets', () => {
    const a = lineAvailability('o1', [obs({ id: 'p', availability: avail('in-stock', { qty: 50 }) })], 47, NOW);
    expect(a).toMatchObject({
      status: 'in-stock',
      level: 'ok',
      covers: 'yes',
      qty: 50,
      observationId: 'p',
      stale: false,
    });
    expect(a.text).toBe('In stock: 50 available for 47 needed (reported 2026-12-12)');
  });

  it('in stock but fewer than needed: problem, 47 − 30 = 17 short', () => {
    const a = lineAvailability('o1', [obs({ id: 'p', availability: avail('in-stock', { qty: 30 }) })], 47, NOW);
    expect(a).toMatchObject({ level: 'problem', covers: 'no' });
    expect(a.text).toBe('In stock: 30 available for 47 needed (17 short) (reported 2026-12-12)');
  });

  it('out of stock: problem, quantity not shown', () => {
    const a = lineAvailability('o1', [obs({ id: 'p', availability: avail('out-of-stock', { qty: 0 }) })], 47, NOW);
    expect(a).toMatchObject({ level: 'problem', covers: 'no' });
    expect(a.text).toBe('Out of stock (reported 2026-12-12)');
  });

  it('in stock without a quantity: ok, but whether it covers the line is unknown', () => {
    expect(lineAvailability('o1', [obs({ id: 'p', availability: avail('in-stock') })], 47, NOW)).toMatchObject({
      level: 'ok',
      covers: 'unknown',
    });
  });

  it('limited and special order need attention; lead time is shown', () => {
    expect(lineAvailability('o1', [obs({ id: 'p', availability: avail('limited') })], 47, NOW)).toMatchObject({
      level: 'attention',
    });
    const s = lineAvailability(
      'o1',
      [obs({ id: 'p', availability: avail('special-order', { leadTimeDays: 14 }) })],
      47,
      NOW,
    );
    expect(s).toMatchObject({ level: 'attention', leadTimeDays: 14 });
    expect(s.text).toBe('Special order, 14 days lead time (reported 2026-12-12)');
  });

  it('a reported "unknown" stays unknown', () => {
    expect(
      lineAvailability('o1', [obs({ id: 'p', availability: avail('unknown', { qty: 99 }) })], 47, NOW),
    ).toMatchObject({ level: 'unknown', covers: 'yes' });
  });

  it('a report older than 7 days (12-01 → 12-13 = 12.5 days) is out of date: in stock becomes attention', () => {
    const a = lineAvailability(
      'o1',
      [obs({ id: 'p', availability: avail('in-stock', { qty: 50, observedAt: '2026-12-01T00:00:00Z' }) })],
      47,
      NOW,
    );
    expect(a).toMatchObject({ level: 'attention', stale: true, covers: 'yes' });
    expect(a.text).toMatch(/reported 2026-12-01, may be out of date\)$/);
    // the limit is a parameter: 14 days → current
    expect(
      lineAvailability(
        'o1',
        [obs({ id: 'p', availability: avail('in-stock', { qty: 50, observedAt: '2026-12-01T00:00:00Z' }) })],
        47,
        NOW,
        14,
      ),
    ).toMatchObject({ level: 'ok', stale: false });
  });

  it('a report carried by an expired observation is out of date, a short one stays a problem', () => {
    const o = obs({
      id: 'p',
      basis: 'quote',
      source: { kind: 'supplier-quote', ref: 'Synthetic quote' },
      expiresAt: '2026-12-12T12:00:00Z',
      availability: avail('in-stock', { qty: 10 }),
    });
    expect(lineAvailability('o1', [o], 47, NOW)).toMatchObject({ level: 'problem', stale: true });
  });

  it('unknown packs (unit not convertible): coverage unknown, but out of stock is still a problem', () => {
    expect(
      lineAvailability('o1', [obs({ id: 'p', availability: avail('in-stock', { qty: 50 }) })], null, NOW),
    ).toMatchObject({ level: 'ok', covers: 'unknown', text: 'In stock: 50 available (reported 2026-12-12)' });
    expect(lineAvailability('o1', [obs({ id: 'p', availability: avail('out-of-stock') })], null, NOW)).toMatchObject({
      level: 'problem',
    });
  });

  it('the latest report wins across price bases; allowances, other offers and future reports are ignored', () => {
    const older = obs({ id: 'a', availability: avail('in-stock', { qty: 50, observedAt: '2026-12-10T00:00:00Z' }) });
    const newer = obs({
      id: 'b',
      basis: 'quote',
      source: { kind: 'supplier-quote', ref: 'Synthetic quote' },
      expiresAt: '2027-01-01T00:00:00Z',
      availability: avail('out-of-stock', { observedAt: '2026-12-12T00:00:00Z' }),
    });
    const allowance = obs({
      id: 'c',
      basis: 'allowance',
      source: { kind: 'user', ref: 'Synthetic allowance' },
      packPriceCents: 0,
      availability: avail('in-stock', { observedAt: '2026-12-13T00:00:00Z' }),
    });
    const other = obs({
      id: 'd',
      offerId: 'o2',
      availability: avail('in-stock', { observedAt: '2026-12-13T00:00:00Z' }),
    });
    const future = obs({ id: 'e', availability: avail('in-stock', { observedAt: '2026-12-14T00:00:00Z' }) });
    expect(latestAvailability('o1', [older, newer, allowance, other, future], NOW)?.id).toBe('b');
    expect(lineAvailability('o1', [older, newer, allowance, other, future], 47, NOW).status).toBe('out-of-stock');
  });
});

describe('availability in matching', () => {
  const board = product({
    id: 'gb',
    category: 'envelope/drywall',
    manufacturer: 'Synthetic Gypsum',
    name: '1/2 in board 4x8',
    model: 'G-48',
  });
  const sheet = (id: string, supplierId: string) =>
    offer({
      id,
      productId: 'gb',
      supplierId,
      supplierSku: id.toUpperCase(),
      sellUnit: { unit: 'ea', coverage: { value: 32, unit: 'sf' }, verification: ver() },
    });
  const cands: Candidate[] = [
    { product: board, offer: sheet('oa', 'sA') },
    { product: board, offer: sheet('ob', 'sB') },
    { product: board, offer: sheet('oc', 'sC') },
  ];
  // oa: $15.00, out of stock; ob: $16.00, 60 in stock; oc: $14.00, 40 in stock (7 short)
  const prices = [
    obs({ id: 'pa', offerId: 'oa', packPriceCents: 1_500, availability: avail('out-of-stock') }),
    obs({ id: 'pb', offerId: 'ob', packPriceCents: 1_600, availability: avail('in-stock', { qty: 60 }) }),
    obs({ id: 'pc', offerId: 'oc', packPriceCents: 1_400, availability: avail('in-stock', { qty: 40 }) }),
  ];
  const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
    candidates: (c: CategoryPath) => cands.filter((x) => x.product.category === c),
    prices,
    now: NOW,
    priceOpts: { priorities: PRICE_SOURCES },
    ...over,
  });
  const item = { itemKey: 'drywall.gypsum-board', label: 'Gypsum board', unit: 'sf' as const, quantity: 1_500 };

  it('every option carries its availability for 47 sheets', () => {
    const r = matchItem(item, ctx());
    const by = Object.fromEntries(r.options.map((o) => [o.offerId, o.availability]));
    expect(by.oa).toMatchObject({ status: 'out-of-stock', level: 'problem' });
    expect(by.ob).toMatchObject({ level: 'ok', covers: 'yes', qty: 60 });
    expect(by.oc).toMatchObject({ level: 'problem', covers: 'no', qty: 40 });
    // availability never changes the recommendation (cheapest eligible priced: oc at 47 × $14 = $658)
    expect(r.recommended?.offerId).toBe('oc');
    expect(r.recommended?.extendedCents).toBe(65_800);
  });

  it('an approved product that is out of stock stays approved; the in-stock option is pointed at, not applied', () => {
    const r = matchItem(item, ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' } } }));
    expect(r.status).toBe('approved');
    expect(r.approved?.offerId).toBe('oa');
    expect(r.approved?.extendedCents).toBe(70_500); // 47 × $15.00
    // oc is cheaper but 7 short: the alternative is ob, the only one covering 47 sheets
    expect(r.availableAlternative?.offerId).toBe('ob');
    const s = summariseMatches([r]);
    expect(s.availability).toEqual({ ok: 0, attention: 0, problem: 1, unknown: 0 });
    expect(s.approvedTotalCents).toBe(70_500); // availability never changes the total
  });

  it('no alternative when the approved product is available', () => {
    const r = matchItem(item, ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'ob' } } }));
    expect(r.availableAlternative).toBeUndefined();
    expect(summariseMatches([r]).availability).toEqual({ ok: 1, attention: 0, problem: 0, unknown: 0 });
  });

  it('results saved before availability existed count as unknown when merged', () => {
    const r = matchItem(item, ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'ob' } } }));
    const old = { ...r, approved: { ...r.approved!, availability: undefined } } as MatchResult;
    expect(summariseMatches([old]).availability).toEqual({ ok: 0, attention: 0, problem: 0, unknown: 1 });
  });
});
