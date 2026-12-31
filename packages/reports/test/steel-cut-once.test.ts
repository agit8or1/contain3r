/** no steel is cut twice in one place, in any sample; where somebody draws it so, it is found and one of the two goes */
import { expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type ContainerEntity, type Design, type JoinEntity, type OpeningEntity } from '@contain3r/model/v4';
import { designSnapshot, designSteelCuts, openingMarks, openingsTwice } from '@contain3r/engine';
import { corrections } from '../src/index.js';
import { findings } from '../src/checks/findings.js';
it('no steel is cut twice in one place, in any sample', () => {
  const bad: string[] = [];
  for (const { id } of SAMPLE_DESIGNS) {
    const d = sampleDesign(id)!; const m = openingMarks(d);
    const ps = designSteelCuts(d).flatMap((c) => c.pieces.map((p) => ({ o: c.ownerId, p })));
    ps.forEach((a, i) => { for (const b of ps.slice(i + 1)) if (a.o !== b.o && a.p.wall === b.p.wall && Math.min(a.p.rect.to, b.p.rect.to) - Math.max(a.p.rect.from, b.p.rect.from) > 5 && Math.min(a.p.rect.h1, b.p.rect.h1) - Math.max(a.p.rect.h0, b.p.rect.h0) > 5) bad.push(`${id}: ${m.get(a.o) ?? a.o} and ${m.get(b.o) ?? b.o}`); });
    for (const [a, b] of openingsTwice(d)) bad.push(`${id}: ${m.get(a.id)} twice as ${m.get(b.id)}`);
  }
  expect(bad).toEqual([]);
});

/** two containers side by side, a door in the shared wall and something in the other container's side of it */
function drawn(second: Partial<OpeningEntity>): Design {
  const d = structuredClone(sampleDesign('two-bedroom', new Date(0))!);
  const j = Object.values(d.entities).find((e): e is JoinEntity => e.kind === 'join')!;
  const [a, b] = [d.entities[j.a] as ContainerEntity, d.entities[j.b] as ContainerEntity];
  const south = b.cy > a.cy;
  j.removal = { offsetMm: 300, widthMm: 3000, sillMm: 0, headMm: 2100 };
  const base = { kind: 'opening', levelId: a.levelId, offsetMm: 6000, widthMm: 762, heightMm: 2032, sillMm: 0 };
  d.entities.one = { ...base, id: 'one', type: 'door', hostId: a.id, side: south ? 'S' : 'N' } as OpeningEntity;
  d.entities.two = { ...base, id: 'two', type: 'cutout', hostId: b.id, side: south ? 'N' : 'S', ...second } as OpeningEntity;
  return d;
}
const found = (d: Design) => findings(d).filter((x) => x.rule === 'openings.twice');

it('a door and a cut-out in one place of a shared wall are found, and the cut-out goes', () => {
  const d = drawn({});
  const [x] = found(d);
  expect(x!.ids.toSorted()).toEqual(['one', 'two']);
  const p = corrections(d, x!).proposals[0]!;
  expect(p.asks).toBe(false);
  expect([!!p.next.entities.one, !!p.next.entities.two]).toEqual([true, false]);
  expect(found(p.next)).toEqual([]);
  // both walls are still cut, and the schedule has one opening less
  expect(designSteelCuts(p.next).find((c) => c.ownerId === 'one')!.pieces).toHaveLength(2);
  expect(designSnapshot(p.next).structural).toHaveLength(designSnapshot(d).structural.length - 1);
});
it('beside each other, and above each other, they are two openings', () => {
  // facing sides are measured from opposite ends: 7000 here is 808 mm from the middle of the door
  expect(found(drawn({ offsetMm: 7000 }))).toEqual([]);
  expect(found(drawn({ offsetMm: 6800 }))).toHaveLength(1);
  expect(found(drawn({ sillMm: 2040, heightMm: 300 }))).toEqual([]);
});
it('a door that is locked stays; between a door and a window the owner chooses', () => {
  const locked = drawn({ locked: true });
  const p = corrections(locked, found(locked)[0]!).proposals;
  expect(p.every((q) => q.next.entities.two && q.asks)).toBe(true);
  const two = drawn({ type: 'window' });
  expect(corrections(two, found(two)[0]!).proposals.every((q) => q.asks)).toBe(true);
});
