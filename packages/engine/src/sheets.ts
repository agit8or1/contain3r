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
 * - Openings are boarded over and cut out (common practice), so they do not reduce the count.
 *
 * Every result carries the area lower bound (surface area ÷ sheet area, rounded up). When the
 * layout reaches it, no layout can use fewer sheets and the result is labelled proven optimal;
 * otherwise it is labelled heuristic. Board only: no prices (a recommendation on board bought,
 * not on cost; the purchase step prices the chosen product).
 */
import type { Design } from '@contain3r/model/v4';
import { interiorSize, type QuantityRecord, type TakeoffV2 } from './takeoff2/engine.js';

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
  kind: 'wall' | 'ceiling';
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

/** Sheets and butt joints to fill `strips` strips of `need` mm from stock of `stock` mm. */
function fillStrips(strips: number, need: number, stock: number): { sheets: number; joints: number } {
  let sheets = 0;
  let joints = 0;
  const offcuts: number[] = [];
  for (let s = 0; s < strips; s++) {
    let left = need;
    let pieces = 0;
    while (left > stock + TOL_MM) {
      sheets++;
      pieces++;
      left -= stock;
    }
    if (left > TOL_MM) {
      pieces++;
      // best fit: the shortest offcut that is long enough
      let best = -1;
      for (let i = 0; i < offcuts.length; i++) if (offcuts[i]! + TOL_MM >= left && (best < 0 || offcuts[i]! < offcuts[best]!)) best = i;
      if (best >= 0) {
        const rest = offcuts[best]! - left;
        if (rest >= MIN_OFFCUT_MM) offcuts[best] = rest;
        else offcuts.splice(best, 1);
      } else {
        sheets++;
        const rest = stock - left;
        if (rest >= MIN_OFFCUT_MM) offcuts.push(rest);
      }
    }
    joints += Math.max(0, pieces - 1);
  }
  return { sheets, joints };
}

/** Sheets for one surface in one orientation. */
export function layoutSurface(s: BoardSurface, size: SheetSize, orientation: Orientation): SurfaceLayout {
  if (!(s.runMm > TOL_MM) || !(s.acrossMm > TOL_MM)) return { surfaceId: s.id, orientation, sheets: 0, buttJoints: 0, strips: 0 };
  // vertical: strips across the run, each as long as the surface is high (or wide, for ceilings)
  const [span, need] = orientation === 'vertical' ? [s.runMm, s.acrossMm] : [s.acrossMm, s.runMm];
  const strips = Math.ceil((span - TOL_MM) / size.widthMm);
  const f = fillStrips(strips, need, size.lengthMm);
  return { surfaceId: s.id, orientation, sheets: f.sheets, buttJoints: f.joints, strips };
}

/** The better orientation for a surface: fewer sheets, then fewer butt joints, then vertical. */
export function bestLayout(s: BoardSurface, size: SheetSize): SurfaceLayout {
  const v = layoutSurface(s, size, 'vertical');
  const h = layoutSurface(s, size, 'horizontal');
  if (h.sheets !== v.sheets) return h.sheets < v.sheets ? h : v;
  return h.buttJoints < v.buttJoints ? h : v;
}

export const SHEET_ASSUMPTIONS: readonly string[] = [
  'Heuristic layout: sheets in vertical or horizontal strips per surface, whichever needs fewer; cut pieces come from offcuts of the same surface first. Labelled proven optimal only where it reaches the area lower bound.',
  'Openings are boarded over and cut out, so they do not reduce the sheet count.',
  'Container interiors use typical published interior sizes (unverified); removed walls shorten the side walls.',
  'Board only: compares sheets and board bought, not prices. Waste here replaces the takeoff’s flat drywall waste allowance for this comparison.',
];

/** Board areas within 0.001 m² are equal (5 × 8 ft and 4 × 10 ft are both 160 sf). */
const cmpArea = (a: number, b: number) => (Math.abs(a - b) < 1e-3 ? 0 : a - b);

/** Compare stock sizes over a set of surfaces (default: every size in SHEET_SIZES). */
export function planSheets(surfaces: readonly BoardSurface[], sizes: readonly SheetSize[] = SHEET_SIZES): SheetPlan {
  const areaMm2 = surfaces.reduce((t, s) => t + Math.max(0, s.runMm) * Math.max(0, s.acrossMm), 0);
  const results: SizeResult[] = sizes.map((size) => {
    const layouts = surfaces.map((s) => bestLayout(s, size));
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

/** The takeoff item whose board this plans. */
export const GYPSUM_ITEM = 'drywall.gypsum-board';

const toMm = (f: { value: number; unit: string } | undefined) => (f && f.unit === 'ft' && Number.isFinite(f.value) ? f.value * FT : null);

/**
 * The boarded surfaces of a design, with their sizes: every subject whose takeoff has gypsum
 * board. Containers: two side walls (shortened by removed walls), two end walls and the ceiling,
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
      const per = toMm(inputs.perimeterNet);
      let removed = per === null ? 0 : Math.max(0, 2 * (i.L + i.W) - per);
      const take = (len: number) => {
        const t = Math.min(len, removed);
        removed -= t;
        return len - t;
      };
      const from = `${label} interior (${i.status})`;
      const sides = [take(i.L), take(i.L)];
      const ends = [take(i.W), take(i.W)];
      // a wall removed along its whole length has nothing left to board
      sides.forEach((run, n) => run > TOL_MM && surfaces.push({ id: `${key}:side${n + 1}`, label: `${label} — side wall ${n + 1}`, kind: 'wall', runMm: run, acrossMm: i.H, from }));
      ends.forEach((run, n) => run > TOL_MM && surfaces.push({ id: `${key}:end${n + 1}`, label: `${label} — end wall ${n + 1}`, kind: 'wall', runMm: run, acrossMm: i.H, from }));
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
