import { describe, expect, it } from 'vitest';
import { emptyDesign, starterRoofing, type Design, type RoofingDesign } from '@contain3r/model/v4';
import { costByWork, planCost, roofQuantities } from '../src/costs.js';

/** two 40 ft containers side by side: 40 × 16 ft of roof */
const two = (roofing?: Partial<RoofingDesign>): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40std', cx: 0, cy: 2438, rot: 0 };
  return roofing ? { ...d, roofing: { ...starterRoofing(), ...roofing } } : d;
};
const row = (d: Design, key: string) => planCost(d).rows.find((r) => r.key === key);
const roof = (d: Design, type: 'roofFlat' | 'roofPitched', widthMm: number, cx = 0): Design => ({ ...d, entities: { ...d.entities, r: { id: 'r', kind: 'outdoor', type, levelId: d.levels[0]!.id, cx, cy: 1219, rot: 0, widthMm, depthMm: 4876 } } });

describe('the roof covering in the estimate', () => {
  it('by hand: 640 sq ft at the rate of each covering', () => {
    for (const [system, key, rate] of [['tpo', 'plan.roofMembrane', 8], ['epdm', 'plan.roofMembrane', 8], ['pvc', 'plan.roofPvc', 10.5], ['standing-seam', 'plan.roofMetal', 13], ['container-upgrade', 'plan.roofCoating', 2.75]] as const) {
      const r = row(two({ system }), key)!;
      expect(r.quantity, system).toBeCloseTo(640, -0.5);
      expect(r.cents / 100, system).toBeCloseTo(r.quantity * rate, 0);
      expect(r.basis).toBe('measured');
    }
  });
  it('slope and overhang make it larger', () => {
    const flat = roofQuantities(two({})).sf;
    expect(roofQuantities(two({ config: 'shed', pitchIn12: 6 })).sf / flat).toBeCloseTo(Math.sqrt(1.25), 3);
    // 112 ft of edge, one foot out
    expect(roofQuantities(two({ overhangIn: 12 })).sf - flat).toBeCloseTo(116, 0) /* 112 ft of edge, and a square foot at each of the four corners */;
  });
  it('without a covering chosen the total is as it was, and the gap is named', () => {
    const c = planCost(two());
    expect(c.rows.some((r) => /^plan\.(roof|gutter)/.test(r.key))).toBe(false);
    expect(c.excluded.find((x) => x.label === 'Roof covering and gutters')!.what).toMatch(/no covering is chosen/);
  });
  it('a roof drawn on the plan is not paid for twice', () => {
    const all = roof(two({}), 'roofFlat', 12192);
    expect(row(all, 'plan.roofMembrane')).toBeUndefined();
    expect(row(all, 'outdoor.roofFlat')).toBeDefined();
    // the west half drawn: the other half is left
    expect(roofQuantities(roof(two({}), 'roofFlat', 6096, -3048)).sf).toBeCloseTo(320, -0.5);
  });
  it('a pitched roof of standing-seam metal is priced as metal, one of no chosen covering as before', () => {
    const metal = roof(two({ system: 'over-roof', config: 'gable', overRoofCovering: 'standing-seam' }), 'roofPitched', 12192);
    const plain = roof(two(), 'roofPitched', 12192);
    expect(row(metal, 'outdoor.roofPitched')).toBeUndefined();
    expect(row(metal, 'plan.roofMetal')!.quantity).toBeCloseTo(row(plain, 'outdoor.roofPitched')!.quantity, 5);
    expect(planCost(metal).excluded.map((x) => x.label)).toContain('Frame of the separate roof');
    // a rate of the owner's own for the drawn roof stands
    const own = { ...metal, allowances: { ...metal.allowances, 'outdoor.roofPitched': { label: 'Roof', unit: 'sf' as const, rateCents: 2000, source: 'user' as const, updatedAt: '2026-12-30T00:00:00Z' } } };
    expect(row(own, 'outdoor.roofPitched')).toMatchObject({ own: true, rateCents: 2000 });
    expect(row(own, 'plan.roofMetal')).toBeUndefined();
  });
  it('a container above takes its roof away', () => {
    const d = two({});
    const up = { ...d.levels[0]!, id: 'up', name: 'Up' };
    const tall: Design = { ...d, levels: [...d.levels, up], entities: { ...d.entities, c: { id: 'c', levelId: 'up', kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 } } };
    expect(roofQuantities(tall).sf).toBeCloseTo(640, -0.5);
  });
  it('gutters by the foot, and none when none are chosen', () => {
    expect(row(two({}), 'plan.gutter')!.quantity).toBeGreaterThan(39);
    expect(row(two({ gutters: { enabled: false } }), 'plan.gutter')).toBeUndefined();
  });
  it('the owner’s own sum for the outside takes the place of roof and gutters', () => {
    const d = two({});
    const own: Design = { ...d, allowances: { ...d.allowances, 'plan.sumOutside': { label: 'Outside', unit: 'ea', rateCents: 900_000, source: 'user', updatedAt: '2026-12-30T00:00:00Z' } } };
    const c = planCost(own);
    expect(c.rows.some((r) => /^plan\.(roof|gutter)/.test(r.key))).toBe(false);
    const bare = planCost(two());
    expect(c.rows.some((r) => r.key === 'plan.outPaint')).toBe(false);
    expect(c.totalCents).toBe(bare.totalCents - bare.rows.find((r) => r.key === 'plan.outPaint')!.cents + 900_000);
  });
  it('is a kind of work of its own, and the kinds still come to the total', () => {
    const c = planCost(two({}));
    const w = costByWork(c);
    expect(w.reduce((n, x) => n + (x.cents ?? 0), 0)).toBe(c.totalCents);
    expect(w.find((x) => x.label === 'Roof covering and gutters')!.cents).toBeGreaterThan(500_000);
    expect(w.some((x) => x.label === 'Other')).toBe(false);
  });
});
