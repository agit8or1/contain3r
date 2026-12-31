/**
 * Sheet-size optimisation for board goods (data-sources directive §7: "sheet sizes"; master
 * directive §14/§17 cutting optimisation). Pure.
 *
 * The takeoff counts gypsum board as an area. Which stock length to buy depends on the shapes
 * being covered: a 2,393 mm (7′10″) container wall wastes most of a 10 ft sheet hung vertically
 * but little of an 8 ft one. This module takes every boarded surface with its real size, lays
 * sheets of each stock size on it, and compares the sizes on board bought, waste and butt joints.
 *
 * Layout (a heuristic, stated in every result):
 * - A surface is a rectangle: walls are run × height, ceilings length × width.
 * - Sheets run in strips, either vertically (sheet length up the wall, strips side by side) or
 *   horizontally (sheet length along the run, strips stacked); each surface takes whichever needs
 *   fewer sheets, then fewer butt joints.
 * - A strip longer than a sheet is filled with whole sheets and one cut piece; cut pieces come
 *   first from offcuts of the same surface (at least MIN_OFFCUT_MM long), else from a new sheet.
 * - The last strip is ripped from a full-width sheet; the rip is not reused.
 * - A last strip or end piece thinner than MIN_PIECE_MM is not cut: it shares its width with the
 *   piece before it. That takes a sheet more only where the thin piece would have come from an offcut.
 * - Openings are boarded over and cut out (common practice), so they do not reduce the count.
 *
 * Every result carries the area lower bound (surface area ÷ sheet area, rounded up). When the
 * layout reaches it, no layout can use fewer sheets and the result is labelled proven optimal;
 * otherwise it is labelled heuristic. Board only: no prices (a recommendation on board bought,
 * not on cost; the purchase step prices the chosen product).
 */
import type { Design } from '@contain3r/model/v4';
import { floorTreatmentOf } from './foundation.js';
import { KERF_MM } from './linear.js';
import { MIN_PIECE_MM, shares } from './shares.js';
import { interiorSize, type QuantityRecord, type TakeoffV2 } from './takeoff2/engine.js';
import { containerSegments, partName } from './wall-segments.js';

export interface SheetSize {
  id: string;
  label: string;
  widthMm: number;
  lengthMm: number;
  system: 'imperial' | 'metric';
}

const IN = 25.4;
const FT = 304.8;
export const SHEET_SIZES: readonly SheetSize[] = [
  { id: '4x8', label: '4 × 8 ft', widthMm: 4 * FT, lengthMm: 8 * FT, system: 'imperial' },
  { id: '4x9', label: '4 × 9 ft', widthMm: 4 * FT, lengthMm: 9 * FT, system: 'imperial' },
  { id: '4x10', label: '4 × 10 ft', widthMm: 4 * FT, lengthMm: 10 * FT, system: 'imperial' },
  { id: '4x12', label: '4 × 12 ft', widthMm: 4 * FT, lengthMm: 12 * FT, system: 'imperial' },
  { id: '1200x2400', label: '1200 × 2400 mm', widthMm: 1200, lengthMm: 2400, system: 'metric' },
  { id: '1200x2700', label: '1200 × 2700 mm', widthMm: 1200, lengthMm: 2700, system: 'metric' },
  { id: '1200x3000', label: '1200 × 3000 mm', widthMm: 1200, lengthMm: 3000, system: 'metric' },
];

/** Offcuts shorter than this are scrap (about 12 in). */
export const MIN_OFFCUT_MM = 12 * IN;
/** Lengths within this of each other count as equal (saw kerf and rounding). */
const TOL_MM = 1;

export interface BoardSurface {
  /** stable id: subject + face */
  id: string;
  /** e.g. "40′ HC 1 — side wall" */
  label: string;
  kind: 'wall' | 'ceiling' | 'floor';
  /** horizontal run (walls) or length (ceilings), mm */
  runMm: number;
  /** height (walls) or width (ceilings), mm */
  acrossMm: number;
  /** where the size comes from */
  from: string;
}

export type Orientation = 'vertical' | 'horizontal';

export interface SurfaceLayout {
  surfaceId: string;
  orientation: Orientation;
  sheets: number;
  /** joints where two sheet ends meet inside a strip */
  buttJoints: number;
  strips: number;
}

export interface SizeResult {
  size: SheetSize;
  sheets: number;
  surfaceAreaM2: number;
  boardAreaM2: number;
  /** 1 − surface ÷ board, 0…1 */
  waste: number;
  buttJoints: number;
  /** ⌈surface area ÷ sheet area⌉: no layout can use fewer sheets */
  lowerBound: number;
  /** the layout reached the lower bound */
  proven: boolean;
  layouts: SurfaceLayout[];
}

export interface SheetPlan {
  surfaces: BoardSurface[];
  results: SizeResult[];
  /** the size with the least board bought (then fewer butt joints, then the shorter sheet); null when nothing is boarded */
  recommended: string | null;
  assumptions: string[];
}

/** One piece of board on a surface, for the cutting diagram (mm, from the surface's corner). */
export interface BoardPiece {
  /** strip number, from 0 */
  strip: number;
  /** position across the strips and along the strip, surface coordinates */
  x: number;
  y: number;
  /** size on the surface: across the strip × along it */
  w: number;
  h: number;
  /** the sheet it is cut from, numbered from 1 within the surface */
  sheet: number;
  /** a whole sheet length, a cut from a new sheet, or a cut from an offcut of an earlier strip */
  cut: 'whole' | 'new' | 'offcut';
  /** the strip is narrower than the sheet: ripped lengthwise */
  ripped: boolean;
}

interface StripCut {
  strip: number;
  /** along the strip */
  at: number;
  length: number;
  sheet: number;
  cut: BoardPiece['cut'];
}

/**
 * Fills `strips` strips of `need` mm from stock of `stock` mm: whole sheets first, then one cut
 * piece per strip, from the shortest offcut that is long enough (≥ MIN_OFFCUT_MM kept), else
 * from a new sheet. The one place sheets are counted: the counts and the cutting diagram agree.
 */
function fillStrips(strips: number, need: number, stock: number, kerf = 0, least = MIN_PIECE_MM): { sheets: number; joints: number; cuts: StripCut[]; offcutsMm: number[] } {
  let sheets = 0;
  let joints = 0;
  const offcuts: { len: number; sheet: number }[] = [];
  const cuts: StripCut[] = [];
  for (let s = 0; s < strips; s++) {
    let at = 0;
    const parts = shares(need, stock, least);
    for (const left of parts) {
      if (left >= stock - TOL_MM) {
        sheets++;
        cuts.push({ strip: s, at, length: left, sheet: sheets, cut: 'whole' });
        at += left;
        continue;
      }
      // best fit: the shortest offcut that is long enough
      let best = -1;
      for (let i = 0; i < offcuts.length; i++) if (offcuts[i]!.len + TOL_MM >= left && (best < 0 || offcuts[i]!.len < offcuts[best]!.len)) best = i;
      if (best >= 0) {
        const o = offcuts[best]!;
        cuts.push({ strip: s, at, length: left, sheet: o.sheet, cut: 'offcut' });
        const rest = o.len - left - kerf;
        if (rest >= MIN_OFFCUT_MM) o.len = rest;
        else offcuts.splice(best, 1);
      } else {
        sheets++;
        cuts.push({ strip: s, at, length: left, sheet: sheets, cut: 'new' });
        const rest = stock - left - kerf;
        if (rest >= MIN_OFFCUT_MM) offcuts.push({ len: rest, sheet: sheets });
      }
      at += left;
    }
    joints += Math.max(0, parts.length - 1);
  }
  return { sheets, joints, cuts, offcutsMm: offcuts.map((o) => o.len) };
}

/** Sheets for one surface in one orientation. */
export function layoutSurface(s: BoardSurface, size: SheetSize, orientation: Orientation, kerfMm = 0): SurfaceLayout {
  const c = cutSurface(s, size, orientation, kerfMm);
  return { surfaceId: c.surfaceId, orientation: c.orientation, sheets: c.sheets, buttJoints: c.buttJoints, strips: c.strips };
}

export interface SurfaceCuts extends SurfaceLayout {
  /** every piece, in hanging order */
  pieces: BoardPiece[];
  /** offcuts left over that are long enough to keep (≥ MIN_OFFCUT_MM), mm */
  offcutsMm: number[];
}

/**
 * The cutting diagram of one surface: where each piece goes and which sheet it is cut from.
 * Surface coordinates: x along the run (walls) or length (ceilings), y up the wall or across.
 */
export function cutSurface(s: BoardSurface, size: SheetSize, orientation: Orientation, kerfMm = 0, leastMm = MIN_PIECE_MM): SurfaceCuts {
  if (!(s.runMm > TOL_MM) || !(s.acrossMm > TOL_MM)) return { surfaceId: s.id, orientation, sheets: 0, buttJoints: 0, strips: 0, pieces: [], offcutsMm: [] };
  // vertical: strips across the run, each as long as the surface is high (or wide, for ceilings)
  const [span, need] = orientation === 'vertical' ? [s.runMm, s.acrossMm] : [s.acrossMm, s.runMm];
  const widths = shares(span, size.widthMm, leastMm);
  const strips = widths.length;
  const from = widths.map((_, i) => widths.slice(0, i).reduce((t, w) => t + w, 0));
  const f = fillStrips(strips, need, size.lengthMm, kerfMm, leastMm);
  const pieces = f.cuts.map((c): BoardPiece => {
    const across = widths[c.strip]!;
    const a = from[c.strip]!;
    const ripped = across < size.widthMm - TOL_MM;
    return orientation === 'vertical'
      ? { strip: c.strip, x: a, y: c.at, w: across, h: c.length, sheet: c.sheet, cut: c.cut, ripped }
      : { strip: c.strip, x: c.at, y: a, w: c.length, h: across, sheet: c.sheet, cut: c.cut, ripped };
  });
  return { surfaceId: s.id, orientation, sheets: f.sheets, buttJoints: f.joints, strips, pieces, offcutsMm: f.offcutsMm };
}

/** The cutting diagram in the orientation `bestLayout` chooses. */
export function bestCuts(s: BoardSurface, size: SheetSize, kerfMm = 0): SurfaceCuts {
  return cutSurface(s, size, bestLayout(s, size, kerfMm).orientation, kerfMm);
}

/** The better orientation for a surface: fewer sheets, then fewer butt joints, then vertical. */
export function bestLayout(s: BoardSurface, size: SheetSize, kerfMm = 0): SurfaceLayout {
  const v = layoutSurface(s, size, 'vertical', kerfMm);
  const h = layoutSurface(s, size, 'horizontal', kerfMm);
  if (h.sheets !== v.sheets) return h.sheets < v.sheets ? h : v;
  return h.buttJoints < v.buttJoints ? h : v;
}

export const SHEET_ASSUMPTIONS: readonly string[] = [
  'Heuristic layout: sheets in vertical or horizontal strips per surface, whichever needs fewer; cut pieces come from offcuts of the same surface first. Labelled proven optimal only where it reaches the area lower bound.',
  'No piece is cut narrower than 6 in where the piece before it can share its width: the two are cut to the same size. Where joints have to land on studs, shift them by the framing.',
  'Openings are boarded over and cut out, so they do not reduce the sheet count.',
  'Container interiors use typical published interior sizes (unverified); each piece of wall that is left beside a removed one is covered by itself.',
  'Gypsum board is scored and snapped, so no width is lost to a blade; sheets that are sawn, such as plywood, lose about 1/8 in at each cut.',
  'Board only: compares sheets and board bought, not prices. Waste here replaces the takeoff’s flat drywall waste allowance for this comparison.',
];

/** Board areas within 0.001 m² are equal (5 × 8 ft and 4 × 10 ft are both 160 sf). */
const cmpArea = (a: number, b: number) => (Math.abs(a - b) < 1e-3 ? 0 : a - b);

/** Compare stock sizes over a set of surfaces (default: every size in SHEET_SIZES). */
export function planSheets(surfaces: readonly BoardSurface[], sizes: readonly SheetSize[] = SHEET_SIZES, kerfMm = 0): SheetPlan {
  const areaMm2 = surfaces.reduce((t, s) => t + Math.max(0, s.runMm) * Math.max(0, s.acrossMm), 0);
  const results: SizeResult[] = sizes.map((size) => {
    const layouts = surfaces.map((s) => bestLayout(s, size, kerfMm));
    const sheets = layouts.reduce((t, l) => t + l.sheets, 0);
    const sheetMm2 = size.widthMm * size.lengthMm;
    const lowerBound = Math.ceil(areaMm2 / sheetMm2 - 1e-9);
    return {
      size,
      sheets,
      surfaceAreaM2: areaMm2 / 1e6,
      boardAreaM2: (sheets * sheetMm2) / 1e6,
      waste: sheets ? Math.max(0, 1 - areaMm2 / (sheets * sheetMm2)) : 0,
      buttJoints: layouts.reduce((t, l) => t + l.buttJoints, 0),
      lowerBound,
      proven: sheets === lowerBound,
      layouts,
    };
  });
  const ranked = results
    .filter((r) => r.sheets > 0)
    .sort((a, b) => cmpArea(a.boardAreaM2, b.boardAreaM2) || a.buttJoints - b.buttJoints || a.size.lengthMm - b.size.lengthMm);
  return { surfaces: [...surfaces], results, recommended: ranked[0]?.size.id ?? null, assumptions: [...SHEET_ASSUMPTIONS] };
}

/** Board kept for other work with the best size, and how much less it takes than the size that takes most; null without a size. */
export function sheetSavings(plan: SheetPlan): { reusableM2: number; savedM2: number; against: SheetSize } | null {
  const best = plan.results.find((r) => r.size.id === plan.recommended);
  if (!best) return null;
  const most = plan.results.filter((r) => r.sheets > 0).reduce((a, b) => (b.boardAreaM2 > a.boardAreaM2 ? b : a), best);
  const reusableM2 = plan.surfaces.reduce((n, s) => n + bestCuts(s, best.size).offcutsMm.reduce((a, l) => a + l, 0) * best.size.widthMm, 0) / 1e6;
  return { reusableM2, savedM2: best.sheets ? Math.max(0, most.boardAreaM2 - best.boardAreaM2) : 0, against: most.size };
}

/** The takeoff item whose board this plans. */
export const GYPSUM_ITEM = 'drywall.gypsum-board';

const toMm = (f: { value: number; unit: string } | undefined) => (f && f.unit === 'ft' && Number.isFinite(f.value) ? f.value * FT : null);

/**
 * The boarded surfaces of a design, with their sizes: every subject whose takeoff has gypsum
 * board. Containers: what is left of the side and end walls beside removed ones, and the ceiling,
 * at the interior size; interior walls: length × height on each boarded face; framed rooms:
 * their ceiling. Subjects whose sizes are unknown are listed in `skipped`, never guessed.
 */
export function boardSurfaces(doc: Design, takeoff: Pick<TakeoffV2, 'records'>): { surfaces: BoardSurface[]; skipped: string[] } {
  const bySubject = new Map<string, QuantityRecord[]>();
  for (const r of takeoff.records) {
    const k = `${r.subject.kind}:${r.subject.id}`;
    bySubject.set(k, [...(bySubject.get(k) ?? []), r]);
  }
  const surfaces: BoardSurface[] = [];
  const skipped: string[] = [];
  for (const [key, recs] of bySubject) {
    const board = recs.find((r) => r.itemKey === GYPSUM_ITEM && (r.withWaste ?? 0) > 0);
    if (!board) continue;
    const inputs: QuantityRecord['inputs'] = {};
    for (const r of recs) Object.assign(inputs, r.inputs);
    const { kind, id, label } = board.subject;
    const e = doc.entities[id];
    if (kind === 'container' && e?.kind === 'container') {
      const i = interiorSize(e);
      const from = `${label} interior (${i.status})`;
      // what is left of each wall beside the walls taken out: every piece is covered by itself
      const left = containerSegments(doc, e, false);
      for (const x of left) {
        const same = left.filter((y) => y.wall === x.wall);
        const k = same.indexOf(x);
        surfaces.push({ id: `${key}:${x.wall.replace(/ wall /, '')}${same.length > 1 ? `:${k + 1}` : ''}`, label: `${label} — ${x.wall}${partName(k, same.length)}`, kind: 'wall', runMm: x.to - x.from, acrossMm: i.H, from });
      }
      surfaces.push({ id: `${key}:ceiling`, label: `${label} — ceiling`, kind: 'ceiling', runMm: i.L, acrossMm: i.W, from });
    } else if (kind === 'wall') {
      const L = toMm(inputs.L);
      const H = toMm(inputs.H);
      const faces = Math.max(0, Math.round(inputs.drywallSides?.value ?? 0));
      if (L === null || H === null || !faces) {
        skipped.push(label);
        continue;
      }
      for (let n = 0; n < faces; n++) surfaces.push({ id: `${key}:face${n + 1}`, label: `${label} — face ${n + 1}`, kind: 'wall', runMm: L, acrossMm: H, from: `${label}: ${inputs.L!.from}; ${inputs.H!.from}` });
    } else {
      const long = toMm(inputs.long);
      const short = toMm(inputs.short);
      if (long === null || short === null) {
        skipped.push(label);
        continue;
      }
      surfaces.push({ id: `${key}:ceiling`, label: `${label} — ceiling`, kind: 'ceiling', runMm: long, acrossMm: short, from: `${label}: long × short side` });
    }
  }
  return { surfaces, skipped };
}

/** Sheet counts per stock size for the purchase step (the catalog's `sheetLayout` input). */
export interface PurchaseSheetCounts {
  sizes: { label: string; widthMm: number; lengthMm: number; sheets: number; proven: boolean }[];
  recommended?: string;
}

/**
 * The sheet layout to buy gypsum board by, or null when it cannot stand in for the takeoff's
 * area: nothing is boarded, or some boarded subject has no known size (then the whole item is
 * bought by area, so no surface is left out). Every stock size is laid out: the product chosen
 * decides which count applies.
 */
export function purchaseSheetCounts(doc: Design, takeoff: Pick<TakeoffV2, 'records'>): PurchaseSheetCounts | null {
  const { surfaces, skipped } = boardSurfaces(doc, takeoff);
  if (!surfaces.length || skipped.length) return null;
  const plan = planSheets(surfaces);
  const best = plan.results.find((r) => r.size.id === plan.recommended);
  return {
    sizes: plan.results.map((r) => ({ label: r.size.label, widthMm: r.size.widthMm, lengthMm: r.size.lengthMm, sheets: r.sheets, proven: r.proven })),
    ...(best ? { recommended: best.size.label } : {}),
  };
}

export const FLOOR_SHEET_ASSUMPTIONS: readonly string[] = [
  `The sheets are sawn: every cut takes ${KERF_MM.toFixed(1)} mm (1/8 in). Offcuts are used again within the same container only.`,
  'Laid over the whole inside of the container, at typical published interior sizes (unverified), under the interior walls. Holes for pipes and stairs are cut out of whole sheets.',
  'Joints between sheet ends have to land on the steel cross-members: shift the layout, or add blocking, by the maker’s instructions. That can take more sheets than counted here.',
];
/**
 * The new floor of every container whose factory floor is replaced, laid out in the sheet entered for it and sawn.
 * Null while no floor is replaced or the size of the sheet is not entered.
 */
export function floorSheetPlan(doc: Design): (SheetPlan & { size: SheetSize; kerfMm: number }) | null {
  const fd = doc.foundation;
  const f = fd?.floor;
  if (!fd || !f?.sheetWidthIn || !f.sheetLengthIn) return null;
  const [a, b] = [f.sheetWidthIn, f.sheetLengthIn].sort((x, y) => x - y) as [number, number];
  const size: SheetSize = { id: 'floor', label: `${a} × ${b} in`, widthMm: a * IN, lengthMm: b * IN, system: 'imperial' };
  const surfaces = Object.values(doc.entities).flatMap((c): BoardSurface[] => {
    if (c.kind !== 'container' || floorTreatmentOf(fd, c.id) !== 'replace') return [];
    const i = interiorSize(c);
    const label = c.label || c.spec;
    return [{ id: `floor:${c.id}`, label: `${label} — floor`, kind: 'floor', runMm: i.L, acrossMm: i.W, from: `${label} interior (${i.status})` }];
  });
  if (!surfaces.length) return null;
  return { ...planSheets(surfaces, [size], KERF_MM), size, kerfMm: KERF_MM, assumptions: [...FLOOR_SHEET_ASSUMPTIONS] };
}
