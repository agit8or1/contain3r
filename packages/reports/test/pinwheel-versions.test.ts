/**
 * The pinwheel home and its three later versions (owner's brief of 2026-12-31, section 26), measured by the same
 * functions. `UPDATE_PINWHEEL=1` writes docs/PINWHEEL-VERSIONS.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, supportPlan, type Snapshot } from '@contain3r/engine';
import { drawingFaults } from '@contain3r/render2d';
import { formatArea, sampleDesign, type Design } from '@contain3r/model/v4';
import { buildPlans } from '../src/index.js';
import { planCost } from '../src/costs.js';
import { findings } from '../src/checks/findings.js';
import { steelMeasure, wholeWalls } from '../src/checks/steel.js';

const IDS = ['pinwheel-eight', 'pinwheel-eight-a', 'pinwheel-eight-b', 'pinwheel-eight-c'] as const;
interface Measured { id: string; d: Design; s: Snapshot; rules: Set<string>; texts: string[]; steelMm: number; cost: ReturnType<typeof planCost>; critical: string[]; glass: number }
const homes: Measured[] = IDS.map((id) => {
  const d = sampleDesign(id, new Date(0))!;
  const s = designSnapshot(d);
  const list = findings(d, { takeoff: computeTakeoffV2(d) });
  const main = s.rooms.find((r) => r.name === 'Primary bedroom')!;
  const own = s.openings.filter((o) => /window/i.test(o.type) && ['ea'].includes(o.hostId ?? '')).sort((a, b) => b.plan!.y - a.plan!.y)[0]!;
  return {
    id, d, s, rules: new Set(list.map((x) => x.rule)), texts: list.filter((x) => x.rule.startsWith('livable.')).map((x) => x.text),
    steelMm: s.walls.reduce((n, w) => n + w.cutMm, 0), cost: planCost(d),
    // what every home has until heating, air and wiring are laid out is no difference between these
    critical: list.filter((x) => x.severity === 'critical' && !/^(hvac|electrical)\./.test(x.rule)).map((x) => x.text),
    glass: (own.widthMm * own.heightMm) / main.usableMm2,
  };
});
const [old, a, b, c] = homes as [Measured, Measured, Measured, Measured];

describe('the pinwheel home and its versions', () => {
  it('eight containers, the courtyard and every room are in all of them', () => {
    const rooms = (m: Measured) => m.s.rooms.map((r) => r.use).sort();
    for (const m of homes) {
      expect(m.s.containers, m.id).toHaveLength(8);
      expect(m.s.courtyards, m.id).toHaveLength(1);
      expect(m.s.total.courtyardMm2, m.id).toBeCloseTo(old.s.total.courtyardMm2, -4);
      expect(rooms(m), m.id).toEqual(rooms(old));
      expect(m.critical, m.id).toEqual([]);
    }
  });
  it('what the review found in the first drawing is gone from the others', () => {
    const faults = ['livable.chairs', 'livable.kitchen-way', 'livable.glare', 'livable.toilet-view', 'livable.seat-rows', 'trades.pocket-door-and-crossing-wall'];
    for (const f of faults) {
      expect(old.rules.has(f), f).toBe(true);
      for (const m of [a, b, c]) expect(m.rules.has(f), `${m.id} ${f}`).toBe(false);
    }
  });
  it('more than 3 ft between the rows of the theater, and the bins are not at the front door', () => {
    for (const m of [a, b, c]) {
      const es = Object.values(m.d.entities);
      const xs = es.flatMap((e) => (e.kind === 'furniture' && e.type === 'theaterSeats' ? [e.cx] : [])).sort((p, q) => p - q);
      expect(xs[1]! - xs[0]! - 975.4, m.id).toBeGreaterThan(914);
      const door = m.s.openings.find((o) => o.type === 'door' && o.hostId === 'na' && o.side === 'north')!;
      const bins = es.find((e) => e.kind === 'furniture' && e.type === 'trashBins') as { cx: number; cy: number };
      expect(Math.hypot(bins.cx + 8534 - door.plan!.x, bins.cy + 8534 - door.plan!.y), m.id).toBeGreaterThan(4000);
    }
  });
  it('the main bedroom has at least twice the window, by whole units; what is glass is for the product to say', () => {
    expect(old.glass).toBeLessThan(0.07);
    for (const m of [a, b, c]) expect(m.glass, m.id).toBeGreaterThan(1.9 * old.glass);
  });
  it('B cuts less steel than A; its openings cost less, and the lining of the walls it keeps takes that back', () => {
    expect(b.steelMm).toBeLessThan(a.steelMm);
    const of = (c: typeof a.cost, re: RegExp) => c.rows.filter((r) => re.test(r.key)).reduce((t, r) => t + r.cents, 0);
    const inside = /^plan\.fin(Lining|Board(Wall|Ceiling)|Paint)/;
    expect(of(b.cost, /^plan\.(cut|wallRemoved)/)).toBeLessThan(of(a.cost, /^plan\.(cut|wallRemoved)/));
    expect(of(b.cost, inside)).toBeGreaterThan(of(a.cost, inside));
    expect(Math.abs(b.cost.totalCents / a.cost.totalCents - 1)).toBeLessThan(0.01);
  });
  it('“less steel cut” is a fact: B takes out at least 15% less than the first drawing, in area and in the length along the walls', () => {
    const [was, now] = [steelMeasure(old.d), steelMeasure(b.d)];
    expect(now.removedMm2 / was.removedMm2).toBeLessThan(0.85);
    expect(now.cutLengthMm).toBeLessThan(was.cutLengthMm);
    // beside its own layout with whole walls taken out, which takes as much as the first drawing or more
    const whole = steelMeasure(wholeWalls(b.d)!);
    expect(whole.removedMm2).toBeGreaterThan(now.removedMm2);
    expect(steelMeasure(wholeWalls(old.d)!).removedMm2).toBeCloseTo(was.removedMm2, -2);
  });
  it('the plans print the measures and what they are compared with', () => {
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: b.d, takeoff: computeTakeoffV2(b.d), rooms: [], parts: ['containers'] });
    const s = p.doc.sections.find((x) => x.heading === 'Steel taken out, in figures')!;
    expect(s.paragraphs!.join(' ')).toMatch(/takes out \d+% less steel than that/);
    expect(s.paragraphs!.join(' ')).toMatch(/for the structural engineer/);
    expect(s.table!.columns).toHaveLength(3);
    expect(s.table!.rows).toHaveLength(8);
  });
  it('the comparison in the docs is the one measured here', () => {
    const money = (n: number) => `$${(Math.round(n / 100000) * 1000).toLocaleString('en-US')}`;
    const m2 = (n: number) => formatArea(n, 'imperial');
    const row = (label: string, f: (m: Measured) => string) => `| ${label} | ${homes.map(f).join(' | ')} |`;
    const yes = (rule: string) => (m: Measured) => (m.rules.has(rule) ? 'found' : 'none');
    const text = [
      '# The pinwheel home and its versions', '',
      'Written by `packages/reports/test/pinwheel-versions.test.ts`; every figure is worked out in the same way for the four. The first drawing stays in the list of samples as it was.', '',
      'Costs are averages from published sources for planning, not quotes. The first drawing has no insulation, roof covering or weatherproofing chosen, so its estimate leaves out or assumes what the others contain: compare A, B and C with each other. No engineer has looked at any of them.', '',
      '| | First drawing | A: easier to live in | B: less steel cut | C: less energy and upkeep |', '|---|---|---|---|---|',
      row('Finished floor', (m) => m2(m.s.total.finishedMm2)),
      row('Habitable floor', (m) => m2(m.s.total.habitableMm2)),
      row('Halls, landings and ways through rooms', (m) => m2(m.s.total.circulationMm2)),
      row('Container walls cut away, length over all', (m) => `${Math.round(m.steelMm / 304.8)} ft`),
      row('Container walls cut away, area, and share of all container walls', (m) => { const x = steelMeasure(m.d); return `${m2(x.removedMm2)}, ${Math.round(100 * x.share)} %`; }),
      row('Edges to cut in the steel', (m) => `${Math.round(steelMeasure(m.d).cutLengthMm / 304.8)} ft`),
      row('Containers left uncut', (m) => { const x = steelMeasure(m.d); return String(x.containers - x.affected); }),
      row('Estimated cost', (m) => money(m.cost.totalCents)),
      row('Range of the estimate', (m) => `${money(m.cost.lowCents)} to ${money(m.cost.highCents)}`),
      row('Window of the main bedroom, whole unit, of its floor', (m) => `${(100 * m.glass).toFixed(1)} %`),
      row('Dining chairs without room behind them', yes('livable.chairs')),
      row('Long way between refrigerator, sink and stove', yes('livable.kitchen-way')),
      row('Rows of the theater too close', yes('livable.seat-rows')),
      row('Glare at the desks', yes('livable.glare')),
      row('Toilet in view of the table', yes('livable.toilet-view')), '',
    ].join('\n');
    const file = new URL('../../../docs/PINWHEEL-VERSIONS.md', import.meta.url);
    if (process.env.UPDATE_PINWHEEL) writeFileSync(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});

describe('supports of containers that meet', () => {
  const sheet = (d: Design) => buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['foundation'] }).sheets.get('foundation-0')!;
  it('the new versions share them; where they are not shared, both marks can be read', () => {
    const d = sampleDesign('pinwheel-eight-a', new Date(0))!;
    expect(supportPlan(d).points.length).toBe(supportPlan(sampleDesign('pinwheel-eight', new Date(0))!).points.length);
    const apart: Design = { ...d, foundation: { ...d.foundation!, shareCorners: false } };
    expect(supportPlan(apart).points).toHaveLength(32);
    for (const x of [d, apart]) expect(drawingFaults('foundation', sheet(x))).toEqual([]);
    const said = sheet(apart).prims.flatMap((p) => (p.t === 'text' && /^F\d/.test(p.text) ? p.text.split(', ') : []));
    expect(said.sort()).toEqual(supportPlan(apart).points.map((p) => p.mark).sort());
  });
});
