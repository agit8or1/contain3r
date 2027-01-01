/** Every sheet size that can be chosen gives plans that can be read (directive of 2027-01-01, sections 67 and 70). */
import { expect, it } from 'vitest';
import { computeTakeoffV2, withElectrical } from '@contain3r/engine';
import { PAPER, drawingFaults } from '@contain3r/render2d';
import { sampleDesign } from '@contain3r/model/v4';
import { PLAN_PAPERS, buildPlans } from '../src/index.js';

const homes = [sampleDesign('two-bedroom', new Date(0))!, { ...withElectrical(sampleDesign('pinwheel-eight', new Date(0))!), units: 'metric' as const }];
it.each(Object.keys(PLAN_PAPERS))('%s: the plans are drawn on it, and nothing on them lies over anything else', (paper) => {
  for (const d of homes) {
    const { sheets } = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['plans', 'electrical'], paper });
    expect(sheets.size).toBeGreaterThan(0);
    for (const [id, s] of sheets) {
      expect([s.widthMm, s.heightMm].sort((a, b) => b - a), id).toEqual([PAPER[paper]!.widthMm, PAPER[paper]!.heightMm]);
      expect(drawingFaults(id, s), `${d.name} ${id}`).toEqual([]);
    }
  }
});
