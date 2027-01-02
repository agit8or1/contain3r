import { describe, expect, it } from 'vitest';
import { emptyDesign, emptyStructure, sampleDesign, starterWeatherproofing, wizardDesign, type Design } from '@contain3r/model/v4';
import { CONSTRUCTION_LAYER_IDS, LAYER_PRESETS, computeTakeoffV2, constructionLayers, partCost, plumbingPlan, projectEstimate, withElectrical, withHvac, type ConstructionLayer } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-22T12:00:00Z');
function design(): Design {
  const d = emptyDesign('pair', NOW);
  const L = d.levels[0]!.id;
  d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
  d.entities.o = { id: 'o', kind: 'opening', type: 'window', levelId: L, hostId: 'a', side: 'N', offsetMm: 3000, widthMm: 900, heightMm: 1200, sillMm: 900 };
  d.entities.w = { id: 'w', kind: 'wall', type: 'interior', levelId: L, x1: 2000, y1: -1219, x2: 2000, y2: 1219, thicknessMm: 102 };
  d.weatherproofing = starterWeatherproofing();
  d.structure = emptyStructure();
  d.structure.members.h = { id: 'h', elementId: 'j', role: 'header', count: 1, perWall: true, location: 'shop' } as never;
  d.structure.connections.c = { id: 'c', elementId: 'j', category: 'opening-reinforcement', method: 'gmaw', location: 'site', basis: 'detail', joints: 4 };
  return d;
}
const parts = (d: Design) => constructionLayers(d, computeTakeoffV2(d), d.levels.map((_, i) => i * 2896));
const of = (d: Design, l: ConstructionLayer) => parts(d).filter((p) => p.layer === l);

describe('construction layers', () => {
  it('an empty design has none', () => expect(parts(emptyDesign('x', NOW))).toEqual([]));

  it('puts the removed steel where the join cuts both walls', () => {
    const cut = of(design(), 'removed').find((p) => p.entityIds.includes('j'))!;
    expect(cut.boxes).toHaveLength(2);
    for (const b of cut.boxes) {
      expect(b.cx).toBeCloseTo(0, 0);
      expect(b.hx * 2).toBeCloseTo(12 * FT, 0);
      expect(Math.abs(b.cy - 1219)).toBeLessThan(60);
    }
    expect(cut.recordIds.length).toBeGreaterThan(0);
    expect(cut.details.join(' ')).toContain('licensed engineer');
  });

  it('shows the header over the opening, welds at its corners, and says a missing section is missing', () => {
    const d = design();
    const [beam] = of(d, 'beams');
    const cut = of(d, 'removed').find((p) => p.entityIds.includes('j'))!;
    expect(beam!.boxes.every((b) => b.z0 >= Math.max(...cut.boxes.map((c) => c.z1)) - 1)).toBe(true);
    expect(beam!.details).toContain('No section entered.');
    expect(of(d, 'welds')[0]!.boxes).toHaveLength(8);
    expect(of(d, 'warnings').length).toBeGreaterThan(0);
  });

  it('flashing goes round the window in its wall; the inner wall is framing; the shared wall is a sealed joint', () => {
    const d = design();
    const f = of(d, 'flashing').find((p) => p.entityIds.includes('o'))!;
    expect(f.boxes).toHaveLength(4);
    expect(f.boxes.every((b) => Math.abs(b.cy + 1219) < 80 && Math.abs(b.cx - (3000 - 6096)) < 600)).toBe(true);
    expect(of(d, 'framing').map((p) => p.entityIds[0])).toEqual(['w']);
    expect(of(d, 'waterproofing')).toHaveLength(1);
  });

  it('every preset names real layers; every part has a unique id, a level and valid boxes', () => {
    for (const p of Object.values(LAYER_PRESETS)) for (const l of p.layers) expect(CONSTRUCTION_LAYER_IDS).toContain(l);
    const d = wizardDesign({ bedrooms: 3, storeys: 2 }, NOW);
    const all = parts(d);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) {
      expect(d.levels.some((l) => l.id === p.levelId)).toBe(true);
      for (const b of p.boxes) {
        expect(Object.values(b).every(Number.isFinite)).toBe(true);
        expect(b.hx > 0 && b.hy > 0 && b.z1 > b.z0, p.id).toBe(true);
      }
    }
  });

  it('a part’s cost is its share by quantity, never more than the item; without prices there is none', () => {
    const d = wizardDesign({ bedrooms: 2 }, NOW);
    const t = computeTakeoffV2(d);
    const est = projectEstimate({ doc: d, takeoff: t, prices: null, now: NOW });
    const all = constructionLayers(d, t, [0]);
    const spent = new Map<string, number>();
    for (const p of all.filter((x) => x.layer === 'removed'))
      for (const i of partCost(p, t, est).items) spent.set(i.itemKey, (spent.get(i.itemKey) ?? 0) + (i.cents ?? 0));
    for (const [k, c] of spent) expect(c).toBeLessThanOrEqual((est.lines.find((l) => l.itemKey === k)?.totalCents ?? 0) + 60);
    // priced by hand: half the quantity, half the money
    const rec = t.records.find((r) => r.required !== null && r.required > 0)!;
    const item = t.items.find((i) => i.itemKey === rec.itemKey)!;
    const c = partCost({ recordIds: [rec.id] }, t, { lines: [{ itemKey: rec.itemKey, status: 'priced', totalCents: 10_000 } as never] });
    expect(c.cents).toBe(Math.round((10_000 * rec.required!) / item.required!));
    expect(partCost({ recordIds: [rec.id] }, t, { lines: [{ itemKey: rec.itemKey, status: 'unpriced', totalCents: 0 } as never] })).toMatchObject({ cents: 0, unpriced: 1 });
  });

  it('water, drains, air and cables of a finished home are where the sheets draw them, drains falling under the frame', () => {
    const d = sampleDesign('townhouse', NOW)!;
    const full = withHvac(withElectrical(d));
    const all = parts(full);
    const plan = plumbingPlan(full);
    for (const l of ['water', 'drains', 'air', 'cables'] as const) expect(all.filter((p) => p.layer === l).length, l).toBeGreaterThan(0);
    expect(all.filter((p) => p.layer === 'drains')).toHaveLength(plan.runs.filter((r) => r.system === 'drain' && r.pts.length > 1).length);
    const low = all.filter((p) => p.layer === 'drains' && p.levelId === full.levels[0]!.id).flatMap((p) => p.boxes);
    const deepest = Math.max(...plan.runs.flatMap((r) => (r.levelId === full.levels[0]!.id && r.belowMm ? [r.belowMm.from, r.belowMm.to] : [])));
    expect(Math.min(...low.map((b) => b.z0))).toBeLessThan(0);
    expect(Math.min(...low.map((b) => b.z0))).toBeGreaterThanOrEqual(-deepest - 1);
    for (const p of all.filter((q) => q.layer === 'cables')) for (const b of p.boxes) expect([b.cx, b.cy, b.hx, b.z0].every(Number.isFinite)).toBe(true);
  });
});
