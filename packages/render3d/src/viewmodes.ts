/**
 * Viewing modes (3D directive §7), pure: which element categories are shown, wall transparency,
 * projection, exploded levels, and the walk mini-map drawn from the walker's own collision world.
 * Nothing here changes the design or quantities: these are view settings, kept in the browser.
 */
import type { Bucket } from './parts.js';
import type { Collider, CollisionWorld } from './walk.js';

export type ViewCategory = 'roofs' | 'ceilings' | 'walls' | 'floors' | 'openings' | 'furniture' | 'stairs' | 'site' | 'electrical';

/** Categories in toolbar order, with the scene buckets each one shows or hides. */
export const VIEW_CATEGORIES: readonly { id: ViewCategory; label: string; buckets: readonly (Bucket | 'gable')[] }[] = [
  { id: 'roofs', label: 'Roofs', buckets: ['roof', 'gable'] },
  { id: 'ceilings', label: 'Ceilings', buckets: ['ceiling', 'overhead'] },
  { id: 'walls', label: 'Walls', buckets: ['container', 'frame', 'lining', 'wall'] },
  { id: 'floors', label: 'Floors and decks', buckets: ['floor', 'deck'] },
  { id: 'openings', label: 'Doors and windows', buckets: ['door', 'window', 'trim'] },
  { id: 'furniture', label: 'Furniture', buckets: ['furniture'] },
  { id: 'electrical', label: 'Electrical', buckets: ['device', 'overhead'] },
  { id: 'stairs', label: 'Stairs', buckets: ['stair'] },
  { id: 'site', label: 'Landscaping', buckets: ['site', 'paving', 'fence'] },
];
const CATEGORY_IDS = new Set<string>(VIEW_CATEGORIES.map((c) => c.id));

/** Buckets drawn see-through by the wall transparency setting. */
export const WALL_BUCKETS: ReadonlySet<Bucket> = new Set<Bucket>(['container', 'frame', 'lining', 'wall']);

export type ViewPreset = 'full' | 'roofOff' | 'dollhouse';
export const VIEW_PRESETS: Readonly<Record<ViewPreset, readonly ViewCategory[]>> = {
  full: [],
  roofOff: ['roofs'],
  dollhouse: ['roofs', 'ceilings'],
};

export type Projection = 'perspective' | 'orthographic';

export interface View3DSettings {
  /** categories not drawn (and not picked) */
  hidden: ViewCategory[];
  /** opacity of walls, 0.15 … 1 */
  wallOpacity: number;
  /** orbit projection; walk and fly are always perspective */
  projection: Projection;
  /** levels pulled apart vertically (view only: editing is paused) */
  explode: boolean;
  /** the plan mini-map while walking */
  minimap: boolean;
  /** 3D editing locked: drags only navigate, no gizmo, no placing; clicks still select */
  lockEdits: boolean;
}

export const DEFAULT_VIEW3D: Readonly<View3DSettings> = Object.freeze({ hidden: [], wallOpacity: 1, projection: 'perspective', explode: false, minimap: true, lockEdits: false });
export const WALL_OPACITY_MIN = 0.15;
/** Below this wall opacity, clicks pass through walls to what is behind them. */
export const PICK_THROUGH_OPACITY = 0.5;
/** Extra height between exploded levels (mm). */
export const EXPLODE_GAP_MM = 3000;

/** Settings from storage or the UI: unknown values dropped, numbers clamped, order kept canonical. */
export function normaliseView3D(raw: unknown): View3DSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_VIEW3D;
  const hidden = Array.isArray(r.hidden) ? r.hidden.filter((h): h is ViewCategory => typeof h === 'string' && CATEGORY_IDS.has(h)) : [];
  const op = typeof r.wallOpacity === 'number' && Number.isFinite(r.wallOpacity) ? Math.min(1, Math.max(WALL_OPACITY_MIN, r.wallOpacity)) : d.wallOpacity;
  return {
    hidden: VIEW_CATEGORIES.map((c) => c.id).filter((id) => hidden.includes(id)),
    wallOpacity: op,
    projection: r.projection === 'orthographic' ? 'orthographic' : 'perspective',
    explode: typeof r.explode === 'boolean' ? r.explode : d.explode,
    minimap: typeof r.minimap === 'boolean' ? r.minimap : d.minimap,
    lockEdits: typeof r.lockEdits === 'boolean' ? r.lockEdits : d.lockEdits,
  };
}

/** The scene buckets that are hidden. */
export function hiddenBuckets(hidden: readonly ViewCategory[]): Set<Bucket | 'gable'> {
  const out = new Set<Bucket | 'gable'>();
  for (const c of VIEW_CATEGORIES) if (hidden.includes(c.id)) for (const b of c.buckets) out.add(b);
  return out;
}

/** The preset the hidden categories match, or 'custom'. */
export function presetOf(hidden: readonly ViewCategory[]): ViewPreset | 'custom' {
  for (const [k, v] of Object.entries(VIEW_PRESETS) as [ViewPreset, readonly ViewCategory[]][]) if (v.length === hidden.length && v.every((c) => hidden.includes(c))) return k;
  return 'custom';
}

/** Whether a click can land on a bucket: hidden ones never, walls not when mostly transparent. */
export function pickableBucket(b: Bucket | 'gable', s: Pick<View3DSettings, 'hidden' | 'wallOpacity'>, hidden = hiddenBuckets(s.hidden)): boolean {
  if (hidden.has(b)) return false;
  return !(b !== 'gable' && WALL_BUCKETS.has(b) && s.wallOpacity < PICK_THROUGH_OPACITY);
}

/** Vertical offset of each level when exploded (mm): level i is raised by i × gap. */
export function explodeOffsetsMm(levelCount: number, on: boolean, gapMm = EXPLODE_GAP_MM): number[] {
  return Array.from({ length: levelCount }, (_, i) => (on ? i * gapMm : 0));
}

/**
 * Half sizes (metres) of an orthographic frustum that shows the same area at the orbit target as
 * a perspective camera with this vertical field of view at this distance.
 */
export function orthoHalfSize(distanceM: number, fovDeg: number, aspect: number): { halfW: number; halfH: number } {
  const halfH = Math.max(0.5, distanceM * Math.tan(((fovDeg / 2) * Math.PI) / 180));
  return { halfW: halfH * Math.max(0.01, aspect), halfH };
}

/* ------------------------------------------------------------------ mini-map */

export type MinimapKind = 'floor' | 'wall' | 'door' | 'window' | 'furniture' | 'stair';

export interface MinimapShape {
  kind: MinimapKind;
  /** corners in plan mm (x, z), four points */
  pts: [number, number][];
}

const kindOf = (b: Bucket): MinimapKind | null =>
  b === 'floor' || b === 'deck' || b === 'paving' ? 'floor' : b === 'door' ? 'door' : b === 'window' ? 'window' : b === 'furniture' || b === 'site' || b === 'fence' ? 'furniture' : b === 'stair' ? 'stair' : b === 'container' || b === 'lining' || b === 'wall' || b === 'frame' ? 'wall' : null;

function corners(c: Collider): [number, number][] {
  const out: [number, number][] = [];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const lx = sx * c.hx;
    const lz = sz * c.hz;
    // the same local → plan rotation as the walker's colliders (see parts.ts)
    out.push([c.cx + lx * c.c + lz * c.s, c.cz - lx * c.s + lz * c.c]);
  }
  return out;
}

/**
 * What the walker's floor looks like around a plan point, from the collision world: floors whose
 * top is near the feet, and everything that stands in the body's way between knee and head
 * (walls, doors, windows, furniture, stair flights). Floors come first so the rest draws on top.
 */
export function minimapShapes(w: CollisionWorld, x: number, z: number, feetMm: number, radiusMm: number, bodyMm = 1750): MinimapShape[] {
  const floors: MinimapShape[] = [];
  const rest: MinimapShape[] = [];
  for (const c of w.query(x, z, radiusMm)) {
    const k = kindOf(c.bucket);
    if (!k) continue;
    if (k === 'floor') {
      if (c.y1 >= feetMm - 400 && c.y1 <= feetMm + 300) floors.push({ kind: k, pts: corners(c) });
      continue;
    }
    if (k === 'stair' ? c.y1 > feetMm - 400 && c.y0 < feetMm + bodyMm : c.y1 > feetMm + 300 && c.y0 < feetMm + bodyMm) rest.push({ kind: k, pts: corners(c) });
  }
  return [...floors, ...rest];
}

/** Plan mm → mini-map pixels: the walker at the centre, plan north (−z) up. */
export function minimapProject(px: number, pz: number, centre: { x: number; z: number }, sizePx: number, spanMm: number): [number, number] {
  const k = sizePx / spanMm;
  return [sizePx / 2 + (px - centre.x) * k, sizePx / 2 + (pz - centre.z) * k];
}
/** Mini-map pixels → plan mm (inverse of minimapProject). */
export function minimapUnproject(u: number, v: number, centre: { x: number; z: number }, sizePx: number, spanMm: number): { x: number; z: number } {
  const k = spanMm / sizePx;
  return { x: centre.x + (u - sizePx / 2) * k, z: centre.z + (v - sizePx / 2) * k };
}

/** Index of the level the walker stands on: the highest whose floor is at or below the feet (plus a step). */
export function levelAtFeet(elevationsMm: readonly number[], feetMm: number, stepMm = 260): number {
  let li = 0;
  for (let i = 0; i < elevationsMm.length; i++) if (elevationsMm[i]! <= feetMm + stepMm) li = i;
  return li;
}
