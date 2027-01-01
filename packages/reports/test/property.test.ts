/** The site plan in the build plans, the findings and the readiness (cost directive, sections 37 and 38). */
import { expect, it } from 'vitest';
import { sampleDesign, type Property } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { sheetToSvg } from '@contain3r/render2d';
import { writeFileSync } from 'node:fs';
import { buildPlans } from '../src/buildplans.js';
import { findings } from '../src/checks/findings.js';
import { planCost } from '../src/costs.js';

const FT = 304.8;
const lot = (home = 150): Property => ({
  corners: [[0, 0], [300, 0], [320, 180], [140, 300], [0, 260]].map(([e, n]) => ({ e: e! * FT, n: n! * FT })), edges: ['front', 'side', 'rear', 'rear', 'side'], source: 'official', reference: 'Survey 12, synthetic',
  home: { e: home * FT, n: 130 * FT }, setbacks: { front: 25 * FT, rear: 25 * FT, side: 10 * FT }, setbackSource: 'own', things: [
    { id: 'a', kind: 'tree', note: 'oak', at: { e: 60 * FT, n: 220 * FT }, awayMm: 10 * FT, source: 'own' },
    { id: 'b', kind: 'septic', at: { e: 260 * FT, n: 60 * FT }, widthMm: 40 * FT, depthMm: 25 * FT, awayMm: 10 * FT, source: 'own' },
    { id: 'c', kind: 'crane', at: { e: 150 * FT, n: 60 * FT }, source: 'own' },
  ],
});
const home = (p?: Property) => { const d = structuredClone(sampleDesign('pinwheel-eight-c', new Date(0))!); if (p) d.property = p; return d; };
const plans = (p?: Property) => { const doc = home(p); return buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2027-01-01'), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['plans'] }); };

it('the sheet has the lot to scale, its sides, the home and what stands there', () => {
  const r = plans(lot());
  const s = r.sheets.get('property')!;
  const svg = sheetToSvg(s);
  if (process.env.LOT_SVG) writeFileSync(process.env.LOT_SVG, svg);
  expect(s.scale.ratio).toBeGreaterThan(1);
  for (const t of ['HOME', '1: 300.0 ft, front', 'Tree to keep: oak', 'Septic tank or field', 'inside every limit entered', 'not a survey']) expect(svg).toContain(t);
  const all = JSON.stringify(r.doc.sections);
  for (const t of ['The home on its lot', 'No limit that was entered is broken', 'Survey 12, synthetic', 'Setbacks: entered without a document', 'Setting the containers from crane place 1', 'One visit for all of them is not promised here']) expect(all).toContain(t);
});
it('without a lot nothing of it is printed', () => {
  const r = plans();
  expect(r.sheets.has('property')).toBe(false);
  expect(JSON.stringify(r.doc.sections)).not.toContain('The home on its lot');
});
it('a limit not kept is a finding; the lot changes no price', () => {
  const at = (p?: Property) => findings(home(p)).filter((f) => f.rule === 'site.lot');
  expect(at(lot())).toEqual([]);
  expect(at()).toEqual([]);
  expect(at(lot(5)).map((f) => f.text)).toEqual(['Part of the home lies outside the lot.']);
  expect(planCost(home(lot())).totalCents).toBe(planCost(home()).totalCents);
});
it('visits and loads as offered take the place of the assumed ones; without a crane its price is open, not zero', () => {
  const row = (placing: object | undefined, key: string) => planCost({ ...home(), ...(placing ? { costing: { placing } } : {}) }).rows.find((r) => r.key === key);
  expect(row(undefined, 'plan.crane')).toMatchObject({ quantity: 1, label: 'Crane, one visit (assumed)' });
  expect(row({ visits: 2 }, 'plan.crane')).toMatchObject({ quantity: 2, label: 'Crane, 2 visits' });
  expect(row({ visits: 2 }, 'plan.crane')!.cents).toBe(row(undefined, 'plan.crane')!.cents * 2);
  expect(row({ loads: 4 }, 'plan.delivery')!.cents).toBe(row(undefined, 'plan.delivery')!.cents / 2);
  expect(row({ way: 'tilt' }, 'plan.crane')).toBeUndefined();
  expect(planCost({ ...home(), costing: { placing: { way: 'tilt' } } }).excluded.map((x) => x.label)).toContain('Setting the containers without a crane');
});
