/** Machines, pipes and the price of quieter walls (cost directive, section 54). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { UNIT_NEAR_MM, designSnapshot, noiseSources, soundSurvey } from '@contain3r/engine';
import { finishHome, quietWays } from '../src/index.js';

const homes = SAMPLE_DESIGNS.map((s) => [s.id, sampleDesign(s.id, new Date(0))!] as const);
describe('machines and pipes near bedrooms', () => {
  it('names only what is near a bedroom that is drawn, without a loudness', () => {
    let n = 0;
    for (const [id, d] of homes) {
      const names = new Set(designSnapshot(d).rooms.map((r) => r.name));
      for (const x of noiseSources(d)) {
        n++;
        expect(names.has(x.room), id).toBe(true);
        expect(x.distanceMm).toBeLessThanOrEqual(UNIT_NEAR_MM);
        expect(`${x.text}${x.help}`).not.toMatch(/\bdB|STC|IIC/);
      }
    }
    expect(n).toBeGreaterThan(0);
  });
  it('drains over a ceiling are only named where there is a floor above', () => {
    for (const [id, d] of homes) if (d.levels.length === 1) expect(noiseSources(d).some((x) => x.what === 'drain'), id).toBe(false);
    expect(homes.some(([, d]) => noiseSources(d).some((x) => x.what === 'drain'))).toBe(true);
  });
  it('an outdoor unit moved away is no longer named', () => {
    const d = finishHome(structuredClone(sampleDesign('two-bedroom', new Date(0))!), { electrical: true, hvac: true, space: false }).design;
    const far: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([k, e]) => [k, e.kind === 'device' && e.type === 'heatPump' ? { ...e, cx: 60_000, cy: 60_000 } : e])) };
    expect(noiseSources(far).some((x) => x.what === 'outdoor-unit')).toBe(false);
  });
});
it('a quieter wall is priced by its own area, and the board takes its thickness from the floor', () => {
  let n = 0;
  for (const [id, d] of homes)
    for (const q of quietWays(d)) {
      n++;
      const p = soundSurvey(d).paths.find((x) => x.id === q.id)!;
      expect(q.lengthMm, id).toBe(p.lengthMm);
      const [wool, board] = q.ways;
      expect(wool!.midCents / q.areaSf).toBeCloseTo(175, 0);
      expect(board!.midCents / q.areaSf).toBeCloseTo(251, 0);
      expect(board!.lostMm2).toBe(q.lengthMm * 16);
      expect(wool!.lostMm2).toBe(0);
    }
  expect(n).toBeGreaterThan(0);
});
