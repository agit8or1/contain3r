/** The outdoor unit keeps out of the afternoon sun where it is hot (directive 2026-12-27 part 2, section 10.8). */
import { describe, expect, it } from 'vitest';
import { presetDesign, sampleDesign, type Climate, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { hvacPlan, withHvac } from '../src/index.js';

const unit = (climate: Climate | null, facingDeg: number | null): { faces: number | null; design: Design } => {
  const d = sampleDesign('two-bedroom', new Date(0))!;
  d.insulation = { ...presetDesign('B'), ...(climate ? { climate } : {}) };
  if (!climate) delete d.insulation.climate;
  if (facingDeg !== null) d.conditions = { facingDeg: { value: facingDeg, source: 'own' } };
  const design = withHvac(d);
  const e = Object.values(design.entities).find((x): x is DeviceEntity => x.kind === 'device' && x.type === 'heatPump')!;
  return { faces: facingDeg === null ? null : (facingDeg + e.rot) % 360, design };
};
const place = (d: Design) => { const e = Object.values(d.entities).find((x): x is DeviceEntity => x.kind === 'device' && x.type === 'heatPump')!; return [e.cx, e.cy, e.rot]; };

describe('where the outdoor unit stands', () => {
  it('in a hot climate on a side without afternoon sun, whichever way the home is turned', () => {
    for (const deg of [0, 90, 180, 270]) {
      const { faces } = unit('hot-humid', deg);
      expect(faces! < 157.5 || faces! > 315, `${deg}: faces ${faces}`).toBe(true);
    }
  });
  it('without a climate, a direction, or where it is cold, the shortest line set decides', () => {
    const plain = place(unit(null, null).design);
    expect(place(unit('hot-humid', null).design)).toEqual(plain);
    expect(place(unit('cold', 180).design)).toEqual(plain);
    expect(place(unit(null, 180).design)).toEqual(plain);
  });
  it('shade is not bought with a long line set', () => {
    const line = (d: Design) => hvacPlan(d).totals.find((t) => t.system === 'lineset')!.lengthMm;
    const plain = line(unit(null, null).design);
    const heads = Object.values(unit(null, null).design.entities).filter((e) => e.kind === 'device' && e.type === 'miniSplit').length;
    for (const deg of [0, 90, 180, 270]) expect(line(unit('hot-humid', deg).design)).toBeLessThan(plain + heads * 4000 * 2.2);
  });
});
