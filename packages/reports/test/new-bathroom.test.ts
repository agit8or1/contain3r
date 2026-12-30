/** One more shower room built into a free corner, offered where a bedroom is far from a toilet (directive R2, section 5). */
import { describe, expect, it } from 'vitest';
import { validateDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { furnitureRect, intersectionArea } from '@contain3r/geometry';
import { finishHome, corrections, correctAll } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { drawnBefore } from './drawn-before.js';

const home = (n: number) => finishHome(wizardDesign(wizardCombinations()[n]!, new Date(0)), { electrical: true, hvac: true, space: false }).design;
const far = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) }).find((x) => x.rule === 'livable.toilet-far');
const added = (a: Design, b: Design) => Object.values(b.entities).filter((e) => !a.entities[e.id]);

describe('one more bathroom, built', () => {
  // three storeys as the wizard drew them before: it leaves no such corner now
  const d = finishHome(drawnBefore('wizard-three-storey'), { electrical: true, hvac: true, space: false }).design;
  const was = JSON.stringify(d);
  const x = far(d)!;
  const r = corrections(d, x, { takeoff: computeTakeoffV2(d) });
  it('is offered with its walls, door and fixtures, asks first, and solves what it is for', () => {
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
    for (const p of r.proposals) {
      expect(p.asks).toBe(true);
      expect(p.label).toMatch(/^Build a shower room in the /);
      expect(far(p.next)).toBeUndefined();
      expect(newProblems(findings(d), findings(p.next))).toEqual([]);
      const [a, b] = [homeCounts(designFacts(d)), homeCounts(designFacts(p.next))];
      expect(b.bathrooms).toBe(a.bathrooms + 1);
      expect(b.bedrooms).toBe(a.bedrooms);
      expect(b.beds).toBe(a.beds);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next)))).toMatchObject({ ok: true, issues: [] });
    }
    expect(JSON.stringify(d)).toBe(was);
  });
  it('is one closed room with a shower, a toilet and a basin clear of each other; nothing that stood there moves', () => {
    const { next } = r.proposals[0]!;
    const room = designFacts(next).rooms.find((q) => q.furniture.some((e) => e.id === 'bath-1-toilet'))!;
    expect(room.kind).toBe('bathroom');
    expect(room.furniture.map((e) => e.id).sort()).toEqual(['bath-1-basin', 'bath-1-shower', 'bath-1-toilet']);
    expect(room.areaMm2).toBeGreaterThan(3e6);
    const rects = room.furniture.map((e) => furnitureRect(e));
    for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) expect(intersectionArea(a, b)).toBeLessThan(1);
    for (const e of Object.values(d.entities)) if (e.kind !== 'device') expect(next.entities[e.id]).toEqual(e);
    // its light and its fan come with it
    const inside = room.devices.map((e) => e.type as string);
    expect(inside.some((t) => /fan/i.test(t)), inside.join()).toBe(true);
    expect(added(d, next).filter((e) => e.kind === 'wall')).toHaveLength(2);
    expect(added(d, next).some((e) => e.kind === 'join' || e.kind === 'container')).toBe(false);
  });
  it('Auto-Correct All never builds one by itself: it is advice', () => {
    const all = correctAll(d, { allowAsks: true, takeoff: computeTakeoffV2(d) });
    expect(homeCounts(designFacts(all.next)).bathrooms).toBe(homeCounts(designFacts(d)).bathrooms);
  }, 60_000);
  it('runs that say yes by themselves, for homes the program makes, get none', () => {
    expect(corrections(d, x, { takeoff: computeTakeoffV2(d), sameRooms: true }).proposals).toEqual([]);
  });
  it('says so where no corner is free', () => {
    const full = home(163);
    expect(corrections(full, far(full)!, { takeoff: computeTakeoffV2(full) })).toMatchObject({ proposals: [], reason: expect.stringMatching(/No free corner has room/) });
  });
});
