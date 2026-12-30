/** An upper floor in separate parts, and one more container that joins them (space-planning directive, section 11). */
import { describe, expect, it } from 'vitest';
import { validateDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { containerRect, type Room } from '@contain3r/geometry';
import { correctAll, corrections } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { floorLinks, floorParts, floorWalks, walkOnFloor } from '../src/checks/floor-parts.js';
import { acrossRoom } from '../src/checks/indoor-way.js';
import { drawnBefore } from './drawn-before.js';

const split = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) }).find((x) => x.rule === 'livable.split-floor');

describe('an upper floor in separate parts', () => {
  const d = drawnBefore('courtyard-ten');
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
      if (/covered deck/.test(p.label)) {
        expect(boxes).toHaveLength(0);
        continue;
      }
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
  it('makes the way shorter, and never shorter than the line from end to end of the container', () => {
    const f = designFacts(d);
    const p = floorParts(f)[0]!;
    for (const l of floorLinks(d, f, p)) {
      const mm = walkOnFloor(designFacts(l.next), p)!;
      // by hand on the plan, past the two inner corners of the container: 2.1 + 12.2 + 5.9 m; nothing is shorter
      expect(mm).toBeGreaterThan(20_200);
      expect(mm).toBeLessThan(p.walkMm! - 4000);
    }
  });
  it('or by a covered deck there: outdoors, no container more, said so', () => {
    const f = designFacts(d);
    const w = floorWalks(d, f, floorParts(f)[0]!);
    expect(w.length).toBeGreaterThan(0);
    for (const q of w) {
      expect(q.outdoorsMm).toBeGreaterThan(12_000);
      expect(q.walkMm!).toBeGreaterThan(q.outdoorsMm);
      expect(floorParts(designFacts(q.next))).toEqual([]);
      const added = Object.values(q.next.entities).filter((e) => !d.entities[e.id]);
      expect(added.map((e) => (e.kind === 'outdoor' || e.kind === 'opening' ? e.type : e.kind)).sort()).toEqual(['deck', 'door', 'door', 'roofFlat']);
    }
    const p = r.proposals.find((q) => /covered deck/.test(q.label))!;
    expect(p.affects.join(' ')).toMatch(/of it outdoors/);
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

describe('a walk through a room', () => {
  const box = (minX: number, maxX: number, minY: number, maxY: number) => ({ minX, maxX, minY, maxY });
  const room = (...rects: ReturnType<typeof box>[]) => ({ rects }) as unknown as Room;
  it('goes round a courtyard, not over it', () => {
    // a ring 2 m wide round a court of 6 by 10 m
    const ring = room(box(0, 10_000, 0, 2000), box(0, 10_000, 12_000, 14_000), box(0, 2000, 2000, 12_000), box(8000, 10_000, 2000, 12_000));
    const [a, b] = [{ x: 5000, y: 1000 }, { x: 5000, y: 13_000 }];
    const by = Math.hypot(3000, 1000);
    expect(acrossRoom(ring, a, b)).toBeCloseTo(2 * by + 10_000, 0);
  });
  it('is straight where nothing is between, and round the corner of an L', () => {
    const l = room(box(0, 10_000, 0, 2000), box(0, 2000, 2000, 10_000));
    expect(acrossRoom(l, { x: 500, y: 1000 }, { x: 9000, y: 1000 })).toBe(8500);
    expect(acrossRoom(l, { x: 9000, y: 1000 }, { x: 1000, y: 9000 })).toBeCloseTo(Math.hypot(7000, 1000) + Math.hypot(1000, 7000), 0);
  });
  it('not through the thin wall between two containers, only through its opening', () => {
    const two = room(box(0, 10_000, 0, 2300), box(0, 10_000, 2450, 4750), box(8000, 9000, 2300, 2450));
    expect(acrossRoom(two, { x: 500, y: 1200 }, { x: 500, y: 3500 })).toBeGreaterThan(15_000);
  });
  it('from a doorway in the wall counts too', () => {
    expect(acrossRoom(room(box(0, 4000, 0, 2000), box(0, 2000, 2000, 6000)), { x: 4100, y: 1000 }, { x: 1000, y: 1000 })).toBe(3100);
  });
});
