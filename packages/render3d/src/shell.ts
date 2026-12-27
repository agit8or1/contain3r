/**
 * Architectural container shell (pure, no three.js): the hollow box as boxes that rendering,
 * collision and navigation all use.
 *
 * Every container is axis-aligned in plan (rotations are multiples of 90°), so the shell is a set
 * of axis-aligned boxes in plan millimetres, heights above the container's base (= the level
 * floor). Pieces:
 * - corner posts and bottom/top side rails (the frame) on the external faces;
 * - corrugated steel walls recessed between them (CORRUGATION_RECESS_MM), with holes for every
 *   hosted opening and for every valid join (both containers of a join are cut);
 * - an interior lining (insulation + finish) inside the steel, cut the same way;
 * - the floor (bottom structure + plywood) over the interior and, under a removed shared wall, over
 *   the wall's thickness so joined floors connect; the roof panel and the ceiling lining;
 * - holes in the roof and ceiling over an interior stair on this level, and in the floor over an
 *   interior stair on the level below.
 *
 * Sizes are DRAWING VALUES, not construction data: steel thicknesses come from the typical
 * (unverified) interior dimensions of the spec (CONTAINER_SPECS interior, see specs.ts); the
 * lining is as deep as the build-up of the insulation design (builds.ts), or a drawing default without one.
 */
import { CONTAINER_SPECS, containerDims, type ContainerEntity, type JoinRemoval } from '@contain3r/model/v4';
import { ASSUMED_BUILD, containerRect, finishedRect, interiorRect, joinCut, type FaceBuild, type Rect } from '@contain3r/geometry';

/** Height of the roof panel above the interior (typical, unverified). */
export const ROOF_PANEL_MM = 50;
/** Interior wall lining without an insulation design: furring, insulation and gypsum board (drawing default). */
export const LINING_MM = ASSUMED_BUILD.minX;
/** Ceiling lining without an insulation design (drawing default). */
export const CEILING_LINING_MM = ASSUMED_BUILD.ceiling;
/** Corner post section (drawing value close to typical ISO frames). */
export const POST_MM = 150;
/** Bottom side rail height and top rail height (drawing values). */
export const BOTTOM_RAIL_MM = 160;
export const TOP_RAIL_MM = 100;
/** Corrugated panels sit this far inside the rails and posts. */
export const CORRUGATION_RECESS_MM = 20;
/** ISO 1161 corner fitting, nominal (length × width × height). */
export const CASTING = { length: 178, width: 162, height: 118 } as const;

export type ShellPiece = 'steel' | 'lining' | 'floor' | 'ceiling' | 'roof' | 'frame' | 'casting';

/** An axis-aligned box: plan rect and heights above the container base (mm). */
export interface ShellBox {
  piece: ShellPiece;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  y0: number;
  y1: number;
}

export interface ShellDims {
  external: Rect;
  /** inside the steel (typical interior size) */
  interior: Rect;
  /** inside the lining: the clear finished room */
  clear: Rect;
  heightMm: number;
  /** top of the floor (insulation on it included) above the container base */
  floorTopMm: number;
  /** underside of the roof panel */
  interiorTopMm: number;
  /** underside of the ceiling lining (clear height = ceilingMm - floorTopMm) */
  ceilingMm: number;
}

/** `build`: how far the finishes stand inside the steel, face by face (default: the assumed lining). */
export function shellDims(c: ContainerEntity, build: FaceBuild = ASSUMED_BUILD): ShellDims {
  const d = containerDims(c);
  const external = containerRect(c);
  const interior = interiorRect(c);
  const intH = c.spec === 'custom' ? Math.max(0, d.heightMm - 198) : CONTAINER_SPECS[c.spec].interior.heightMm;
  const interiorTopMm = d.heightMm - ROOF_PANEL_MM;
  const floorTopMm = Math.max(0, interiorTopMm - intH) + build.floor;
  const clear = finishedRect(c, build);
  return { external, interior, clear, heightMm: d.heightMm, floorTopMm, interiorTopMm, ceilingMm: interiorTopMm - build.ceiling };
}

/** A hole in a wall face: an interval along the face and a height range. */
export interface FaceHole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}
export type Face = 'minY' | 'maxY' | 'minX' | 'maxX';

/** Solid rectangles of a strip [from, to] × [y0, y1] with holes (merged where possible). */
export function solidSegments(from: number, to: number, y0: number, y1: number, holes: readonly FaceHole[]): FaceHole[] {
  const hs = holes
    .map((h) => ({ a: Math.max(from, h.a), b: Math.min(to, h.b), y0: Math.max(y0, h.y0), y1: Math.min(y1, h.y1) }))
    .filter((h) => h.b - h.a > 0.5 && h.y1 - h.y0 > 0.5);
  if (!hs.length) return to - from > 0.5 && y1 - y0 > 0.5 ? [{ a: from, b: to, y0, y1 }] : [];
  const xs = [...new Set([from, to, ...hs.flatMap((h) => [h.a, h.b])])].sort((p, q) => p - q);
  const out: FaceHole[] = [];
  let open: FaceHole[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!;
    const b = xs[i + 1]!;
    if (b - a <= 0.5) continue;
    const mid = (a + b) / 2;
    const cut = hs.filter((h) => h.a <= mid && h.b >= mid).sort((p, q) => p.y0 - q.y0);
    // vertical solids: [y0, y1] minus the union of the cuts
    const solids: [number, number][] = [];
    let y = y0;
    for (const h of cut) {
      if (h.y0 > y + 0.5) solids.push([y, h.y0]);
      y = Math.max(y, h.y1);
    }
    if (y1 > y + 0.5) solids.push([y, y1]);
    // extend the previous column's identical solids instead of starting new ones
    const next: FaceHole[] = [];
    for (const [s0, s1] of solids) {
      const prev = open.find((o) => o.b === a && o.y0 === s0 && o.y1 === s1);
      if (prev) {
        prev.b = b;
        next.push(prev);
      } else {
        const n = { a, b, y0: s0, y1: s1 };
        out.push(n);
        next.push(n);
      }
    }
    open = next;
  }
  return out;
}

/** Plan rect minus holes (guillotine cuts), for floors and ceilings with stair openings. */
export function subtractRects(r: Rect, holes: readonly Rect[]): Rect[] {
  let parts: Rect[] = [r];
  for (const h of holes) {
    const next: Rect[] = [];
    for (const p of parts) {
      const ix = { minX: Math.max(p.minX, h.minX), maxX: Math.min(p.maxX, h.maxX), minY: Math.max(p.minY, h.minY), maxY: Math.min(p.maxY, h.maxY) };
      if (ix.maxX - ix.minX <= 0.5 || ix.maxY - ix.minY <= 0.5) {
        next.push(p);
        continue;
      }
      if (ix.minY > p.minY) next.push({ ...p, maxY: ix.minY });
      if (ix.maxY < p.maxY) next.push({ ...p, minY: ix.maxY });
      if (ix.minX > p.minX) next.push({ minX: p.minX, maxX: ix.minX, minY: ix.minY, maxY: ix.maxY });
      if (ix.maxX < p.maxX) next.push({ minX: ix.maxX, maxX: p.maxX, minY: ix.minY, maxY: ix.maxY });
    }
    parts = next.filter((p) => p.maxX - p.minX > 0.5 && p.maxY - p.minY > 0.5);
  }
  return parts;
}

export interface ShellInput {
  /** the build-up inside the steel of a container (absent: the assumed lining) */
  buildOf?: (containerId: string) => FaceBuild;
  /** holes for openings, per face, in plan coordinates along the face and heights above the base */
  openingHoles: Partial<Record<Face, FaceHole[]>>;
  /** valid join partners (containers sharing a face with this one, joined) */
  partners: readonly ContainerEntity[];
  /** the removals of the joins with a partner (undefined: the whole shared wall); several partial removals can share one wall. Absent: one whole-wall removal per partner */
  removalsWith?: (partnerId: string) => readonly (JoinRemoval | undefined)[];
  /** interior stairs on this level (cut roof and ceiling) and on the level below (cut floor) */
  stairsUp: readonly Rect[];
  stairsFromBelow: readonly Rect[];
  /** 'simple' leaves out castings and rails (large designs) */
  detail: 'full' | 'simple';
}

/** The face of `r` a plan point on its boundary lies on, from an outward normal. */
export function faceOfNormal(n: { x: number; y: number }): Face {
  if (Math.abs(n.x) > Math.abs(n.y)) return n.x > 0 ? 'maxX' : 'minX';
  return n.y > 0 ? 'maxY' : 'minY';
}

/** Join holes per face of container c (both containers of a join call this). */
export function joinHoles(c: ContainerEntity, partners: readonly ContainerEntity[], dims: ShellDims, removalsWith?: (partnerId: string) => readonly (JoinRemoval | undefined)[], buildOf?: (id: string) => FaceBuild): { face: Face; hole: FaceHole; partnerFloorTop: number }[] {
  const out: { face: Face; hole: FaceHole; partnerFloorTop: number }[] = [];
  const R = dims.external;
  for (const p of partners)
    for (const removal of removalsWith?.(p.id) ?? [undefined]) {
    const cut = joinCut(c, p, { removal });
    if (!cut) continue;
    const f = cut;
    const pd = shellDims(p, buildOf?.(p.id));
    let top = Math.min(dims.interiorTopMm, pd.interiorTopMm);
    let bottom = Math.max(dims.floorTopMm, pd.floorTopMm);
    if (!cut.full) {
      // a partial removal: its sill and head above the (higher) floor, within the interior
      const floor = bottom;
      bottom = Math.min(top, floor + (cut.sillMm ?? 0));
      top = Math.min(top, floor + (cut.headMm ?? top - floor));
    }
    let face: Face;
    let a: number;
    let b: number;
    if (f.axis === 'x') {
      face = Math.abs(f.at - R.maxX) < Math.abs(f.at - R.minX) ? 'maxX' : 'minX';
      a = Math.max(f.from, dims.interior.minY, pd.interior.minY);
      b = Math.min(f.to, dims.interior.maxY, pd.interior.maxY);
    } else {
      face = Math.abs(f.at - R.maxY) < Math.abs(f.at - R.minY) ? 'maxY' : 'minY';
      a = Math.max(f.from, dims.interior.minX, pd.interior.minX);
      b = Math.min(f.to, dims.interior.maxX, pd.interior.maxX);
    }
    if (b - a > 1 && top - bottom > 1) out.push({ face, hole: { a, b, y0: bottom, y1: top }, partnerFloorTop: pd.floorTopMm });
  }
  return out;
}

/** All shell boxes of a container. */
export function containerShell(c: ContainerEntity, input: ShellInput): ShellBox[] {
  const s = shellDims(c, input.buildOf?.(c.id));
  const R = s.external;
  const I = s.interior;
  const C = s.clear;
  const H = s.heightMm;
  const out: ShellBox[] = [];
  const box = (piece: ShellPiece, minX: number, maxX: number, minY: number, maxY: number, y0: number, y1: number) => {
    if (maxX - minX > 0.5 && maxY - minY > 0.5 && y1 - y0 > 0.5) out.push({ piece, minX, maxX, minY, maxY, y0, y1 });
  };
  const P = Math.min(POST_MM, (R.maxX - R.minX) / 4, (R.maxY - R.minY) / 4);
  const rec = CORRUGATION_RECESS_MM;

  // frame: corner posts full height, side rails between the posts
  for (const [x0, y0] of [
    [R.minX, R.minY],
    [R.maxX - P, R.minY],
    [R.maxX - P, R.maxY - P],
    [R.minX, R.maxY - P],
  ] as const)
    box('frame', x0, x0 + P, y0, y0 + P, 0, H);
  if (input.detail === 'full') {
    const rail = (y0: number, y1: number) => {
      box('frame', R.minX + P, R.maxX - P, R.minY, I.minY, y0, y1);
      box('frame', R.minX + P, R.maxX - P, I.maxY, R.maxY, y0, y1);
      box('frame', R.minX, I.minX, R.minY + P, R.maxY - P, y0, y1);
      box('frame', I.maxX, R.maxX, R.minY + P, R.maxY - P, y0, y1);
    };
    rail(0, BOTTOM_RAIL_MM);
    rail(H - TOP_RAIL_MM, H);
    // castings at the eight corners, proud of the posts by nothing (inside the external rect)
    const cl = (R.maxX - R.minX) >= (R.maxY - R.minY) ? CASTING.length : CASTING.width;
    const cw = (R.maxX - R.minX) >= (R.maxY - R.minY) ? CASTING.width : CASTING.length;
    for (const [x0, y0] of [
      [R.minX, R.minY],
      [R.maxX - cl, R.minY],
      [R.maxX - cl, R.maxY - cw],
      [R.minX, R.maxY - cw],
    ] as const) {
      box('casting', x0, x0 + cl, y0, y0 + cw, 0, CASTING.height);
      box('casting', x0, x0 + cl, y0, y0 + cw, H - CASTING.height, H);
    }
  }

  // holes per face: openings and joins
  const holes: Record<Face, FaceHole[]> = { minY: [], maxY: [], minX: [], maxX: [] };
  for (const f of ['minY', 'maxY', 'minX', 'maxX'] as const) holes[f].push(...(input.openingHoles[f] ?? []));
  const joins = joinHoles(c, input.partners, s, input.removalsWith, input.buildOf);
  for (const j of joins) holes[j.face].push(j.hole);

  // steel walls (recessed) and lining; the long faces run between the posts, the end faces too
  const wallTop = input.detail === 'full' ? H - TOP_RAIL_MM : H;
  const wallBottom = input.detail === 'full' ? BOTTOM_RAIL_MM : 0;
  const faces: { face: Face; along: 'x' | 'y'; from: number; to: number; steel: [number, number]; lining: [number, number]; liningFrom: number; liningTo: number }[] = [
    { face: 'minY', along: 'x', from: R.minX + P, to: R.maxX - P, steel: [R.minY + rec, I.minY], lining: [I.minY, C.minY], liningFrom: I.minX, liningTo: I.maxX },
    { face: 'maxY', along: 'x', from: R.minX + P, to: R.maxX - P, steel: [I.maxY, R.maxY - rec], lining: [C.maxY, I.maxY], liningFrom: I.minX, liningTo: I.maxX },
    { face: 'minX', along: 'y', from: R.minY + P, to: R.maxY - P, steel: [R.minX + rec, I.minX], lining: [I.minX, C.minX], liningFrom: C.minY, liningTo: C.maxY },
    { face: 'maxX', along: 'y', from: R.minY + P, to: R.maxY - P, steel: [I.maxX, R.maxX - rec], lining: [C.maxX, I.maxX], liningFrom: C.minY, liningTo: C.maxY },
  ];
  for (const f of faces) {
    const put = (piece: ShellPiece, seg: FaceHole, across: [number, number]) =>
      f.along === 'x' ? box(piece, seg.a, seg.b, across[0], across[1], seg.y0, seg.y1) : box(piece, across[0], across[1], seg.a, seg.b, seg.y0, seg.y1);
    for (const seg of solidSegments(f.from, f.to, wallBottom, wallTop, holes[f.face])) put('steel', seg, f.steel);
    for (const seg of solidSegments(f.liningFrom, f.liningTo, s.floorTopMm, s.ceilingMm, holes[f.face])) put('lining', seg, f.lining);
  }

  // floor over the interior, and over the wall thickness where a shared wall is removed
  for (const r of subtractRects(I, input.stairsFromBelow)) box('floor', r.minX, r.maxX, r.minY, r.maxY, 0, s.floorTopMm);
  for (const j of joins) {
    // a removal starting above the floor keeps the wall below it: nothing to bridge
    if (j.hole.y0 > Math.max(s.floorTopMm, j.partnerFloorTop) + 1) continue;
    const t = Math.min(s.floorTopMm, j.partnerFloorTop);
    const strip: Rect =
      j.face === 'minY'
        ? { minX: j.hole.a, maxX: j.hole.b, minY: R.minY, maxY: I.minY }
        : j.face === 'maxY'
          ? { minX: j.hole.a, maxX: j.hole.b, minY: I.maxY, maxY: R.maxY }
          : j.face === 'minX'
            ? { minX: R.minX, maxX: I.minX, minY: j.hole.a, maxY: j.hole.b }
            : { minX: I.maxX, maxX: R.maxX, minY: j.hole.a, maxY: j.hole.b };
    box('floor', strip.minX, strip.maxX, strip.minY, strip.maxY, wallBottom, Math.max(t, s.floorTopMm));
  }
  // roof panel and ceiling, open over stairs going up
  for (const r of subtractRects(R, input.stairsUp)) box('roof', r.minX, r.maxX, r.minY, r.maxY, s.interiorTopMm, H);
  for (const r of subtractRects(I, input.stairsUp)) box('ceiling', r.minX, r.maxX, r.minY, r.maxY, s.ceilingMm, s.interiorTopMm);
  return out;
}
