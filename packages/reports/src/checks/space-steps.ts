/**
 * The improvements of the space engine, side by side with the design and one by one (space-planning directive
 * 2026-12-28, sections 18 and 20): what each changes and costs, and a design with only those that are wanted,
 * checked again in full. Works on copies; the design given is never changed.
 */
import type { Design, Entity } from '@contain3r/model/v4';
import { FURNITURE_DEFS } from '@contain3r/model/v4';
import { RECOVERY_KINDS, recovering, type RecoveryKind } from '../space/recover.js';
import { spaceReport, type SpaceReport, type SpaceScore } from '../space/score.js';
import { costDifference } from './check.js';
import { follow, newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { findings } from './findings.js';
import { steelImpact } from './steel.js';

export const SPACE_LEVELS = {
  1: { label: 'Conservative', about: 'Furniture stood another way and closets added. No wall moves.', kinds: ['furniture', 'storage'] },
  2: { label: 'Balanced', about: 'Also moves interior walls and exchanges beds between rooms.', kinds: ['furniture', 'storage', 'wall', 'exchange'] },
} as const satisfies Record<number, { label: string; about: string; kinds: readonly RecoveryKind[] }>;
export type SpaceLevel = keyof typeof SPACE_LEVELS;

export interface SpaceFigures {
  score: SpaceScore;
  totalMm2: number;
  spareMm2: number;
  hallMm2: number;
  /** floor under closets, pantries, dressers and shelves */
  storageMm2: number;
  /** share of the steel walls cut away */
  steel: number;
  rooms: { key: string; name: string; areaMm2: number; narrowMm: number | null }[];
}
export interface SpaceStep {
  kind: RecoveryKind;
  label: string;
  before: Design;
  next: Design;
  /** points of the score, before and after */
  from: number;
  to: number;
  rooms: string[];
  cents: number;
}
export interface SpacePlan {
  base: Design;
  next: Design;
  was: SpaceFigures;
  now: SpaceFigures;
  steps: SpaceStep[];
  left: string[];
  cents: number;
}
const STORE = /^(closet|pantry|dresser|bookshelf|filingCab)/;
export function spaceFigures(d: Design, r: SpaceReport = spaceReport(d)): SpaceFigures {
  const storageMm2 = Object.values(d.entities).reduce((n, e) => n + (e.kind === 'furniture' && STORE.test(e.type) ? FURNITURE_DEFS[e.type].widthMm * FURNITURE_DEFS[e.type].depthMm : 0), 0);
  return {
    score: r.score, totalMm2: r.floor.totalMm2, spareMm2: r.floor.spareMm2, hallMm2: r.floor.hallMm2, storageMm2, steel: steelImpact(d).share,
    rooms: r.floor.rooms.map((q) => ({ key: q.room.room.key, name: q.room.name, areaMm2: q.room.areaMm2, narrowMm: Number.isFinite(q.narrowMm) ? q.narrowMm : null })),
  };
}

/** What the engine would change, each step with its cost. Says what it looks at. */
export function* improvingSpace(d: Design, kinds: readonly RecoveryKind[] = Object.keys(RECOVERY_KINDS) as RecoveryKind[]): Generator<string, SpacePlan> {
  const r = yield* recovering(d, { kinds });
  let before = d;
  const steps: SpaceStep[] = [];
  for (const s of r.steps) {
    yield `the cost of ${steps.length + 1} of ${r.steps.length}`;
    steps.push({ kind: s.kind, label: s.label, before, next: s.next, from: s.before, to: s.after, rooms: s.rooms, cents: costDifference(before, s.next).cents });
    before = s.next;
  }
  return { base: d, next: r.next, was: spaceFigures(d, r.base), now: spaceFigures(r.next, r.report), steps, left: r.left, cents: steps.length ? costDifference(d, r.next).cents : 0 };
}

export interface SpaceChoice {
  next: Design;
  now: SpaceFigures;
  cents: number;
  /** steps that could not be taken without the ones left out, by their place in the list, with the reason */
  skipped: { step: number; why: string }[];
}
const same = (a: Entity | undefined, b: Entity | undefined) => a === b || JSON.stringify(a) === JSON.stringify(b);
const laid = (e: Entity | undefined) => e?.kind === 'device' && !!e.auto;

/** The design with only the steps wanted, in their order; each is checked in full again, for it was found with the others. */
export function* choosingSpace(plan: Pick<SpacePlan, 'base' | 'steps'>, wanted: ReadonlySet<number>): Generator<string, SpaceChoice> {
  const { base, steps } = plan;
  let cur = base;
  let list = findings(base);
  const counts = homeCounts(designFacts(base));
  const skipped: SpaceChoice['skipped'] = [];
  for (const [i, s] of steps.entries()) {
    if (!wanted.has(i)) continue;
    yield `change ${i + 1} of ${steps.length}`;
    // outlets and air units are laid out again below: they follow the rooms
    const ids = [...new Set([...Object.keys(s.before.entities), ...Object.keys(s.next.entities)])].filter((id) => !same(s.before.entities[id], s.next.entities[id]) && !laid(s.before.entities[id] ?? s.next.entities[id]));
    if (ids.some((id) => !same(cur.entities[id], s.before.entities[id]))) {
      skipped.push({ step: i, why: 'it builds on a change you left out' });
      continue;
    }
    const entities = { ...cur.entities };
    for (const id of ids) {
      const e = s.next.entities[id];
      if (e) entities[id] = e;
      else delete entities[id];
    }
    const next = follow(cur, { ...cur, entities });
    const after = findings(next);
    const bad = newProblems(list, after)[0]?.text ?? countChanges(counts, homeCounts(designFacts(next)))[0];
    if (bad) {
      skipped.push({ step: i, why: `without the ones left out: ${bad}` });
      continue;
    }
    [cur, list] = [next, after];
  }
  yield 'the result';
  return { next: cur, now: spaceFigures(cur, spaceReport(cur, { findings: list })), cents: cur === base ? 0 : costDifference(base, cur).cents, skipped };
}
