/** Two versions of a design in figures (cost directive, section 73). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { planCost, versionDifference, type VersionDifference } from '../src/index.js';

const run = (a: Design, b: Design): VersionDifference => { const g = versionDifference(a, b); for (;;) { const x = g.next(); if (x.done) return x.value; } };
const without = (d: Design, type: string): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => (e as { type?: string }).type !== type)) });
describe('two versions in figures', () => {
  const d = sampleDesign('two-bedroom', new Date(0))!;
  const less = without(d, 'window');
  const r = run(d, less);
  it('the kinds of work add up to the difference of the totals', () => {
    expect(r.total).toMatchObject({ from: planCost(d).totalCents, to: planCost(less).totalCents });
    expect(r.cost.reduce((n, x) => n + x.to - x.from, 0)).toBe(r.total.to - r.total.from);
  });
  it('the same version has no difference', () => {
    const q = run(d, { ...d });
    expect([q.cost, q.materials, q.figures]).toEqual([[], [], []]);
    expect(q.total.from).toBe(q.total.to);
  });
  it('a toilet less is money, and another bathroom', () => {
    const q = run(d, without(d, 'toilet'));
    expect(q.total.to).toBeLessThan(q.total.from);
    expect(q.figures.find((x) => x.label === 'Bathrooms')).toMatchObject({ from: '1 full (with a shower, no bathtub)', to: '1 without a toilet' });
  });
  it('can be handed from the worker to the page, and says what neither sum has in it', () => {
    expect(structuredClone(r)).toEqual(r);
    expect(r.total.fromLacks.length).toBeGreaterThan(0);
  });
});
