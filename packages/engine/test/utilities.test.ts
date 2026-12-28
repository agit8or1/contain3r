/** Where utilities come to the home (directive section 7). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { outsideNear, utilityEntries, withElectrical } from '../src/index.js';

describe('utility entries', () => {
  it('lie outside every container of the ground floor, close to its walls', () => {
    for (const x of SAMPLE_DESIGNS) {
      const d = withElectrical(sampleDesign(x.id)!);
      const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === d.levels[0]!.id ? [containerRect(e)] : []));
      const power = utilityEntries(d).find((u) => u.utility === 'power')!;
      expect(power.at, x.id).not.toBeNull();
      const away = Math.min(...boxes.map((r) => Math.hypot(Math.max(r.minX - power.at!.x, 0, power.at!.x - r.maxX), Math.max(r.minY - power.at!.y, 0, power.at!.y - r.maxY))));
      expect(away, x.id).toBeCloseTo(150, 0);
    }
  });
  it('a panel on the wall between two containers is fed from outside, not from the joint', () => {
    const boxes = [{ minX: 0, minY: 0, maxX: 12000, maxY: 2438 }, { minX: 0, minY: 2438, maxX: 12000, maxY: 4876 }];
    const p = outsideNear(boxes, { x: 6000, y: 2400 })!;
    expect(p.y === -150 || p.y === 4876 + 150).toBe(true);
  });
  it('says what is not known: no panel, nothing entered for the lot, gas without a place', () => {
    const d = sampleDesign('two-bedroom')!;
    expect(utilityEntries(d).find((u) => u.utility === 'power')).toMatchObject({ at: null, lot: null });
    const g = { ...d, energy: { water: 'gas' as const }, conditions: { sewer: { value: 'Septic system', source: 'own' as const } } };
    expect(utilityEntries(g).map((u) => [u.utility, u.lot, !!u.at])).toEqual([['water', null, true], ['drain', 'Septic system', true], ['power', null, false], ['gas', null, false]]);
  });
});
