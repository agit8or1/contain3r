/** Fixtures next to the pipes of the next room (directive R2 section 30.4), and the same as an aim of "Redesign this area". */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { drawnBefore } from './drawn-before.js';
import { newProblems } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { REDESIGN_AIMS, furnitureGroups, isWet, redesign } from '../src/checks/redesign.js';
import { SPACE_LEVELS, choosingSpace, improvingSpace } from '../src/checks/space-steps.js';
import { pipeMm, sharingPipes } from '../src/checks/shared-pipes.js';

const NOW = new Date('2026-12-29T00:00:00Z');
// the duplex as it was before its bathrooms were drawn along one line of pipes
const laidOut = (id: string) => withHvac(withElectrical(id === 'side-by-side-duplex' ? drawnBefore(id) : sampleDesign(id, NOW)!));
const shorter = (d: Design) => {
  const g = sharingPipes(d);
  for (;;) {
    const s = g.next();
    if (s.done) return s.value;
  }
};
const furniture = (d: Design) => Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
const moved = (a: Design, b: Design) => furniture(a).filter((e) => { const n = b.entities[e.id] as FurnitureEntity | undefined; return !n || n.cx !== e.cx || n.cy !== e.cy || n.rot !== e.rot || n.type !== e.type; });

describe('shorter pipes', () => {
  it.each(['one-bedroom', 'spa-retreat', 'side-by-side-duplex'])('%s: less pipe as it says, no new problem, and only fixtures of bathrooms and laundries move', (id) => {
    const d = laidOut(id);
    const was = JSON.stringify(d);
    const s = shorter(d)!;
    expect(s.savedMm).toBeCloseTo(pipeMm(d) - pipeMm(s.next));
    expect(s.savedMm).toBeGreaterThan(1500);
    expect(s.changes[0]).toMatch(/less pipe$/);
    expect(newProblems(findings(d), findings(s.next))).toEqual([]);
    const m = moved(d, s.next);
    expect(m.length).toBeGreaterThan(0);
    const rooms = designFacts(d).rooms;
    for (const e of m) {
      const r = rooms.find((q) => q.furniture.some((x) => x.id === e.id))!;
      expect(isWet(e) || e.type === 'dryer', e.type).toBe(true);
      expect(r.furniture.some((x) => /^(sofa|bed|stove)/.test(x.type)), r.name).toBe(false);
    }
    expect(furniture(s.next).map((e) => `${e.id} ${e.type}`).sort()).toEqual(furniture(d).map((e) => `${e.id} ${e.type}`).sort());
    expect(validateDesign(JSON.parse(JSON.stringify(s.next)))).toMatchObject({ ok: true, issues: [] });
    expect(JSON.stringify(d)).toBe(was);
  }, 60_000);
  it('what is locked stays, and a home with one room with water has nothing to share', () => {
    const d = laidOut('one-bedroom');
    const locked: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, e.kind === 'furniture' ? { ...e, locked: true } : e])) };
    expect(shorter(locked)).toBeNull();
    const dry: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && /^(sink|dishwasher|washer|waterHeater)/.test(e.type)))) };
    expect(shorter(dry)).toBeNull();
  }, 60_000);
  it('a washer and its dryer are one group', () => {
    const at = (id: string, type: FurnitureEntity['type'], cx: number): FurnitureEntity => ({ id, kind: 'furniture', levelId: 'l', type, cx, cy: 0, rot: 0 });
    expect(furnitureGroups([at('a', 'washer', 0), at('b', 'dryer', 720), at('c', 'dryer', 4000)], true).map((g) => g.items.map((e) => e.id))).toEqual([['a', 'b'], ['c']]);
  });
  it('is one of the layouts of "Redesign this area"', () => {
    const d = laidOut('one-bedroom');
    const bath = designFacts(d).rooms.find((r) => r.kind === 'bathroom')!;
    const p = redesign(d, [bath.room.key]).proposals.find((x) => x.label.includes(REDESIGN_AIMS.pipes));
    expect(p).toBeDefined();
    expect(pipeMm(p!.next)).toBeLessThan(pipeMm(d));
  }, 60_000);
});

it('is a kind of its own in "Auto-Correct and improve": in the third level, room by room, each left out on its own', () => {
  expect(SPACE_LEVELS[2].kinds).not.toContain('pipes');
  expect(SPACE_LEVELS[3].kinds).toContain('pipes');
  const run = <T,>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
  let kept = 0;
  for (const id of ['side-by-side-duplex', 'kitchen-theater-six', 'one-bedroom']) {
    const d = laidOut(id);
    const plan = run(improvingSpace(d, ['pipes']));
    // done, or said why not: where the rooms lose by it
    if (!plan.steps.length) { expect(plan.left.join(' '), id).toMatch(/would save pipe/); continue; }
    kept++;
    expect(plan.now.score.value!).toBeGreaterThanOrEqual(plan.was.score.value!);
    expect(pipeMm(plan.next)).toBeLessThan(pipeMm(d));
    const c = run(choosingSpace(plan, new Set([0])));
    expect(c.skipped).toEqual([]);
    expect(pipeMm(c.next)).toBeLessThan(pipeMm(d));
    expect(newProblems(findings(d), findings(c.next))).toEqual([]);
  }
  expect(kept).toBeGreaterThan(0);
}, 120_000);
