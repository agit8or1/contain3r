/**
 * Visual detail of container shells (realistic-renderer directive §2), pure: no three.js.
 *
 * The shell boxes (shell.ts → parts.ts) stay the authoritative geometry: collision, navigation,
 * picking bounds and every quantity use them. This module only decides how those boxes are DRAWN
 * at full detail, by turning each into one or more visual parts with a shape:
 * - corrugated steel walls → one `corrugated` instance per corrugation period (shared geometry,
 *   instanced: never an object per ridge), flush with the outer face, flat fillers at the ends;
 * - the roof panel → a `corrugatedRoof` sheet between the top rails over a flat underlay;
 * - corner posts → folded `post` sections turned to their corner; castings → `casting` (ISO 1161
 *   fitting with apertures);
 * - the cargo-door end (local +x of the container, the ISO "door end") → two door leaves with
 *   frames, corrugated panels, four locking bars with cam keepers, handles, hinges and gaskets,
 *   when that end has no openings or joins cut into it (then it stays corrugated wall).
 *
 * Every visual part stays inside the shell box it came from (or, for door hardware, inside the
 * container's external envelope), so the drawn container never outgrows the specified one.
 * Corrugation sizes are drawing values close to typical ISO containers, not engineering data.
 */
import { OPENING_DEFS, type ContainerEntity, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { containerRect, rotateQ, type OpeningPlacement, type Rect } from '@contain3r/geometry';
import { BOTTOM_RAIL_MM, CASTING, POST_MM, TOP_RAIL_MM, faceOfNormal, shellDims, type Face } from './shell.js';
import { COLORS, GLASS_MM, LEAF_MM, framePart, openingLayout, type Part, type PartsContext } from './parts.js';

/** Built-in shapes, plus `model:<type>:<part>` for vendored furniture models (models.ts). */
export type Shape = 'box' | 'corrugated' | 'corrugatedRoof' | 'post' | 'casting' | 'bar' | `model:${string}`;
export const SHAPES: readonly Shape[] = ['box', 'corrugated', 'corrugatedRoof', 'post', 'casting', 'bar'];

export interface VisualPart extends Part {
  shape: Shape;
  /** drawn only: left out of the entity's bounds (casings, sills, flashing reach past the opening) */
  decor?: true;
}

/** A trapezoidal corrugation profile (mm): one period = crest + slope + valley + slope. */
export interface CorrugationProfile {
  pitchMm: number;
  crestMm: number;
  valleyMm: number;
  depthMm: number;
  sheetMm: number;
}
/** Side and end walls: typical ISO trapezoidal corrugation (drawing values). */
export const WALL_CORRUGATION: Readonly<CorrugationProfile> = Object.freeze({ pitchMm: 278, crestMm: 72, valleyMm: 68, depthMm: 36, sheetMm: 2 });
/** Roof panel: shallower, finer corrugation (drawing values). */
export const ROOF_CORRUGATION: Readonly<CorrugationProfile> = Object.freeze({ pitchMm: 230, crestMm: 60, valleyMm: 60, depthMm: 20, sheetMm: 2 });
/** Door leaves: the same trapezoid, shallower so the leaves read as panels. */
export const DOOR_CORRUGATION: Readonly<CorrugationProfile> = Object.freeze({ pitchMm: 278, crestMm: 72, valleyMm: 68, depthMm: 25, sheetMm: 2 });

/** The roof sheet sits this far below the top of the top rails. */
export const ROOF_SHEET_RECESS_MM = 10;
/** Locking bar diameter and the door-end layout (inward distances from the outer face, mm). */
export const LOCK_BAR_MM = 27;

export const DETAIL_COLORS = {
  sash: 0xe5e7eb,
  sill: 0xd1d5db,
  casing: 0xf8fafc,
  hardware: 0x8b929a,
  threshold: 0xa8a29e,
  flashing: 0x374151,
  gasket: 0x111316,
  bar: 0xb9c0c8,
  handle: 0x9aa3ad,
  hinge: 0x4b5563,
  keeper: 0x6b7280,
} as const;

/** Plan face of the container's cargo-door end (its local +x end). */
export function doorFace(c: Pick<ContainerEntity, 'rot'>): Face {
  return faceOfNormal(rotateQ(1, 0, c.rot));
}

interface FaceFrame {
  face: Face;
  /** plan axis the face runs along */
  along: 'x' | 'y';
  /** outer coordinate across the face, and the inward sign */
  outer: number;
  inward: 1 | -1;
}
function faceFrame(face: Face, R: Rect): FaceFrame {
  switch (face) {
    case 'minY':
      return { face, along: 'x', outer: R.minY, inward: 1 };
    case 'maxY':
      return { face, along: 'x', outer: R.maxY, inward: -1 };
    case 'minX':
      return { face, along: 'y', outer: R.minX, inward: 1 };
    case 'maxX':
      return { face, along: 'y', outer: R.maxX, inward: -1 };
  }
}

/**
 * A part on a face: along the face [a, b], inward from the outer face [u0, u1], heights [y0, y1].
 * Shapes with a run direction (corrugation) are turned so their local x runs along the face.
 */
function onFace(f: FaceFrame, shape: Shape, bucket: Part['bucket'], color: number, a: number, b: number, u0: number, u1: number, y0: number, y1: number): VisualPart {
  const along = (a + b) / 2;
  const across = f.outer + f.inward * ((u0 + u1) / 2);
  const len = Math.abs(b - a);
  const dep = Math.abs(u1 - u0);
  if (shape === 'box' || shape === 'casting') {
    // axis aligned: sizes in plan x and plan y
    return f.along === 'x'
      ? { bucket, shape, color, cx: along, cz: across, y0, sx: len, sy: y1 - y0, sz: dep, rotY: 0 }
      : { bucket, shape, color, cx: across, cz: along, y0, sx: dep, sy: y1 - y0, sz: len, rotY: 0 };
  }
  // local x along the face: rotY 0 for faces along plan x, π/2 for faces along plan y
  return f.along === 'x'
    ? { bucket, shape, color, cx: along, cz: across, y0, sx: len, sy: y1 - y0, sz: dep, rotY: 0 }
    : { bucket, shape, color, cx: across, cz: along, y0, sx: len, sy: y1 - y0, sz: dep, rotY: Math.PI / 2 };
}

/**
 * Corrugation over [a, b] on a face: whole periods centred, flat fillers in what is left at the
 * ends. `u0` is the outer face of the sheet (inward distance), `depth` its corrugation depth.
 */
export function corrugate(
  f: FaceFrame,
  bucket: Part['bucket'],
  color: number,
  a: number,
  b: number,
  u0: number,
  depth: number,
  y0: number,
  y1: number,
  profile: CorrugationProfile = WALL_CORRUGATION,
): VisualPart[] {
  const L = b - a;
  const n = Math.floor(L / profile.pitchMm + 1e-6);
  if (n < 1) return [onFace(f, 'box', bucket, color, a, b, u0, u0 + depth, y0, y1)];
  const off = (L - n * profile.pitchMm) / 2;
  const out: VisualPart[] = [];
  if (off > 0.5) {
    // fillers sit at the valley line (the sheet's inner face), as flat sheet does at panel edges
    out.push(onFace(f, 'box', bucket, color, a, a + off, u0 + depth / 2, u0 + depth, y0, y1));
    out.push(onFace(f, 'box', bucket, color, b - off, b, u0 + depth / 2, u0 + depth, y0, y1));
  }
  for (let i = 0; i < n; i++) {
    const m0 = a + off + i * profile.pitchMm;
    out.push(onFace(f, 'corrugated', bucket, color, m0, m0 + profile.pitchMm, u0, u0 + depth, y0, y1));
  }
  return out;
}

const near = (p: number, q: number) => Math.abs(p - q) < 0.5;

/** Which face a steel box of the shell belongs to (it lies between the external and interior rects). */
function steelFace(p: Part, R: Rect, I: Rect): Face {
  const maxX = p.cx + p.sx / 2;
  const minY = p.cz - p.sz / 2;
  const maxY = p.cz + p.sz / 2;
  if (maxY <= I.minY + 0.5 && minY >= R.minY - 0.5) return 'minY';
  if (minY >= I.maxY - 0.5 && maxY <= R.maxY + 0.5) return 'maxY';
  if (maxX <= I.minX + 0.5) return 'minX';
  return 'maxX';
}

/** Cargo doors over the end opening between the posts and rails (pieces in the face frame). */
function cargoDoors(f: FaceFrame, color: number, a: number, b: number, y0: number, y1: number, endDepth: number): VisualPart[] {
  const out: VisualPart[] = [];
  const midA = (a + b) / 2;
  // leaves: a frame of hollow sections, a corrugated panel inside, recessed into the end
  const leafU0 = Math.min(45, endDepth - 25);
  const leafU1 = Math.min(endDepth, leafU0 + 35);
  const FR = 55; // leaf frame member width
  const gap = 6; // between the leaves and at the edges
  const bars: number[] = [];
  for (const [l0, l1] of [
    [a + gap, midA - gap / 2],
    [midA + gap / 2, b - gap],
  ] as const) {
    const ly0 = y0 + gap;
    const ly1 = y1 - gap;
    // gasket: a dark rim just behind and around the leaf
    out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.gasket, l0 - gap / 2, l1 + gap / 2, leafU1 - 4, leafU1, ly0 - gap / 2, ly1 + gap / 2));
    // leaf frame
    out.push(onFace(f, 'box', 'container', color, l0, l1, leafU0, leafU1 - 4, ly1 - FR, ly1));
    out.push(onFace(f, 'box', 'container', color, l0, l1, leafU0, leafU1 - 4, ly0, ly0 + FR * 1.6));
    out.push(onFace(f, 'box', 'container', color, l0, l0 + FR, leafU0, leafU1 - 4, ly0 + FR * 1.6, ly1 - FR));
    out.push(onFace(f, 'box', 'container', color, l1 - FR, l1, leafU0, leafU1 - 4, ly0 + FR * 1.6, ly1 - FR));
    // corrugated panel inside the frame, slightly behind its face
    out.push(...corrugate(f, 'container', color, l0 + FR, l1 - FR, leafU0 + 4, DOOR_CORRUGATION.depthMm - 10, ly0 + FR * 1.6, ly1 - FR, DOOR_CORRUGATION));
    // hinges on the outer edge of each leaf (four per leaf)
    const hingeAt = l0 < midA - 1 ? l0 : l1;
    for (const k of [0.12, 0.38, 0.62, 0.88]) {
      const hy = ly0 + (ly1 - ly0) * k;
      out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.hinge, hingeAt - 30, hingeAt + 30, leafU0 - 18, leafU0 + 2, hy - 45, hy + 45));
    }
    // two locking bars per leaf, at about a quarter and three quarters of its width
    bars.push(l0 + (l1 - l0) * 0.27, l0 + (l1 - l0) * 0.73);
  }
  const R = LOCK_BAR_MM;
  const barU = Math.max(R / 2 + 2, Math.min(leafU0 - R / 2 - 4, 26));
  for (const x of bars) {
    out.push(onFace(f, 'bar', 'frame', DETAIL_COLORS.bar, x - R / 2, x + R / 2, barU - R / 2, barU + R / 2, y0 - 40, y1 + 40));
    // cam keepers top and bottom, guides on the leaf
    for (const ky of [y0 - 40, y1 - 50])
      out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.keeper, x - 40, x + 40, barU - R / 2 - 6, leafU0 + 2, ky, ky + 90));
    for (const gy of [0.3, 0.7]) {
      const yy = y0 + (y1 - y0) * gy;
      out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.keeper, x - 30, x + 30, barU - 4, leafU0 + 2, yy - 20, yy + 20));
    }
    // handle: a horizontal lever from the bar at about 1.1 m, turned towards the leaf centre
    const hy = y0 + 1100;
    const dir = x < midA ? (x - a < (midA - a) / 2 ? 1 : -1) : x - midA < (b - midA) / 2 ? 1 : -1;
    const h0 = dir > 0 ? x : x - 360;
    out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.handle, h0, h0 + 360, Math.max(2, barU - 18), Math.max(14, barU - 4), hy - 16, hy + 16));
    out.push(onFace(f, 'box', 'frame', DETAIL_COLORS.keeper, x - 22, x + 22, barU - 12, leafU0 + 2, hy - 40, hy + 40));
  }
  return out;
}

/**
 * Visual parts of a container at full detail, from its shell parts (entityParts output).
 * At simple detail every part is drawn as a box.
 */
export function containerVisualParts(c: ContainerEntity, parts: readonly Part[], detail: 'full' | 'simple'): VisualPart[] {
  if (detail !== 'full') return parts.map((p) => ({ ...p, shape: 'box' as const }));
  const R = containerRect(c);
  const s = shellDims(c);
  const I = s.interior;
  const H = s.heightMm;
  const P = Math.min(POST_MM, (R.maxX - R.minX) / 4, (R.maxY - R.minY) / 4);
  const longX = R.maxX - R.minX >= R.maxY - R.minY;
  const dFace = doorFace(c);
  const out: VisualPart[] = [];

  // steel boxes per face, to tell whether the door end is whole (no openings or joins)
  const steelBy: Record<Face, Part[]> = { minY: [], maxY: [], minX: [], maxX: [] };
  for (const p of parts) if (p.bucket === 'container') steelBy[steelFace(p, R, I)].push(p);
  const doorEnd = steelBy[dFace];
  const endWhole =
    doorEnd.length === 1 &&
    (() => {
      const p = doorEnd[0]!;
      const ff = faceFrame(dFace, R);
      const len = ff.along === 'x' ? p.sx : p.sz;
      const full = ff.along === 'x' ? R.maxX - R.minX - 2 * P : R.maxY - R.minY - 2 * P;
      return near(len, full) && near(p.y0, BOTTOM_RAIL_MM) && near(p.y0 + p.sy, H - TOP_RAIL_MM);
    })();

  for (const p of parts) {
    switch (p.bucket) {
      case 'container': {
        const face = steelFace(p, R, I);
        const f = faceFrame(face, R);
        const minA = f.along === 'x' ? p.cx - p.sx / 2 : p.cz - p.sz / 2;
        const maxA = f.along === 'x' ? p.cx + p.sx / 2 : p.cz + p.sz / 2;
        const thick = f.along === 'x' ? p.sz : p.sx;
        const outerOfBox = f.inward === 1 ? (f.along === 'x' ? p.cz - p.sz / 2 : p.cx - p.sx / 2) : f.along === 'x' ? p.cz + p.sz / 2 : p.cx + p.sx / 2;
        const u0 = Math.abs(outerOfBox - f.outer);
        if (face === dFace && endWhole) {
          const endDepth = Math.abs((f.along === 'x' ? (f.inward === 1 ? I.minY : I.maxY) : f.inward === 1 ? I.minX : I.maxX) - f.outer);
          out.push(...cargoDoors(f, p.color, minA, maxA, p.y0, p.y0 + p.sy, endDepth));
          break;
        }
        // full profile depth where the recess allows: the crests come forward into the recess,
        // never past the external face (u ≥ 0); the valleys stay on the shell box's inner face
        const inner = u0 + thick;
        const depth = Math.min(inner, Math.max(thick, WALL_CORRUGATION.depthMm));
        out.push(...corrugate(f, 'container', p.color, minA, maxA, inner - depth, depth, p.y0, p.y0 + p.sy));
        break;
      }
      case 'roof': {
        if (!near(p.y0, s.interiorTopMm)) {
          out.push({ ...p, shape: 'box' });
          break;
        }
        // the sheet spans the interior between the top rails; a flat underlay closes the panel
        const r = { minX: Math.max(I.minX, p.cx - p.sx / 2), maxX: Math.min(I.maxX, p.cx + p.sx / 2), minY: Math.max(I.minY, p.cz - p.sz / 2), maxY: Math.min(I.maxY, p.cz + p.sz / 2) };
        if (r.maxX - r.minX < 1 || r.maxY - r.minY < 1) break;
        const top = H - ROOF_SHEET_RECESS_MM;
        const sheet0 = top - ROOF_CORRUGATION.depthMm;
        out.push({ ...p, shape: 'box', cx: (r.minX + r.maxX) / 2, cz: (r.minY + r.maxY) / 2, sx: r.maxX - r.minX, sz: r.maxY - r.minY, y0: s.interiorTopMm, sy: Math.max(1, sheet0 + ROOF_CORRUGATION.depthMm / 2 - s.interiorTopMm) });
        const run0 = longX ? r.minX : r.minY;
        const run1 = longX ? r.maxX : r.maxY;
        const span = longX ? r.maxY - r.minY : r.maxX - r.minX;
        const spanMid = longX ? (r.minY + r.maxY) / 2 : (r.minX + r.maxX) / 2;
        const n = Math.floor((run1 - run0) / ROOF_CORRUGATION.pitchMm + 1e-6);
        const off = (run1 - run0 - n * ROOF_CORRUGATION.pitchMm) / 2;
        for (let i = 0; i < n; i++) {
          const m = run0 + off + (i + 0.5) * ROOF_CORRUGATION.pitchMm;
          out.push({ bucket: 'roof', shape: 'corrugatedRoof', color: p.color, cx: longX ? m : spanMid, cz: longX ? spanMid : m, y0: sheet0, sx: ROOF_CORRUGATION.pitchMm, sy: ROOF_CORRUGATION.depthMm, sz: span, rotY: longX ? 0 : Math.PI / 2 });
        }
        break;
      }
      case 'frame': {
        const minX = p.cx - p.sx / 2;
        const minY = p.cz - p.sz / 2;
        if (near(p.sy, CASTING.height) && Math.max(p.sx, p.sz) <= Math.max(CASTING.length, CASTING.width) + 0.5 && Math.min(p.sx, p.sz) >= Math.min(CASTING.length, CASTING.width) - 0.5) {
          out.push({ ...p, shape: 'casting' });
          break;
        }
        if (near(p.sy, H) && near(p.sx, P) && near(p.sz, P)) {
          // corner post: the folded section's outer corner faces the container's corner
          const atMinX = near(minX, R.minX);
          const atMinY = near(minY, R.minY);
          const rotY = atMinX && atMinY ? 0 : atMinX ? Math.PI / 2 : atMinY ? -Math.PI / 2 : Math.PI;
          out.push({ ...p, shape: 'post', rotY });
          break;
        }
        out.push({ ...p, shape: 'box' });
        break;
      }
      default:
        out.push({ ...p, shape: 'box' });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ doors and windows */

/** Opening trim and hardware sizes (drawing values). */
export const OPENING_DETAIL = {
  /** sash member around glass, mullion and transom */
  sashMm: 45,
  /** a window wider than this (clear) gets a centre mullion */
  mullionOverMm: 1100,
  /** a window taller than this (clear) gets a transom at 70 % */
  transomOverMm: 1700,
  casingMm: 70,
  casingProudMm: 15,
  /** exterior steel flashing frame around openings in containers (thin: inside the crest zone) */
  flashingMm: 60,
  flashingThickMm: 6,
  handleHeightMm: 1000,
  thresholdMm: 12,
} as const;

/**
 * Drawn detail of a hosted door or window, added to its authoritative parts (frame, leaves and
 * glass stay as they are; collision keeps using those): sash frames, mullions and transoms,
 * interior stools and exterior sills, casings, exterior flashing on containers, door panels,
 * lever handles on both faces, hinges, thresholds, and pulls on sliding panels. Open doors carry
 * their hardware with the leaf. Every piece stays within the wall thickness or on its faces.
 */
export function openingVisualParts(o: OpeningEntity, p: OpeningPlacement, host: ContainerEntity | WallEntity, levelHeightMm: number, ctx: PartsContext): VisualPart[] {
  const L = openingLayout(o, p, host, levelHeightMm, ctx);
  const D = OPENING_DETAIL;
  const out: VisualPart[] = [];
  const add = (bucket: Part['bucket'], color: number, a0: number, a1: number, n0: number, n1: number, y0: number, y1: number) => {
    if (a1 - a0 > 0.5 && Math.abs(n1 - n0) > 0.5 && y1 - y0 > 0.5) out.push({ ...framePart(p, bucket, color, a0, a1, Math.min(n0, n1), Math.max(n0, n1), y0, y1), shape: 'box', decor: true });
  };
  const { a, b, J, n0, n1, y0, y1, mid, leafTop } = L;
  const C = D.casingMm;
  // casings: the inner face always, the outer face of interior walls too
  const casing = (nFace: number, dir: 1 | -1, withBottom: boolean) => {
    const nOut = nFace + dir * D.casingProudMm;
    add('trim', DETAIL_COLORS.casing, a - C, a, nFace, nOut, y0, y1 + C);
    add('trim', DETAIL_COLORS.casing, b, b + C, nFace, nOut, y0, y1 + C);
    add('trim', DETAIL_COLORS.casing, a - C, b + C, nFace, nOut, y1, y1 + C);
    if (withBottom) add('trim', DETAIL_COLORS.casing, a - C * 0.6, b + C * 0.6, nFace, nOut, y0 - C, y0 - 20);
  };
  const isWindow = OPENING_DEFS[o.type].kind === 'window';
  casing(n0, -1, isWindow);
  if (!L.exterior) casing(n1, 1, isWindow);
  else {
    // steel flashing frame on the container face, inside the corrugation's crest zone
    const F = D.flashingMm;
    const t = D.flashingThickMm;
    add('frame', DETAIL_COLORS.flashing, a - F, a, n1 - t, n1, y0 - (isWindow ? F : 0), y1 + F);
    add('frame', DETAIL_COLORS.flashing, b, b + F, n1 - t, n1, y0 - (isWindow ? F : 0), y1 + F);
    add('frame', DETAIL_COLORS.flashing, a - F, b + F, n1 - t, n1, y1, y1 + F);
  }

  if (isWindow) {
    const S = D.sashMm;
    const g0 = y0 + J;
    const g1 = leafTop;
    const ga = a + J;
    const gb = b - J;
    const sn0 = mid - S / 2;
    const sn1 = mid + S / 2;
    // sash frame around the glass
    add('trim', DETAIL_COLORS.sash, ga, gb, sn0, sn1, g1 - S, g1);
    add('trim', DETAIL_COLORS.sash, ga, gb, sn0, sn1, g0, g0 + S);
    add('trim', DETAIL_COLORS.sash, ga, ga + S, sn0, sn1, g0 + S, g1 - S);
    add('trim', DETAIL_COLORS.sash, gb - S, gb, sn0, sn1, g0 + S, g1 - S);
    if (gb - ga > D.mullionOverMm) add('trim', DETAIL_COLORS.sash, -S / 2, S / 2, sn0, sn1, g0 + S, g1 - S);
    if (g1 - g0 > D.transomOverMm) {
      const ty = g0 + (g1 - g0) * 0.7;
      add('trim', DETAIL_COLORS.sash, ga + S, gb - S, sn0, sn1, ty - S / 2, ty + S / 2);
    }
    // interior stool (into the room) and an exterior sill sloping off the face
    add('trim', DETAIL_COLORS.sill, a - 40, b + 40, n0 - 30, mid, y0 - 20, y0 + 4);
    add('trim', DETAIL_COLORS.sill, a - 25, b + 25, mid, n1, y0 - 30, y0 - 2);
    return out;
  }

  if (o.type === 'slidingDoor') {
    // a frame round each glazed panel and a vertical pull on each
    const clear = o.widthMm - 2 * J;
    const half = (clear + 50) / 2;
    const S = D.sashMm;
    for (const [x0, off] of [
      [a + J, -30],
      [L.open ? a + J : b - J - half, 30],
    ] as const) {
      const pn0 = mid + off - S / 2;
      const pn1 = mid + off + S / 2;
      add('trim', DETAIL_COLORS.sash, x0, x0 + half, pn0, pn1, leafTop - S, leafTop);
      add('trim', DETAIL_COLORS.sash, x0, x0 + half, pn0, pn1, y0, y0 + S * 2);
      add('trim', DETAIL_COLORS.sash, x0, x0 + S, pn0, pn1, y0 + S * 2, leafTop - S);
      add('trim', DETAIL_COLORS.sash, x0 + half - S, x0 + half, pn0, pn1, y0 + S * 2, leafTop - S);
      const px = off < 0 ? x0 + half - S - 40 : x0 + S + 20;
      add('trim', DETAIL_COLORS.hardware, px, px + 20, pn0 - 30, pn1 + 30, y0 + D.handleHeightMm - 250, y0 + D.handleHeightMm + 250);
    }
    return out;
  }

  // hinged doors: threshold, then per leaf panels, hinges and handles on both faces
  add('trim', DETAIL_COLORS.threshold, a + J, b - J, n0, n1, y0, y0 + D.thresholdMm);
  for (const l of L.leaves) {
    const hy = y0 + D.handleHeightMm;
    const h = (leafTop - y0) as number;
    if (!L.open) {
      const lo = l.towards === 1 ? l.hingeA : l.hingeA - l.width;
      const hi = lo + l.width;
      const latch = l.towards === 1 ? hi : lo; // the free edge
      for (const sgn of [-1, 1] as const) {
        const f0 = mid + (sgn * LEAF_MM) / 2;
        // two raised panels
        for (const [p0, p1] of [
          [y0 + 150, y0 + h * 0.42],
          [y0 + h * 0.5, leafTop - 150],
        ] as const)
          add('door', COLORS.door, lo + 110, hi - 110, f0, f0 + sgn * 6, p0, p1);
        // lever handle: a rose and a lever pointing towards the hinge
        const ax = latch - l.towards * 75;
        add('trim', DETAIL_COLORS.hardware, ax - 28, ax + 28, f0, f0 + sgn * 10, hy - 28, hy + 28);
        const lv0 = l.towards === 1 ? ax - 130 : ax;
        add('trim', DETAIL_COLORS.hardware, lv0, lv0 + 130, f0 + sgn * 30, f0 + sgn * 52, hy - 11, hy + 11);
        add('trim', DETAIL_COLORS.hardware, ax - 9, ax + 9, f0, f0 + sgn * 40, hy - 9, hy + 9);
      }
      for (const k of [0.1, 0.5, 0.9]) {
        const yy = y0 + h * k;
        add('trim', DETAIL_COLORS.hardware, l.hingeA - 6 * l.towards - 6, l.hingeA - 6 * l.towards + 6, mid - LEAF_MM / 2 - 2, mid + LEAF_MM / 2 + 2, yy - 50, yy + 50);
      }
    } else {
      // open 90°: the leaf stands across the wall at the hinge; its faces look along the wall
      const l0 = l.towards === 1 ? l.hingeA : l.hingeA - LEAF_MM;
      const nFar = L.face + L.swing * l.width;
      const nLatch = nFar - L.swing * 75;
      for (const sgn of [-1, 1] as const) {
        const fa = sgn < 0 ? l0 : l0 + LEAF_MM;
        for (const [p0, p1] of [
          [y0 + 150, y0 + h * 0.42],
          [y0 + h * 0.5, leafTop - 150],
        ] as const)
          add('door', COLORS.door, Math.min(fa, fa + sgn * 6), Math.max(fa, fa + sgn * 6), L.face + L.swing * 110, nFar - L.swing * 110, p0, p1);
        add('trim', DETAIL_COLORS.hardware, Math.min(fa, fa + sgn * 10), Math.max(fa, fa + sgn * 10), nLatch - 28, nLatch + 28, hy - 28, hy + 28);
        add('trim', DETAIL_COLORS.hardware, Math.min(fa + sgn * 30, fa + sgn * 52), Math.max(fa + sgn * 30, fa + sgn * 52), nLatch, nLatch - L.swing * 130, hy - 11, hy + 11);
      }
    }
  }
  void GLASS_MM;
  return out;
}
