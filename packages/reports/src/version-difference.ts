/**
 * What is different between two versions of a design in figures (cost directive, section 73): money by kind of work, material to
 * buy, steel, rooms and systems. Both are worked out now, in the same way and at the same prices, so that only the design
 * makes the difference. An estimate that was kept stays what it was (costing/scopes.ts) and is not touched by this.
 */
import type { Design, TakeoffUnit } from '@contain3r/model/v4';
import { costDifference } from './checks/check.js';
import { COMPARISON_GROUPS, comparisonFigures } from './comparison.js';
import { planCost, unpricedWork } from './costs.js';

export interface VersionDifference {
  /** from and to, in cents; the work neither sum has in it */
  total: { from: number; to: number; lowBy: number; highBy: number; fromLacks: string[]; toLacks: string[] };
  /** by kind of work, only those that differ; they add up to the difference of the totals */
  cost: { label: string; from: number; to: number }[];
  materials: { label: string; unit: TakeoffUnit; before: number; after: number }[];
  /** every other figure that differs, as it is printed */
  figures: { group: string; label: string; from: string; to: string }[];
}
export function* versionDifference(a: Design, b: Design): Generator<string, VersionDifference> {
  yield 'the cost of both';
  const [x, y] = [planCost(a), planCost(b)];
  const by = (c: typeof x) => new Map(c.groups.map((g) => [g.label, g.cents]));
  const [p, q] = [by(x), by(y)];
  const cost = [...new Set([...p.keys(), ...q.keys()])].map((label) => ({ label, from: p.get(label) ?? 0, to: q.get(label) ?? 0 })).filter((r) => r.from !== r.to);
  yield 'the material of both';
  const diff = costDifference(a, b);
  yield 'the figures of the first';
  const first = comparisonFigures({ name: '', design: a, findings: [] });
  yield 'the figures of the second';
  const second = new Map(comparisonFigures({ name: '', design: b, findings: [] }).map((f) => [f.id, f]));
  return {
    total: { from: x.totalCents, to: y.totalCents, lowBy: diff.lowCents, highBy: diff.highCents, fromLacks: unpricedWork(x).map((w) => w.label), toLacks: unpricedWork(y).map((w) => w.label) },
    cost,
    materials: diff.materials,
    // what is open is compared below, from a whole check, and the money above
    figures: first.flatMap((f) => { const g = second.get(f.id); return g && g.text !== f.text && f.group !== 'open' && f.group !== 'cost' ? [{ group: COMPARISON_GROUPS[f.group], label: f.label, from: f.text, to: g.text }] : []; }),
  };
}
