/** A bed in the open behind a wall with a door of its own (directive R2 2026-12-27, section 4). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Design, FurnitureEntity } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { homeCounts } from '../src/checks/counts.js';
import { wallsFor } from '../src/checks/new-wall.js';
import { swingClashes } from '../src/checks/ways.js';
import { applyCorrection, correctAll, corrections, findings, newProblems } from '../src/index.js';

const R2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const RULE = 'rooms.bed-standing-in-the-open';
const beds = (d: Design) => Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && /^bed/.test(e.type));
const open = (d: Design) => beds(d).filter((b) => designFacts(d).rooms.some((r) => r.kind !== 'bedroom' && r.furniture.some((e) => e.id === b.id)));

describe('a wall for a bed in the open', () => {
  const before = findings(R2);
  const x = before.find((q) => q.rule === RULE)!;
  const [p, ...more] = corrections(R2, x, {}, before).proposals;

  it('closes off every open bed of the room, and waits for a yes', () => {
    expect(open(R2)).toHaveLength(2);
    expect(p!.asks).toBe(true);
    for (const q of [p!, ...more]) {
      expect(open(q.next), q.label).toEqual([]);
      expect(findings(q.next).filter((y) => y.rule === RULE)).toEqual([]);
      expect(newProblems(before, q.after)).toEqual([]);
    }
  });
  it('adds walls and doors only: nothing is moved, no steel is cut, and it says what the home becomes', () => {
    const [a, b] = [homeCounts(designFacts(R2)), homeCounts(designFacts(p!.next))];
    expect(b).toEqual({ ...a, bedrooms: a.bedrooms + 2 });
    expect(p!.affects).toContain(`Bedrooms: ${b.bedrooms}, were ${a.bedrooms}.`);
    const added = Object.values(p!.next.entities).filter((e) => !R2.entities[e.id] && e.kind !== 'device');
    expect(added.map((e) => e.kind).sort()).toEqual(['opening', 'opening', 'wall', 'wall']);
    for (const [id, e] of Object.entries(R2.entities)) if (e.kind !== 'device') expect(p!.next.entities[id]).toEqual(e);
  });
  it('the doors open into the bedrooms, clear of what stands there', () => {
    const f = designFacts(p!.next);
    const mine = new Set(Object.keys(p!.next.entities).filter((id) => !R2.entities[id]));
    expect(swingClashes(f).filter((s) => s.ids.some((id) => mine.has(id)))).toEqual([]);
  });
  it('is one step that can be taken back', () => {
    const d = structuredClone(R2);
    expect(applyCorrection(R2, p!.next, p!.label, [])).toBeTruthy();
    expect(R2).toEqual(d);
  });
  it('Auto-Correct All offers it and does not do it by itself', () => {
    const r = correctAll(R2);
    expect(r.steps.some((s) => s.finding.rule === RULE)).toBe(false);
    expect(r.offers.some((s) => s.finding.rule === RULE)).toBe(true);
    const yes = correctAll(R2, { accept: new Set([x.id]) });
    expect(yes.steps.some((s) => s.finding.rule === RULE)).toBe(true);
    expect(open(yes.next)).toEqual([]);
  }, 60_000);
});

it('there is no place for a wall when furniture stands all along beside the bed', () => {
  const bed = open(R2)[0]!;
  expect(wallsFor(R2, bed).length).toBeGreaterThan(0);
  const box = Object.values(R2.entities).find((e) => e.kind === 'container' && Math.abs(e.cx - bed.cx) < 1300 && Math.abs(e.cy - bed.cy) < 6100)!;
  const full = { ...R2, entities: { ...R2.entities } };
  if (box.kind !== 'container') throw new Error('a container');
  for (let i = 0; i < 16; i++) full.entities[`w${i}`] = { id: `w${i}`, levelId: bed.levelId, kind: 'furniture', type: 'washer', cx: box.cx, cy: box.cy - 5700 + i * 760, rot: 0 };
  expect(wallsFor(full, bed)).toEqual([]);
});

it('the same people without a toilet are not a new problem behind a new wall; other people are', () => {
  const [a] = findings(R2).filter((q) => q.rule === 'rooms.no-toilet-without-going-outdoors');
  expect(a!.beds).toHaveLength(2);
  const one = { ...a!, id: 'F-NEW', rooms: [{ key: 'new', name: 'Bedroom 9' }], beds: [a!.beds![0]!] };
  expect(newProblems([a!], [one])).toEqual([]);
  expect(newProblems([a!], [{ ...one, beds: ['somebody'] }])).toHaveLength(1);
  expect(newProblems([a!], [{ ...one, beds: [] }])).toHaveLength(1);
});
