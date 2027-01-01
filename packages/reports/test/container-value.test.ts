/** What each container gives and costs, and the items with the widest range (directive of 2026-12-31, sections 50 and 80). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, sampleDesign } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import { MOSTLY_FRAME, containerValues } from '../src/index.js';
import { containerValueSection } from '../src/container-value.js';
import { costSections, mostOpen, planCost } from '../src/costs.js';
import { steelMeasure } from '../src/checks/steel.js';

const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);

describe('the value of each container', () => {
  it.each(['pinwheel-eight-b', 'courtyard-six', 'townhouse', 'l-shaped'])('%s: floor, steel and money of all of them are those of the home', (id) => {
    const d = sampleDesign(id)!;
    const c = planCost(d);
    const list = containerValues(d, c);
    expect(sum(list.map((x) => x.removedMm2))).toBeCloseTo(steelMeasure(d).removedMm2, 0);
    // strips where a wall between two containers is gone belong to one of them; stairs are open floor
    const rooms = sum(designSnapshot(d).rooms.map((r) => sum((r.finished?.rects ?? []).map((q) => (q.maxX - q.minX) * (q.maxY - q.minY)))));
    expect(Math.abs(sum(list.map((x) => x.floorMm2)) / rooms - 1)).toBeLessThan(0.01);
    const group = (g: string) => sum(c.rows.filter((r) => r.group === g).map((r) => r.cents));
    expect(Math.abs(sum(list.map((x) => x.cuttingCents)) - group('Cutting and framing container steel'))).toBeLessThan(10);
    expect(Math.abs(sum(list.map((x) => x.buyCents!)) - group('Containers'))).toBeLessThan(10);
    for (const x of list) expect(x.mostlyFrame).toBe(x.removedMm2 / x.wallMm2 > MOSTLY_FRAME);
  });
  it('names those that are mostly a frame, and never calls one strong enough', () => {
    const d = sampleDesign('pinwheel-eight-a')!;
    const c = planCost(d);
    const s = containerValueSection(d, c)!;
    const frames = containerValues(d, c).filter((x) => x.mostlyFrame);
    expect(frames.length).toBeGreaterThan(0);
    for (const x of frames) expect(s.paragraphs!.join(' ')).toContain(x.mark);
    expect(s.paragraphs!.join(' ')).toContain('does not say whether a container is strong enough');
  });
  it('nothing without a container', () => expect(containerValueSection(emptyDesign(), planCost(emptyDesign()))).toBeNull());
});
describe('what can move the total most', () => {
  const c = planCost(sampleDesign('pinwheel-eight-b')!);
  it('the ten widest ranges, widest first, one at a time', () => {
    const ten = mostOpen(c);
    expect(ten).toHaveLength(10);
    const width = ten.map((r) => r.highCents - r.lowCents);
    expect(width).toEqual([...width].sort((a, b) => b - a));
    expect(Math.min(...width)).toBeGreaterThanOrEqual(Math.max(...c.rows.filter((r) => !ten.includes(r)).map((r) => r.highCents - r.lowCents)));
    const t = costSections(c, null, 'Cost').find((s) => s.heading === 'What can move the total most')!;
    expect(t.table!.rows[0]![2]).toBe(c.totalCents - ten[0]!.cents + ten[0]!.lowCents);
    expect(t.paragraphs!.join(' ')).toContain('how likely that is, is not known');
  });
  it('a price the owner entered has no range', () => expect(mostOpen({ ...c, rows: c.rows.map((r) => ({ ...r, lowCents: r.cents, highCents: r.cents })) })).toEqual([]));
});
