/** The joints between container roofs (directive of 2027-01-01, section 20). */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, roofJoints, steelMoves } from '@contain3r/engine';
import { roofSurvey } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, emptyDesign, factoryRoofing, sampleDesign, starterRoofing, type Design } from '@contain3r/model/v4';
import { buildPlans } from '../src/index.js';

const at = (boxes: [string, number, number, 0 | 90, number?][]): Design => {
  const d = emptyDesign();
  if (boxes.some((b) => b[4])) d.levels.push({ ...d.levels[0]!, id: 'up', name: 'Up' });
  for (const [id, cx, cy, rot, level] of boxes) d.entities[id] = { id, kind: 'container', levelId: d.levels[level ?? 0]!.id, spec: '40hc', cx, cy, rot } as never;
  return d;
};
const [L, W] = [12192, 2438];

describe('joints between container roofs', () => {
  it('side by side, end to end, and the end of one against the side of the other, each once', () => {
    expect(roofJoints(at([['a', 0, 0, 0], ['b', 0, W, 0]])).joints).toMatchObject([{ kind: 'side', lengthMm: L, offset: false, between: ['a', 'b'] }]);
    expect(roofJoints(at([['a', 0, 0, 0], ['b', 2000, W, 0]])).joints).toMatchObject([{ kind: 'side', lengthMm: L - 2000, offset: true }]);
    expect(roofJoints(at([['a', 0, 0, 0], ['b', L, 0, 0]])).joints).toMatchObject([{ kind: 'end', lengthMm: W, offset: false }]);
    expect(roofJoints(at([['a', 0, 0, 0], ['b', 0, (L + W) / 2, 90]])).joints).toMatchObject([{ kind: 'tee', lengthMm: W, offset: false }]);
    expect(roofJoints(at([['a', 0, 0, 0], ['b', 0, 9000, 0]])).joints).toEqual([]);
  });
  it('four containers at one point are one corner', () => {
    const { joints, corners } = roofJoints(at([['a', 0, 0, 0], ['b', L, 0, 0], ['c', 0, W, 0], ['d', L, W, 0]]));
    expect(joints.map((j) => j.kind).sort()).toEqual(['end', 'end', 'side', 'side']);
    expect(corners).toHaveLength(1);
    expect(corners[0]!.containers.sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('the wall of an upper container on a roof below is a joint of its own, and a roof under it is none', () => {
    const { joints } = roofJoints(at([['a', 0, 0, 0], ['b', 0, W, 0], ['u', 0, 0, 0, 1]]));
    expect(joints).toMatchObject([{ kind: 'wall', between: ['b', 'u'], lengthMm: L, stepMm: 2896 }]);
  });
  it('rain: not known for an original roof nobody has seen, and known once one runs to the joint', () => {
    const d = { ...at([['a', 0, 0, 0], ['b', 0, W, 0]]), roofing: factoryRoofing() };
    expect(roofJoints(d).joints[0]!.takesWater).toBeNull();
    const seen = (a: 'minY' | 'maxY') => ({ ...d, roofing: { ...d.roofing, surveys: { a: { water: a, source: 'owner' }, b: { water: 'maxY', source: 'owner' } } } }) as Design;
    expect(roofJoints(seen('maxY')).joints[0]!.takesWater).toBe(true);
    expect(roofJoints(seen('minY')).joints[0]!.takesWater).toBe(false);
  });
  it('what closes it is what was entered: nothing for original roofs, the new roof where one lies over them', () => {
    const d = at([['a', 0, 0, 0], ['b', 0, W, 0]]);
    expect(roofJoints({ ...d, roofing: factoryRoofing() }).joints[0]!.closed).toBeNull();
    expect(roofJoints({ ...d, roofing: { ...starterRoofing(), system: 'tpo' } }).joints[0]!.closed).toMatch(/^under the new roof/);
  });
  it('steel of 40 ft moves about 5/16 in over 100 °F', () => expect(steelMoves(L) / 25.4).toBeCloseTo(0.312, 3));
  it('every sample: the seams add up to those of the roof survey, and the plans list each mark once', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = s.build();
      const { joints } = roofJoints(d);
      const twice = roofSurvey(d).parts.flatMap((p) => p.edges).filter((e) => e.against === 'roof').reduce((n, e) => n + e.lengthMm, 0);
      expect(joints.filter((j) => j.kind !== 'wall').reduce((n, j) => n + j.lengthMm, 0), s.id).toBeCloseTo(twice / 2, 0);
      expect(new Set(joints.map((j) => j.id)).size, s.id).toBe(joints.length);
    }
    const d = { ...sampleDesign('pinwheel-eight', new Date(0))!, roofing: factoryRoofing() };
    const doc = buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2027-01-01'), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['roof'] }).doc;
    const t = doc.sections.find((x) => x.heading === 'Joints between the container roofs')!;
    expect(t.table!.rows.map((r) => r[0])).toEqual(roofJoints(d).joints.map((j) => j.mark));
    expect(t.paragraphs!.join(' ')).toContain('For none of them is a material entered');
    if (process.env.SHOW) console.log(t.paragraphs!.join('\n'), '\n' + t.table!.rows.map((r) => r.join(' | ')).join('\n'));
  }, 60000);
});
