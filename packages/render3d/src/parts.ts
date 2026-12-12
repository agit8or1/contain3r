/**
 * Entity → 3D parts. Pure (no three.js), so the 2D/3D consistency of every element type can be
 * unit-tested exactly.
 *
 * A part is an oriented box in millimetres: plan centre (cx, cz) where cz is the plan y,
 * bottom height y0 above the level floor, size (sx along the local x axis, sy up, sz across),
 * and a rotation about the vertical axis. `rotY` follows three.js: a local +x axis ends up along
 * the plan direction (cos(-rotY), sin(-rotY)), i.e. rotY = -atan2(dy, dx).
 *
 * Heights that are drawing conventions only (not construction data) are named here:
 * - furniture sits FURNITURE_LIFT_MM above the container's external base to read as "on the floor";
 * - interior walls run from WALL_BASE_MM to WALL_TOP_GAP_MM below the level height.
 */
import {
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  containerDims,
  furnitureDims,
  stairRisers,
  type Design,
  type Entity,
} from '@contain3r/model/v4';
import { entityRect, openingHost, openingPlacement } from '@contain3r/geometry';

export type Bucket = 'container' | 'door' | 'window' | 'wall' | 'furniture' | 'deck' | 'roof' | 'stair';
export const BUCKETS: readonly Bucket[] = ['container', 'door', 'window', 'wall', 'furniture', 'deck', 'roof', 'stair'];

export interface Part {
  bucket: Bucket;
  cx: number;
  cz: number;
  y0: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  color: number;
}
/** A part that needs its own geometry (pitched roofs). */
export interface GablePart {
  bucket: 'gable';
  cx: number;
  cz: number;
  y0: number;
  /** length along the ridge, span across it, rise */
  length: number;
  span: number;
  rise: number;
  /** true: the ridge runs along plan x */
  alongX: boolean;
  color: number;
}

export const FURNITURE_LIFT_MM = 60;
export const WALL_BASE_MM = 50;
export const WALL_TOP_GAP_MM = 150;
/** Depth of a door or window box drawn on a container wall (drawing convention). */
export const OPENING_DEPTH_MM = 60;
/** Drawing thickness of decks and flat roofs (not a structural depth). */
export const DECK_DRAW_MM = 150;
export const ROOF_DRAW_MM = 200;

export const COLORS = {
  container: 0x8fa8c8,
  containerHc: 0x5eadb8,
  containerCustom: 0x9ca3af,
  door: 0x92400e,
  window: 0x67e8f9,
  wall: 0xe7e5e4,
  deck: 0xa16207,
  stair: 0x78716c,
  roof: 0x475569,
  selected: 0xf97316,
  error: 0xdc2626,
} as const;

/** Parts of one entity. `levelHeightMm` is the floor-to-floor height of the entity's level. */
export function entityParts(doc: Pick<Design, 'entities'>, e: Entity, levelHeightMm: number): (Part | GablePart)[] {
  switch (e.kind) {
    case 'container': {
      const d = containerDims(e);
      const q = e.rot === 90 || e.rot === 270;
      const color = e.spec === 'custom' ? COLORS.containerCustom : CONTAINER_SPECS[e.spec].highCube ? COLORS.containerHc : COLORS.container;
      return [{ bucket: 'container', cx: e.cx, cz: e.cy, y0: 0, sx: q ? d.widthMm : d.lengthMm, sy: d.heightMm, sz: q ? d.lengthMm : d.widthMm, rotY: 0, color }];
    }
    case 'opening': {
      const host = openingHost(doc, e);
      const p = openingPlacement(e, host);
      if (!p) return [];
      const door = OPENING_DEFS[e.type].kind === 'door';
      // on a container: a thin box just outside the wall; on an interior wall: through the wall
      const onWall = host?.kind === 'wall';
      const depth = onWall ? host.thicknessMm + 20 : OPENING_DEPTH_MM;
      const push = onWall || !host ? 0 : 20;
      return [
        {
          bucket: door ? 'door' : 'window',
          cx: p.center.x + p.normal.x * push,
          cz: p.center.y + p.normal.y * push,
          y0: e.sillMm,
          sx: e.widthMm,
          sy: e.heightMm,
          sz: depth,
          rotY: -Math.atan2(p.dir.y, p.dir.x),
          color: door ? COLORS.door : COLORS.window,
        },
      ];
    }
    case 'wall': {
      const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
      const h = Math.max(100, levelHeightMm - WALL_BASE_MM - WALL_TOP_GAP_MM);
      return [{ bucket: 'wall', cx: (e.x1 + e.x2) / 2, cz: (e.y1 + e.y2) / 2, y0: WALL_BASE_MM, sx: len, sy: h, sz: e.thicknessMm, rotY: -Math.atan2(e.y2 - e.y1, e.x2 - e.x1), color: COLORS.wall }];
    }
    case 'furniture': {
      const d = furnitureDims(e);
      const q = e.rot === 90 || e.rot === 270;
      return [{ bucket: 'furniture', cx: e.cx, cz: e.cy, y0: FURNITURE_LIFT_MM, sx: q ? d.widthMm : d.lengthMm, sy: d.heightMm, sz: q ? d.lengthMm : d.widthMm, rotY: 0, color: parseInt(FURNITURE_DEFS[e.type].color.slice(1), 16) }];
    }
    case 'outdoor': {
      const def = OUTDOOR_DEFS[e.type];
      const r = entityRect(doc, e)!;
      const w = r.maxX - r.minX;
      const dpt = r.maxY - r.minY;
      if (def.kind === 'deck') return [{ bucket: 'deck', cx: e.cx, cz: e.cy, y0: 0, sx: w, sy: DECK_DRAW_MM, sz: dpt, rotY: 0, color: COLORS.deck }];
      if (def.kind === 'stairs') {
        // a straight flight rising along the item's local depth (+y at rot 0) to the next floor
        const n = stairRisers(e, levelHeightMm).risers;
        const along = e.rot === 0 || e.rot === 180;
        const runTotal = along ? dpt : w;
        const run = runTotal / n;
        const sign = e.rot === 180 || e.rot === 270 ? -1 : 1;
        const parts: Part[] = [];
        for (let i = 0; i < n; i++) {
          const top = ((i + 1) * levelHeightMm) / n;
          const off = (-runTotal / 2 + run * (i + 0.5)) * sign;
          parts.push({ bucket: 'stair', cx: e.cx + (along ? 0 : off), cz: e.cy + (along ? off : 0), y0: 0, sx: along ? w : run, sy: top, sz: along ? run : dpt, rotY: 0, color: COLORS.stair });
        }
        return parts;
      }
      if (e.type === 'roofFlat') return [{ bucket: 'roof', cx: e.cx, cz: e.cy, y0: levelHeightMm, sx: w, sy: ROOF_DRAW_MM, sz: dpt, rotY: 0, color: COLORS.roof }];
      const alongX = w >= dpt; // ridge along the longer side
      const span = alongX ? dpt : w;
      return [{ bucket: 'gable', cx: e.cx, cz: e.cy, y0: levelHeightMm, length: alongX ? w : dpt, span, rise: span * 0.25, alongX, color: COLORS.roof }];
    }
    case 'join':
      return [];
  }
}

/** Axis-aligned plan bounds of a part (mm). */
export function partPlanRect(p: Part | GablePart): { minX: number; minY: number; maxX: number; maxY: number } {
  if (p.bucket === 'gable') {
    const hx = (p.alongX ? p.length : p.span) / 2;
    const hz = (p.alongX ? p.span : p.length) / 2;
    return { minX: p.cx - hx, minY: p.cz - hz, maxX: p.cx + hx, maxY: p.cz + hz };
  }
  const c = Math.abs(Math.cos(p.rotY));
  const s = Math.abs(Math.sin(p.rotY));
  const hx = (p.sx * c + p.sz * s) / 2;
  const hz = (p.sx * s + p.sz * c) / 2;
  return { minX: p.cx - hx, minY: p.cz - hz, maxX: p.cx + hx, maxY: p.cz + hz };
}
