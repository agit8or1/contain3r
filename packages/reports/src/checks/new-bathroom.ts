/**
 * One more shower room, built into a free corner (directive R2 2026-12-27, section 5): two inner walls, a door, a
 * shower, a toilet and a basin in the place bathroom-place.ts finds. Nothing that stands there now is moved and no
 * steel is cut. Whether the home works with it is for the full check in correct.ts to say; the owner decides.
 */
import type { Design, FurnitureEntity, FurnitureType, OpeningEntity, WallEntity } from '@contain3r/model/v4';
import { keepTags } from './add-container.js';
import { bathroomPlaces, type BathroomPlace } from './bathroom-place.js';
import { designFacts, type Facts, type RoomFacts } from './facts.js';
import { openCircle, roomLayouts } from './redesign.js';

const THICK_MM = 102;
const HIGH_MM = 2032;
/** of the door to the corners of the new room */
const SIDE_MM = 90;
/** a door, and a narrower one where the wall is short */
const DOORS_MM = [762, 711] as const;
/** floor kept free inside the door, which opens outwards */
const DOORWAY_MM = 610;
const BASINS: readonly FurnitureType[] = ['vanitySmall', 'vanityWall'];
/** corners looked at, and layouts handed over for each */
const PLACES = 3;
const LAYOUTS = 4;

export interface NewBathroom {
  next: Design;
  place: BathroomPlace;
  /** the room it is cut from */
  from: RoomFacts;
  score: number;
}
/** A free name for new parts. */
function freeId(d: Design): string {
  for (let n = 1; ; n++) if (!d.entities[`bath-${n}-wall-a`]) return `bath-${n}`;
}

/** The two walls that close the corner off, from the walls of the room on. */
function wallsOf(p: BathroomPlace, id: string): { wall: WallEntity; inside: 1 | -1; alongX: boolean }[] {
  const { rect: q, room: r } = p;
  const b = r.room.bounds;
  const [west, north] = [p.corner.endsWith('west corner'), p.corner.startsWith('north')];
  const x = Math.round(west ? q.maxX - THICK_MM / 2 : q.minX + THICK_MM / 2);
  const y = Math.round(north ? q.maxY - THICK_MM / 2 : q.minY + THICK_MM / 2);
  const [farX, farY] = [Math.round(west ? b.minX : b.maxX), Math.round(north ? b.minY : b.maxY)];
  // this wall goes on to the outer face of the other, so that the corner is closed
  const corner = Math.round(north ? q.maxY : q.minY);
  const base = { levelId: r.room.levelId, kind: 'wall' as const, type: 'interior' as const, thicknessMm: THICK_MM };
  return [
    { alongX: true, inside: north ? -1 : 1, wall: { ...base, id: `${id}-wall-a`, x1: Math.min(x, farX), y1: y, x2: Math.max(x, farX), y2: y } },
    { alongX: false, inside: west ? -1 : 1, wall: { ...base, id: `${id}-wall-b`, x1: x, y1: Math.min(corner, farY), x2: x, y2: Math.max(corner, farY) } },
  ];
}

/** Shower rooms for `forRooms`, all on one floor, reached by each of them within `farMm`; the best first. */
export function newBathrooms(d: Design, f: Facts, forRooms: readonly RoomFacts[], farMm: number, lim: { sideMm: number; frontMm: number }): NewBathroom[] {
  const out: NewBathroom[] = [];
  for (const [n, place] of bathroomPlaces(d, f, forRooms, farMm, PLACES).entries()) {
    const id = freeId(d);
    const walls = wallsOf(place, id);
    const { rect: q } = place;
    const [cx, cy] = [Math.round((q.minX + q.maxX) / 2), Math.round((q.minY + q.maxY) / 2)];
    const item = (name: string, type: FurnitureType): FurnitureEntity => ({ id: `${id}-${name}`, kind: 'furniture', levelId: place.room.room.levelId, type, cx, cy, rot: 0 });
    let kept = 0;
    for (const basin of BASINS) {
      if (kept) break;
      for (const w of walls)
        for (const widthMm of DOORS_MM) {
          const [lo, hi] = w.alongX ? [q.minX, q.maxX] : [q.minY, q.maxY];
          const from = w.alongX ? w.wall.x1 : w.wall.y1;
          const [first, last] = [lo + THICK_MM + SIDE_MM + widthMm / 2, hi - THICK_MM - SIDE_MM - widthMm / 2];
          for (const at of [first, last, (first + last) / 2, (3 * first + last) / 4, (first + 3 * last) / 4]) {
            if (kept >= LAYOUTS) break;
            // it opens outwards: there is no room for its leaf inside. N is the face to the left of the wall
            const left = w.alongX ? -1 : 1;
            const door: OpeningEntity = { id: `${id}-door`, levelId: place.room.room.levelId, kind: 'opening', type: 'door', hostId: w.wall.id, side: -w.inside === left ? 'N' : 'S', offsetMm: Math.round(at - from), widthMm, heightMm: HIGH_MM, sillMm: 0 } as OpeningEntity;
            const parts = [item('shower', 'shower'), item('toilet', 'toilet'), item('basin', basin)];
            const next: Design = { ...d, entities: { ...d.entities, ...Object.fromEntries([...walls.map((x) => x.wall), door, ...parts].map((e) => [e.id, e])) } };
            const room = designFacts(next).rooms.find((r) => r.furniture.some((e) => e.id === `${id}-toilet`));
            // the walls have to close it off
            if (!room || room.room.areaMm2 > (q.maxX - q.minX) * (q.maxY - q.minY) * 1.3) continue;
            // of all that fit, the one with the most open floor to stand and dry on
            const layout = roomLayouts(next, room, lim, undefined, { doorwayMm: DOORWAY_MM }).filter((l) => l.items.length === parts.length)
              .map((l) => ({ ...l, openMm: openCircle(room, l.items) })).sort((a, b) => b.openMm - a.openMm)[0];
            if (!layout) continue;
            kept++;
            out.push({ place, from: place.room, score: n * 1000 - layout.openMm, next: keepTags(d, f, { ...next, entities: { ...next.entities, ...Object.fromEntries(layout.items.map((e) => [e.id, e])) } }) });
          }
        }
    }
  }
  return out;
}
