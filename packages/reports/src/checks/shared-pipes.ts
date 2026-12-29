/**
 * Rooms with water put their fixtures next to each other's pipes (directive R2, section 30.4: shared plumbing walls,
 * shorter routes). One bathroom or laundry after another; only its fixtures move, never the other furniture, a wall, or
 * the machines and the kitchen of a room people live in. A room stays
 * as it is when nothing gets clearly shorter, or when anything that works now would stop working.
 */
import { formatLength, type Design } from '@contain3r/model/v4';
import { plumbingPlan } from '@contain3r/engine';
import { forMachines } from '../space/near.js';
import { follow, newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { findings, fixtureLimits } from './findings.js';
import { furnitureGroups, isWet, roomLayouts } from './redesign.js';

/** less than this is not worth moving a bathroom for */
const WORTH_MM = 1500;
/** layouts of a room that are checked with the whole home */
const TRIES = 5;

export const pipeMm = (d: Design): number => plumbingPlan(d).pipe.reduce((n, p) => n + p.lengthMm, 0);

export interface PipesPlan {
  next: Design;
  changes: string[];
  /** one room after another, each on top of the one before */
  steps: { label: string; next: Design; room: string }[];
  savedMm: number;
}
/** Says which room it looks at; null when the pipes cannot get shorter without giving something up. */
export function* sharingPipes(d: Design): Generator<string, PipesPlan | null> {
  const f = designFacts(d);
  const wet = f.rooms.filter((r) => r.furniture.some(isWet));
  const rooms = wet.filter((r) => (r.kind === 'bathroom' || forMachines(r)) && !r.room.tag.locked);
  if (wet.length < 2 || !rooms.length) return null;
  const list = findings(d);
  const counts = homeCounts(f);
  const lim = fixtureLimits({});
  const start = pipeMm(d);
  let [cur, mm] = [d, start];
  const steps: PipesPlan['steps'] = [];
  // small rooms first: they have the fewest places for their fixtures
  for (const was of [...rooms].sort((a, b) => a.areaMm2 - b.areaMm2)) {
    yield `pipes of ${was.name}`;
    const r = designFacts(cur).rooms.find((q) => q.furniture.some((e) => was.furniture.some((w) => w.id === e.id)));
    if (!r) continue;
    const others = new Set(furnitureGroups(r.furniture, true).filter((g) => !g.wet).flatMap((g) => g.items.map((e) => e.id)));
    const shorter = roomLayouts(cur, r, lim, others, { machines: true })
      .map((l) => {
        const next: Design = { ...cur, entities: { ...cur.entities, ...Object.fromEntries(l.items.map((e) => [e.id, e])) } };
        return { next, mm: pipeMm(next) };
      })
      .filter((x) => x.mm < mm - WORTH_MM)
      .sort((a, b) => a.mm - b.mm);
    for (const x of shorter.slice(0, TRIES)) {
      yield `pipes of ${was.name}`;
      const next = follow(d, x.next);
      if (newProblems(list, findings(next)).length || countChanges(counts, homeCounts(designFacts(next))).length) continue;
      // a heater on the wall may have moved with the rest
      const now = pipeMm(next);
      if (now > mm - WORTH_MM) continue;
      steps.push({ next, room: was.name, label: `Fixtures of ${was.name} moved next to the pipes of other rooms: ${formatLength(Math.round((mm - now) / 304.8) * 304.8, d.units)} less pipe` });
      [cur, mm] = [next, now];
      break;
    }
  }
  return steps.length ? { next: cur, changes: steps.map((s) => s.label), steps, savedMm: start - mm } : null;
}
