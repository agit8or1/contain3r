import { describe, expect, it } from 'vitest';
import { drainageArrows, computeTakeoffV2, designSnapshot, roofingSurvey, roofingWarnings } from '@contain3r/engine';
import { emptyDesign, factoryRoofing, parseDesignFile, sampleDesign, serializeDesignV4, starterRoofing, validateDesign, type Design, type FactoryRoofSurvey } from '@contain3r/model/v4';
import { planCost, roofQuantities } from '../src/costs.js';
import { envelopeRemarks } from '../src/checks/surroundings.js';

const row = (n: number): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  for (let i = 0; i < n; i++) d.entities[`c${i}`] = { id: `c${i}`, kind: 'container', levelId, spec: '40hc', cx: 0, cy: i * 2438, rot: 0, label: `C${i + 1}` };
  return d;
};
const kept = (d: Design, surveys?: Record<string, FactoryRoofSurvey>): Design => ({ ...d, roofing: { ...factoryRoofing(), ...(surveys ? { surveys } : {}) } });
const source = 'owner, after rain';
const rules = (d: Design) => envelopeRemarks(d).map((x) => x.rule);
const codes = (d: Design) => roofingWarnings(d).map((x) => x.code);

describe('original factory roofs kept (R3 directive, sections 16, 81 and 98)', () => {
  it('is a roof choice: one container, two beside each other, a courtyard of containers', () => {
    for (const d of [row(1), row(2), sampleDesign('courtyard')!]) {
      if (!d) continue;
      const none = { ...d };
      delete none.roofing;
      expect(rules(none)).toContain('roof.none');
      const k = kept(d);
      expect(rules(k)).not.toContain('roof.none');
      expect(validateDesign(JSON.parse(JSON.stringify(k))).ok).toBe(true);
      // nothing that a new covering would need is asked for
      for (const c of ['uplift', 'ponding', 'min-slope', 'no-gutters', 'overflow'] as const) expect(codes(k), c).not.toContain(c);
    }
  });
  it('no second roof is priced, and the looking over and the seams are named as not priced', () => {
    const k = kept(row(2));
    expect(roofQuantities(k)).toMatchObject({ sf: 0, gutterFt: 0 });
    const e = planCost(k);
    expect(e.rows.some((r) => /^plan\.(roof|gutter)/.test(r.key))).toBe(false);
    expect(JSON.stringify(e)).toMatch(/no new roof is charged for 2 roofs/);
    const items = computeTakeoffV2(k).records.map((r) => r.itemKey);
    expect(items).toContain('roof.area-factory');
    expect(items.some((i) => /^roof\.(membrane|panel|edge|insulation|coated|uplift|not-designed)|coating\.(roof|elastomeric)|roofing\.container-drainage/.test(i))).toBe(false);
    // the seam between the two is still there to be sealed
    expect(items).toContain('sealant.roof-seam');
  });
  it('drainage nobody has looked at stays unknown: said once, no arrow, no warning that it fails', () => {
    const k = kept(row(3));
    expect(drainageArrows(k)).toEqual([]);
    const w = roofingWarnings(k).filter((x) => x.code === 'factory-unknown');
    expect(w).toHaveLength(2);
    expect(w[0]!.message).toContain('all 3 roofs');
    expect(envelopeRemarks(k).filter((x) => x.rule === 'roof.factory-unknown').map((x) => x.severity)).toEqual(['missing', 'missing']);
    expect(roofingWarnings(k).some((x) => x.severity === 'warning')).toBe(false);
  });
  it('running off over a free edge is a way to drain', () => {
    const k = kept(row(1), { c0: { water: 'minY', slopeIn12: 0.1, condition: 'sound', source } });
    expect(drainageArrows(k).map((a) => [a.side, a.bad])).toEqual([['minY', false]]);
    expect(roofingWarnings(k).map((x) => [x.code, x.severity])).toEqual([['no-gutters', 'info']]);
  });
  it('a known low spot, standing water, a blocked way off and damage are said with who saw them', () => {
    const k = kept(row(4), { c0: { water: 'sides', lowSpotIn: 0.5, source }, c1: { water: 'stands', lowSpotIn: 1, source }, c2: { water: 'blocked', source }, c3: { condition: 'replace', source } });
    const w = roofingWarnings(k).filter((x) => x.severity === 'warning' && x.code.startsWith('factory'));
    expect(w.map((x) => [x.containerId, x.code])).toEqual([['c0', 'factory-water'], ['c1', 'factory-water'], ['c2', 'factory-water'], ['c3', 'factory-condition']]);
    for (const x of w) expect(x.message).toContain(source);
  });
  it('water led to the neighbour or into a courtyard is still warned about', () => {
    expect(codes(kept(row(2), { c0: { water: 'maxY', source }, c1: { water: 'minY', source } }))).toContain('valley');
  });
  it('gutters asked for on an unsurveyed roof are measured, not counted as none', () => {
    const k = kept(row(1));
    k.roofing!.gutters = { enabled: true };
    expect(roofQuantities(k).gutterFt).toBeGreaterThan(39);
    expect(drainageArrows(k)).toEqual([]);
  });
  it('the roof area is the same whatever roof is chosen, and the floor too', () => {
    for (const d of [row(2), sampleDesign('two-bedroom')!]) {
      const a = kept(d);
      const b: Design = { ...d, roofing: starterRoofing() };
      expect(roofingSurvey(a)!.planSf).toBeCloseTo(roofingSurvey(b)!.planSf, 6);
      expect(designSnapshot(a).total).toEqual(designSnapshot(b).total);
    }
  });
  it('is saved and read back, and an entry without a source is turned away', () => {
    const k = kept(row(1), { c0: { water: 'sides', source } });
    const r = parseDesignFile(serializeDesignV4(k));
    expect(r.ok && r.design.roofing).toEqual(k.roofing);
    const bad = JSON.parse(JSON.stringify(k));
    delete bad.roofing.surveys.c0.source;
    const v = validateDesign(bad);
    expect(v.ok && v.design.roofing).toBeUndefined();
  });
});
