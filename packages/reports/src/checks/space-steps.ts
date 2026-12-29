/**
 * The improvements of the space engine, side by side with the design and one by one (space-planning directive
 * 2026-12-28, sections 18 and 20): what each changes and costs, and a design with only those that are wanted,
 * checked again in full. Works on copies; the design given is never changed.
 */
import { FURNITURE_DEFS, formatArea, formatLength, type Design, type Entity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { entityRect, intersectionArea, type Rect } from '@contain3r/geometry';
import type { Cell, ReportDoc } from '../doc.js';
import { clearDoor, turningCircle } from './accessible.js';
import { correcting } from './correct-all.js';
import { keepingSteel } from './steel.js';
import { storing } from './storage.js';
import { RECOVERY_KINDS, recovering, type RecoveryKind } from '../space/recover.js';
import { spaceReport, type SpaceReport, type SpaceScore } from '../space/score.js';
import { costDifference } from './check.js';
import { corrections, follow, newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { seatingAll } from './dining.js';
import { findings } from './findings.js';
import { sharingPipes } from './shared-pipes.js';
import { steelImpact } from './steel.js';

/** Everything Auto-Correct can do here, in the order it is done: what is wrong first, the steel last, on the home as it is lived in. */
export type ChangeKind = 'problems' | RecoveryKind | 'places' | 'kitchen' | 'dining' | 'pipes' | 'steel';
export const CHANGE_KINDS: Readonly<Record<ChangeKind, string>> = {
  problems: 'Problems corrected first',
  ...RECOVERY_KINDS,
  places: 'Pantry, coat and linen closets',
  kitchen: 'More counter beside the stove and the sink',
  dining: 'A place at the table for everyone',
  pipes: 'Bathrooms and laundries nearer to other pipes',
  steel: 'Shorter openings in steel walls',
};
const isRecovery = (k: ChangeKind): k is RecoveryKind => k in RECOVERY_KINDS;

export const SPACE_LEVELS = {
  1: { label: 'Conservative', about: 'Furniture stood another way, closets added and inside doors moved along their wall. No wall moves.', kinds: ['problems', 'furniture', 'storage', 'door'] },
  2: { label: 'Balanced', about: 'Also moves interior walls and exchanges beds between rooms.', kinds: ['problems', 'furniture', 'storage', 'door', 'wall', 'exchange', 'places'] },
  3: { label: 'Comprehensive', about: 'Also adds counter where a kitchen has too little and chairs or a longer table where not everyone has a place, turns the fixtures of bathrooms and laundries round where that saves pipe, and makes openings in the container walls shorter where every way still works, so that rooms are less open to each other.', kinds: ['problems', 'furniture', 'storage', 'door', 'wall', 'exchange', 'places', 'kitchen', 'dining', 'pipes', 'steel'] },
} as const satisfies Record<number, { label: string; about: string; kinds: readonly ChangeKind[] }>;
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
  /** for people who use a wheelchair or walk with aids, as drawn; no finding of compliance */
  access: {
    /** the narrowest way through a door indoors, an estimate; null without one */
    doorMm: number | null;
    /** rooms with a free circle to turn in, of all rooms */
    turn: number;
    of: number;
  };
}
/** a free circle a wheelchair turns in: 60 in, 2010 ADA Standards 304.3.1 */
const TURN_MM = 1524;
export interface SpaceStep {
  kind: ChangeKind;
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
  const f = r.floor.facts;
  const doors = f.rooms.flatMap((q) => q.openings.filter((o) => o.passage && !o.outside).map((o) => clearDoor(o.o)));
  const turn = f.rooms.filter((q) => turningCircle((q.finished ?? q.room).rects, q.furniture.map((e) => entityRect(d, e)!)).acrossMm >= TURN_MM).length;
  return {
    access: { doorMm: doors.length ? Math.min(...doors) : null, turn, of: f.rooms.length },
    score: r.score, totalMm2: r.floor.totalMm2, spareMm2: r.floor.spareMm2, hallMm2: r.floor.hallMm2, storageMm2, steel: steelImpact(d).share,
    rooms: r.floor.rooms.map((q) => ({ key: q.room.room.key, name: q.room.name, areaMm2: q.room.areaMm2, narrowMm: Number.isFinite(q.narrowMm) ? q.narrowMm : null })),
  };
}

/** What would change, each step with its cost. Says what it looks at; answer true to end the search with what was found so far. */
export function* improvingSpace(d: Design, kinds: readonly ChangeKind[] = Object.keys(RECOVERY_KINDS) as RecoveryKind[]): Generator<string, SpacePlan> {
  const base = spaceReport(d);
  let [cur, report] = [d, base];
  let enough = false;
  /** a search inside this one: passes on what it says, and remembers that it was told to end */
  function* within<T>(run: Generator<string, T>, words = ''): Generator<string, T> {
    let s = run.next();
    while (!s.done) {
      enough = !!(yield `${words}${s.value}`) || enough;
      s = run.next(...((enough ? [true] : []) as []));
    }
    return s.value;
  }
  const found: Omit<SpaceStep, 'before' | 'cents'>[] = [];
  const left: string[] = [];
  const add = (kind: ChangeKind, label: string, next: Design, rooms: string[] = []) => {
    const after = spaceReport(next);
    found.push({ kind, label, next, from: report.score.value ?? 0, to: after.score.value ?? 0, rooms });
    [cur, report] = [next, after];
  };
  if (kinds.includes('problems')) {
    const plan = yield* within(correcting(d), 'a problem: ');
    for (const s of plan.steps) add('problems', s.proposal.label, s.proposal.next);
    for (const s of plan.offers) left.push(`Needs your yes, under Checks: ${s.proposal.label}.`);
  }
  const recovery = kinds.filter(isRecovery);
  if (recovery.length && !enough) {
    const r = yield* within(recovering(cur, { kinds: recovery }));
    for (const s of r.steps) found.push({ kind: s.kind, label: s.label, next: s.next, from: s.before, to: s.after, rooms: s.rooms });
    left.push(...r.left);
    [cur, report] = [r.next, r.report];
  }
  if (kinds.includes('places') && !enough) {
    const plan = yield* within(storing(cur), 'storage: ');
    for (const p of plan.places) {
      const next = follow(cur, { ...cur, entities: { ...cur.entities, [p.item.id]: p.item } });
      // looked for beside each other, checked one by one
      if (!newProblems(findings(cur), findings(next)).length) add('places', p.label, next);
    }
  }
  if (kinds.includes('kitchen') && !enough) {
    // two homes in one design have two kitchens
    for (const rule of findings(cur, { takeoff: computeTakeoffV2(cur) }).filter((x) => x.rule === 'livable.worktop')) {
      enough = !!(yield 'more counter in the kitchen') || enough;
      if (enough) break;
      const p = corrections(cur, rule, { takeoff: computeTakeoffV2(cur) }).proposals[0];
      if (!p) continue;
      if ((spaceReport(p.next).score.value ?? 0) < (report.score.value ?? 0)) left.push(`${p.label}: possible, and to be had under Checks. It is not done here because the rooms would lose more by it than that is worth.`);
      else add('kitchen', p.label, p.next, rule.rooms.map((q) => q.key));
    }
  }
  if (kinds.includes('dining') && !enough) {
    const p = yield* within(seatingAll(cur));
    if (p) add('dining', p.label, p.next, [p.room]);
  }
  if (kinds.includes('pipes') && !enough) {
    const p = yield* within(sharingPipes(cur), 'shorter pipes: ');
    if (p && (spaceReport(p.next).score.value ?? 0) < (report.score.value ?? 0)) left.push('The fixtures of bathrooms and laundries stay where they are: other places would save pipe, but the rooms would lose more by it than that is worth.');
    else for (const q of p?.steps ?? []) add('pipes', q.label, q.next, [q.room]);
  }
  if (kinds.includes('steel') && !enough) {
    const s = yield* within(keepingSteel(cur), 'the steel that can stay: ');
    // less steel cut is no gain where the rooms lose more by it
    if (s && (spaceReport(s.next).score.value ?? 0) < (report.score.value ?? 0)) left.push('The openings in the steel walls stay as they are: shorter ones would cost less, but the rooms would lose more by it than that is worth.');
    else if (s) add('steel', s.changes.join('. '), s.next);
  }
  let before = d;
  const steps: SpaceStep[] = [];
  for (const s of found) {
    yield `the cost of ${steps.length + 1} of ${found.length}`;
    steps.push({ ...s, before, cents: costDifference(before, s.next).cents });
    before = s.next;
  }
  return { base: d, next: cur, was: spaceFigures(d, base), now: spaceFigures(cur, report), steps, left, cents: steps.length ? costDifference(d, cur).cents : 0 };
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
    const ids = [...new Set([...Object.keys(s.before.entities), ...Object.keys(s.next.entities)])].filter((id) => !same(s.before.entities[id], s.next.entities[id]) && (s.kind === 'problems' || !laid(s.before.entities[id] ?? s.next.entities[id])));
    if (ids.some((id) => !laid(s.before.entities[id] ?? s.next.entities[id]) && !same(cur.entities[id], s.before.entities[id]))) {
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

/** The steps that change something on a part of the floor, by their place in the list. */
export function stepsAt(steps: readonly SpaceStep[], levelId: string, rects: readonly Rect[]): number[] {
  const on = (d: Design, id: string) => {
    const e = d.entities[id];
    if (!e || laid(e) || e.kind === 'join' || e.levelId !== levelId) return false;
    const q = entityRect(d, e);
    return !!q && rects.some((r) => intersectionArea(q, r) > 1e4);
  };
  return steps.flatMap((s, i) => ([...new Set([...Object.keys(s.before.entities), ...Object.keys(s.next.entities)])].some((id) => !same(s.before.entities[id], s.next.entities[id]) && (on(s.before, id) || on(s.next, id))) ? [i] : []));
}

export interface SpaceRow {
  role: string;
  label: string;
  was: string;
  now: string;
}
/** The two designs measure by measure, the same in the dialog and on paper; rooms only where they differ. */
export function spaceRows(was: SpaceFigures, now: SpaceFigures, units: Design['units']): SpaceRow[] {
  const area = (mm2: number) => formatArea(mm2, units);
  const row = (role: string, label: string, f: (x: SpaceFigures) => string): SpaceRow => ({ role, label, was: f(was), now: f(now) });
  const room = (q: SpaceFigures['rooms'][number]) => `${area(q.areaMm2)}${q.narrowMm ? `, ${formatLength(q.narrowMm, units)} at its narrowest` : ''}`;
  return [
    row('score', 'Score', (x) => (x.score.value === null ? 'not measured' : `${x.score.value.toFixed(1)} of 100`)),
    ...was.score.parts.filter((p) => p.value !== null).map((p) => row(`part-${p.part}`, p.label, (x) => { const v = x.score.parts.find((q) => q.part === p.part)?.value; return v === null || v === undefined ? 'not measured' : `${Math.round(v)}`; })),
    row('spare', 'Floor of no use', (x) => area(x.spareMm2)),
    row('halls', 'Halls', (x) => `${area(x.hallMm2)}, ${Math.round((100 * x.hallMm2) / Math.max(1, x.totalMm2))} %`),
    row('storage', 'Floor under closets, dressers and shelves', (x) => area(x.storageMm2)),
    row('steel', 'Share of the steel walls cut away', (x) => `${(100 * x.steel).toFixed(1)} %`),
    row('turn', `Rooms with a free circle of ${formatLength(TURN_MM, units)} to turn a wheelchair`, (x) => `${x.access.turn} of ${x.access.of}`),
    row('door', 'Narrowest way through a door indoors, about', (x) => (x.access.doorMm === null ? 'no door' : formatLength(x.access.doorMm, units))),
    row('must', 'Has to be solved whatever the score', (x) => String(x.score.mustSolve.length)),
    ...was.rooms.flatMap((r): SpaceRow[] => {
      const n = now.rooms.find((q) => q.key === r.key);
      return n && Math.abs(n.areaMm2 - r.areaMm2) < 5e4 ? [] : [{ role: 'room', label: r.name, was: room(r), now: n ? room(n) : 'changed with its walls' }];
    }),
  ];
}

/** a part of the score that falls by this much is pointed out, whatever the total does */
export const FALL = 10;
/** The parts of the score the changes make clearly worse, the largest fall first: a total can rise and hide them. */
export function spaceFalls(was: SpaceFigures, now: SpaceFigures): string[] {
  return was.score.parts
    .flatMap((p) => {
      const v = now.score.parts.find((q) => q.part === p.part)?.value;
      return p.value === null || v === null || v === undefined || Math.round(p.value) - Math.round(v) < FALL ? [] : [{ by: p.value - v, text: `${p.label}: from ${Math.round(p.value)} to ${Math.round(v)}` }];
    })
    .sort((a, b) => b.by - a.by)
    .map((x) => x.text);
}

/** The comparison as a report; the plans and pictures come from the page, by their names. */
export function spaceComparison(plan: SpacePlan, wanted: ReadonlySet<number>, result: SpaceChoice, o: { meta: [string, string][]; pictures: boolean }): ReportDoc {
  const { base } = plan;
  const col = (key: string, label: string, width: number) => ({ key, label, kind: 'text' as const, width });
  const skipped = new Map(result.skipped.map((x) => [x.step, x.why]));
  const cost = (c: number) => (Math.abs(c) < 50 ? 'no change' : `${c > 0 ? '+' : '-'}$${Math.round(Math.abs(c) / 100).toLocaleString('en-US')}`);
  const falls = spaceFalls(plan.was, result.now);
  const plans = (d: Design, which: string, name: string) => d.levels.map((l, i) => ({ ref: `${which}-${i + 1}`, caption: `${name}, ${l.name}` }));
  return {
    title: 'A better use of the floor: before and after',
    subtitle: base.name,
    meta: o.meta,
    sections: [
      {
        heading: 'What changes',
        paragraphs: ['A comparison for planning. The sizes are comfort values of this program or your own, not limits of a code, and the score says nothing about safety or the structure. The design itself has not been changed by this comparison.'],
        table: {
          columns: [col('n', 'No.', 5), col('c', 'Change', 60), col('t', 'Taken', 34), col('m', 'Building cost', 16)],
          rows: plan.steps.map((s, i): Cell[] => [String(i + 1), s.label, !wanted.has(i) ? 'left out' : skipped.has(i) ? `not taken: ${skipped.get(i)}` : 'yes', cost(s.cents)]),
        },
      },
      {
        heading: 'Measured',
        ...(falls.length ? { paragraphs: [`Gets worse with the changes: ${falls.join('; ')}. The total score does not show this.`] } : {}),
        table: {
          columns: [col('w', 'What', 46), col('a', 'Your design', 30), col('b', 'With the changes', 30)],
          rows: [...spaceRows(plan.was, result.now, base.units).map((r): Cell[] => [r.label, r.was, r.now]), ['Estimated cost', '', `${cost(result.cents)}; furniture is not in the estimate`]],
        },
      },
      { heading: 'Your design', figures: [...plans(base, 'was', 'Floor plan before'), ...(o.pictures ? [{ ref: 'was-3d', caption: 'Inside, before (not to scale)' }] : [])] },
      { heading: 'With the changes', figures: [...plans(result.next, 'now', 'Floor plan after'), ...(o.pictures ? [{ ref: 'now-3d', caption: 'Inside, after (not to scale)' }] : [])] },
    ],
    footer: 'Preliminary, for planning only. Not for construction.',
  };
}
