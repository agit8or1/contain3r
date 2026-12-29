/** A place at the table for everyone (directive 2026-12-28, sections 14 and 25): where it fits, and never at the cost of a way or a stair. */
import { describe, expect, it } from 'vitest';
import { OUTDOOR_DEFS, sampleDesign, validateDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { entityRect, intersectionArea } from '@contain3r/geometry';
import { SPACE_LEVELS, findings, finishHome, placesAt, seatingAll } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { landings } from '../src/checks/stair-space.js';
import original from './fixtures/courtyard-ten-original.json' with { type: 'json' };

const run = <T,>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
const finished = (d: Design) => finishHome(d, { electrical: true, hvac: true, space: false }).design;
const home = (id: string) => finished(sampleDesign(id, new Date(0))!);
/** as the sample was drawn on 2026-12-29: four chairs for seven people */
const ten = () => finished(structuredClone(original) as unknown as Design);
const things = (d: Design, re: RegExp) => Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && re.test(e.type));
const changed = (a: Design, b: Design) => Object.values(b.entities).filter((e) => e.kind !== 'device' && JSON.stringify(a.entities[e.id]) !== JSON.stringify(e));

describe('places around a table', () => {
  it('a table 7 ft long has eight and one 5 ft long six, the long sides first, none in another', () => {
    for (const [long, n] of [[2134, 8], [1524, 6]] as const)
      for (const t of [{ minX: 0, maxX: long, minY: 0, maxY: 1067 }, { minX: 0, maxX: 1067, minY: 0, maxY: long }]) {
        const p = placesAt(t);
        expect(p).toHaveLength(n);
        for (const [i, a] of p.entries()) {
          expect(intersectionArea(a.back, t)).toBe(0);
          for (const b of p.slice(i + 1)) expect(intersectionArea(a.back, b.back)).toBe(0);
        }
      }
  });
});
describe('a place for everyone', () => {
  it('the ten-container home: seven instead of four, the floor at every stair free, nothing else moved, nothing new wrong', () => {
    const d = ten();
    const copy = JSON.stringify(d);
    const p = run(seatingAll(d))!;
    expect([p.from, p.to, p.people]).toEqual([4, 7, 7]);
    expect(p.label).toContain('7 places instead of 4');
    expect(JSON.stringify(d)).toBe(copy);
    expect(validateDesign(p.next).ok).toBe(true);
    expect(things(p.next, /^diningChair$/)).toHaveLength(7);
    expect(things(p.next, /^diningTable/)).toHaveLength(1);
    expect(changed(d, p.next).every((e) => e.kind === 'furniture' && /^dining/.test(e.type))).toBe(true);
    expect(newProblems(findings(d), findings(p.next))).toEqual([]);
    expect(homeCounts(designFacts(p.next))).toEqual(homeCounts(designFacts(d)));
    const stairs = Object.values(p.next.entities).flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' ? landings(p.next, e) : []));
    expect(stairs.length).toBeGreaterThan(0);
    for (const e of things(p.next, /^dining/)) for (const l of stairs) if (l.levelId === e.levelId) expect(intersectionArea(entityRect(p.next, e)!, l.rect), e.id).toBeLessThan(2);
    // done once, there is nothing left to do
    expect(run(seatingAll(p.next))).toBeNull();
  }, 60_000);
  it('a locked table or chair stays, and so does the table of a home where everyone sits', () => {
    const d = ten();
    for (const e of [things(d, /^diningTable/)[0]!, things(d, /^diningChair$/)[0]!]) expect(run(seatingAll({ ...d, entities: { ...d.entities, [e.id]: { ...e, locked: true } } })), e.type).toBeNull();
    expect(run(seatingAll(home('one-bedroom')))).toBeNull();
  }, 60_000);
  it('belongs to the third level only: a longer table is another piece of furniture', () => {
    expect(SPACE_LEVELS[3].kinds).toContain('dining');
    expect(SPACE_LEVELS[2].kinds).not.toContain('dining');
  });
});
