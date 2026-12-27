import { describe, expect, it } from 'vitest';
import { MARKET_AVERAGES, defaultAllowances, emptyDesign, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, projectEstimate, withElectrical, withHvac } from '@contain3r/engine';
import { EditorStore, resetAllowances, setAllowanceRate } from '@contain3r/editor-core';
import { PLAN_AVERAGES, PLAN_RATE_KEYS } from '../src/cost-averages.js';
import { costSections, planCost } from '../src/costs.js';
import { buildPlans } from '../src/index.js';

const home = (): Design => withHvac(withElectrical(sampleDesign('demonstration-home')!));
const two = (): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40std', cx: 0, cy: 6000, rot: 0 };
  return d;
};

describe('estimated cost in the build plans', () => {
  it('by hand: two containers and their finish, with the published range', () => {
    const c = planCost(two());
    const box = c.rows.find((r) => r.key === 'container.40std')!;
    const m = MARKET_AVERAGES['container.40std']!;
    expect(box).toMatchObject({ quantity: 2, cents: 2 * m.mid * 100, lowCents: 2 * m.low * 100, highCents: 2 * m.high * 100, own: false });
    // 12,192 × 2,438 mm each, at $40 a square foot
    const finish = c.rows.find((r) => r.key === 'finish.interior')!;
    expect(finish.cents).toBe(Math.round(((2 * 12192 * 2438) / 92903.04) * 40 * 100));
    // nothing drawn inside: 8 piers, 2 deliveries, a crane, engineering, permits and power
    const rest = c.rows.filter((r) => r.key.startsWith('plan.')).map((r) => [r.key, r.quantity, r.cents]);
    expect(rest).toEqual([['plan.pier', 8, 596000], ['plan.delivery', 2, 224000], ['plan.crane', 1, 132500], ['plan.engineer', 1, 405000], ['plan.permits', 1, 350000], ['plan.electricService', 1, 385000]]);
    expect(c.totalCents).toBe(box.cents + finish.cents + 2092500);
    expect(c.excluded.map((x) => x.label)).toEqual(expect.arrayContaining(['Electrical work', 'Heating and cooling']));
  });
  it('counts what is drawn, each thing once', () => {
    const d = home();
    const q = Object.fromEntries(planCost(d).rows.map((r) => [r.key, r.quantity]));
    const n = (f: (e: Design['entities'][string]) => boolean) => Object.values(d.entities).filter(f).length;
    expect(q['plan.toilet']).toBe(n((e) => e.kind === 'furniture' && e.type === 'toilet'));
    expect(q['plan.zoneFirst']! + q['plan.zoneNext']!).toBe(n((e) => e.kind === 'device' && e.type === 'miniSplit'));
    expect((q['plan.cutDoor'] ?? 0) + (q['plan.cutWindow'] ?? 0) + (q['plan.cutLarge'] ?? 0)).toBe(n((e) => (e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container') || (e.kind === 'join' && !!e.removal)));
    expect(q['plan.wiring']).toBe(q['finish.interior']);
    // doors in interior walls are not priced as exterior doors, and none is left out or counted twice
    const doors = (host: string) => n((e) => e.kind === 'opening' && e.type === 'door' && e.hostId !== null && d.entities[e.hostId]?.kind === host);
    expect([q['opening.door'], q['plan.doorInside']]).toEqual([doors('container'), doors('wall')]);
    expect(doors('wall')).toBeGreaterThan(0);
    // a slab replaces the piers
    const slab = planCost({ ...d, foundation: { system: 'slab', containers: {}, floor: { treatment: 'retain' } } }).rows.map((r) => r.key);
    expect(slab).toContain('plan.slab');
    expect(slab).not.toContain('plan.pier');
  });
  it('every published rate has a range around it, its scope and dated sources', () => {
    for (const k of PLAN_RATE_KEYS) {
      const m = PLAN_AVERAGES[k];
      expect(m.low < m.mid && m.mid < m.high, k).toBe(true);
      expect(m.includes.length > 10 && m.sources.length > 0, k).toBe(true);
      for (const x of m.sources) expect(x.url.startsWith('https://') && x.date.length > 3, k).toBe(true);
    }
  });
  it('the owner’s rate for one of them is used, saved with the design, and reset', () => {
    const store = new EditorStore(two());
    store.execute(setAllowanceRate('plan.crane', 90000));
    const v = validateDesign(JSON.parse(JSON.stringify(store.doc)));
    if (!v.ok) throw new Error('invalid');
    const back = v.design;
    expect(planCost(back).rows.find((r) => r.key === 'plan.crane')).toMatchObject({ own: true, cents: 90000, lowCents: 90000 });
    store.execute(resetAllowances());
    expect(planCost(store.doc).rows.find((r) => r.key === 'plan.crane')).toMatchObject({ own: false, cents: 132500 });
    expect(store.execute(setAllowanceRate('nope', 1)).ok).toBe(false);
  });
  it('adds up: lines, parts and range', () => {
    const c = planCost(home());
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    expect(sum(c.rows.map((r) => r.cents))).toBe(c.totalCents);
    expect(sum(c.groups.map((g) => g.cents))).toBe(c.totalCents);
    expect(sum(c.groups.map((g) => g.lowCents))).toBe(c.lowCents);
    for (const r of c.rows) expect(r.lowCents <= r.cents && r.cents <= r.highCents, r.key).toBe(true);
  });
  it('a rate the owner entered has no made-up range and is marked as theirs', () => {
    const d = two();
    const t = defaultAllowances();
    d.allowances = { ...t, 'container.40std': { ...t['container.40std']!, rateCents: 700000, source: 'user', updatedAt: '2026-12-01T00:00:00Z' } };
    const r = planCost(d).rows.find((x) => x.key === 'container.40std')!;
    expect(r).toMatchObject({ own: true, cents: 1400000, lowCents: 1400000, highCents: 1400000 });
    expect(r.source).toMatch(/user-entered/);
  });
  it('lists what is not in the total, and says so', () => {
    const c = planCost(home());
    const labels = c.excluded.map((x) => x.label).join('; ');
    for (const w of ['Light fixtures', 'Furniture', 'steel', 'Land', 'Impact fees', 'overhead', 'reserve']) expect(labels).toContain(w);
    const text = JSON.stringify(costSections(c, null, 'Estimated cost'));
    expect(text).toMatch(/does not cover everything/);
    expect(text).toMatch(/NOT quotes or supplier prices/);
    expect(text).not.toMatch(/undefined|NaN/);
  });
  it('an empty design has no total, not $0', () => {
    expect(JSON.stringify(costSections(planCost(emptyDesign()), null, 'x'))).toMatch(/no total/);
  });
  it('is in the plans and on the cover; entered prices are apart and not added', () => {
    const d = home();
    const takeoff = computeTakeoffV2(d);
    const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date('2026-12-23'), doc: d, takeoff, rooms: [], parts: ['costs'] });
    expect(r.doc.meta.find((m) => m[0] === 'Estimated cost')![1]).toMatch(/^\$[\d,]+, range \$[\d,]+ to \$[\d,]+\. Published averages, not a quote/);
    expect(r.doc.sections.map((s) => s.heading).filter((h) => h !== 'Notes')).toEqual(['Summary', 'What is still open', 'Corrections made', 'Estimated cost with breakdown', 'Not in the total', 'Cost by item', 'What each rate includes, and its sources']);
    for (const s of r.doc.sections.filter((x) => x.table)) for (const row of [...s.table!.rows, ...(s.table!.total ? [s.table!.total] : [])]) expect(row.length, s.heading).toBe(s.table!.columns.length);
    const e = projectEstimate({ doc: d, takeoff, prices: null, now: new Date('2026-12-23') });
    const entered = { ...e, totals: { ...e.totals, contractCents: 500000, totalCents: 500000 } };
    const s = costSections(planCost(d), entered, 'x');
    expect(s.at(-1)!.heading).toBe('From the prices entered in this project');
    expect(s.at(-1)!.paragraphs!.join(' ')).toMatch(/Do not add it/);
    expect(s[0]!.table!.total![2]).toBe(planCost(d).totalCents);
  });
});
