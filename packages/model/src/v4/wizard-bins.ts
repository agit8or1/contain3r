/**
 * A place for the trash and recycling bins in a home of the wizard (directive R2 2026-12-27, section 21): at an end
 * of the kitchen counter, against the same wall. They are shallower than the counter, so the way past it stays as
 * wide as it is. Where there is no such place none are drawn: Checks say what is missing.
 */
import { inFrontOf, openingFrame } from './clearances.js';
import { LINING_MM, SampleBuilder, frontSize, furnitureFront } from './samples.js';
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import type { ContainerEntity, Design, FurnitureEntity } from './types.js';

interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
const GAP = 10;
const RUN = /^(fridge|counter(Medium|Small)?|stove|sink|dishwasher|pantry)$/;
/** floor before furniture that is used from the front */
const FRONT_MM = 600;
/** to the side of a door */
const ASIDE_MM = 150;
/** an item of the run has its back to the wall when it is at most this far away */
const BACK_MM = 120;
const rectOf = (e: Pick<FurnitureEntity, 'type' | 'cx' | 'cy' | 'rot'>): Rect => {
  const s = SampleBuilder.furnSize(e.type, e.rot);
  return { minX: e.cx - s.x / 2, maxX: e.cx + s.x / 2, minY: e.cy - s.y / 2, maxY: e.cy + s.y / 2 };
};
/** the steel corner posts stay where containers are joined end to end, and stand further in than the lining */
const POST_MM = 180;
const OUT_MM = 70;
const postsOf = (c: ContainerEntity): Rect[] => {
  const s = CONTAINER_SPECS[c.spec as SpecId].external;
  const [hx, hy] = c.rot === 90 || c.rot === 270 ? [s.widthMm / 2, s.lengthMm / 2] : [s.lengthMm / 2, s.widthMm / 2];
  return [c.cx - hx, c.cx + hx - POST_MM].flatMap((x) => [c.cy - hy, c.cy + hy - POST_MM].map((y) => ({ minX: x, maxX: x + POST_MM, minY: y, maxY: y + POST_MM })));
};
/** between the linings of a container where it stands now: a wing may have been turned since it was built */
const roomIn = (c: ContainerEntity): Rect => {
  const s = CONTAINER_SPECS[c.spec as SpecId].interior;
  const [hl, hw] = [s.lengthMm / 2 - LINING_MM, s.widthMm / 2 - LINING_MM];
  const [hx, hy] = c.rot === 90 || c.rot === 270 ? [hw, hl] : [hl, hw];
  return { minX: c.cx - hx, maxX: c.cx + hx, minY: c.cy - hy, maxY: c.cy + hy };
};
const meets = (a: Rect, b: Rect, by = 0) => a.minX < b.maxX + by && a.maxX > b.minX - by && a.minY < b.maxY + by && a.maxY > b.minY - by;
const before = (e: FurnitureEntity): Rect => {
  const r = rectOf(e);
  const f = furnitureFront(e.type, e.rot);
  return { minX: f.x > 0 ? r.maxX : f.x < 0 ? r.minX - FRONT_MM : r.minX, maxX: f.x > 0 ? r.maxX + FRONT_MM : f.x < 0 ? r.minX : r.maxX, minY: f.y > 0 ? r.maxY : f.y < 0 ? r.minY - FRONT_MM : r.minY, maxY: f.y > 0 ? r.maxY + FRONT_MM : f.y < 0 ? r.minY : r.maxY };
};

/** Bins for every kitchen of the home that has room for them. */
export function kitchenBins(b: Pick<SampleBuilder, 'd' | 'add' | 'next'>): void {
  const d = b.d;
  const all = Object.values(d.entities);
  const { acrossMm: wide, deepMm: deep } = frontSize('trashBins');
  for (const stove of all.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'stove')) {
    const on = all.filter((e) => e.levelId === stove.levelId);
    const box = on.find((e): e is ContainerEntity => {
      if (e.kind !== 'container') return false;
      const r = roomIn(e);
      return stove.cx > r.minX && stove.cx < r.maxX && stove.cy > r.minY && stove.cy < r.maxY;
    });
    if (!box) continue;
    const f = furnitureFront('stove', stove.rot);
    // on into a container joined end to end with it: the wall behind goes on
    const own = roomIn(box);
    const room = { ...own };
    const posts = on.flatMap((e) => (e.kind === 'container' ? postsOf(e) : []));
    for (const e of all) {
      if (e.kind !== 'join' || e.removal || (e.a !== box.id && e.b !== box.id)) continue;
      const r = roomIn(d.entities[e.a === box.id ? e.b : e.a] as ContainerEntity);
      if (f.y && r.minY === own.minY && r.maxY === own.maxY) Object.assign(room, { minX: Math.min(room.minX, r.minX), maxX: Math.max(room.maxX, r.maxX) });
      if (f.x && r.minX === own.minX && r.maxX === own.maxX) Object.assign(room, { minY: Math.min(room.minY, r.minY), maxY: Math.max(room.maxY, r.maxY) });
    }
    // not where the wall behind is taken out, or partly
    const open = Object.values(d.entities).some((e) => {
      if (e.kind !== 'join' || (e.a !== box.id && e.b !== box.id)) return false;
      const other = d.entities[e.a === box.id ? e.b : e.a] as ContainerEntity;
      return (other.cx - box.cx) * f.x + (other.cy - box.cy) * f.y < -1000;
    });
    if (open) continue;
    const furniture = on.filter((e): e is FurnitureEntity => e.kind === 'furniture');
    const openings = on.flatMap((e) => {
      if (e.kind !== 'opening' || e.hostId === null) return [];
      const p = openingFrame(d, e);
      return p ? [{ e, p }] : [];
    });
    const walls = on.flatMap((e) => (e.kind === 'wall' ? [{ minX: Math.min(e.x1, e.x2) - 60, maxX: Math.max(e.x1, e.x2) + 60, minY: Math.min(e.y1, e.y2) - 60, maxY: Math.max(e.y1, e.y2) + 60 }] : []));
    const run = furniture.filter((e) => {
      const g = furnitureFront(e.type, e.rot);
      const r = rectOf(e);
      const back = f.x > 0 ? r.minX - room.minX : f.x < 0 ? room.maxX - r.maxX : f.y > 0 ? r.minY - room.minY : room.maxY - r.maxY;
      return RUN.test(e.type) && g.x === f.x && g.y === f.y && back > -1 && back < BACK_MM && e.cx > room.minX && e.cx < room.maxX && e.cy > room.minY && e.cy < room.maxY;
    });
    const rot = ([0, 90, 180, 270] as const).find((q) => { const g = furnitureFront('trashBins', q); return g.x === f.x && g.y === f.y; })!;
    const free = (bins: FurnitureEntity): boolean => {
      const r = rectOf(bins);
      if (r.minX < room.minX || r.maxX > room.maxX || r.minY < room.minY || r.maxY > room.maxY) return false;
      if ([...walls, ...posts].some((w) => meets(w, r)) || furniture.some((e) => meets(rectOf(e), r) || meets(rectOf(e), before(bins)) || (!RUN.test(e.type) && meets(before(e), r)))) return false;
      return openings.every(({ e, p }) => {
        // clear of doors and cut walls with the floor a leaf swings over; windows are moved clear of furniture afterwards
        const [ux, uy] = [bins.cx - p.cx, bins.cy - p.cy];
        const [along, across] = [Math.abs(ux * p.dx + uy * p.dy), Math.abs(ux * p.nx + uy * p.ny)];
        const [w, h] = [(r.maxX - r.minX) / 2, (r.maxY - r.minY) / 2];
        const low = !OPEN.test(e.type) || along > Math.abs(p.dx) * w + Math.abs(p.dy) * h + e.widthMm / 2 + ASIDE_MM || across > Math.abs(p.nx) * w + Math.abs(p.ny) * h + e.widthMm;
        return low && (!OPEN.test(e.type) || !inFrontOf(d, e, [bins], 0, true).length);
      });
    };
    const places = run
      .flatMap((e) => {
        const r = rectOf(e);
        // back at the wall, or before the corner posts of two containers joined there: still shallower than the counter
        return [1, -1].flatMap((s) => [0, OUT_MM].map((out): FurnitureEntity => ({
          id: '',
          levelId: stove.levelId,
          kind: 'furniture',
          type: 'trashBins',
          cx: Math.round(f.x ? (f.x > 0 ? r.minX + out + deep / 2 : r.maxX - out - deep / 2) : s > 0 ? r.maxX + GAP + wide / 2 : r.minX - GAP - wide / 2),
          cy: Math.round(f.y ? (f.y > 0 ? r.minY + out + deep / 2 : r.maxY - out - deep / 2) : s > 0 ? r.maxY + GAP + wide / 2 : r.minY - GAP - wide / 2),
          rot,
        })));
      })
      .filter(free)
      .filter((p, _, all) => { const back = (e: FurnitureEntity) => e.cx * f.x + e.cy * f.y; const least = Math.min(...all.map(back)); return back(p) < least + OUT_MM / 2; })
      // near where food is cut and washed
      .sort((p, q) => Math.hypot(p.cx - stove.cx, p.cy - stove.cy) - Math.hypot(q.cx - stove.cx, q.cy - stove.cy) || p.cx - q.cx || p.cy - q.cy);
    if (places[0]) b.add({ ...places[0], id: b.next('trashBins') });
  }
}
const OPEN = /door|cutout/i;

/** The same for a finished design that has none yet. */
export function addKitchenBins(d: Design): void {
  const has = Object.values(d.entities).filter((e) => e.kind === 'furniture' && e.type === 'trashBins').length;
  if (has) return;
  let n = 0;
  kitchenBins({ d, next: (t) => `${t}-${++n}`, add: (e) => { d.entities[e.id] = e; return e.id; } });
}
