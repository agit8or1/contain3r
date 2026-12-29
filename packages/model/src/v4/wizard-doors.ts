/**
 * Where a door onto a deck or balcony fits in the outside wall of a furnished home (owner request
 * 2026-12-27). Only where people live, never a bathroom or laundry; with nothing in front of it, clear
 * of walls, stairs, corner posts and other openings. A window may give way to a glazed door.
 */
import { DOOR_CLEAR_MM, inFrontOf, openingFrame } from './clearances.js';
import { FURNITURE_DEFS, OPENING_DEFS, type OpeningType } from './catalog.js';
import { containerDims } from './dims.js';
import type { ContainerEntity, Design, Entity, FurnitureEntity, HostedOpening } from './types.js';

interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
/** corner post and frame at each end of a container's wall */
const POST_MM = 180;
const STEP_MM = 50;
const APART_MM = 150;
/** wall between the outside and the room */
const WALL_DEPTH_MM = 115;
/** a door does not lead out of a room with one of these */
const WET = new Set(['toilet', 'vanity', 'bathtub', 'shower', 'showerMedium', 'showerLarge', 'showerExtraLarge', 'showerWalkIn', 'tubFreestanding', 'sauna', 'washer', 'dryer', 'waterHeater']);

export interface DoorSpot {
  hostId: string;
  side: 'N' | 'E' | 'S' | 'W';
  type: OpeningType;
  offsetMm: number;
  widthMm: number;
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  /** the room it leads out of has a bed */
  bedroom: boolean;
  /** windows it takes the place of */
  replaces: string[];
}

const boxRect = (c: ContainerEntity): Rect => {
  const { lengthMm: L, widthMm: W } = containerDims(c);
  const q = c.rot === 90 || c.rot === 270;
  const [hx, hy] = [(q ? W : L) / 2, (q ? L : W) / 2];
  return { minX: c.cx - hx, maxX: c.cx + hx, minY: c.cy - hy, maxY: c.cy + hy };
};
const meets = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;

/** Every place on a level for a door leading out in direction (nx, ny), in the containers `ids`, 50 mm apart. */
export function doorSpots(d: Design, levelId: string, ids: ReadonlySet<string>, nx: number, ny: number, types: readonly { type: OpeningType; widthMm: number }[]): DoorSpot[] {
  const all = Object.values(d.entities);
  const on = all.filter((e) => e.levelId === levelId);
  const boxes = on.filter((e): e is ContainerEntity => e.kind === 'container').map((c) => ({ c, r: boxRect(c) }));
  const furniture = on.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const walls = on.flatMap((e) => (e.kind === 'wall' ? [{ minX: Math.min(e.x1, e.x2) - 60, maxX: Math.max(e.x1, e.x2) + 60, minY: Math.min(e.y1, e.y2) - 60, maxY: Math.max(e.y1, e.y2) + 60 }] : []));
  const below = d.levels[d.levels.findIndex((l) => l.id === levelId) - 1]?.id;
  const stairs = all.flatMap((e) => {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior' || (e.levelId !== levelId && e.levelId !== below)) return [];
    const q = e.rot === 90 || e.rot === 270;
    const [hx, hy] = [(q ? e.depthMm : e.widthMm) / 2, (q ? e.widthMm : e.depthMm) / 2];
    return [{ minX: e.cx - hx, maxX: e.cx + hx, minY: e.cy - hy, maxY: e.cy + hy }];
  });
  const hosted = on.filter((e): e is HostedOpening => e.kind === 'opening' && e.hostId !== null);
  const isWindow = (o: Entity) => o.kind === 'opening' && OPENING_DEFS[o.type].kind === 'window';
  const out: DoorSpot[] = [];
  for (const { c, r } of boxes) {
    if (!ids.has(c.id)) continue;
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const probe = (offsetMm: number, type: OpeningType, widthMm: number): HostedOpening => ({ id: '', levelId, kind: 'opening', type, hostId: c.id, side, offsetMm, widthMm, heightMm: OPENING_DEFS[type].heightMm, sillMm: 0 }) as HostedOpening;
      const f0 = openingFrame(d, probe(0, 'door', 900))!;
      if (Math.round(f0.nx) !== nx || Math.round(f0.ny) !== ny) continue;
      const { lengthMm, widthMm: across } = containerDims(c);
      const len = side === 'N' || side === 'S' ? lengthMm : across;
      const here = hosted.filter((o) => o.hostId === c.id && o.side === side);
      for (const { type, widthMm } of types) {
        const half = widthMm / 2;
        // a hinged leaf swings into the room
        const deep = WALL_DEPTH_MM + Math.max(DOOR_CLEAR_MM, OPENING_DEFS[type].kind === 'door' && type !== 'slidingDoor' ? widthMm + 50 : 0);
        for (let at = POST_MM + half; at <= len - POST_MM - half; at += STEP_MM) {
          const o = probe(at, type, widthMm);
          const f = openingFrame(d, o)!;
          /** `a`..`b` along the wall from the door's middle, `p`..`q` out from it */
          const zone = (a: number, b: number, p: number, q: number): Rect => {
            const xs = [f.cx + f.dx * a + f.nx * p, f.cx + f.dx * b + f.nx * q];
            const ys = [f.cy + f.dy * a + f.ny * p, f.cy + f.dy * b + f.ny * q];
            return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
          };
          const inside = zone(-half, half, -deep, -60);
          if (walls.some((w) => meets(w, inside)) || stairs.some((s) => meets(s, zone(-half, half, -900, 0)))) continue;
          if (boxes.some((b) => b.c.id !== c.id && meets(b.r, zone(-half - 50, half + 50, 20, 1200)))) continue;
          const close = here.filter((x) => Math.abs(x.offsetMm - at) < (x.widthMm + widthMm) / 2 + APART_MM);
          if (close.some((x) => !isWindow(x)) || (close.length && type !== 'slidingDoor' && type !== 'frenchDoor')) continue;
          if (inFrontOf(d, o, furniture).length || furniture.some((x) => meets(itemRect(x), inside))) continue;
          // the room: this container between the cross walls either side
          const alongX = c.rot === 0 || c.rot === 180;
          const [ix, iy] = [f.cx - f.nx * 300, f.cy - f.ny * 300];
          const cuts = walls.filter((w) => meets(w, { minX: r.minX + 200, maxX: r.maxX - 200, minY: r.minY + 200, maxY: r.maxY - 200 })).map((w) => (alongX ? (w.minX + w.maxX) / 2 : (w.minY + w.maxY) / 2));
          const me = alongX ? ix : iy;
          const lo = Math.max(-Infinity, ...cuts.filter((v) => v < me));
          const hi = Math.min(Infinity, ...cuts.filter((v) => v > me));
          const mine = furniture.filter((x) => x.cx > r.minX && x.cx < r.maxX && x.cy > r.minY && x.cy < r.maxY && (alongX ? x.cx > lo && x.cx < hi : x.cy > lo && x.cy < hi));
          if (mine.some((x) => WET.has(x.type))) continue;
          const bedroom = mine.some((x) => x.type.startsWith('bed'));
          out.push({ hostId: c.id, side, type, offsetMm: Math.round(at), widthMm, cx: f.cx, cy: f.cy, nx, ny, bedroom, replaces: close.map((x) => x.id) });
        }
      }
    }
  }
  return out;
}

function itemRect(e: FurnitureEntity): Rect {
  const s = furnitureSize(e);
  return { minX: e.cx - s.x / 2, maxX: e.cx + s.x / 2, minY: e.cy - s.y / 2, maxY: e.cy + s.y / 2 };
}
function furnitureSize(e: FurnitureEntity) {
  const f = FURNITURE_DEFS[e.type];
  return e.rot === 90 || e.rot === 270 ? { x: f.depthMm, y: f.widthMm } : { x: f.widthMm, y: f.depthMm };
}
