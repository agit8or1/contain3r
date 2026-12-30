/** Each cut steel wall: its mark in the sentence, and other ways to open it with more steel left (sections 12.9, 12.10, 17.7 to 17.11). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, designSnapshot, withElectrical, withHvac } from '@contain3r/engine';
import { CUT_WALL, corrections, findings, newProblems, structureCheck } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { steelImpact } from '../src/checks/steel.js';
import { wallCuts } from '../src/checks/structure.js';
import { drawnBefore } from './drawn-before.js';

const found = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });
const laidOut = (id: 'great-room-spa') => withHvac(withElectrical(drawnBefore(id)));

describe('a sentence about a cut wall', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s: names the container by its mark on the plans, and no two are alike', (id) => {
    const d = sampleDesign(id)!;
    const marks = designSnapshot(d).marks.containers;
    const walls = structureCheck(d, computeTakeoffV2(d)).filter((i) => i.rule === CUT_WALL);
    for (const w of walls) expect(w.text.startsWith(`${marks.get(w.ids![0]!)} `), w.text).toBe(true);
    const wall = walls.map((w) => w.text.split(' wall:')[0]);
    expect(new Set(wall).size).toBe(wall.length);
  });
});

describe('other ways to open a cut wall', () => {
  const d = laidOut('great-room-spa');
  const list = found(d);
  const cut = list.filter((x) => x.rule === CUT_WALL);
  const whole = cut.filter((x) => x.ids.some((id) => d.entities[id]?.kind === 'join'));
  const all = whole.map((x) => ({ x, r: corrections(d, x, { takeoff: computeTakeoffV2(d) }, list) }));
  it('are offered, each with less steel cut, no new problem and the same rooms', () => {
    expect(all.some(({ r }) => r.proposals.length > 0)).toBe(true);
    const was = homeCounts(designFacts(d));
    for (const { r } of all)
      for (const p of r.proposals) {
        expect(steelImpact(p.next).removedMm2, p.label).toBeLessThan(steelImpact(d).removedMm2);
        expect(newProblems(list, found(p.next)), p.label).toEqual([]);
        expect(homeCounts(designFacts(p.next))).toEqual(was);
        expect(validateDesign(JSON.parse(JSON.stringify(p.next))), p.label).toMatchObject({ ok: true, issues: [] });
        expect(p.affects.join(' ')).toContain('an engineer designs');
      }
  });
  it('are different from each other', () => {
    for (const { r } of all) expect(new Set(r.proposals.map((p) => p.label)).size).toBe(r.proposals.length);
  });
  it('leave alone what is locked or was specified by an engineer, and say so', () => {
    for (const change of [{ locked: true }, { status: 'engineer-specified' as const }]) {
      const e: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, q]) => [id, q.kind === 'join' ? { ...q, ...change } : q])) };
      const l = found(e);
      const x = l.find((q) => q.rule === CUT_WALL && q.ids.some((id) => e.entities[id]?.kind === 'join'))!;
      expect(corrections(e, x, { takeoff: computeTakeoffV2(e) }, l)).toMatchObject({ proposals: [], reason: expect.stringMatching(/locked|engineer/) });
    }
  });
  it('a wall with only doors and windows: one is slid so that a longer stretch stays whole, or the reason is said', () => {
    const only = cut.filter((q) => !q.ids.some((id) => d.entities[id]?.kind === 'join')).map((x) => ({ x, r: corrections(d, x, { takeoff: computeTakeoffV2(d) }, list) }));
    for (const { x, r } of only) {
      if (!r.proposals.length) expect(r.reason).toContain('Optimize Design');
      for (const p of r.proposals) {
        const id = x.ids.find((q) => d.entities[q]?.kind === 'container')!;
        const best = (q: Design) => Math.max(...wallCuts(q).filter((w) => w.containerId === id && w.ids.some((k) => x.ids.includes(k))).map((w) => w.wholeMm));
        expect(best(p.next), p.label).toBeGreaterThan(best(d) + 599);
        expect(steelImpact(p.next).removedMm2).toBeCloseTo(steelImpact(d).removedMm2, -3);
        expect(newProblems(list, found(p.next)), p.label).toEqual([]);
      }
    }
  });
  it('a window in the middle of a bare wall goes to one side', () => {
    const b = new SampleBuilder('One', ['Ground'], new Date(0));
    b.box('a', 0, '20hc', 0, 0, 'A');
    b.opening('a', 'S', 0, 'window');
    const l = found(b.d);
    const x = l.find((q) => q.rule === CUT_WALL)!;
    const r = corrections(b.d, x, { takeoff: computeTakeoffV2(b.d) }, l);
    expect(r.proposals[0]?.label, r.reason ?? '').toMatch(/^Slide the .* stays whole in one piece, not /);
    // locked, it stays where it is and that is said
    const e: Design = { ...b.d, entities: Object.fromEntries(Object.entries(b.d.entities).map(([id, q]) => [id, q.kind === 'opening' ? { ...q, locked: true } : q])) };
    const m = found(e);
    expect(corrections(e, m.find((q) => q.rule === CUT_WALL)!, { takeoff: computeTakeoffV2(e) }, m)).toMatchObject({ proposals: [], reason: expect.stringContaining('locked') });
  });
}, 300_000);
