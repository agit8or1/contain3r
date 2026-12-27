/**
 * Items that stand in the finished wall of a container are moved out to its face. Deeper insulation moves
 * that face into the room, for every item along the wall at once: one cause, so one correction. Nothing is
 * turned, resized or taken away. An item pushed into its neighbour takes the neighbour along; locked items
 * stay, and what does not fit afterwards is left for the other corrections to solve.
 */
import type { ContainerEntity, Design, Entity, FurnitureEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, finishedRect, interiorRect, type Rect } from '@contain3r/geometry';
import { faceBuilds } from '@contain3r/engine';
import { entityParts, partPlanRect, partsContext, type Part } from '@contain3r/render3d';

const EPS = 0.5;
/** deeper than any lining: that item stands in the wall for another reason */
const DEEP = 320;
const PASSES = 6;
const over = (a: Rect, b: Rect) => a.minX < b.maxX - EPS && b.minX < a.maxX - EPS && a.minY < b.maxY - EPS && b.minY < a.maxY - EPS;
type Way = 'minX' | 'maxX' | 'minY' | 'maxY';

export interface OffWalls {
  next: Design;
  moved: FurnitureEntity[];
  /** the furthest any of them moved, mm */
  mostMm: number;
}

/** What is solid along each outside face of a container: its lining, and windows in it. */
function faces(d: Design, c: ContainerEntity, ctx: ReturnType<typeof partsContext>): { way: Way; r: Rect; at: number }[] {
  const [I, F] = [interiorRect(c), finishedRect(c, faceBuilds(d).get(c.id))];
  const parts = [c as Entity, ...ctx.hosted(c.id).filter((o) => o.type.toLowerCase().includes('window'))].flatMap((e) => entityParts(d, e, 2896, ctx));
  return parts.flatMap((p): { way: Way; r: Rect; at: number }[] => {
    if (p.bucket !== 'lining' && p.bucket !== 'window' && p.bucket !== 'trim') return [];
    const r = partPlanRect(p as Part);
    if (r.maxY <= F.minY + EPS) return [{ way: 'minY', r, at: F.minY }];
    if (r.minY >= F.maxY - EPS) return [{ way: 'maxY', r, at: F.maxY }];
    if (r.maxX <= F.minX + EPS && r.minX >= containerRect(c).minX - EPS) return [{ way: 'minX', r, at: F.minX }];
    if (r.minX >= F.maxX - EPS && I.maxX > F.minX) return [{ way: 'maxX', r, at: F.maxX }];
    return [];
  });
}

/** The same design with nothing in the finished walls, or null when nothing (movable) stands in them. `only`: these items. */
export function offTheWalls(d: Design, only?: ReadonlySet<string>): OffWalls | null {
  const ctx = partsContext(d);
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const items = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const now = new Map(items.map((e) => [e.id, e]));
  const rect = (e: FurnitureEntity) => entityRect(d, e)!;
  const shift = (e: FurnitureEntity, dx: number, dy: number) => now.set(e.id, { ...now.get(e.id)!, cx: now.get(e.id)!.cx + dx, cy: now.get(e.id)!.cy + dy });
  const pushed: { id: string; way: Way }[] = [];
  for (const c of boxes) {
    const solid = faces(d, c, ctx);
    for (const e of items) {
      if (e.locked || (only && !only.has(e.id)) || e.levelId !== c.levelId || !over(rect(e), containerRect(c))) continue;
      for (const way of ['minY', 'maxY', 'minX', 'maxX'] as const) {
        const r = rect(now.get(e.id)!);
        const hit = solid.find((s) => s.way === way && over(s.r, r));
        if (!hit) continue;
        const by = hit.at - r[way];
        if (Math.abs(by) > DEEP) continue;
        shift(e, way === 'minX' || way === 'maxX' ? by : 0, way === 'minY' || way === 'maxY' ? by : 0);
        pushed.push({ id: e.id, way });
      }
    }
  }
  if (!pushed.length) return null;
  // what they are pushed into goes along, the same way
  for (let k = 0, front = pushed; k < PASSES && front.length; k++) {
    const next: typeof pushed = [];
    for (const { id, way } of front) {
      const a = rect(now.get(id)!);
      for (const e of items) {
        if (e.id === id || e.locked || e.levelId !== now.get(id)!.levelId) continue;
        const b = rect(now.get(e.id)!);
        if (!over(a, b) || over(rect(items.find((x) => x.id === id)!), rect(e))) continue;
        const by = way === 'minX' ? a.maxX - b.minX : way === 'maxX' ? a.minX - b.maxX : way === 'minY' ? a.maxY - b.minY : a.minY - b.maxY;
        if (Math.abs(by) > DEEP) continue;
        shift(e, way === 'minX' || way === 'maxX' ? by : 0, way === 'minY' || way === 'maxY' ? by : 0);
        next.push({ id: e.id, way });
      }
    }
    front = next;
  }
  const moved = items.filter((e) => now.get(e.id) !== e).map((e) => now.get(e.id)!);
  const mostMm = Math.max(...moved.map((e) => { const o = d.entities[e.id] as FurnitureEntity; return Math.hypot(e.cx - o.cx, e.cy - o.cy); }));
  return { next: { ...d, entities: { ...d.entities, ...Object.fromEntries(moved.map((e) => [e.id, e])) } }, moved, mostMm };
}
