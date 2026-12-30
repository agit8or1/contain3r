/** Redesign this area: other layouts of a room, everything outside as it is (directive 2026-12-27, phase 25). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { containerRect, intersectionArea } from '@contain3r/geometry';
import { drawnBefore } from './drawn-before.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts, type RoomFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { finishHome } from '../src/checks/generate.js';
import { REDESIGN_AIMS, furnitureGroups, openCircle, redesign } from '../src/checks/redesign.js';

const R2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const room = (d: Design, name: string): RoomFacts => designFacts(d).rooms.find((r) => r.name === name)!;
const differ = (a: Design, b: Design) => Object.keys({ ...a.entities, ...b.entities }).filter((id) => JSON.stringify(a.entities[id]) !== JSON.stringify(b.entities[id]));

describe('redesigning a room', () => {
  const all = findings(R2);
  const bath = room(R2, 'Bathroom');
  const result = redesign(R2, [bath.room.key], {}, all);
  it('offers several layouts that differ, each good in the whole home', () => {
    expect(result.proposals.length).toBeGreaterThanOrEqual(2);
    expect(new Set(result.proposals.map((p) => JSON.stringify(bath.furniture.map((e) => p.next.entities[e.id])))).size).toBe(result.proposals.length);
    for (const p of result.proposals) {
      expect(newProblems(all, p.after)).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
      // the toilet had too little room: a new layout is not made with the same mistake
      expect(p.after.filter((x) => x.rule.startsWith('fixture') && x.rooms.some((r) => r.key === bath.room.key))).toEqual([]);
    }
  }, 60_000);
  it('leaves everything outside the room as it is, devices the program placed aside', () => {
    const mine = new Set(bath.furniture.map((e) => e.id));
    for (const p of result.proposals)
      for (const id of differ(R2, p.next)) {
        const e = p.next.entities[id] ?? R2.entities[id]!;
        expect(mine.has(id) || (e.kind === 'device' && !!e.auto), `${id} ${e.kind}`).toBe(true);
      }
  });
  it('is the same each time, and does not touch the design', () => {
    const again = redesign(R2, [bath.room.key], {}, all);
    expect(again.proposals.map((p) => p.id)).toEqual(result.proposals.map((p) => p.id));
    expect(findings(R2).map((x) => x.id)).toEqual(all.map((x) => x.id));
  }, 60_000);
  it('keeps a locked item where it is, and says when all of them are', () => {
    const [first] = bath.furniture as [FurnitureEntity];
    const lock = (ids: string[]): Design => ({ ...R2, entities: { ...R2.entities, ...Object.fromEntries(ids.map((id) => [id, { ...R2.entities[id]!, locked: true }])) } });
    const one = lock([first.id]);
    for (const p of redesign(one, [bath.room.key]).proposals) expect(p.next.entities[first.id]).toEqual(one.entities[first.id]);
    const r = redesign(lock(bath.furniture.map((e) => e.id)), [bath.room.key]);
    expect(r.proposals).toEqual([]);
    expect(r.reason).toMatch(/is locked/);
  }, 60_000);
  it('takes several rooms at once', () => {
    const d = sampleDesign('two-bedroom')!;
    const two = ['Bedroom 2', 'Primary bedroom'].map((n) => room(d, n));
    const r = redesign(d, two.map((q) => q.room.key));
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
    const moved = new Set(r.proposals.flatMap((p) => differ(d, p.next)));
    for (const q of two) expect(q.furniture.some((e) => moved.has(e.id)), q.name).toBe(true);
  }, 60_000);
  it('says why when there is no other layout', () => {
    const d = sampleDesign('townhouse')!;
    const r = redesign(d, [designFacts(d).rooms.find((q) => q.name.startsWith('Great room'))!.room.key]);
    expect(r.proposals.length > 0 || (r.reason ?? '').length > 40).toBe(true);
    expect(redesign(d, ['nowhere']).reason).toMatch(/not in the design/);
  }, 60_000);
});

describe('the whole home at once', () => {
  it('rooms on both floors change, a room that cannot is named and left alone, and nothing new is wrong', () => {
    const d = finishHome(sampleDesign('stacked-duplex')!, { electrical: true, hvac: true, space: false }).design;
    const rooms = designFacts(d).rooms;
    const r = redesign(d, rooms.map((q) => q.room.key));
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThanOrEqual(2);
    const before = findings(d);
    for (const p of r.proposals) {
      expect(newProblems(before, p.after)).toEqual([]);
      const ids = new Set(differ(d, p.next));
      const changed = rooms.filter((q) => q.furniture.some((e) => ids.has(e.id)));
      // pipes are shorter when one room moves its fixtures: the others may have none
      expect(changed.length).toBeGreaterThan(p.label.includes(REDESIGN_AIMS.pipes) ? 0 : 1);
      const said = p.affects.find((x) => x.startsWith('Stays as it is')) ?? '';
      for (const q of rooms) if (said.includes(q.name)) expect(changed).not.toContain(q);
    }
    expect(new Set(r.proposals.flatMap((p) => rooms.filter((q) => q.furniture.some((e) => differ(d, p.next).includes(e.id))).map((q) => q.room.levelId))).size).toBe(2);
  }, 120_000);
});

describe('larger with a container', () => {
  // a great room with a side that is free: as it was before it was drawn again
  const done = (id: string) => finishHome(id === 'one-bedroom' ? drawnBefore(id) : sampleDesign(id)!, { electrical: true, hvac: true, space: false }).design;
  const boxes = (d: Design) => Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ id: e.id, r: containerRect(e) }] : []));
  it.each([['townhouse', 'Great room (Ground)'], ['one-bedroom', 'Great room']])('%s: one container more, joined to the room, over nothing else, and nothing new is wrong', (id, name) => {
    const d = done(id);
    const at = room(d, name);
    const r = redesign(d, [at.room.key], { grow: true });
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
    for (const p of r.proposals) {
      expect(p.asks).toBe(true);
      const [was, now] = [boxes(d), boxes(p.next)];
      expect(now).toHaveLength(was.length + 1);
      const added = now.find((b) => !was.some((q) => q.id === b.id))!;
      for (const b of was) if (p.next.entities[b.id]!.levelId === p.next.entities[added.id]!.levelId) expect(intersectionArea(b.r, added.r)).toBeLessThan(1000);
      const grown = designFacts(p.next).rooms.find((q) => q.furniture.some((e) => at.furniture.some((w) => w.id === e.id)))!;
      expect(grown.room.containerIds).toContain(added.id);
      expect(grown.room.areaMm2).toBeGreaterThan(at.room.areaMm2 + 5e6);
      expect(newProblems(findings(d), p.after)).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
    }
    expect(redesign(d, [at.room.key], { grow: true }).proposals.map((p) => p.id)).toEqual(r.proposals.map((p) => p.id));
  }, 120_000);
  it('a name the owner gave the room stays with it', () => {
    const d0 = done('townhouse');
    const key = room(d0, 'Great room (Ground)').room.key;
    const d = { ...d0, spaces: { ...d0.spaces, [key]: { ...(d0.spaces[key] ?? { use: 'living' as const }), name: 'Our den' } } };
    const p = redesign(d, [key], { grow: true }).proposals[0]!;
    expect(designFacts(p.next).rooms.some((r) => r.name.startsWith('Our den') && r.room.containerIds.some((id) => id.startsWith('added-')))).toBe(true);
  }, 120_000);
  it('says why not: upstairs, and for several rooms', () => {
    const d = done('townhouse');
    const [up] = designFacts(d).rooms.filter((r) => r.room.levelId !== d.levels[0]!.id);
    expect(redesign(d, [up!.room.key], { grow: true }).reason).toMatch(/lowest floor/);
    expect(redesign(d, designFacts(d).rooms.map((r) => r.room.key), { grow: true }).reason).toMatch(/one room/);
  });
});

it('one piece that fits nowhere else stays, and the rest of the room is arranged round it', () => {
  const d = finishHome(sampleDesign('backyard-adu')!, { electrical: true, hvac: true, space: false }).design;
  // before 2026-12-29 this room had no other layout at all
  const r = redesign(d, [room(d, 'Great room').room.key]);
  expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
  for (const p of r.proposals) expect(newProblems(findings(d), p.after)).toEqual([]);
}, 60_000);

it('what belongs together moves together', () => {
  const d = sampleDesign('two-bedroom')!;
  const groups = furnitureGroups(room(d, 'Great room').furniture);
  const table = groups.find((g) => g.items[0]!.type.startsWith('diningTable'))!;
  expect(table.items.filter((e) => e.type === 'diningChair').length).toBeGreaterThan(1);
  expect(groups.flatMap((g) => g.items)).toHaveLength(room(d, 'Great room').furniture.length);
});
it('the widest open piece of floor gets smaller when something is put in the middle', () => {
  const r = room(R2, 'Living room');
  const b = r.room.bounds;
  const table = { id: 't', levelId: r.room.levelId, kind: 'furniture', type: 'diningTable4', cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, rot: 0 } as FurnitureEntity;
  expect(openCircle(r, [])).toBeGreaterThan(openCircle(r));
  expect(openCircle(r, [...r.furniture, table])).toBeLessThan(openCircle(r));
});
