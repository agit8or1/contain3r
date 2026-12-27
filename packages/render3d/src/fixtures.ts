/**
 * Interior light fixtures (realistic-renderer directive §8, §9): where the ceiling lights of a
 * design are drawn. Pure (no three.js), so placement is unit-tested exactly.
 *
 * Every container gets a row of flush ceiling lights along its centre line, about one per 3.2 m
 * of room (at least one), under its ceiling lining. Spots over an interior stair (the ceiling is
 * open there) are left out, and a spot that would sit on an interior wall moves off it. A
 * drawing aid only: these are not design entities, never selected and never a quantity. A design
 * with ceiling lights of its own (electrical devices) is lit by those instead.
 */
import { deviceDef, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { entityRect, interiorRect, type Rect } from '@contain3r/geometry';
import { isInteriorStair } from './parts.js';
import { buildsOf } from './builds.js';
import { shellDims } from './shell.js';

export interface LightSpot {
  /** the container it lights */
  hostId: string;
  levelId: string;
  /** plan position, mm */
  x: number;
  y: number;
  /** underside of the ceiling, mm above the level */
  ceilingMm: number;
}

/** Room length per fixture along a container. */
export const LIGHT_SPACING_MM = 3200;
/** Clearance kept from interior walls and stair openings. */
const CLEAR_MM = 350;

const inside = (r: Rect, x: number, y: number, pad = 0) => x > r.minX - pad && x < r.maxX + pad && y > r.minY - pad && y < r.maxY + pad;

/** Ceiling light spots of a design, in record order of its containers. */
export function interiorLightSpots(doc: Pick<Design, 'entities'> & Partial<Pick<Design, 'levels' | 'insulation'>>): LightSpot[] {
  const buildOf = buildsOf(doc);
  const stairs = new Map<string, Rect[]>();
  const walls = new Map<string, { x1: number; y1: number; x2: number; y2: number; t: number }[]>();
  for (const id in doc.entities) {
    const e = doc.entities[id]!;
    if (isInteriorStair(e)) {
      const r = entityRect(doc, e);
      if (!r) continue;
      const a = stairs.get(e.levelId);
      if (a) a.push(r);
      else stairs.set(e.levelId, [r]);
    } else if (e.kind === 'wall') {
      const a = walls.get(e.levelId) ?? [];
      a.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, t: e.thicknessMm });
      walls.set(e.levelId, a);
    }
  }
  // a design with its own ceiling lights is lit by those
  const lights = Object.values(doc.entities).filter((e) => e.kind === 'device' && deviceDef(e.type).group === 'light' && deviceDef(e.type).mount === 'ceiling');
  const out: LightSpot[] = [];
  for (const id in doc.entities) {
    const c = doc.entities[id]!;
    if (c.kind !== 'container') continue;
    const r = interiorRect(c as ContainerEntity);
    const s = shellDims(c as ContainerEntity, buildOf(id));
    const alongX = r.maxX - r.minX >= r.maxY - r.minY;
    const len = alongX ? r.maxX - r.minX : r.maxY - r.minY;
    if (len <= 0) continue;
    if (lights.length) {
      for (const l of lights) if (l.kind === 'device' && l.levelId === c.levelId && inside(r, l.cx, l.cy)) out.push({ hostId: c.id, levelId: c.levelId, x: l.cx, y: l.cy, ceilingMm: s.ceilingMm });
      continue;
    }
    const n = Math.max(1, Math.round(len / LIGHT_SPACING_MM));
    const ws = walls.get(c.levelId) ?? [];
    const holes = stairs.get(c.levelId) ?? [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      let x = alongX ? r.minX + len * t : (r.minX + r.maxX) / 2;
      let y = alongX ? (r.minY + r.maxY) / 2 : r.minY + len * t;
      // off an interior wall that crosses the row
      for (const w of ws) {
        const d = distToSegment(x, y, w);
        if (d < w.t / 2 + CLEAR_MM) {
          const push = w.t / 2 + CLEAR_MM - d + 1;
          const dirAlong = alongX ? Math.sign(x - (w.x1 + w.x2) / 2) || 1 : Math.sign(y - (w.y1 + w.y2) / 2) || 1;
          if (alongX) x += dirAlong * push;
          else y += dirAlong * push;
        }
      }
      if (!inside(r, x, y, -200)) continue;
      if (holes.some((h) => inside(h, x, y, CLEAR_MM))) continue;
      out.push({ hostId: c.id, levelId: c.levelId, x: Math.round(x), y: Math.round(y), ceilingMm: s.ceilingMm });
    }
  }
  return out;
}

function distToSegment(px: number, py: number, w: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - w.x1) * dx + (py - w.y1) * dy) / l2)) : 0;
  return Math.hypot(px - (w.x1 + t * dx), py - (w.y1 + t * dy));
}
