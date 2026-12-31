/** The courtyard's drainage on the roof plan and in the findings (owner's brief 2026-12-31, section 11). */
import { expect, it } from 'vitest';
import { sampleDesign, starterRoofing, starterWeatherproofing, type YardDrainage } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { sheetToSvg } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';
import { findings } from '../src/checks/findings.js';

function roof(yard?: YardDrainage) {
  const doc = structuredClone(sampleDesign('pinwheel-eight')!);
  doc.roofing = starterRoofing();
  doc.weatherproofing = { ...starterWeatherproofing(), drainage: { courtyards: true, ...(yard ? { yard } : {}) } };
  const takeoff = computeTakeoffV2(doc);
  const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2026-12-31'), doc, takeoff, rooms: [], parts: ['roof'] });
  return { svg: [...r.sheets.values()].map(sheetToSvg).join(''), text: JSON.stringify(r.doc.sections), found: findings(doc, { takeoff }).filter((f) => f.rule === 'weather.courtyard-details') };
}

it('a planned drain without details is still open, with the water it has to take', () => {
  const r = roof();
  expect(r.svg).toContain('needs a drain');
  // 24 ft square courtyard: 576 sq ft at 0.6234 gallons an inch
  expect(r.text).toMatch(/CY1: every inch of rain on it is about 359 gallons \(no roof drains into it as drawn\); 3 doors open onto it/);
  expect(r.found).toHaveLength(1);
});

it('entered drains are drawn, and what is left open is named', () => {
  const r = roof({ surface: 'pavers', stepMm: 150, fallPct: 2, drains: 2, overflow: 'under-container', cleanout: true });
  expect(r.svg).not.toContain('needs a drain');
  for (const t of ['2 drains, places for planning', 'falls 2% to the drain', 'Pavers', 'not fully designed']) expect(r.svg).toContain(t);
  expect(r.text).toContain('Not entered: where the water goes (Building site); who sized the drains and pipes, for which rainfall.');
});

it('a surface level with the sills, no fall and no overflow are faults', () => {
  expect(roof({ stepMm: 0, fallPct: 0, drains: 1, overflow: 'none' }).found).toHaveLength(4);
});
