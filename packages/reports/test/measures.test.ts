/** One measurement, one figure, wherever it is shown (cost directive, section 70). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { envelope, roofSurvey } from '@contain3r/geometry';
import { designSnapshot, floorClasses } from '@contain3r/engine';
import { planCost } from '../src/index.js';
import { roofQuantities } from '../src/costs.js';
import { buildingShape } from '../src/shape.js';
import { floorAccount } from '../src/space/account.js';
import { bathroomsText } from '../src/checks/counts.js';

const SF = 92903.04;
const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);
describe.each(SAMPLE_DESIGNS.map((s) => s.id))('%s', (id) => {
  it('every place that measures the home finds the same', () => {
    const d = sampleDesign(id, new Date(0))!;
    const [s, c, shape] = [designSnapshot(d), planCost(d), buildingShape(d)!];
    const t = s.total;
    const env = d.levels.map((l) => envelope(d, l.id));
    const same = (what: string, a: number, b: number) => expect(Math.abs(a - b) / SF, `${what}: ${(a / SF).toFixed(1)} and ${(b / SF).toFixed(1)} sq ft`).toBeLessThan(0.5);
    same('gross floor, areas and outline', t.grossMm2, sum(env.map((e) => e.grossMm2)));
    same('gross floor, areas and estimate', t.grossMm2, c.grossSf * SF);
    same('finished floor, areas and estimate', t.finishedMm2, c.finishedSf * SF);
    same('finished floor, rooms and total', sum(s.rooms.map((r) => r.usableMm2)), t.finishedMm2);
    same('finished floor, kinds of use and total', sum(s.rooms.flatMap((r) => Object.values(floorClasses(r)))), t.finishedMm2);
    same('gross floor and its parts', t.finishedMm2 + t.shellMm2 + t.partitionMm2 + t.stairVoidMm2, t.grossMm2);
    same('outside walls, shape and outline', shape.wallMm2, sum(env.map((e) => e.exposedWallMm2)));
    // a storey that stands out past the one below has roof, and covers ground, beyond the footprint of the lowest
    same('roof and ground covered', shape.roofMm2, t.groundMm2);
    same('roof, shape and roof plan', shape.roofMm2, sum(roofSurvey(d).parts.map((p) => p.planMm2)));
    const q = roofQuantities(d);
    if (q.sf > 0) same('roof, shape and estimate', shape.roofMm2, q.parts.plan * SF);
    const a = floorAccount(d).at(-1);
    if (a) {
      same('finished floor, use of the floor', sum(Object.values(a.uses)), t.finishedMm2);
      same('floor under furniture', a.furnitureMm2, t.furnishedMm2);
      // the account takes stairs, closets and spare floor out of the halls: never more than the whole rooms
      expect(a.uses.hall + a.uses.through).toBeLessThanOrEqual(t.circulationMm2 + 0.5 * SF);
    }
    expect(sum(c.rows.map((r) => r.cents))).toBe(c.totalCents);
    expect(sum(c.groups.map((g) => g.cents))).toBe(c.totalCents);
  });
});
describe('half bathrooms', () => {
  const found = SAMPLE_DESIGNS.map((s) => sampleDesign(s.id, new Date(0))!).find((d) => designSnapshot(d).rooms.some((r) => r.name.startsWith('Half bathroom')))!;
  it('are told apart from full ones', () => expect(bathroomsText(designSnapshot(found))).toMatch(/\d half/));
  it('cost the same under another name', () => {
    const r = designSnapshot(found).rooms.find((x) => x.name.startsWith('Half bathroom'))!;
    const named: Design = { ...found, spaces: { ...found.spaces, [r.key]: { ...found.spaces[r.key], use: 'bathroom', name: 'Powder room' } } };
    expect(designSnapshot(named).rooms.find((x) => x.key === r.key)!.name).toBe('Powder room');
    const rough = (d: Design) => planCost(d).rows.filter((x) => /^plan\.rough/.test(x.key)).map((x) => [x.key, x.cents]);
    expect(rough(named)).toEqual(rough(found));
  });
});
