/**
 * Automatic camera places for pictures: one standing view per room, from the corner that sees the
 * most of it. Pure plan geometry (mm, plan axes); nothing is saved in the design.
 */
import type { Design, FurnitureEntity } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, entityRect, type Pt, type Rect, type Room } from '@contain3r/geometry';

export interface RoomView {
  id: string;
  room: Room;
  furniture: FurnitureEntity[];
  levelId: string;
  areaMm2: number;
  from: Pt;
  to: Pt;
}
/** eye from the walls, mm */
const INSET = 350;
/** directions tried */
const RAYS = 48;
const inside = (rects: readonly Rect[], p: Pt, pad = 0) => rects.some((r) => p.x >= r.minX - pad && p.x <= r.maxX + pad && p.y >= r.minY - pad && p.y <= r.maxY + pad);

/** Views of every room larger than a closet (2 m²), the largest first. */
export function roomViews(d: Design): RoomView[] {
  const out: RoomView[] = [];
  for (const room of detectRooms(d, detectSpaces(d)).rooms) {
    if (room.areaMm2 < 2e6) continue;
    const items = Object.values(d.entities).flatMap((e) => {
      const r = e.kind === 'furniture' && e.levelId === room.levelId ? entityRect(d, e) : null;
      return r ? [{ e: e as FurnitureEntity, r }] : [];
    });
    const things = items.map((i) => i.r);
    const within = items.filter(({ r }) => inside(room.rects, { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 }));
    /** how far one sees from p towards an angle without leaving the room's floor (mm, at most 9 m) */
    const reach = (p: Pt, a: number) => {
      let s = 0;
      while (s < 9000 && inside(room.rects, { x: p.x + Math.cos(a) * (s + 150), y: p.y + Math.sin(a) * (s + 150) }, 1)) s += 150;
      return s;
    };
    let best: { p: Pt; a: number; score: number } | null = null;
    for (const r of room.rects) {
      if (Math.min(r.maxX - r.minX, r.maxY - r.minY) < 500) continue;
      const [ix, iy] = [Math.min(INSET, (r.maxX - r.minX) / 2), Math.min(INSET, (r.maxY - r.minY) / 2)];
      for (const x of [r.minX + ix, (r.minX + r.maxX) / 2, r.maxX - ix])
        for (const y of [r.minY + iy, (r.minY + r.maxY) / 2, r.maxY - iy]) {
          const p = { x, y };
          if (inside(things, p, 150)) continue;
          const rays = Array.from({ length: RAYS }, (_, i) => reach(p, (i / RAYS) * 2 * Math.PI));
          // furniture in plain sight, by direction; far enough to be seen whole
          const seen = within.flatMap(({ r: f }) => {
            const [dx, dy] = [(f.minX + f.maxX) / 2 - x, (f.minY + f.maxY) / 2 - y];
            const l = Math.hypot(dx, dy);
            const a = Math.atan2(dy, dx);
            return l > 1200 && l < 9000 && reach(p, a) > l - 200 ? [{ a, w: Math.sqrt((f.maxX - f.minX) * (f.maxY - f.minY)) }] : [];
          });
          for (let i = 0; i < RAYS; i++) {
            const a = (i / RAYS) * 2 * Math.PI;
            const n = (k: number) => rays[(i + k + RAYS) % RAYS]!;
            const room3 = [-3, -2, -1, 0, 1, 2, 3].reduce((s, k) => s + Math.min(n(k), 6000), 0) / 7;
            const items3 = seen.reduce((s, q) => s + (Math.cos(q.a - a) > 0.85 ? q.w : 0), 0);
            const score = room3 + items3;
            if (!best || score > best.score) best = { p, a, score };
          }
        }
    }
    if (best) out.push({ id: `room-${room.key}`, room, furniture: within.map((i) => i.e), levelId: room.levelId, areaMm2: room.areaMm2, from: best.p, to: { x: best.p.x + Math.cos(best.a) * 2000, y: best.p.y + Math.sin(best.a) * 2000 } });
  }
  return out.sort((a, b) => b.areaMm2 - a.areaMm2);
}
