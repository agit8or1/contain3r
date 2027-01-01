/**
 * The same plan with cheaper parts (directive R2, sections 30.3 and 30.4): what costs a class more only because
 * of its size or kind is tried smaller or plainer, one part after another. A part stays as it is when anything
 * that works now would stop working, when it is locked, or when the owner chose a product for it. What is saved
 * is read from the estimate of the build plans, at its published averages or the owner's rates.
 */
import { OPENING_DEFS, formatLength, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts, glassMm2 } from './facts.js';
import { findings } from './findings.js';
import { about, planCost } from '../costs.js';

/** a common window width under the size from which cutting the steel is priced as a large opening */
const WINDOW_MM = 1219;
const LARGE_MM = 1524;
/** a room keeps at least this part of its glass */
const GLASS = 0.6;
const DEARER: ReadonlySet<string> = new Set(['pocketDoor', 'barnDoor']);

export interface SavingsPlan {
  next: Design;
  /** what was changed and about what it saves, in words */
  changes: string[];
  savedCents: number;
}
interface Kind {
  of: (d: Design, o: OpeningEntity) => boolean;
  to: (o: OpeningEntity) => OpeningEntity;
  say: (n: number, units: Design['units']) => string;
}
const hostKind = (d: Design, o: OpeningEntity) => (o.hostId === null ? undefined : d.entities[o.hostId]?.kind);
const KINDS: readonly Kind[] = [
  {
    of: (d, o) => hostKind(d, o) === 'wall' && DEARER.has(o.type),
    to: (o) => {
      const next = { ...o, type: 'door' as const };
      delete next.door;
      return next;
    },
    say: (n) => (n === 1 ? 'A pocket or barn door indoors becomes a hinged door' : `${n} pocket or barn doors indoors become hinged doors`),
  },
  {
    of: (d, o) => hostKind(d, o) === 'container' && OPENING_DEFS[o.type].kind === 'window' && o.widthMm >= LARGE_MM,
    to: (o) => ({ ...o, widthMm: WINDOW_MM }),
    say: (n, units) => `${n === 1 ? 'A window' : `${n} windows`} of ${formatLength(LARGE_MM, units)} or wider ${n === 1 ? 'becomes' : 'become'} ${formatLength(WINDOW_MM, units)} wide: a smaller cut in the steel`,
  },
];

/** Says what it looks at, all kinds or `only` one (0 doors, 1 windows); null when nothing can be had cheaper without giving something up. */
export function* saving(d: Design, only?: number): Generator<string, SavingsPlan | null> {
  let cur = d;
  const list = findings(d);
  const counts = homeCounts(designFacts(d));
  const glassOf = (x: Design) => new Map(designFacts(x).rooms.map((r) => [r.room.key, r.openings.reduce((n, o) => n + (o.outside ? glassMm2(o.o) : 0), 0)]));
  const glass = glassOf(d);
  const chosen = new Set(Object.values(d.selections ?? {}).map((s) => s.entityId));
  const changes: string[] = [];
  let cents = planCost(d).totalCents;
  const start = cents;
  for (const k of only === undefined ? KINDS : [KINDS[only]!]) {
    const before = cents;
    let n = 0;
    const all = Object.values(d.entities).filter((e): e is OpeningEntity => e.kind === 'opening' && !e.locked && !chosen.has(e.id) && k.of(d, e)).sort((a, b) => a.id.localeCompare(b.id));
    for (const [i, o] of all.entries()) {
      yield `part ${i + 1} of ${all.length} that may cost less`;
      const next: Design = { ...cur, entities: { ...cur.entities, [o.id]: k.to(o) } };
      const cost = planCost(next).totalCents;
      if (cost >= cents || newProblems(list, findings(next)).length || countChanges(counts, homeCounts(designFacts(next))).length) continue;
      const now = glassOf(next);
      if ([...glass].some(([room, was]) => (now.get(room) ?? 0) < was * GLASS)) continue;
      cur = next;
      cents = cost;
      n++;
    }
    if (n) changes.push(`${k.say(n, d.units)}, about ${about(before - cents)} less`);
  }
  return changes.length ? { next: cur, changes, savedCents: start - cents } : null;
}
