/**
 * The rooms the owner wants near each other, joined or apart, measured on the plan (directive of 2026-12-31, section 5).
 * Near is the walk through the home's own doors; apart means no wall, floor opening or door in common. The distance that
 * counts as near is a planning value of this program. That rooms are apart says nothing about how much is heard.
 */
import { RELATION_ROOMS, formatLength, relationText, type Design, type RelationRoom, type RoomRelation } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import type { Rect } from '@contain3r/geometry';
import { ensuites, primaryBedroom } from '../space/targets.js';
import type { Facts, RoomFacts } from './facts.js';
import { indoorWay } from './indoor-way.js';
import type { Remark } from './surroundings.js';

export const NEAR_ROOM_MM = 9144;
/** rooms with less than this between their floors share a wall: two lined container walls back to back are thinner */
const SHARED_WALL_MM = 500;
/** a corner that touches is no wall in common */
const ALONG_MM = 300;

export interface RelationResult {
  relation: RoomRelation;
  /** no-room: one of the two is not in this design */
  state: 'met' | 'not-met' | 'no-room';
  text: string;
  rooms: RoomFacts[];
}

function roomsOf(f: Facts, sorts: ReadonlyMap<string, string | null>, primary: RoomFacts | null, k: RelationRoom): RoomFacts[] {
  const has = (r: RoomFacts, re: RegExp) => r.furniture.some((e) => re.test(e.type));
  return f.rooms.filter((r) => {
    const sort = sorts.get(r.room.key);
    switch (k) {
      case 'primary': return r === primary;
      case 'bedrooms': return r.kind === 'bedroom' && r !== primary;
      case 'guest': return r.use === 'guest';
      case 'bathroom': return r.kind === 'bathroom';
      case 'kitchen': return r.use === 'kitchen' || has(r, /^stove$/);
      case 'dining': return r.use === 'dining' || has(r, /^diningTable/);
      case 'living': return sort !== 'theater' && (r.use === 'living' || r.use === 'great' || has(r, /^(sofa|loveseat)$/)) && r.kind !== 'bedroom';
      case 'theater': return sort === 'theater' || r.kind === 'theater';
      case 'study': return sort === 'study' || r.use === 'office';
      case 'laundry': return r.use === 'laundry' || has(r, /^washer$/);
      case 'pantry': return r.use === 'pantry' || has(r, /^pantry$/);
      case 'mudroom': return r.use === 'mudroom';
      case 'mechanical': return r.use === 'mechanical' || r.use === 'utility';
      default: return r.openings.some((o) => o.passage && o.outside);
    }
  });
}
const shareWall = (a: readonly Rect[], b: readonly Rect[]) =>
  a.some((p) => b.some((q) => {
    const [x, y] = [Math.min(p.maxX, q.maxX) - Math.max(p.minX, q.minX), Math.min(p.maxY, q.maxY) - Math.max(p.minY, q.minY)];
    return (x > ALONG_MM && y > -SHARED_WALL_MM) || (y > ALONG_MM && x > -SHARED_WALL_MM);
  }));
const joined = (a: RoomFacts, b: RoomFacts) => a.openings.some((o) => o.passage && !o.outside && (o.a === b.room || o.b === b.room));

export function relationResults(f: Facts): RelationResult[] {
  const wanted = f.d.roomRelations;
  if (!wanted?.length) return [];
  const sorts = new Map(designSnapshot(f.d).rooms.map((r) => [r.key, r.sort as string | null]));
  const primary = primaryBedroom(f);
  const len = (mm: number) => formatLength(Math.round(mm / 304.8) * 304.8, f.d.units);
  return wanted.map((relation): RelationResult => {
    const { a, b, want } = relation;
    const say = (state: RelationResult['state'], text: string, rooms: RoomFacts[] = []): RelationResult => ({ relation, state, text, rooms: [...new Set(rooms)] });
    const [as, bs] = [roomsOf(f, sorts, primary, a), roomsOf(f, sorts, primary, b)];
    const gone = [[a, as], [b, bs]].filter(([, x]) => !x!.length).map(([k]) => RELATION_ROOMS[k as RelationRoom]);
    if (gone.length) return say('no-room', `Nothing to measure: this design does not have ${gone.join(' or ')}.`);
    if (want === 'apart') {
      for (const x of as) for (const y of bs) {
        if (x === y) return say('not-met', `Both are in ${x.name}.`, [x]);
        // a bathroom of its own belongs beside its bedroom
        if ((x.kind === 'bedroom' && ensuites(f, x).includes(y)) || (y.kind === 'bedroom' && ensuites(f, y).includes(x))) continue;
        if (x.room.levelId !== y.room.levelId) continue;
        if (joined(x, y)) return say('not-met', `A door or opening joins ${x.name} and ${y.name}.`, [x, y]);
        if (shareWall(x.room.rects, y.room.rects)) return say('not-met', `${x.name} and ${y.name} are wall to wall.`, [x, y]);
      }
      return say('met', 'No wall or door in common.');
    }
    // of several bedrooms each one counts; of anything else the nearest is enough
    const [each, any] = b === 'bedrooms' ? [bs, as] : [as, bs];
    const all = each.length > 1 && (a === 'bedrooms' || b === 'bedrooms');
    const found = each.map((x) => {
      if (any.includes(x)) return { x, y: x, mm: 0 };
      const ways = any.filter((y) => want !== 'door' || joined(x, y)).map((y) => {
        const mm = want === 'door' ? 0 : x.room.levelId === y.room.levelId ? indoorWay(f, x, x.room.labelAt, y, y.room.labelAt) : null;
        return { x, y, mm: mm ?? Infinity };
      });
      return ways.sort((p, q) => p.mm - q.mm)[0] ?? { x, y: any[0]!, mm: Infinity };
    }).sort((p, q) => p.mm - q.mm);
    const w = found.at(all ? -1 : 0)!;
    if (w.x === w.y) return say('met', `Both are in ${w.x.name}.`, [w.x]);
    if (want === 'door') return w.mm === 0 ? say('met', `${w.x.name} and ${w.y.name} are joined.`, [w.x, w.y]) : say('not-met', `No door joins ${w.x.name} with ${RELATION_ROOMS[each === as ? b : a]}.`, [w.x]);
    if (w.mm === Infinity) return say('not-met', `There is no way indoors on one floor from ${w.x.name} to ${RELATION_ROOMS[each === as ? b : a]}.`, [w.x]);
    return say(w.mm <= NEAR_ROOM_MM ? 'met' : 'not-met', `From the middle of ${w.x.name} to the middle of ${w.y.name}: about ${len(w.mm)} on foot; up to ${len(NEAR_ROOM_MM)} counts as near.`, [w.x, w.y]);
  });
}
export function relationRemarks(f: Facts): Remark[] {
  return relationResults(f).filter((x) => x.state === 'not-met').map((x) => ({
    rule: x.relation.must ? 'relations.required' : 'relations.preferred', severity: x.relation.must ? 'warning' : 'info', area: 'Rooms beside each other',
    text: `${x.relation.must ? 'You require' : 'You would like'}: ${relationText(x.relation).replace(/^./, (c) => c.toLowerCase())}. ${x.text}`,
    rooms: x.rooms.map((r) => r.room.key), levelId: x.rooms[0]?.room.levelId, key: `${x.relation.a}-${x.relation.b}`,
  }));
}
/** a requirement this design meets and the other would not, in words; null when there is none */
export const relationGivenUp = (now: Facts, next: Facts, d: Design): string | null => {
  const met = new Set(relationResults(now).filter((x) => x.relation.must && x.state === 'met').map((x) => x.relation));
  const lost = d.roomRelations ? relationResults({ ...next, d: { ...next.d, roomRelations: d.roomRelations } }).find((x) => met.has(x.relation) && x.state !== 'met') : undefined;
  return lost ? `It gives up what you require: ${relationText(lost.relation).replace(/^./, (c) => c.toLowerCase())}. ${lost.text}` : null;
};
