import type { Design, Entity, Rotation } from '@contain3r/model/v4';
import { SpatialIndex, adjacencies } from '@contain3r/geometry';

/** The whole design turned a quarter clockwise about the origin (y runs down the plan). */
export function turned(d: Design): Design {
  const rot = (r: Rotation) => ((r + 90) % 360) as Rotation;
  const index = new SpatialIndex();
  index.rebuild(d);
  const shared = new Map(d.levels.flatMap((l) => adjacencies(d, index, l.id).map((x) => [[x.a, x.b].sort().join('|'), x] as const)));
  const turn = (e: Entity): Entity => {
    if (e.kind === 'wall') return { ...e, x1: 0 - e.y1, y1: e.x1, x2: 0 - e.y2, y2: e.x2 };
    if (e.kind === 'join') {
      const face = shared.get([e.a, e.b].sort().join('|'));
      // measured from the lower end of the shared wall: what ran down the plan now runs to the left
      if (!e.removal || !face || face.axis !== 'x') return e;
      return { ...e, removal: { ...e.removal, offsetMm: face.length - e.removal.offsetMm - e.removal.widthMm } };
    }
    if (e.kind === 'opening' && e.hostId) return e;
    const q = e as Extract<Entity, { cx: number }>;
    // a flight rises down, right, up, left at 0, 90, 180, 270: against the clock
    const flight = q.kind === 'outdoor' && /^stairs/.test(q.type);
    return { ...q, cx: 0 - q.cy, cy: q.cx, rot: flight ? (((q.rot + 270) % 360) as Rotation) : rot(q.rot) } as Entity;
  };
  return { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, turn(e)])) } as Design;
}
