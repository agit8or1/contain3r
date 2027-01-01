/** The courtyard's drainage on the roof plan and in the findings (owner's brief 2026-12-31, section 11). */
import { expect, it } from 'vitest';
import { emptyDesign, factoryRoofing, sampleDesign, starterRoofing, starterWeatherproofing, validateDesign, type Design, type YardDrainage } from '@contain3r/model/v4';
import { EditorStore, setWeatherproofingOptions } from '@contain3r/editor-core';
import { computeTakeoffV2, courtyardWater, stormRows } from '@contain3r/engine';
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
  expect(r.text).toContain('Not entered: how deep the outlet lies and how long the pipe to it is; the rainfall to plan for, with its source; where the water goes (Building site); who sized the drains and pipes, for which rainfall.');
});

it('a surface level with the sills, no fall and no overflow are faults', () => {
  expect(roof({ stepMm: 0, fallPct: 0, drains: 1, overflow: 'none' }).found).toHaveLength(4);
});

const plansOf = (doc: Design) => JSON.stringify(buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2026-12-31'), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['roof'] }).doc.sections);
it('a storm in the pinwheel’s courtyard: 359 gallons an inch, and how deep it stands', () => {
  const doc = structuredClone(sampleDesign('pinwheel-eight')!);
  doc.roofing = starterRoofing();
  doc.weatherproofing = { ...starterWeatherproofing(), drainage: { courtyards: true, yard: { stepMm: 127 } } };
  const r = stormRows(courtyardWater(doc)[0]!);
  // no roof drains into it: rain stands as deep as it fell; the sills are 5 in up
  expect(r.map((x) => [x.rainIn, Math.round(x.skyGal), x.roofGal, Math.round(x.depthIn * 100) / 100, x.overSills])).toEqual([[1, 359, 0, 1, false], [3, 1077, 0, 3, false], [6, 2154, 0, 6, true], [10, 3589, 0, 10, true]]);
  expect(plansOf(doc)).toMatch(/Rain in the courtyard.*"CY1","6 in","2,154 gal","None as drawn".*Above the sills/);
});
it('original roofs nobody has looked at: their water is not known, never none', () => {
  const doc = structuredClone(sampleDesign('pinwheel-eight')!);
  doc.roofing = factoryRoofing();
  const y = courtyardWater(doc)[0]!;
  expect(y.roofSf).toBeNull();
  expect(y.unseenRoofs).toHaveLength(4);
  expect(plansOf(doc)).toMatch(/"CY1","1 in","359 gal","Not known","at least /);
  // all four run off into the courtyard, each over the 24 ft of its 40 ft side that is open to it: 4 × 320 × 24 ÷ 40 = 768 sq ft
  const into = { nb: 'maxY', eb: 'minX', sb: 'minY', wb: 'maxX' } as const;
  doc.roofing = { ...factoryRoofing(), surveys: Object.fromEntries(Object.entries(into).map(([id, water]) => [id, { water, source: 'owner' }])) };
  const seen = courtyardWater({ ...doc })[0]!;
  expect(seen.unseenRoofs).toEqual([]);
  expect(seen.roofSf).toBeCloseTo(768, 0);
  // (576 + 768) ÷ 576: an inch of rain stands 2.33 in deep
  expect(stormRows(seen)[0]!.depthIn).toBeCloseTo(2.33, 1);
});
it('each courtyard has its own drainage, which follows the containers round it', () => {
  // two closed courtyards: three rows of containers, and four across their ends
  const d = emptyDesign();
  const put = (id: string, cx: number, cy: number, rot: 0 | 90, spec: '40hc' | '20hc' = '40hc') => (d.entities[id] = { id, kind: 'container', levelId: d.levels[0]!.id, spec, cx, cy, rot } as never);
  const long = 12192, w = 2438, short = 6058;
  for (const [n, id] of ['top', 'mid', 'low'].entries()) put(id, 0, n * (short + w), 0);
  for (const [n, id] of ['a', 'b'].entries()) for (const [side, x] of [['l', -long / 2 + w / 2], ['r', long / 2 - w / 2]] as const) put(`${id}${side}`, x, n * (short + w) + (short + w) / 2, 90, '20hc');
  const ed = new EditorStore({ ...d, weatherproofing: { ...starterWeatherproofing(), drainage: { courtyards: true, yard: { fallPct: 1 } } } });
  const yards = () => courtyardWater(ed.doc);
  expect(yards()).toHaveLength(2);
  ed.execute(setWeatherproofingOptions({ yard: { drains: 3 }, around: yards()[1]!.yard.containerIds }));
  expect(yards().map((y) => [y.plan.drains, y.plan.fallPct])).toEqual([[undefined, 1], [3, 1]]);
  // another container on the plan changes the grid, not whose entry it is
  ed.execute({ label: 'add', recipe: (x) => void (x.entities.far = { id: 'far', kind: 'container', levelId: x.levels[0]!.id, spec: '20hc', cx: -30000, cy: -20000, rot: 0 } as never) });
  expect(yards().map((y) => y.plan.drains)).toEqual([undefined, 3]);
  const r = validateDesign(JSON.parse(JSON.stringify(ed.doc)));
  expect(r.ok && r.design.weatherproofing).toEqual(ed.doc.weatherproofing);
});
