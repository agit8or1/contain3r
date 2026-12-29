/**
 * Furniture in the way of windows and doors (owner request 2026-12-22: nothing is placed "in dumb
 * spaces like in front of windows, doors"). Pure; used by the design wizard to place windows and by
 * the tests of everything the app furnishes by itself.
 */
import { doorOperation, type DoorHinge } from './doors.js';
import { FURNITURE_DEFS, OPENING_DEFS, type FurnitureType } from './catalog.js';
import { containerDims } from './dims.js';
import type { Design, Entity, FurnitureEntity, HostedOpening } from './types.js';

type Opening = HostedOpening;

/** kept free on both sides of a doorway (2 ft), measured from the finished wall */
export const DOOR_CLEAR_MM = 610;
/** nothing taller than the sill this close to a window */
export const WINDOW_CLEAR_MM = 600;
/** steel, insulation and lining between a container's outside face and the room */
const WALL_DEPTH_MM = 115;

export interface OpeningFrame {
  cx: number;
  cy: number;
  /** along the wall, in the direction its offset runs */
  dx: number;
  dy: number;
  /** out of the container (a wall: to one side) */
  nx: number;
  ny: number;
}
/** Where a hosted opening is on the plan; null when it is in no wall. */
export function openingFrame(d: Pick<Design, 'entities'>, o: Opening): OpeningFrame | null {
  const h = o.hostId ? d.entities[o.hostId] : undefined;
  if (h?.kind === 'wall') {
    const len = Math.hypot(h.x2 - h.x1, h.y2 - h.y1) || 1;
    const dx = (h.x2 - h.x1) / len;
    const dy = (h.y2 - h.y1) / len;
    return { cx: h.x1 + dx * o.offsetMm!, cy: h.y1 + dy * o.offsetMm!, dx, dy, nx: dy, ny: -dx };
  }
  if (h?.kind !== 'container') return null;
  const { lengthMm: L, widthMm: W } = containerDims(h);
  const [ax, ay, dx, dy] = ({ N: [-L / 2, -W / 2, 1, 0], E: [L / 2, -W / 2, 0, 1], S: [L / 2, W / 2, -1, 0], W: [-L / 2, W / 2, 0, -1] } as const)[o.side as 'N' | 'E' | 'S' | 'W'];
  const turn = (x: number, y: number): [number, number] => (h.rot === 90 ? [-y, x] : h.rot === 180 ? [-x, -y] : h.rot === 270 ? [y, -x] : [x, y]);
  const [px, py] = turn(ax + dx * o.offsetMm!, ay + dy * o.offsetMm!);
  const [ux, uy] = turn(dx, dy);
  return { cx: h.cx + px, cy: h.cy + py, dx: ux, dy: uy, nx: uy, ny: -ux };
}

/** Furniture along the wall of an opening: its span along the wall and how far it is from the wall's face, on one side. */
function beside(f: FurnitureEntity, p: OpeningFrame, side: 1 | -1, face: number): { from: number; to: number; gap: number; far: number } {
  const def = FURNITURE_DEFS[f.type];
  const quarter = f.rot === 90 || f.rot === 270;
  const hx = (quarter ? def.depthMm : def.widthMm) / 2;
  const hy = (quarter ? def.widthMm : def.depthMm) / 2;
  const along = (f.cx - p.cx) * p.dx + (f.cy - p.cy) * p.dy;
  const across = ((f.cx - p.cx) * p.nx + (f.cy - p.cy) * p.ny) * side;
  const ha = Math.abs(p.dx) * hx + Math.abs(p.dy) * hy;
  const hn = Math.abs(p.nx) * hx + Math.abs(p.ny) * hy;
  return { from: along - ha, to: along + ha, gap: across - hn - face, far: across + hn };
}

export interface PlacementProblem {
  furnitureId: string;
  openingId: string;
  kind: 'window' | 'door';
  /** how much of the opening's width it covers, mm */
  coversMm: number;
}

/** What stands in front of an opening moved by `shift` along its wall; `low` also counts what is below the sill. */
export function inFrontOf(d: Pick<Design, 'entities'>, o: Opening, furniture: readonly FurnitureEntity[], shift = 0, low = false): PlacementProblem[] {
  // a wall cut open is not a doorway to keep clear: whether the rooms can be reached is checked apart
  const p = o.type === 'cutout' ? null : openingFrame(d, o);
  if (!p) return [];
  const host = d.entities[o.hostId!]!;
  const window = OPENING_DEFS[o.type].kind === 'window';
  const face = host.kind === 'wall' ? host.thicknessMm / 2 : WALL_DEPTH_MM;
  const reach = window ? WINDOW_CLEAR_MM : DOOR_CLEAR_MM;
  const out: PlacementProblem[] = [];
  for (const f of furniture) {
    if (f.levelId !== o.levelId || (window && !low && FURNITURE_DEFS[f.type].heightMm <= o.sillMm + 1)) continue;
    for (const side of host.kind === 'wall' ? ([1, -1] as const) : ([-1] as const)) {
      const b = beside(f, p, side, face);
      const covers = Math.min(b.to, shift + o.widthMm / 2) - Math.max(b.from, shift - o.widthMm / 2);
      if (covers > 20 && b.gap < reach - 1 && b.far > 0) out.push({ furnitureId: f.id, openingId: o.id, kind: window ? 'window' : 'door', coversMm: Math.round(covers) });
    }
  }
  return out;
}

/** may stand under a window: a worktop or desk with its light, and what moves aside */
export const UNDER_WINDOW: ReadonlySet<FurnitureType> = new Set<FurnitureType>(['counter', 'counterMedium', 'counterSmall', 'sink', 'sinkLaundry', 'sinkUtility', 'sinkBar', 'dishwasher', 'desk', 'officeChair', 'coffeeTable']);

/** Every item in front of a window (a worktop, desk or coffee table under it aside) or in a doorway. */
export function placementProblems(d: Pick<Design, 'entities'>): PlacementProblem[] {
  const all = Object.values(d.entities);
  const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  return all.flatMap((e) =>
    isHosted(e) ? inFrontOf(d, e, furniture, 0, true).filter((p) => p.kind === 'door' || !UNDER_WINDOW.has((d.entities[p.furnitureId] as FurnitureEntity).type)) : [],
  );
}

/* ------------------------------------------------------------------ placing windows */

const NARROW_MM = 610;
/** a container's corner post */
const EDGE_MM = 180;
const STEP_MM = 20;
/** between a window and the hood over a stove */
const HOOD_MM = 60;

const isHosted = (e: Entity): e is Opening => e.kind === 'opening' && e.hostId !== null;
const isWindow = (e: Entity): e is Opening => isHosted(e) && OPENING_DEFS[e.type].kind === 'window';

/**
 * Move every window of a furnished design along its wall to where nothing stands in front of it:
 * inside the same room, clear of doors and other windows, on a stretch open to the outside. Where
 * nothing fits the window gets narrower; then a nightstand gives way; then the window goes when the
 * room has another one or no bed. Changes `d`.
 */
export function clearWindows(d: Pick<Design, 'entities'>) {
  const all = () => Object.values(d.entities);
  const containers = all().filter((e) => e.kind === 'container');
  const rects = new Map(
    containers.map((c) => {
      const { lengthMm: L, widthMm: W } = containerDims(c);
      const q = c.rot === 90 || c.rot === 270;
      return [c.id, { x0: c.cx - (q ? W : L) / 2, x1: c.cx + (q ? W : L) / 2, y0: c.cy - (q ? L : W) / 2, y1: c.cy + (q ? L : W) / 2, along: q ? ('y' as const) : ('x' as const) }];
    }),
  );
  for (const w of all().filter(isWindow)) {
    const c = w.hostId ? d.entities[w.hostId] : undefined;
    if (c?.kind !== 'container') continue;
    const r = rects.get(c.id)!;
    const furniture = all().filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === c.levelId);
    const p = openingFrame(d, w)!;
    // the room: the stretch of the container between the cross walls either side of the window
    const cross = all().flatMap((e) => {
      if (e.kind !== 'wall' || e.levelId !== c.levelId) return [];
      const [a0, a1, b0, b1] = r.along === 'x' ? [e.x1, e.x2, e.y1, e.y2] : [e.y1, e.y2, e.x1, e.x2];
      const [lo, hi] = r.along === 'x' ? [r.y0, r.y1] : [r.x0, r.x1];
      // also one that goes on into the container beside this one
      return Math.abs(a0 - a1) < 1 && Math.min(Math.max(b0, b1), hi) - Math.max(Math.min(b0, b1), lo) > 1000 ? [a0] : [];
    });
    const [c0, c1] = r.along === 'x' ? [r.x0, r.x1] : [r.y0, r.y1];
    const here = Math.min(c1 - 1, Math.max(c0 + 1, r.along === 'x' ? p.cx : p.cy));
    const from = Math.max(c0, ...cross.filter((v) => v <= here));
    const to = Math.min(c1, ...cross.filter((v) => v > here));
    const inRoom = (x: number, y: number) => x > r.x0 - 1 && x < r.x1 + 1 && y > r.y0 - 1 && y < r.y1 + 1 && (r.along === 'x' ? x >= from - 1 && x <= to + 1 : y >= from - 1 && y <= to + 1);
    const mine = furniture.filter((f) => inRoom(f.cx, f.cy));
    const stairs = all().filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior' && e.levelId === c.levelId);
    const others = all().filter((e): e is Opening => isHosted(e) && e.id !== w.id && e.hostId === c.id && e.side === w.side);

    const blocked = (shift: number, width: number, under: boolean, spare: ReadonlySet<string>): boolean => {
      const x = p.cx + p.dx * shift;
      const y = p.cy + p.dy * shift;
      for (const s of [-1, 1]) {
        // inside the room, clear of its corners
        const ex = x + (p.dx * s * width) / 2;
        const ey = y + (p.dy * s * width) / 2;
        const edge = { x: ex + p.dx * s * EDGE_MM, y: ey + p.dy * s * EDGE_MM };
        if (!inRoom(edge.x, edge.y)) return true;
      }
      for (const s of [-1, 0, 1]) {
        const ox = x + (p.dx * s * width) / 2 + p.nx * 60;
        const oy = y + (p.dy * s * width) / 2 + p.ny * 60;
        for (const [id, q] of rects) if (id !== c.id && d.entities[id]!.levelId === c.levelId && ox > q.x0 && ox < q.x1 && oy > q.y0 && oy < q.y1) return true;
        const ix = x + (p.dx * s * width) / 2 - p.nx * 400;
        const iy = y + (p.dy * s * width) / 2 - p.ny * 400;
        for (const e of stairs) {
          if (e.kind !== 'outdoor') continue;
          const q = e.rot === 90 || e.rot === 270;
          if (Math.abs(ix - e.cx) < (q ? e.depthMm : e.widthMm) / 2 && Math.abs(iy - e.cy) < (q ? e.widthMm : e.depthMm) / 2) return true;
        }
      }
      if (others.some((o) => Math.abs(o.offsetMm! - (w.offsetMm! + shift)) < (o.widthMm + width) / 2 + 150)) return true;
      // the wall behind a stove holds its hood, which is as wide as the stove
      const wall = { ...p, nx: -p.nx, ny: -p.ny };
      if (mine.some((f) => f.type === 'stove' && ((b) => b.gap < 300 && b.far > 0 && b.to > shift - width / 2 - HOOD_MM && b.from < shift + width / 2 + HOOD_MM)(beside(f, wall, 1, WALL_DEPTH_MM)))) return true;
      return inFrontOf(d, { ...w, widthMm: width }, furniture, shift, true).some((b) => {
        const f = d.entities[b.furnitureId] as FurnitureEntity;
        return !spare.has(f.id) && !(under && UNDER_WINDOW.has(f.type));
      });
    };
    const reach = Math.max(c1 - c0, 3000);
    const find = (width: number, under: boolean, spare: ReadonlySet<string> = new Set()): number | null => {
      for (let s = 0; s <= reach; s += STEP_MM) for (const k of s ? [s, -s] : [0]) if (!blocked(k, width, under, spare)) return k;
      return null;
    };
    const widths = [...new Set([w.widthMm, Math.min(w.widthMm, OPENING_DEFS.window.widthMm), Math.min(w.widthMm, NARROW_MM)])];
    let done = false;
    const use = (shift: number | null, width: number) => {
      if (shift === null || done) return;
      w.offsetMm = Math.round(w.offsetMm! + shift);
      w.widthMm = width;
      done = true;
    };
    for (const width of widths) for (const under of [false, true]) if (!done) use(find(width, under), width);
    if (!done) {
      const stands = new Set(mine.filter((f) => f.type === 'nightstand').map((f) => f.id));
      for (const width of widths) if (!done && stands.size) use(find(width, true, stands), width);
      if (done) for (const b of inFrontOf(d, w, furniture, 0, true)) if (stands.has(b.furnitureId)) delete d.entities[b.furnitureId];
    }
    if (done) continue;
    const more = all().some((e) => {
      if (!isWindow(e) || e.id === w.id || e.hostId !== c.id) return false;
      const q = openingFrame(d, e)!;
      return inRoom(q.cx, q.cy);
    });
    if (more || !mine.some((f) => f.type.startsWith('bed'))) delete d.entities[w.id];
  }
}

/** how far a door may slide along its wall to clear a doorway */
const DOOR_SLIDE_MM = 320;

/** Slide the doors of inner walls a little along their wall, away from furniture beside the doorway. Changes `d`. */
export function clearDoorways(d: Pick<Design, 'entities'>) {
  const all = Object.values(d.entities);
  const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  for (const o of all.filter(isHosted)) {
    const w = d.entities[o.hostId];
    if (w?.kind !== 'wall' || OPENING_DEFS[o.type].kind === 'window' || !inFrontOf(d, o, furniture).length) continue;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const others = all.filter((e): e is Opening => isHosted(e) && e.id !== o.id && e.hostId === o.hostId);
    // a pocket door also needs its own width of wall beside it, clear of the steel wall's finish (110 mm)
    const pocket = doorOperation(o.type) === 'pocket';
    const pocketSide = (at: number): DoorHinge | null => (at - o.widthMm * 1.5 >= 110 ? 'start' : at + o.widthMm * 1.5 <= len - 110 ? 'end' : null);
    const free = (s: number) => {
      const at = o.offsetMm + s;
      if (at - o.widthMm / 2 < 200 || at + o.widthMm / 2 > len - 200) return false;
      if (pocket && !pocketSide(at)) return false;
      return !others.some((x) => Math.abs(x.offsetMm - at) < (x.widthMm + o.widthMm) / 2 + 150) && !inFrontOf(d, o, furniture, s).length;
    };
    for (let s = STEP_MM; s <= DOOR_SLIDE_MM; s += STEP_MM) {
      const k = [s, -s].find(free);
      if (k === undefined) continue;
      o.offsetMm = Math.round(o.offsetMm + k);
      if (pocket && pocketSide(o.offsetMm) === 'end') o.door = { ...o.door, hinge: 'end' };
      break;
    }
  }
}

/** what has pipes in the wall or floor beside it */
const PIPED: ReadonlySet<FurnitureType> = new Set<FurnitureType>(['toilet', 'vanity', 'vanitySmall', 'vanityDouble', 'vanityWall', 'bathtubShower', 'sinkLaundry', 'sinkUtility', 'sinkBar', 'shower', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge', 'bathtub', 'tubFreestanding', 'sink', 'dishwasher', 'washer', 'waterHeater']);
/** nearer than this to a wall's face, an item is served through that wall */
const PIPES_NEAR_MM = 95;
/** a barn door's leaf and track stand off the wall */
const BARN_DEEP_MM = 130;

/**
 * Pocket doors that slide into a wall with pipes in it (a toilet, basin or shower stands against
 * that part), or past the end of their wall: the door slides the other way where that part of the wall is dry; else it hangs on the wall
 * as a barn door, where a face beside it is free; else it is hinged, where its leaf can swing. Changes `d`.
 */
export function clearPockets(d: Pick<Design, 'entities'>) {
  const all = Object.values(d.entities);
  const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  /** true when the door is all right, or has been made so */
  const clear = (o: Opening): boolean => {
    const w = d.entities[o.hostId];
    const p = openingFrame(d, o);
    if (w?.kind !== 'wall' || !p || doorOperation(o.type) !== 'pocket') return true;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const near = furniture.filter((f) => f.levelId === o.levelId);
    /** the stretch beside the door a leaf slides over or into: +1 towards the wall's end */
    const span = (s: 1 | -1) => (s > 0 ? [o.widthMm / 2, o.widthMm * 1.5] : [-o.widthMm * 1.5, -o.widthMm / 2]) as [number, number];
    const against = (s: 1 | -1, side: 1 | -1, deep: number, items = near) => {
      const [a, b] = span(s);
      return items.some((f) => {
        const q = beside(f, p, side, w.thicknessMm / 2);
        return q.to > a + 5 && q.from < b - 5 && q.gap < deep && q.far > 0;
      });
    };
    const piped = near.filter((f) => PIPED.has(f.type));
    const wet = (s: 1 | -1) => ([1, -1] as const).some((side) => against(s, side, PIPES_NEAR_MM, piped));
    const room = (s: 1 | -1) => {
      const [a, b] = span(s).map((t) => o.offsetMm + t) as [number, number];
      return a >= 105 && b <= len - 105 && !all.some((e) => isHosted(e) && e.id !== o.id && e.hostId === o.hostId && e.offsetMm + e.widthMm / 2 > a - 20 && e.offsetMm - e.widthMm / 2 < b + 20);
    };
    const now: 1 | -1 = o.door?.hinge === 'end' ? 1 : -1;
    const [from, to] = span(now).map((t) => o.offsetMm + t) as [number, number];
    if (!wet(now) && from >= -2 && to <= len + 2) return true;
    const other = now === 1 ? -1 : 1;
    const hinge = (s: 1 | -1): DoorHinge => (s > 0 ? 'end' : 'start');
    if (room(other) && !wet(other)) {
      o.door = { ...o.door, hinge: hinge(other) };
      return true;
    }
    // walls that meet this one beside the door, on a face
    const meets = (s: 1 | -1, side: 1 | -1) => {
      const [a, b] = span(s);
      return all.some((e) => e.kind === 'wall' && e.id !== w.id && e.levelId === w.levelId && [[e.x1, e.y1, e.x2, e.y2], [e.x2, e.y2, e.x1, e.y1]].some(([x, y, fx, fy]) => {
        const t = (x! - p.cx) * p.dx + (y! - p.cy) * p.dy;
        const near0 = Math.abs((x! - p.cx) * p.nx + (y! - p.cy) * p.ny) < w.thicknessMm / 2 + 80;
        return near0 && t > a - e.thicknessMm / 2 && t < b + e.thicknessMm / 2 && ((fx! - p.cx) * p.nx + (fy! - p.cy) * p.ny) * side > 200;
      }));
    };
    // the dry side of the wall first: outside the bathroom
    const faces = ([1, -1] as const).slice().sort((x, y) => Number(piped.some((f) => beside(f, p, x, w.thicknessMm / 2).gap > -1 && Math.hypot(f.cx - p.cx, f.cy - p.cy) < 3000)) - Number(piped.some((f) => beside(f, p, y, w.thicknessMm / 2).gap > -1 && Math.hypot(f.cx - p.cx, f.cy - p.cy) < 3000)));
    const barn = faces.flatMap((side) => ([now, other] as const).map((s) => ({ side, s }))).find((x) => room(x.s) && !against(x.s, x.side, BARN_DEEP_MM) && !meets(x.s, x.side));
    if (barn) {
      o.type = 'barnDoor';
      o.side = barn.side > 0 ? 'N' : 'S';
      o.door = { ...o.door, hinge: hinge(barn.s) };
      return true;
    }
    const swings = (side: 1 | -1) => !near.some((f) => {
      const q = beside(f, p, side, w.thicknessMm / 2);
      return q.to > -o.widthMm / 2 - 20 && q.from < o.widthMm / 2 + 20 && q.gap < o.widthMm + 20 && q.far > 0;
    });
    const side = faces.slice().reverse().find(swings);
    if (side) {
      o.type = 'door';
      o.side = side > 0 ? 'N' : 'S';
      o.door = { ...o.door, hinge: 'start' };
    }
    return !!side;
  };
  const narrow = Math.round(OPENING_DEFS.pocketDoor.widthMm);
  for (const o of all.filter(isHosted)) {
    const width = o.widthMm;
    if (clear(o) || width <= narrow) continue;
    o.widthMm = narrow;
    if (!clear(o)) o.widthMm = width;
  }
}
