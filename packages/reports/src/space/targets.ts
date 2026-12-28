/**
 * What each room is for and how large it is comfortably (space-planning directive 2026-12-28, sections 3 and
 * 8). Comfort targets of this program or the owner's own: never a limit of a building code, and never the
 * reason a design is called unsafe.
 */
import { SPACE_ROOMS, bedsIn, type Design, type SpaceMode, type SpaceRoom, type SpaceUse } from '@contain3r/model/v4';
import type { SnapRoom } from '@contain3r/engine';
import type { Facts, RoomFacts } from '../checks/facts.js';

export const DOUBLE_BED = /^bed(King|Queen|Full)$/;
const M2 = 1e6;
const MODE: Readonly<Record<SpaceMode, number>> = { compact: 0.8, comfort: 1, luxury: 1.3 };
/** shared rooms are planned for this many people; each one more adds a share */
const PEOPLE = 4;
const EACH = 0.06;
const MOST = 1.5;
const SHARED: ReadonlySet<SpaceRoom> = new Set(['great', 'living', 'dining', 'kitchen']);

export interface People {
  adults: number;
  children: number;
  guests: number;
  /** living here, without guests */
  home: number;
  /** false: read from the beds that are drawn */
  said: boolean;
}
export function peopleOf(d: Design): People {
  const p = d.space?.people;
  if (p && (p.adults ?? 0) + (p.children ?? 0) > 0) {
    const [adults, children, guests] = [p.adults ?? 0, p.children ?? 0, p.guests ?? 0];
    return { adults, children, guests, home: adults + children, said: true };
  }
  // the largest bed is shared; every other bed is one person's, a bunk two people's
  const beds = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && bedsIn(e.type) ? [e.type] : []));
  const home = beds.reduce((n, t) => n + bedsIn(t), 0) + (beds.some((t) => DOUBLE_BED.test(t)) ? 1 : 0);
  return { adults: Math.min(2, home), children: Math.max(0, home - 2), guests: p?.guests ?? 0, home, said: false };
}

export interface Target {
  /** what the room serves as, with the target of each */
  uses: SpaceRoom[];
  label: string;
  leastMm2: number;
  good: [number, number];
  mostMm2: number;
  /** comfortable narrowest side, and the least that works; null for an open room, which has no one width */
  wideMm: number | null;
  leastWideMm: number | null;
  /** the range is the owner's */
  own: boolean;
}

/** The bedroom of the adults: the largest bed, then the largest room; the same one every time. */
export function primaryBedroom(f: Facts): RoomFacts | null {
  const bed = (r: RoomFacts) => Math.max(...r.furniture.map((e) => (e.type === 'bedKing' ? 3 : e.type === 'bedQueen' ? 2 : bedsIn(e.type) ? 1 : 0)), 0);
  const named = f.rooms.filter((r) => r.kind === 'bedroom' && /primary|master/i.test(r.room.tag.name ?? ''));
  const all = named.length ? named : f.rooms.filter((r) => r.kind === 'bedroom');
  return [...all].sort((a, b) => bed(b) - bed(a) || b.areaMm2 - a.areaMm2 || (a.room.key < b.room.key ? -1 : 1))[0] ?? null;
}
/** Bathrooms whose only doors lead into the given room. */
export const ensuites = (f: Facts, of: RoomFacts): RoomFacts[] =>
  f.rooms.filter((r) => {
    if (r.kind !== 'bathroom') return false;
    const doors = r.openings.filter((o) => o.passage && !o.outside);
    return doors.length > 0 && doors.every((o) => o.a === of.room || o.b === of.room);
  });

const COMMON: Readonly<Partial<Record<SpaceUse, SpaceRoom>>> = { kitchen: 'kitchen', dining: 'dining', living: 'living', office: 'office', laundry: 'laundry' };

/** What a room serves as, from its use and from what stands in it; empty when nothing says so. */
export function usesOf(f: Facts, r: RoomFacts, s: SnapRoom, primary: RoomFacts | null): SpaceRoom[] {
  if (r.kind === 'bathroom') {
    if (!r.furniture.some((e) => /^(shower|bathtub|tub)/.test(e.type))) return ['halfBath'];
    return [primary && ensuites(f, primary).includes(r) ? 'primaryBath' : 'bath'];
  }
  if (r.kind === 'bedroom') return [r === primary ? 'primary' : r.furniture.some((e) => bedsIn(e.type)) && !r.furniture.some((e) => DOUBLE_BED.test(e.type)) ? 'twin' : 'bedroom'];
  if (s.use === 'closet' || s.use === 'pantry') return [s.use];
  const found = new Set((s.floor?.zones ?? []).flatMap((z) => COMMON[z.use] ?? []));
  const said = COMMON[s.use];
  if (said) found.add(said);
  if (s.use === 'great') for (const k of ['kitchen', 'dining', 'living'] as const) found.add(k);
  const out: SpaceRoom[] = [];
  if (found.has('kitchen') && found.has('living')) out.push('great');
  else for (const k of ['kitchen', 'dining', 'living'] as const) if (found.has(k)) out.push(k);
  for (const k of ['office', 'laundry'] as const) if (found.has(k)) out.push(k);
  if (r.sleeps) out.push('bedroom');
  return out;
}

export function targetOf(d: Design, uses: readonly SpaceRoom[], people: People, open: boolean): Target | null {
  if (!uses.length) return null;
  const mode = MODE[d.space?.mode ?? 'comfort'];
  const each = uses.map((k) => {
    const t = SPACE_ROOMS[k];
    const own = d.space?.sizes?.[k];
    if (own) return { least: Math.min(t.least, own[0]), good: own, most: Math.max(own[1], own[1] * (t.most / t.good[1])), own: true };
    const n = mode * (SHARED.has(k) ? Math.min(MOST, 1 + Math.max(0, people.home - PEOPLE) * EACH) : 1);
    return { least: t.least, good: [Math.max(t.least, t.good[0] * n), Math.max(t.least, t.good[1] * n)] as [number, number], most: t.most * Math.max(1, n), own: false };
  });
  const sum = (g: (x: (typeof each)[number]) => number) => each.reduce((n, x) => n + g(x), 0) * M2;
  const one = uses.length === 1 && !open ? SPACE_ROOMS[uses[0]!] : null;
  return {
    uses: [...uses],
    label: uses.map((k) => SPACE_ROOMS[k].label).join(' + '),
    leastMm2: sum((x) => x.least),
    good: [sum((x) => x.good[0]), sum((x) => x.good[1])],
    mostMm2: sum((x) => x.most),
    wideMm: one ? one.wide[0] : null,
    leastWideMm: one ? one.leastWide : null,
    own: each.some((x) => x.own),
  };
}
