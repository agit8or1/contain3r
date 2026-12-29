/** An upper floor in separate parts, and one more container that joins them (space-planning directive, section 11). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { correctAll, corrections } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { floorLinks, floorParts, walkOnFloor } from '../src/checks/floor-parts.js';

const split = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) }).find((x) => x.rule === 'livable.split-floor');

describe('an upper floor in separate parts', () => {
  const d = sampleDesign('courtyard-ten', new Date(0))!;
  const was = JSON.stringify(d);
  const x = split(d)!;
  const r = corrections(d, x, { takeoff: computeTakeoffV2(d) });
  it('is found, with the way on foot over the floor below', () => {
    const [p, ...more] = floorParts(designFacts(d));
    expect(more).toEqual([]);
    expect(p!.parts).toHaveLength(2);
    expect(p!.walkMm).toBeGreaterThan(20_000);
    expect(x.severity).not.toBe('critical');
    expect(x.text).toMatch(/one goes down one stair and up another, about \d+'/);
  });
  it('can be joined by a container on top of one that is there; it asks, and causes no new problem', () => {
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
    for (const p of r.proposals) {
      expect(p.asks).toBe(true);
      expect(split(p.next)).toBeUndefined();
      expect(newProblems(findings(d), findings(p.next))).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next)))).toMatchObject({ ok: true, issues: [] });
      const [a, b] = [homeCounts(designFacts(d)), homeCounts(designFacts(p.next))];
      expect([b.bedrooms, b.beds, b.bathrooms]).toEqual([a.bedrooms, a.beds, a.bathrooms]);
      const added = Object.values(p.next.entities).filter((e) => !d.entities[e.id]);
      const boxes = added.flatMap((e) => (e.kind === 'container' ? [e] : []));
      expect(boxes).toHaveLength(1);
      // it stands on a container for its whole length
      expect(Object.values(d.entities).some((e) => e.kind === 'container' && e.levelId !== boxes[0]!.levelId && JSON.stringify(containerRect(e)) === JSON.stringify(containerRect(boxes[0]!)))).toBe(true);
      const ways = added.flatMap((e) => (e.kind === 'join' ? [e] : []));
      expect(ways.map((j) => j.status)).toEqual(['preliminary-engineering', 'preliminary-engineering']);
      // nothing is taken away: both stairs stay
      expect(Object.keys(d.entities).filter((id) => !p.next.entities[id])).toEqual([]);
      expect(p.affects!.join(' ')).toMatch(/structural engineer/);
    }
    expect(JSON.stringify(d)).toBe(was);
  });
  it('makes the way much shorter', () => {
    const f = designFacts(d);
    const p = floorParts(f)[0]!;
    for (const l of floorLinks(d, f, p)) expect(walkOnFloor(designFacts(l.next), p)!).toBeLessThan(p.walkMm! * 0.8);
  });
  it('is never joined by Auto-Correct All or for homes the program makes', () => {
    const n = (q: Design) => Object.values(q.entities).filter((e) => e.kind === 'container').length;
    expect(n(correctAll(d, { allowAsks: true, takeoff: computeTakeoffV2(d) }).next)).toBe(n(d));
    expect(corrections(d, x, { takeoff: computeTakeoffV2(d), sameRooms: true }).proposals).toEqual([]);
  }, 60_000);
  it('says why nothing is offered where no container lies free below', () => {
    // a roof terrace on both sides
    const f = designFacts(d);
    const boxes = floorLinks(d, f, floorParts(f)[0]!).map((l) => l.on.id);
    const entities = { ...d.entities };
    for (const e of Object.values(entities)) if (e.kind === 'container' && e.levelId === d.levels[0]!.id && (boxes.includes(e.id) || e.rot === 90)) entities[e.id] = { ...e, spec: 'custom' as never };
    expect(floorLinks({ ...d, entities }, f, floorParts(f)[0]!)).toEqual([]);
  });
  it('is not said of floors in one piece', () => {
    for (const c of wizardCombinations().filter((o) => o.storeys > 1).filter((_, i) => i % 40 === 0)) expect(floorParts(designFacts(wizardDesign(c, new Date(0)))), JSON.stringify(c)).toEqual([]);
  }, 60_000);
});
