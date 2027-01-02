import { describe, expect, it } from 'vitest';
import { MARKET_AVERAGES, SAMPLE_DESIGNS, defaultAllowances, emptyDesign, sampleDesign, starterFoundation, validateDesign, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { openingNeighbour } from '@contain3r/geometry';
import { computeTakeoffV2, plumbingPlan, projectEstimate, withElectrical, withHvac } from '@contain3r/engine';
import { EditorStore, resetAllowances, setAllowanceRate } from '@contain3r/editor-core';
import { OWN_SUMS, OWN_SUM_KEYS, PLAN_AVERAGES, PLAN_RATE_KEYS, wallRemovedRate } from '../src/cost-averages.js';
import { costBySort, costByWork, costConfidence, costSections, planCost } from '../src/costs.js';
import { buildPlans } from '../src/index.js';

const home = (): Design => withHvac(withElectrical(sampleDesign('demonstration-home')!));
const two = (): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40std', cx: 0, cy: 6000, rot: 0 };
  return d;
};

/** steel walls cut: an opening between two containers goes through both */
const cuts = (d: Design) => {
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  return Object.values(d.entities).reduce((n, e) => {
    if (e.kind === 'join') return n + (e.removal && e.removal.widthMm <= 2438 ? 2 : 0);
    const host = e.kind === 'opening' && e.hostId !== null ? d.entities[e.hostId] : undefined;
    return n + (e.kind === 'opening' && host?.kind === 'container' ? (openingNeighbour(e, host, boxes) ? 2 : 1) : 0);
  }, 0);
};

describe('estimated cost in the build plans', () => {
  it('by hand: two containers and their finish, with the published range', () => {
    const c = planCost({ ...two(), costing: { interior: 'blanket' } });
    const box = c.rows.find((r) => r.key === 'container.40std')!;
    const m = MARKET_AVERAGES['container.40std']!;
    expect(box).toMatchObject({ quantity: 2, cents: 2 * m.mid * 100, lowCents: 2 * m.low * 100, highCents: 2 * m.high * 100, own: false });
    // 12,192 × 2,438 mm each, at $40 a square foot
    const finish = c.rows.find((r) => r.key === 'finish.interior')!;
    expect(finish.cents).toBe(Math.round(((2 * 12192 * 2438) / 92903.04) * 40 * 100));
    // nothing drawn inside: paint outside, 8 piers, 2 deliveries, a crane, soil report, survey, engineering, permits and power
    const paint = c.rows.find((r) => r.key === 'plan.outPaint')!;
    expect(paint.cents).toBe(Math.round(paint.quantity * 314));
    const rest = c.rows.filter((r) => r.key.startsWith('plan.') && r !== paint).map((r) => [r.key, r.quantity, r.cents]);
    expect(rest).toEqual([['plan.pier', 8, 596000], ['plan.delivery', 2, 224000], ['plan.crane', 1, 132500], ['plan.soilReport', 1, 270000], ['plan.survey', 1, 150000], ['plan.engineer', 1, 405000], ['plan.permits', 1, 350000], ['plan.electricService', 1, 385000]]);
    expect(c.totalCents).toBe(box.cents + finish.cents + paint.cents + 2512500);
    expect(c.excluded.map((x) => x.label)).toEqual(expect.arrayContaining(['Electrical work', 'Heating and cooling']));
  });
  it('counts what is drawn, each thing once', () => {
    const d = home();
    const q = Object.fromEntries(planCost(d).rows.map((r) => [r.key, r.quantity]));
    const n = (f: (e: Design['entities'][string]) => boolean) => Object.values(d.entities).filter(f).length;
    expect(q['plan.toilet']).toBe(n((e) => e.kind === 'furniture' && e.type === 'toilet'));
    expect(q['plan.zoneFirst']! + q['plan.zoneNext']!).toBe(n((e) => e.kind === 'device' && e.type === 'miniSplit'));
    expect((q['plan.cutDoor'] ?? 0) + (q['plan.cutWindow'] ?? 0) + (q['plan.cutLarge'] ?? 0)).toBe(cuts(d));
    expect(q['plan.wiring']).toBe(planCost(d).areaSf);
    expect(q['finish.interior']).toBeUndefined();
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
  it('parts what is counted from what is provisional, and they add up', () => {
    const c = planCost(home());
    expect(c.countedCents + c.provisionalCents).toBe(c.totalCents);
    expect(c.provisionalCents).toBe(c.rows.filter((r) => r.provisional).reduce((n, r) => n + r.cents, 0));
    expect(c.rows.find((r) => r.key === 'plan.crane')!.provisional).toBe('one visit is assumed');
    const s = costSections(c, null, 'x').find((x) => x.heading === 'Counted, provisional and added')!;
    expect(s.table!.rows.reduce((n, r) => n + Number(r[2]), 0)).toBe(s.table!.total![2]);
    expect(costConfidence(c)).toMatch(/None of it is at a price quoted for this home/);
  });
  it('says of each quantity whether it was counted, measured, worked out or assumed', () => {
    const d = home();
    const of = (k: string, x = d) => planCost(x).rows.find((r) => r.key === k)?.basis;
    expect(of('plan.crane')).toBe('assumed');
    expect(of('plan.delivery')).toBe('counted');
    expect(of('finish.interior', { ...d, costing: { interior: 'blanket' } })).toBe('calculated');
    expect(of('plan.finBoardWall')).toBe('measured');
    // piers under the corners are assumed until a foundation is chosen
    expect(of('plan.pier')).toBe('assumed');
    expect(of('plan.pier', { ...d, foundation: starterFoundation() })).toBe('calculated');
    expect(of('plan.sumSite', { ...d, allowances: { ...d.allowances, 'plan.sumSite': { label: 'Site', unit: 'ea', rateCents: 500000, source: 'user', updatedAt: '2026-12-01T00:00:00Z' } } })).toBe('entered');
    const table = costSections(planCost(d), null, 'x').find((s) => s.heading === 'Cost by item')!.table!;
    expect(table.rows.every((r) => r.length === table.columns.length && String(r[6]).length > 5)).toBe(true);
    expect(table.total).toHaveLength(table.columns.length);
  });
  it('by kind of work: the same total, nothing twice, nothing left over, and what is missing is named', () => {
    for (const s of SAMPLE_DESIGNS) {
      const c = planCost(sampleDesign(s.id)!);
      const w = costByWork(c);
      expect(w.reduce((n, x) => n + (x.cents ?? 0), 0), s.id).toBe(c.totalCents);
      expect(w.find((x) => x.label === 'Other')?.where, s.id).toBeUndefined();
      expect(new Set(w.map((x) => x.label)).size).toBe(w.length);
      expect(w.every((x) => x.where.length > 5)).toBe(true);
    }
    const w = costByWork(planCost({ ...home(), costing: { interior: 'blanket' } }));
    const of = (l: string) => w.find((x) => x.label === l)!;
    expect(of('Insulation')).toMatchObject({ cents: null, where: expect.stringMatching(/^part of the interior finish/) });
    expect(of('Corrosion protection').where).toMatch(/not in the total/);
    expect(of('Taxes').where).toMatch(/enter your own sum/);
  });
  it('a rate the owner entered is no longer provisional', () => {
    const d = home();
    const was = planCost(d);
    d.allowances = { ...d.allowances, 'plan.crane': { label: 'Crane', unit: 'ea', rateCents: 90000, source: 'user', updatedAt: '2026-12-01T00:00:00Z' } };
    const c = planCost(d);
    expect(c.rows.find((r) => r.key === 'plan.crane')!.provisional).toBeUndefined();
    expect(was.provisionalCents - c.provisionalCents).toBe(132500);
    expect(costConfidence(c)).toMatch(/at rates entered in this project/);
  });
  it('percentages entered under Rates are shown apart, once, and leave the list of what is missing', () => {
    const d = home();
    const line = (id: string, category: 'overhead' | 'contingency' | 'sales-tax', percentBp: number, include = true) => ({ id, category, unit: 'percent' as const, percentBp, percentOf: category === 'sales-tax' ? ('materials' as const) : ('costs' as const), priceClass: 'allowance' as const, diy: false, include });
    d.rates = { a: line('a', 'overhead', 1500), b: line('b', 'contingency', 1000), c: line('c', 'contingency', 5000, false), t: line('t', 'sales-tax', 700) };
    const [was, c] = [planCost(home()), planCost(d)];
    expect(c.totalCents).toBe(was.totalCents);
    expect(c.added.map((x) => [x.percent, x.cents])).toEqual([[15, Math.round(c.totalCents * 0.15)], [10, Math.round(c.totalCents * 0.1)]]);
    const labels = (x: typeof c) => x.excluded.map((e) => e.label);
    expect(labels(was)).toEqual(expect.arrayContaining(['Contractor’s overhead and profit', 'A reserve for surprises', 'Sales tax']));
    expect(labels(c)).not.toContain('Contractor’s overhead and profit');
    expect(labels(c)).not.toContain('A reserve for surprises');
    expect(labels(c), 'tax on materials cannot be worked out here').toContain('Sales tax');
  });
  it('French doors outdoors are priced, those in interior walls are said to have no rate', () => {
    const d = home();
    const door = Object.values(d.entities).find((e) => e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container')!;
    const wall = Object.values(d.entities).find((e) => e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'wall')!;
    (door as { type: string }).type = 'frenchDoor';
    const out = planCost(d);
    expect(out.rows.find((r) => r.key === 'plan.doorFrench')).toMatchObject({ quantity: 1, cents: 319000, group: 'Doors and windows', weak: true });
    expect(JSON.stringify(out.excluded)).not.toContain('French');
    (wall as { type: string }).type = 'frenchDoor';
    const both = planCost(d);
    expect(both.rows.find((r) => r.key === 'plan.doorFrench')!.quantity).toBe(1);
    expect(both.excluded.find((x) => x.label === 'Doors and windows without a rate')!.what).toMatch(/French Door \(pair\) \(1 ea\)/);
  });
  it('an empty design has no total, not $0', () => {
    expect(JSON.stringify(costSections(planCost(emptyDesign()), null, 'x'))).toMatch(/no total/);
  });
  it('is in the plans and on the cover; entered prices are apart and not added', () => {
    const d = home();
    const takeoff = computeTakeoffV2(d);
    const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date('2026-12-23'), doc: d, takeoff, rooms: [], parts: ['costs'] });
    expect(r.doc.meta.find((m) => m[0] === 'Estimated cost')![1]).toMatch(/^\$[\d,]+, range \$[\d,]+ to \$[\d,]+\. Published averages, not a quote/);
    expect(r.doc.sections.map((s) => s.heading).filter((h) => h !== 'Not confirmed' && h !== 'Advice')).toEqual(['Summary', 'What is known and what is open', 'Where the project stands', 'Design health', 'What is still open', 'Corrections made', 'Estimated cost with breakdown', 'What the money is for', 'Counted, provisional and added', 'Each kind of work', 'How the interior is counted', 'The same work in two prices', 'Projected totals', 'What it comes to', 'Cost to reach each stage', 'Every part of the project', 'Cost by room', 'Hours of work', 'What can move the total most', 'Not in the total', 'Cost by item', 'What each rate includes, and its sources', 'What the home costs over the years', 'What each container gives, and what it costs']);
    for (const s of r.doc.sections.filter((x) => x.table)) for (const row of [...s.table!.rows, ...(s.table!.total ? [s.table!.total] : [])]) expect(row.length, s.heading).toBe(s.table!.columns.length);
    const e = projectEstimate({ doc: d, takeoff, prices: null, now: new Date('2026-12-23') });
    const entered = { ...e, totals: { ...e.totals, contractCents: 500000, totalCents: 500000 } };
    const s = costSections(planCost(d), entered, 'x');
    expect(s.at(-1)!.heading).toBe('From the prices entered in this project');
    expect(s.at(-1)!.paragraphs!.join(' ')).toMatch(/Do not add it/);
    expect(s[0]!.table!.total![2]).toBe(planCost(d).totalCents);
  });
  it('the owner’s own sums: missing until entered, then provisional and counted once', () => {
    const d = sampleDesign('garden-studio')!;
    const none = planCost(d);
    for (const k of OWN_SUM_KEYS) if (k !== 'plan.sumOutside') expect(none.excluded.map((x) => x.label)).toContain(OWN_SUMS[k].label);
    const own = (rateCents: number) => ({ label: 'plan.sumSite', unit: 'ea' as const, rateCents, source: 'user' as const, updatedAt: '2026-12-28T00:00:00.000Z' });
    const some = planCost({ ...d, allowances: { ...d.allowances, 'plan.sumSite': own(1_250_000) } });
    // in the place of the published price of a soil report
    expect(some.totalCents - none.totalCents).toBe(1_250_000 - 270_000);
    expect(some.provisionalCents - none.provisionalCents).toBe(1_250_000 - 270_000);
    expect(some.excluded.map((x) => x.label)).not.toContain('Soil test and site work');
    expect(some.rows.find((r) => r.key === 'plan.sumSite')).toMatchObject({ own: true, provisional: 'your own allowance' });
    // nothing entered is not nothing to pay
    const zero = planCost({ ...d, allowances: { ...d.allowances, 'plan.sumSite': own(0) } });
    expect(zero.totalCents).toBe(none.totalCents);
    expect(zero.excluded.find((x) => x.label === 'Soil test and site work')!.what).toMatch(/nobody has confirmed/);
  });
});

it('long pipe runs are named with their length, apart from the total', () => {
  const d = sampleDesign('two-bedroom')!;
  const ft = Math.round(plumbingPlan(d).pipe.filter((q) => q.system === 'drain').reduce((n, q) => n + q.lengthMm, 0) / 304.8);
  expect(ft).toBeGreaterThan(5);
  expect(JSON.stringify(planCost(d))).toContain(`and ${ft} ft of drain as drawn`);
  expect(JSON.stringify(planCost(two()))).not.toContain('Extra for long pipe runs');
});

it('an opening between containers wider than 8 ft costs what a removed wall costs: both need a beam', () => {
  const d = sampleDesign('two-bedroom')!;
  const id = Object.values(d.entities).find((e) => e.kind === 'join')!.id;
  const n = (widthMm: number | null) => {
    const { removal: _r, ...j } = d.entities[id] as Extract<Design['entities'][string], { kind: 'join' }>;
    void _r;
    const c = planCost({ ...d, entities: { ...d.entities, [id]: widthMm === null ? j : { ...j, removal: { offsetMm: 600, widthMm, sillMm: 0, headMm: 2134 } } } });
    return ['plan.wallRemoved', 'plan.cutLarge'].map((k) => c.rows.filter((r) => r.key === k).reduce((s, r) => s + r.quantity, 0));
  };
  const [walls, large] = n(null) as [number, number];
  expect(n(5000)).toEqual([walls, large]);
  expect(n(1829)).toEqual([walls - 1, large + 2]);
});

it('a removed wall is priced by its length, not all at one sum (brief of 2026-12-31, section 21)', () => {
  const walls = (d: Design) => planCost(d).rows.filter((r) => r.key === 'plan.wallRemoved');
  const d = SAMPLE_DESIGNS.map((s) => sampleDesign(s.id)!).find((x) => walls(x).length > 1)!;
  const rows = walls(d);
  const ft = (r: { label: string }) => Number(/, (\d+) ft long$/.exec(r.label)![1]);
  expect(rows.map(ft)).toEqual([...rows.map(ft)].sort((a, b) => b - a));
  for (const [i, r] of rows.entries()) {
    expect(r.lowCents).toBeLessThan(r.cents);
    expect(r.cents).toBeLessThan(r.highCents);
    if (i) expect(r.rateCents).toBeLessThan(rows[i - 1]!.rateCents);
  }
  expect(wallRemovedRate(2438)).toEqual({ low: 3000, mid: 5500, high: 8000 });
  expect(wallRemovedRate(12192).mid).toBe(14000);
  expect(wallRemovedRate(20000).mid).toBe(14000);
  // the owner's own rate is for each wall, whatever its length
  const mine = walls({ ...d, allowances: { ...d.allowances, 'plan.wallRemoved': { rateCents: 1234500, source: 'own' } as never } });
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({ rateCents: 1234500, quantity: rows.reduce((n, r) => n + r.quantity, 0), own: true });
  // its sources are named once
  expect(JSON.stringify(costSections(planCost(d), null, 'Cost')).match(/taken at 8 ft/g)).toHaveLength(1);
});

it('says that the total is incomplete, and names work that no source prices (brief of 2026-12-31, section 21)', () => {
  const d = sampleDesign('pinwheel-eight')!;
  const c = planCost(d);
  const of = (re: RegExp) => c.excluded.find((x) => re.test(x.label))?.what;
  expect(of(/rust repair/)).toMatch(/^8 containers/);
  expect(of(/while it is cut/)).toMatch(/^7 removed walls/);
  expect(of(/sealing the containers/)).toMatch(/^\d+ joints, about \d{3} ft/);
  expect(of(/courtyard/)).toMatch(/about 57\d sq ft/);
  const said = JSON.stringify(costSections(c, null, 'Cost'));
  expect(said).toContain(`This total is incomplete. ${c.excluded.filter((x) => !/^(Land|Furniture|The cost of a loan)$/.test(x.label)).length} kinds`);
  expect(c.habitableSf).toBeLessThan(c.finishedSf);
  expect(said).toContain('floor in rooms to live in');
  // none of them stands in the total as nothing
  expect(c.rows.every((r) => r.cents > 0)).toBe(true);
  // a home of one container has no joints, no removed walls and no courtyard
  const one = planCost({ ...two(), entities: { a: two().entities.a! } }).excluded.map((x) => x.label).join('; ');
  expect(one).toMatch(/rust repair/);
  expect(one).not.toMatch(/sealing the containers|while it is cut|courtyard/);
});

it('the total by kind of cost: known sums come to it, and an unknown one is never nothing (section 21)', () => {
  for (const s of SAMPLE_DESIGNS) {
    const c = planCost(sampleDesign(s.id)!);
    const xs = costBySort(c);
    for (const k of ['lowCents', 'cents', 'highCents'] as const) expect(xs.reduce((n, x) => n + (x[k] ?? 0), 0), `${s.id} ${k}`).toBe(k === 'cents' ? c.totalCents : c[k]);
    for (const x of xs) expect(x.cents === null || x.cents > 0, `${s.id} ${x.label}`).toBe(true);
    expect(xs.find((x) => x.label === 'Sales tax'), s.id).toMatchObject({ cents: null, what: 'not known: not in the total' });
    expect(xs.at(-1)!.what, s.id).toMatch(/^\d+ kinds, listed below/);
  }
  const taxed = planCost({ ...two(), allowances: { ...two().allowances, 'plan.sumTax': { rateCents: 500000, source: 'own' } as never } });
  expect(costBySort(taxed).find((x) => x.label === 'Sales tax')!.cents).toBe(500000);
}, 60_000);

describe('prices of a region (directive 2026-12-27 part 2, section 16.10)', () => {
  const at = (value: number, reference?: string): Design => ({ ...two(), conditions: { costIndexPct: { value, source: 'own', ...(reference ? { reference } : {}) } } });
  it('the averages are taken at the local index, low and high as well, and the plans say so with its source', () => {
    const [us, here] = [planCost(two()), planCost(at(120, 'Cost guide, January 2027'))];
    expect(us.region).toBeNull();
    for (const r of here.rows) {
      const was = us.rows.find((x) => x.key === r.key)!;
      expect(r.cents).toBe(Math.round(was.cents * 1.2));
      expect(r.highCents).toBe(Math.round(was.highCents * 1.2));
    }
    expect(here.totalCents).toBeGreaterThan(us.totalCents);
    expect(JSON.stringify(costSections(here, null, 'Cost'))).toMatch(/at 120% here.*Cost guide, January 2027/);
    expect(JSON.stringify(costSections(us, null, 'Cost'))).not.toMatch(/local cost index/);
  });
  it('never touches a rate the owner entered, and 100 changes nothing', () => {
    const s = new EditorStore(at(150));
    expect(s.execute(setAllowanceRate('container.40std', 300000)).ok).toBe(true);
    expect(planCost(s.doc).rows.find((r) => r.key === 'container.40std')).toMatchObject({ own: true, rateCents: 300000, cents: 600000 });
    expect(planCost(at(100)).totalCents).toBe(planCost(two()).totalCents);
  });
  it('is kept when saved', () => {
    const v = validateDesign(JSON.parse(JSON.stringify(at(90))));
    expect(v.ok && v.design.conditions?.costIndexPct?.value).toBe(90);
  });
});

describe('the total and what stands at the lot (directive of 2026-12-31, sections 22 and 24)', () => {
  const lot = (c: Record<string, string>) => {
    const d = home();
    const cost = planCost({ ...d, conditions: { ...d.conditions, ...Object.fromEntries(Object.entries(c).map(([k, value]) => [k, { value, source: 'own' as const }])) } });
    return { ...cost, keys: cost.rows.map((r) => r.key), missing: cost.excluded.map((x) => x.label) };
  };
  it('a well, a septic system and a home off the grid pay for no city connection, but for the well and the septic system', () => {
    const c = lot({ waterSupply: 'Well', sewer: 'Septic system', power: 'Off grid' });
    for (const k of ['plan.waterService', 'plan.sewerService', 'plan.electricService']) expect(c.keys).not.toContain(k);
    expect(c.keys).toEqual(expect.arrayContaining(['plan.well', 'plan.septic']));
    expect(c.missing).toContain('Electricity without the grid');
  });
  it('a main that has to be brought there is in the total as far as the connection, and the way to it is named', () => {
    const c = lot({ waterSupply: 'Public, to be extended', sewer: 'None yet', power: 'To be extended' });
    expect(c.keys).toEqual(expect.arrayContaining(['plan.waterService', 'plan.sewerService', 'plan.electricService']));
    expect(c.missing).toEqual(expect.arrayContaining(['Bringing city water to the lot', 'Bringing the city sewer to the lot', 'Bringing electricity to the lot']));
  });
  it('what is entered is no assumption, and what is not entered is called one', () => {
    const label = (c: ReturnType<typeof lot>) => c.rows.find((r) => r.key === 'plan.waterService')!.label;
    expect(label(lot({}))).toMatch(/assumed/);
    expect(label(lot({ waterSupply: 'Public, at the lot' }))).not.toMatch(/assumed/);
  });
  it('site services while it is built, insurance and the loan are named as missing', () => {
    expect(lot({}).missing).toEqual(expect.arrayContaining(['Power and water while it is built', 'Toilet while it is built', 'Fence while it is built', 'Insurance during the work', 'The cost of a loan']));
  });
  it('a wide cut-out between containers costs what the same opening in a removed wall costs', () => {
    const d = two();
    (d.entities.b as ContainerEntity).cy = 2438;
    const wide = (widthMm: number) => planCost({ ...d, entities: { ...d.entities, o: { id: 'o', kind: 'opening', type: 'cutout', levelId: (d.entities.a as ContainerEntity).levelId, hostId: 'a', side: 'S', offsetMm: 6000, widthMm, heightMm: 2032, sillMm: 0 } as never } }).rows.filter((r) => /^plan\.(cut|wallRemoved)/.test(r.key)).map((r) => [r.key, r.quantity]);
    expect(wide(3000)).toEqual([['plan.wallRemoved', 1]]);
    expect(wide(1829)).toEqual([['plan.cutLarge', 2]]);
    expect(wide(900)).toEqual([['plan.cutDoor', 2]]);
  });
});
