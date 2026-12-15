/**
 * Price-source priority (Data sources → Settings): the owner's order decides which current price
 * an estimate uses. Synthetic observations only.
 */
import { describe, expect, it } from 'vitest';
import {
  compareOffers,
  currentPrice,
  PRICE_SOURCES,
  priceSourceOf,
  selectPrice,
  isPriceStale,
  type PriceSource,
  type SourceKind,
} from '../src/index.js';
import { NOW, obs } from './fixtures.js';

const src = (kind: SourceKind, extra = {}) => ({ kind, ref: `Synthetic ${kind}`, ...extra });
// NOW = 2026-12-13T12:00Z
const quote = obs({
  id: 'q',
  basis: 'quote',
  source: src('supplier-quote'),
  expiresAt: '2027-01-01T00:00:00Z',
  packPriceCents: 9_000,
});
const live = (id: string, adapter: string, observedAt = '2026-12-12T00:00:00Z', packPriceCents = 9_500) =>
  obs({
    id,
    basis: 'live',
    adapter,
    zip: '32246',
    observedAt,
    expiresAt: '2027-02-01T00:00:00Z',
    source: src('supplier-feed', { retrievedAt: observedAt }),
    packPriceCents,
  });
const file = obs({ id: 'c', packPriceCents: 8_000 }); // catalog, 2026-12-01
const user = obs({
  id: 'u',
  basis: 'user',
  source: src('user'),
  enteredBy: 'me',
  packPriceCents: 7_000,
  observedAt: '2026-12-10T00:00:00Z',
});
const allowance = obs({ id: 'al', basis: 'allowance', source: src('legacy'), packPriceCents: 1 });
const ref = obs({
  id: 'r',
  basis: 'reference',
  source: src('licensed-dataset'),
  expiresAt: '2027-12-31T00:00:00Z',
  packPriceCents: 8_500,
});
const providers = new Set(['int-searchapi']);

describe('price source of an observation', () => {
  it('maps every basis to one ranked source', () => {
    const o = { pricingProviderAdapters: providers, staleAfterDays: 30 };
    expect(priceSourceOf(quote, NOW, o)).toBe('quote');
    expect(priceSourceOf(live('l', 'int-lowes'), NOW, o)).toBe('supplier-api');
    expect(priceSourceOf(live('l', 'int-searchapi'), NOW, o)).toBe('pricing-provider');
    expect(priceSourceOf(ref, NOW, o)).toBe('pricing-provider');
    expect(priceSourceOf(file, NOW, o)).toBe('price-file');
    expect(priceSourceOf(user, NOW, o)).toBe('user');
    expect(priceSourceOf(allowance, NOW, o)).toBe('allowance');
  });
  it('a live price older than the stale threshold is a cached verified price', () => {
    const old = live('l', 'int-lowes', '2026-11-01T00:00:00Z');
    expect(priceSourceOf(old, NOW, { staleAfterDays: 30 })).toBe('cached-verified'); // 42.5 days
    expect(priceSourceOf(old, NOW, { staleAfterDays: 60 })).toBe('supplier-api');
    expect(priceSourceOf(old, NOW, {})).toBe('supplier-api'); // no threshold given
  });
  it('staleness: boundary is exclusive, quotes never stale', () => {
    const exactly = obs({ id: 'e', observedAt: '2026-11-13T12:00:00Z' }); // exactly 30 days
    expect(isPriceStale(exactly, NOW, 30)).toBe(false);
    expect(isPriceStale(obs({ id: 'f', observedAt: '2026-11-13T11:59:59Z' }), NOW, 30)).toBe(true);
    expect(isPriceStale(obs({ ...quote, observedAt: '2026-01-01T00:00:00Z' } as never), NOW, 30)).toBe(false);
    expect(isPriceStale(exactly, NOW, undefined)).toBe(false);
  });
});

describe('selectPrice follows the owner order', () => {
  const all = [
    quote,
    live('l', 'int-lowes'),
    live('p', 'int-searchapi', '2026-12-12T00:00:00Z', 9_200),
    file,
    user,
    allowance,
    ref,
  ];
  const pick = (priorities: readonly PriceSource[]) =>
    selectPrice('o1', all, NOW, { priorities, pricingProviderAdapters: providers, staleAfterDays: 30 });

  it('default order: the quote wins and the others are listed as alternatives', () => {
    const s = pick(PRICE_SOURCES)!;
    expect(s.observation.id).toBe('q');
    expect(s.source).toBe('quote');
    expect(s.rank).toBe(1);
    expect(s.sourceLabel).toBe('Current approved supplier quotation');
    expect(s.alternatives.map((a) => a.observation.id)).toEqual(['l', 'p', 'r', 'c', 'u']); // pricing-provider: newest first (p 12-12, r 12-01)
    expect(s.alternatives.some((a) => a.observation.id === 'al')).toBe(false);
  });
  it('user-entered first: the user price wins over the quote, which is newer', () => {
    const s = pick(['user', 'quote'])!;
    expect(s.observation.id).toBe('u');
    expect(s.rank).toBe(1);
  });
  it('sources left out of a saved order follow it in the default order', () => {
    const s = pick(['price-file'])!;
    expect(s.observation.id).toBe('c');
    const without = selectPrice(
      'o1',
      all.filter((o) => o.id !== 'c'),
      NOW,
      { priorities: ['price-file'], pricingProviderAdapters: providers },
    )!;
    expect(without.observation.id).toBe('q'); // next: quote (first in default order)
    expect(without.rank).toBe(2);
  });
  it('third-party provider ranked above the supplier API', () => {
    expect(pick(['pricing-provider', 'supplier-api'])!.observation.id).toBe('p');
    expect(pick(['supplier-api', 'pricing-provider'])!.observation.id).toBe('l');
  });
  it('allowance ranked first is still never a price', () => {
    expect(selectPrice('o1', [allowance], NOW, { priorities: ['allowance'] })).toBeNull();
    expect(pick(['allowance', 'user'])!.observation.id).toBe('u');
  });
  it('expired and superseded prices are never selected, whatever their rank', () => {
    const expiredQuote = obs({ ...quote, id: 'qx', expiresAt: '2026-12-05T00:00:00Z' } as never);
    expect(selectPrice('o1', [expiredQuote, file], NOW, { priorities: ['quote'] })!.observation.id).toBe('c');
    const newer = obs({ id: 'c2', observedAt: '2026-12-11T00:00:00Z', packPriceCents: 8_800 });
    expect(selectPrice('o1', [file, newer], NOW, { priorities: ['price-file'] })!.observation.id).toBe('c2');
    expect(selectPrice('o1', [expiredQuote], NOW, { priorities: ['quote'] })).toBeNull(); // No price, never zero
  });
  it('stale flag travels with the selected price', () => {
    const s = selectPrice('o1', [obs({ id: 'old', observedAt: '2026-10-01T00:00:00Z' })], NOW, {
      priorities: PRICE_SOURCES,
      staleAfterDays: 30,
    })!;
    expect(s.stale).toBe(true);
    expect(s.source).toBe('price-file'); // only live prices become 'cached-verified'
  });
  it('without priorities the built-in preference is unchanged', () => {
    expect(currentPrice('o1', all, NOW)?.id).toBe('q');
    expect(currentPrice('o1', [file, user, ref], NOW)?.id).toBe('c'); // catalog before user before reference
  });
  it('supplier comparison prices each offer by the same order', () => {
    const product = { id: 'p1', name: 'Synthetic', specs: [], synthetic: true } as never;
    const offer = {
      id: 'o1',
      productId: 'p1',
      supplierId: 's1',
      sellUnit: { unit: 'ea', qty: 1 },
      synthetic: true,
    } as never;
    const need = {
      id: 'n',
      label: 'n',
      requirement: { ranges: [], certifications: [], minLevel: 'unverified' } as never,
      required: { value: 1, unit: 'ea' } as never,
      candidates: [{ product, offer }],
    };
    const a = compareOffers(need, [quote, user], NOW, { priorities: PRICE_SOURCES });
    const b = compareOffers(need, [quote, user], NOW, { priorities: ['user'] });
    expect(a.options[0]!.purchase.packPriceCents).toBe(9_000); // the quote
    expect(b.options[0]!.purchase.packPriceCents).toBe(7_000); // the user price
    expect(b.options[0]!.purchase.price?.basis).toBe('user');
  });
});
