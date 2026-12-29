/** Changing one or a few things of an existing home: nothing else changes, and what cannot be done is said. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, type Design } from '@contain3r/model/v4';
import { changingHome, type HomeWishes } from '../src/checks/change-home.js';
import { designFacts } from '../src/checks/facts.js';
import { ruleCounts } from '../src/checks/no-worse.js';

const change = (d: Design, w: HomeWishes) => {
  const run = changingHome(d, w);
  for (;;) {
    const s = run.next();
    if (s.done) return s.value;
  }
};
const home = () => SAMPLE_DESIGNS.find((s) => s.id === 'three-bedroom')!.build();
const rooms = (d: Design) => designFacts(d).rooms.filter((r) => r.kind === 'bedroom' || r.kind === 'bathroom').length;

describe('change wizard', () => {
  it('changes nothing when nothing is asked for', () => {
    const d = home();
    expect(change(d, {})).toEqual({ design: d, changes: [] });
    expect(change(d, {}).design).toBe(d);
  });
  it('a finish changes the finish of the containers and nothing else; again: nothing', () => {
    const d = home();
    const w: HomeWishes = { finishes: { interiorWalls: { id: 'paint-white', color: '#e8e4da' } } };
    const r = change(d, w);
    for (const [id, e] of Object.entries(r.design.entities)) if (e.kind !== 'container') expect(e).toBe(d.entities[id]);
    expect(r.changes[0]!.done).toHaveLength(1);
    const again = change(r.design, w);
    expect(again.design).toBe(r.design);
    expect(again.changes[0]!.done).toEqual([]);
    expect(again.changes[0]!.not).toHaveLength(1);
  });
  it('several at once: rooms stay, a container is added, no rule is broken more often, the given design is untouched', () => {
    const d = home();
    const before = JSON.stringify(d);
    const r = change(d, { showers: true, units: [{ use: 'safe', lengthFt: 20, place: 'separate' }] });
    expect(JSON.stringify(d)).toBe(before);
    expect(r.changes.map((c) => c.kind)).toEqual(['showers', 'units']);
    for (const c of r.changes) expect(c.done.length + c.not.length).toBeGreaterThan(0);
    const boxes = (x: Design) => Object.values(x.entities).filter((e) => e.kind === 'container').length;
    expect(boxes(r.design)).toBe(boxes(d) + 1);
    expect(rooms(r.design)).toBe(rooms(d));
    const was = ruleCounts(d);
    for (const [rule, n] of ruleCounts(r.design)) if (/^(access|rooms)\./.test(rule)) expect(n, rule).toBeLessThanOrEqual(was.get(rule) ?? 0);
  });
});
