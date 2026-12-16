/**
 * Re-checking selected items (apps/web/src/matchingStore.ts): a partial check replaces only its
 * rows, keeps the rest, recomputes the summary from the merged rows, and is merged only while the
 * other quantities are still those of the takeoff. All data SYNTHETIC.
 */
import { describe, expect, it } from 'vitest';
import type { SupplierTerms } from '@contain3r/catalog';
import { mergeable, mergeMatching, suppliersOf, type MatchingSnapshot } from '../../apps/web/src/matchingStore';

const opt = (supplierId: string, extendedCents: number | null) => ({ supplierId, offerId: `off-${supplierId}`, extendedCents });
const row = (itemKey: string, quantity: number, extra: Record<string, unknown> = {}) => ({
  itemKey,
  unit: 'sf',
  quantity,
  status: 'suggested',
  approved: null,
  recommended: opt('sup-a', 1000),
  options: [opt('sup-a', 1000)],
  ...extra,
});
const terms = (supplierId: string, name: string) => ({ supplierId, name }) as unknown as SupplierTerms;

function snapshot(): MatchingSnapshot {
  return {
    zip: '32202',
    checkedAt: '2026-12-16T10:00:00.000Z',
    designRevision: 4,
    pickup: false,
    results: [row('a.one', 100), row('b.two', 50), row('c.three', 10, { status: 'approved', approved: opt('sup-b', 2500), recommended: null, options: [opt('sup-b', 2500), opt('sup-c', 2600)] })],
    terms: new Map([['sup-a', terms('sup-a', 'A (old)')]]),
    contacts: [{ supplierId: 'sup-a', locations: [] }],
    taxRate: null,
    summary: {},
  };
}

describe('merging a re-check of selected items', () => {
  it('replaces only the re-checked rows, in place, stamped with their check time', () => {
    const prev = snapshot();
    const m = mergeMatching(prev, {
      checkedAt: '2026-12-16T11:00:00.000Z',
      designRevision: 6,
      results: [row('b.two', 50, { status: 'approved', approved: opt('sup-a', 900), recommended: null })],
      terms: new Map([['sup-a', terms('sup-a', 'A (new)')]]),
      contacts: [{ supplierId: 'sup-a', website: 'https://a.example.test', locations: [] }],
      taxRate: null,
    });
    expect(m.results.map((r) => r.itemKey)).toEqual(['a.one', 'b.two', 'c.three']);
    expect(m.results[1]).toMatchObject({ status: 'approved', checkedAt: '2026-12-16T11:00:00.000Z' });
    expect(m.results[0]).toBe(prev.results[0]);
    expect(m.results[0]!.checkedAt).toBeUndefined();
    // the full check's time stays (its rows hold the oldest prices); the partial time is kept apart
    expect(m.checkedAt).toBe('2026-12-16T10:00:00.000Z');
    expect(m.partialCheckedAt).toBe('2026-12-16T11:00:00.000Z');
    expect(m.designRevision).toBe(6);
    expect(m.terms.get('sup-a')).toMatchObject({ name: 'A (new)' });
    expect(m.contacts).toEqual([{ supplierId: 'sup-a', website: 'https://a.example.test', locations: [] }]);
    // the summary counts the merged rows: two approved now (b.two at $9.00, c.three at $25.00)
    expect(m.summary).toMatchObject({ approved: 2, priced: 2, approvedTotalCents: 3400, suggested: 1 });
    // the previous snapshot is not changed
    expect(prev.results[1]!.status).toBe('suggested');
    expect(prev.terms.get('sup-a')).toMatchObject({ name: 'A (old)' });
  });

  it('adds rows the full check did not have at the end', () => {
    const m = mergeMatching(snapshot(), { checkedAt: 'x', designRevision: 5, results: [row('d.new', 3)], terms: new Map(), contacts: [], taxRate: null });
    expect(m.results.map((r) => r.itemKey)).toEqual(['a.one', 'b.two', 'c.three', 'd.new']);
  });
});

describe('when a re-check can be merged', () => {
  const items = [
    { itemKey: 'a.one', unit: 'sf', quantity: 100 },
    { itemKey: 'b.two', unit: 'sf', quantity: 50 },
    { itemKey: 'c.three', unit: 'sf', quantity: 10 },
  ];
  it('while every quantity and unit is unchanged', () => {
    expect(mergeable(snapshot(), items)).toBe(true);
    expect(mergeable(null, items)).toBe(false);
  });
  it('not after a quantity, a unit or the set of items changed', () => {
    expect(mergeable(snapshot(), items.map((i) => (i.itemKey === 'b.two' ? { ...i, quantity: 51 } : i)))).toBe(false);
    expect(mergeable(snapshot(), items.map((i) => (i.itemKey === 'b.two' ? { ...i, unit: 'lf' } : i)))).toBe(false);
    expect(mergeable(snapshot(), items.slice(0, 2))).toBe(false);
    expect(mergeable(snapshot(), [...items, { itemKey: 'd.new', unit: 'ea', quantity: 1 }])).toBe(false);
    expect(mergeable(snapshot(), [...items.slice(0, 2), { itemKey: 'z.other', unit: 'sf', quantity: 10 }])).toBe(false);
  });
});

describe('suppliers of selected items', () => {
  it('collects suppliers of approved, suggested and other options of those items only', () => {
    expect(suppliersOf(snapshot(), ['c.three']).sort()).toEqual(['sup-b', 'sup-c']);
    expect(suppliersOf(snapshot(), ['a.one'])).toEqual(['sup-a']);
    expect(suppliersOf(snapshot(), ['nope'])).toEqual([]);
  });
});
