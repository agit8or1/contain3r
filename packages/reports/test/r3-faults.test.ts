/** Faults the owner found in the third set of build plans of the pinwheel home (R3 directive, section 2): each stays mended, here and in every sample. */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, plumbingPlan } from '@contain3r/engine';
import { detectRooms, detectSpaces, roofSurvey } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, bathroomCount, bathroomSort, formatArea, sampleDesign, type Design } from '@contain3r/model/v4';
import { buildPlans, corrections, findings } from '../src/index.js';

const home = () => sampleDesign('pinwheel-eight', new Date(0))!;
const set = (d: Design) => JSON.stringify(buildPlans({ project: { name: d.name, revision: 1, appVersion: 'test' }, at: new Date('2027-01-01T00:00:00Z'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms }).doc.sections.map((s) => [s.heading, s.paragraphs, s.table?.rows, s.table?.total]));

describe('faults of the R3 build plans', () => {
  it('no drain gets narrower on its way out, and no dishwasher has a sewer branch beside its sink, in any sample', () => {
    for (const s of SAMPLE_DESIGNS) {
      const w = plumbingPlan(s.build());
      const drains = w.runs.filter((r) => r.system === 'drain');
      const size = new Map(w.fixtures.map((f) => [f.mark, f]));
      for (const r of drains) {
        for (const m of [...(r.carries ?? []), ...(r.fixture ? [r.fixture] : [])]) expect(r.sizeIn, `${s.id}: ${r.fixture} takes ${m}`).toBeGreaterThanOrEqual(size.get(m)!.drainIn);
        const f = size.get(r.fixture ?? '');
        if (f?.type === 'dishwasher') expect(w.fixtures.some((x) => x.levelId === f.levelId && x.type === 'sink'), s.id).toBe(false);
      }
      // what the main drain of a floor takes along is every other drain of that floor
      for (const levelId of new Set(drains.map((r) => r.levelId))) {
        const here = drains.filter((r) => r.levelId === levelId);
        const roots = here.filter((r) => !here.some((q) => q.carries?.includes(r.fixture ?? '?')));
        expect(roots.reduce((n, r) => n + 1 + (r.carries?.length ?? 0), 0), s.id).toBe(here.length);
      }
    }
  });
  it('the drain schedule names pipes, not fixtures', () => {
    const t = set(home());
    expect(t).toContain('Main drain to P1');
    expect(t).not.toMatch(/\["P\d+","(1|2|3|4)[^"]* in"/);
  });
  it('the floor of all containers together is the finished floor of the home', () => {
    const d = home();
    const all = formatArea(designSnapshot(d).total.finishedMm2, d.units);
    expect(set(d)).toContain(`["All","","${all}"`);
  });
  it('containers of one kind have roofs of one size', () => {
    expect(new Set(roofSurvey(home()).parts.map((p) => p.planMm2))).toEqual(new Set([12192 * 2438]));
  });
  it('full and half bathrooms are told apart', () => {
    expect(set(home())).toContain('2 full (1 with a shower only), 1 half: ');
    expect(bathroomCount([['toilet', 'vanity'], ['toilet', 'shower'], ['bathtub'], []].map(bathroomSort))).toBe('1 full (with a shower, no bathtub), 1 half, 1 without a toilet, 1 without fixtures');
  });
  it('two desks in the glare of one room are one sentence', () => {
    const t = set(home());
    expect(t).toContain('any of 2 desks in Study');
    expect(t).not.toContain('sits at the desk in Study; a window');
  });
  it('a wall at the pocket of a door: another side or another door is offered, and it goes away', () => {
    const d = home();
    const x = findings(d).find((f) => f.rule === 'trades.pocket-door-and-crossing-wall')!;
    expect(x).toBeDefined();
    const r = corrections(d, x);
expect(r.proposals.map((p) => p.label)).toContain('Use a barn door instead of the pocket door');
    for (const p of r.proposals) expect(findings(p.next).some((f) => f.rule === x.rule && f.id === x.id), p.label).toBe(false);
  });
});
