/**
 * Which rooms belong near each other, and which apart (directive 2026-12-28, section 9): each wish has a
 * weight and is measured on foot through the home's own doors, not through walls or other people's bedrooms.
 */
import { formatLength } from '@contain3r/model/v4';
import { entityRect, type Pt } from '@contain3r/geometry';
import type { Facts, RoomFacts } from '../checks/facts.js';
import { indoorWay } from '../checks/indoor-way.js';
import { ensuites, primaryBedroom } from './targets.js';

export interface NearResult {
  text: string;
  /** 0 to 1: how well it is met */
  met: number;
  weight: number;
  rooms: RoomFacts[];
}
interface Place {
  r: RoomFacts;
  p: Pt;
}
/** comfortable up to the first distance, no longer convenient from the second on, mm */
const near = (mm: number, good: number, far: number) => (mm <= good ? 1 : mm >= far ? 0 : (far - mm) / (far - good));

/** Rooms whose only doors indoors lead to this one, which is therefore walked through. A bathroom or closet of a bedroom is meant so. */
export function behind(f: Facts, r: RoomFacts): RoomFacts[] {
  const beyond = [...new Set(r.openings.filter((o) => o.passage && !o.outside && o.a && o.b).map((o) => (o.a === r.room ? o.b! : o.a!)))].flatMap((x) => f.rooms.find((q) => q.room === x) ?? []);
  // the room itself is entered from somewhere else
  if (beyond.length < 2) return [];
  return beyond.filter((x) => {
    const suite = r.kind === 'bedroom' && (x.kind === 'bathroom' || x.room.tag.use === 'closet');
    return !suite && x.openings.filter((o) => o.passage && !o.outside).every((o) => o.a === r.room || o.b === r.room);
  });
}
/** a room for the machines: people carry washing there and leave doors and baskets open */
export const forMachines = (r: RoomFacts) => r.kind === 'laundry' || (r.kind !== 'bedroom' && r.kind !== 'bathroom' && r.furniture.some((e) => /^(washer|dryer)/.test(e.type)) && r.furniture.every((e) => /^(washer|dryer|utilitySink|waterHeater|hvac|closet|pantry)/.test(e.type)));

export function nearness(f: Facts): NearResult[] {
  const out: NearResult[] = [];
  const len = (mm: number) => formatLength(Math.round(mm / 304.8) * 304.8, f.d.units);
  const of = (re: RegExp): Place[] =>
    f.rooms.flatMap((r) => r.furniture.filter((e) => re.test(e.type)).map((e) => {
      const q = entityRect(f.d, e)!;
      return { r, p: { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 } };
    }));
  const way = (a: Place, b: Place) => (a.r.room.levelId !== b.r.room.levelId ? null : indoorWay(f, a.r, a.p, b.r, b.p));
  const nearest = (a: readonly Place[], b: readonly Place[]) => {
    let best: { mm: number; a: Place; b: Place } | null = null;
    for (const x of a) for (const y of b) {
      const mm = way(x, y);
      if (mm !== null && (!best || mm < best.mm)) best = { mm, a: x, b: y };
    }
    return best;
  };
  const [stove, table, sofa, wash, toilet, desk] = [of(/^stove$/), of(/^(diningTable|barStool)/), of(/^(sofa|loveseat|theaterSeats)/), of(/^washer$/), of(/^toilet/), of(/^desk$/)];
  const pair = (a: Place[], b: Place[], names: [string, string], weight: number, good: number, far: number) => {
    if (!a.length || !b.length) return;
    const n = nearest(a, b);
    const met = n ? near(n.mm, good, far) : 0;
    out.push({ weight, met, rooms: n ? [...new Set([n.a.r, n.b.r])] : [a[0]!.r, b[0]!.r], text: n ? `From ${names[0]} to ${names[1]}: about ${len(n.mm)}; ${len(good)} or less is comfortable.` : `There is no way indoors on one floor from ${names[0]} to ${names[1]}.` });
  };
  pair(stove, table, ['the stove', 'the table'], 3, 4570, 9140);
  pair(table, sofa, ['the table', 'the sofa'], 1, 7620, 15240);
  const beds = f.rooms.filter((r) => r.kind === 'bedroom');
  const bedPlace = (r: RoomFacts): Place => ({ r, p: r.room.labelAt });
  for (const r of beds) {
    const n = nearest([bedPlace(r)], toilet);
    if (toilet.length) out.push({ weight: 2, met: n ? near(n.mm, 9140, 21340) : 0, rooms: [r], text: n ? `From ${r.name} to the nearest toilet: about ${len(n.mm)}; ${len(9140)} or less is comfortable.` : `${r.name} has no toilet that is reached indoors on its floor.` });
  }
  if (wash.length && beds.length) pair(wash, beds.map(bedPlace), ['the washer', 'the nearest bedroom'], 1, 9140, 21340);
  const primary = primaryBedroom(f);
  if (primary && beds.length > 1 && f.rooms.filter((r) => r.kind === 'bathroom').length > 1) {
    const own = ensuites(f, primary);
    out.push({ weight: 2, met: own.length ? 1 : 0, rooms: [primary], text: own.length ? `${primary.name} has a bathroom of its own.` : `${primary.name} has no bathroom of its own, though the home has more than one.` });
  }
  // private rooms are not a way to somewhere else
  for (const r of f.rooms) {
    if (r.kind !== 'bedroom' && r.kind !== 'bathroom') continue;
    for (const x of behind(f, r)) out.push({ weight: 4, met: 0, rooms: [r, x], text: `${x.name} is reached only through ${r.name}.` });
  }
  for (const r of f.rooms.filter(forMachines)) for (const x of behind(f, r)) if (x.kind === 'bedroom' || x.kind === 'living') out.push({ weight: 3, met: 0, rooms: [r, x], text: `${x.name} is reached only through ${r.name}.` });
  const hot = desk.filter((q) => q.r.furniture.some((e) => /^(tvStand|theaterScreen)$/.test(e.type)));
  if (desk.length) out.push({ weight: 1, met: hot.length === desk.length ? 0 : 1, rooms: hot.map((q) => q.r), text: hot.length === desk.length ? 'The only place to work is in the room with the television.' : 'There is a place to work away from the television.' });
  const loud = wash.filter((q) => q.r.furniture.some((e) => /^(sofa|loveseat)$/.test(e.type)));
  if (wash.length) out.push({ weight: 1, met: loud.length ? 0 : 1, rooms: loud.map((q) => q.r), text: loud.length ? `The washer stands in the room people sit in, ${loud[0]!.r.name}.` : 'The washer stands apart from where people sit.' });
  return out;
}
