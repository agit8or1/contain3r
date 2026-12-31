/** Line sets: outdoor units stand where the longest line is short, and no equipment limit is claimed (owner's brief 2026-12-31, section 17). */
import { expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { computeTakeoffV2, designSnapshot, hvacPlan, longestLineSet, withHvac } from '@contain3r/engine';
import { buildPlans } from '../src/buildplans.js';

const FT = 304.8;
const longest = (id: string) => longestLineSet(withHvac(sampleDesign(id)!))!.lengthMm / FT;

it('homes round a courtyard have no needlessly long line', () => {
  // before: 72 ft, 101 ft and 60 ft
  expect(longest('pinwheel-eight')).toBeLessThan(55);
  expect(longest('pinwheel-sixteen')).toBeLessThan(45);
  expect(longest('courtyard-six')).toBeLessThan(45);
});

it('every indoor unit is on one outdoor unit, no more than planned on each', () => {
  for (const id of ['pinwheel-eight', 'pinwheel-sixteen', 'three-storey', 'long-line-house']) {
    const h = hvacPlan(withHvac(sampleDesign(id)!));
    const per = new Map<string, number>();
    for (const u of h.units) if (u.type === 'miniSplit') { expect(u.outdoor, `${id} ${u.mark}`).toBeTruthy(); per.set(u.outdoor!, (per.get(u.outdoor!) ?? 0) + 1); }
    expect(Math.max(...per.values()), id).toBeLessThanOrEqual(4);
    expect(h.runs.filter((r) => r.system === 'lineset'), id).toHaveLength([...per.values()].reduce((a, b) => a + b, 0));
  }
});

it('the plans name the longest line, claim no limit, and give the floor area of the room schedule', () => {
  const doc = withHvac(sampleDesign('pinwheel-eight')!);
  const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2026-12-31'), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['hvac'] });
  const s = r.doc.sections.find((x) => x.heading === 'Line sets, one by one')!;
  expect(s.paragraphs![0]).toMatch(/^The longest is AH\d to HP\d, about \d+'.*No equipment is chosen here, so none of these is checked/);
  expect(s.table!.rows).toHaveLength(7);
  for (const row of s.table!.rows) expect(row[5]).toBe('Not known: none chosen');
  const rooms = new Map(designSnapshot(doc).rooms.map((q) => [q.name, q.usableMm2]));
  for (const u of hvacPlan(doc).units) if (u.areaMm2 !== null && rooms.has(u.room)) expect(u.areaMm2, u.mark).toBeCloseTo(rooms.get(u.room)!, 0);
});
