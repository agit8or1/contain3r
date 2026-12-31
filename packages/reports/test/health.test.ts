/** Design health (directive sections 15 and 28): explicit states, never a pass for what is not known, one source for all. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { buildPlans } from '../src/buildplans.js';
import { designCheck } from '../src/checks/check.js';
import { FINDING_RULES, findings } from '../src/checks/findings.js';
import { correctAll } from '../src/checks/correct-all.js';
import { HEALTH_AREAS, HEALTH_STATES, designHealth, healthArea, healthChange, type HealthAreaId } from '../src/checks/health.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const homes = [r2, ...['garden-studio', 'courtyard', 'townhouse'].map((id) => sampleDesign(id)!)];
const check = (d: Design) => designCheck(d, { takeoff: computeTakeoffV2(d) });
const at = (hs: ReturnType<typeof designHealth>, id: HealthAreaId) => hs.find((h) => h.id === id)!;

describe('design health', () => {
  it('has the sixteen parts, and every rule belongs to one of them', () => {
    expect(Object.keys(HEALTH_AREAS)).toHaveLength(16);
    for (const [rule, x] of Object.entries(FINDING_RULES)) expect(HEALTH_AREAS[healthArea({ rule, category: x.category, ids: [] })], rule).toBeTruthy();
  });
  it('what a room remark is about decides its part, not its wording being new', () => {
    const of = (rule: string) => healthArea({ rule: `rooms.${rule}`, category: 'rooms', ids: [] });
    for (const r of ['bed-standing-in-the-open', 'reached-only-through-another-bedroom-or-a-bathroom', 'its-toilet-is-through-another-bedroom', 'toilet-without-a-room-of-its-own', 'bedroom-open']) expect(of(r), r).toBe('privacy');
    for (const r of ['toilet-without-a-basin', 'no-toilet-without-going-outdoors', '1-toilets-for-4-bedrooms']) expect(of(r), r).toBe('bathrooms');
    expect(of('large-and-nearly-empty')).toBe('rooms');
    // the owner's home: beds in the open wings are no privacy
    expect(at(check(r2).health, 'privacy').state).toBe('warning');
  });
  it('every finding is in exactly one part, and the state is the worst of them', () => {
    for (const d of homes) {
      const c = check(d);
      expect(c.health.flatMap((h) => h.findings).sort()).toEqual(c.findings.map((x) => x.id).sort());
      for (const h of c.health) {
        const has = (s: string) => c.findings.some((x) => h.findings.includes(x.id) && x.severity === s);
        if (has('critical')) expect(h.state, h.id).toBe('failed');
        else if (has('warning')) expect(['failed', 'warning'], h.id).toContain(h.state);
        else if (has('missing')) expect(['failed', 'warning', 'missing'], h.id).toContain(h.state);
        else if (has('professional')) expect(h.state, h.id).not.toBe('passed');
        expect(h.text.length, h.id).toBeGreaterThan(5);
      }
    }
  });
  it('never passes a part that has an open note, on any sample home (brief of 2026-12-31, section 1)', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id)!;
      const list = findings(d, {});
      for (const h of designHealth(d, { findings: list })) {
        if (h.state !== 'passed') continue;
        expect(h.findings, `${s.id} ${h.id}`).toEqual([]);
        if (h.id === 'geometry') expect(designSnapshot(d).issues.map((x) => x.text), s.id).toEqual([]);
      }
    }
  }, 600_000);
  it('the pinwheel home: dining chairs without room, a long way in the kitchen and a room without a use are not a pass', () => {
    const d = sampleDesign('pinwheel-eight')!;
    const h = designHealth(d, { takeoff: computeTakeoffV2(d) });
    for (const id of ['furniture', 'circulation'] as const) expect(at(h, id).state, id).toBe('advisory');
    // its one narrow place was a recess, which does not make a room narrow (main-part.test.ts): nothing measured is left
    expect(designSnapshot(d).issues).toEqual([]);
    expect(at(h, 'geometry').state).toBe('passed');
    expect(at(h, 'rooms').state).toBe('missing');
    expect(at(h, 'envelope').counts.unverified).toBeGreaterThan(0);
  });
  it('does not pass what was not entered, not looked at, or is for a professional', () => {
    for (const d of homes) {
      const c = check(d).health;
      for (const id of ['structure', 'foundation', 'envelope', 'code', 'cost'] as const) expect(at(c, id).state, `${d.name} ${id}`).not.toBe('passed');
      const less = designHealth(d);
      for (const id of ['structure', 'foundation', 'envelope'] as const) expect(at(less, id).counts.missing, id).toBeGreaterThan(0);
    }
  });
  it('an empty design has nothing to pass', () => {
    expect(new Set(designHealth(emptyDesign()).map((h) => h.state))).toEqual(new Set(['none']));
  });
  it('what a home does not have is not applicable', () => {
    const d = sampleDesign('courtyard')!;
    const bare = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind !== 'furniture')) } as Design;
    const h = designHealth(bare, { takeoff: computeTakeoffV2(bare) });
    expect(at(h, 'furniture').state).toBe('none');
    expect(at(h, 'privacy').state).toBe('none');
  });
  it('the plans say the same as the Checks tab', () => {
    const c = check(r2);
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date('2026-12-28'), doc: r2, takeoff: computeTakeoffV2(r2), rooms: detectRooms(r2, detectSpaces(r2)).rooms });
    const table = p.doc.sections.find((s) => s.heading === 'Design health')!.table!;
    expect(table.rows.map((r) => [r[0], r[1]])).toEqual(c.health.map((h) => [h.label, HEALTH_STATES[h.state]]));
  });
  it('corrections: only parts that change are listed, and none gets worse on the owner’s home', () => {
    const o = { takeoff: computeTakeoffV2(r2) };
    const plan = correctAll(r2, o);
    const rows = healthChange(plan.before, plan.after, plan.base, plan.next);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.after, r.label).toBeLessThan(r.before);
  });
});
