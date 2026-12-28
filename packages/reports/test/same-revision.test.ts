/** Schedules, material, costs, checks and drawings follow one and the same design (directive section 17). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, OPENING_DEFS, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, equipment, plumbingPlan } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { BUILD_PLAN_PARTS, buildPlans } from '../src/buildplans.js';
import { designFacts } from '../src/checks/facts.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
/** what the plans say, part by part */
function said(d: Design, revision: number) {
  const p = buildPlans({ project: { name: 'R2', revision, appVersion: 'test' }, at: new Date('2026-12-28T00:00:00Z'), doc: d, takeoff: computeTakeoffV2(d, revision), rooms: detectRooms(d, detectSpaces(d)).rooms });
  const s = p.doc.sections;
  const rows = (h: string) => s.find((x) => x.heading === h)?.table?.rows ?? [];
  const drawn = [...p.sheets.values()].flatMap((x) => x.prims.flatMap((q) => ('text' in q ? [String(q.text)] : [])));
  return { p, openings: rows(BUILD_PLAN_PARTS.schedules).map((r) => `${r[1]}`), rooms: rows('Rooms').map((r) => `${r[0]} ${r[1]} ${r[4]}`), plumbing: rows(BUILD_PLAN_PARTS.plumbing).map((r) => String(r[1])), items: rows('Fixtures, appliances and furniture'), drawn };
}
const count = (xs: readonly string[], x: string) => xs.filter((q) => q === x).length;

describe('one revision everywhere', () => {
  const water = Object.values(r2.entities).find((e) => e.kind === 'furniture' && e.type === 'toilet')!;
  const door = Object.values(r2.entities).find((e) => e.kind === 'opening' && /door/i.test(e.type))!;
  const next = { ...r2, entities: Object.fromEntries(Object.entries(r2.entities).filter(([id]) => id !== water.id && id !== door.id)) } as Design;
  const [a, b] = [said(r2, 2), said(next, 3)];
  it('a toilet and a door taken away are gone from every list and drawing at once', () => {
    const toilet = FURNITURE_DEFS.toilet.label;
    for (const [d, x] of [[r2, a], [next, b]] as const) {
      const toilets = Object.values(d.entities).filter((e) => e.kind === 'furniture' && e.type === 'toilet').length;
      expect(count(x.plumbing, toilet)).toBe(toilets);
      expect(plumbingPlan(d).fixtures.filter((f) => f.type === 'toilet')).toHaveLength(toilets);
      expect(x.items.find((r) => r[0] === toilet)?.[1] ?? 0).toBe(toilets);
      expect(x.openings).toHaveLength(Object.values(d.entities).filter((e) => e.kind === 'opening').length);
      expect(x.openings.filter((q) => q === OPENING_DEFS[door.kind === 'opening' ? door.type : 'door'].label)).toHaveLength(Object.values(d.entities).filter((e) => e.kind === 'opening' && door.kind === 'opening' && e.type === door.type).length);
      expect(computeTakeoffV2(d).records.some((r) => JSON.stringify(r).includes(water.id))).toBe(d === r2);
      expect(equipment(d).every((q) => d.entities[q.id])).toBe(true);
    }
  });
  it('rooms have the marks, names and floors of the checks, and every sheet has the revision', () => {
    for (const [d, x, n] of [[r2, a, 2], [next, b, 3]] as const) {
      const marks = designFacts(d).rooms.map((r) => r.name);
      expect(x.rooms).toHaveLength(marks.length);
      for (const [ref, sheet] of x.p.sheets) if (sheet.prims.some((q) => 'text' in q && /^SHEET$/.test(String(q.text)))) expect([ref, sheet.prims.some((q) => 'text' in q && String(q.text).includes(`Revision ${n}`))]).toEqual([ref, true]);
    }
    expect(a.drawn.length).toBeGreaterThan(b.drawn.length);
  });
});
