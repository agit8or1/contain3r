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
 *   Where the owner asks for it (Design.boardCutting.share), offcuts go on to the other surfaces.
 * - The last strip is ripped from a full-width sheet; the rip is not reused.
 * - A last strip or end piece thinner than MIN_PIECE_MM is not cut: it shares its width with the
 *   piece before it. That takes a sheet more only where the thin piece would have come from an offcut.
 * - Where the framing is known (interior walls), every joint along the run is on the middle of a stud.
 *   Elsewhere it is not, and joints are to be shifted to the framing on site.
 * - End joints of neighbouring strips keep STAGGER_MM apart: every other strip begins with its short
 *   piece, or with half a sheet where that is not enough.
 * - Openings are boarded over and cut out (common practice), so they do not reduce the count.
 *
 * Every result carries the area lower bound (surface area ÷ sheet area, rounded up). When the
 * layout reaches it, no layout can use fewer sheets and the result is labelled proven optimal;
 * otherwise it is labelled heuristic. Board only: no prices (a recommendation on board bought,
 * not on cost; the purchase step prices the chosen product).
 */
import { boardCut, type Design, type StockSize } from '@contain3r/model/v4';
import { floorTreatmentOf } from './foundation.js';
import { KERF_MM } from './linear.js';
import { MIN_PIECE_MM, apart, jointsOf, shares, sharesAt, type Division } from './shares.js';
import { STUD_MM } from './framing.js';
import { interiorSize, wallFrame, type QuantityRecord, type TakeoffV2 } from './takeoff2/engine.js';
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
/** End joints of neighbouring strips are at least this far apart: one stud spacing of 16 in. A planning value of this program. */
export const STAGGER_MM = 16 * IN;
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
  /** places along the run where both boards of a joint can be fastened: middles of studs; without it nothing is known */
  studsMm?: readonly number[];
  /** the owner's own limits (Design.boardCutting): the narrowest piece, and the shortest offcut kept */
  leastMm?: number;
  keepMm?: number;
  /** offcuts go from one surface to the next (Design.boardCutting.share) */
  share?: true;
}

export type Orientation = 'vertical' | 'horizontal';

export interface SurfaceLayout {
  surfaceId: string;
  orientation: Orientation;
  sheets: number;
  /** joints where two sheet ends meet inside a strip */
  buttJoints: number;
  strips: number;
  /** joints with no stud behind them, where the studs are known: backing is needed */
  loose: number;
  /** end joints nearer than STAGGER_MM to one in the strip beside it */
  aligned: number;
}

export interface SizeResult {
  size: SheetSize;
  sheets: number;
  surfaceAreaM2: number;
  boardAreaM2: number;
  /** 1 − surface ÷ board, 0…1 */
  waste: number;
  buttJoints: number;
  /** joints that need backing, and end joints in line, over all surfaces */
  loose: number;
  aligned: number;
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
  /** the sheet it is cut from: numbered from 1 within the surface, or through the home where offcuts are shared */
  sheet: number;
  /** a whole sheet length, a cut from a new sheet, or a cut from an offcut of an earlier strip */
  cut: 'whole' | 'new' | 'offcut';
  /** the strip is narrower than the sheet: ripped lengthwise */
  ripped: boolean;
  /** the offcut is left over from another surface */
  elsewhere?: true;
}

interface Offcut {
  len: number;
  sheet: number;
}
interface StripCut {
  strip: number;
  /** along the strip */
  at: number;
  length: number;
  sheet: number;
  cut: BoardPiece['cut'];
}

/** How a strip is divided, and the one beside it: from its other end, or beginning with half a sheet, so that their joints keep apart. */
function stripParts(need: number, stock: number, least: number, at?: readonly number[]): [Division, Division] {
  const cut = (span: number, places: readonly number[] | undefined, first?: number): Division => {
    if (places) return sharesAt(span, stock, places, least, first);
    return { parts: first === undefined || span <= stock ? shares(span, stock, least) : [first, ...shares(span - first, stock, least)], loose: 0 };
  };
  const plain = cut(need, at);
  if (plain.parts.length < 2) return [plain, plain];
  const mirrored = cut(need, at?.map((p) => need - p));
  const back = { parts: [...mirrored.parts].reverse(), loose: mirrored.loose };
  const tries = [back, cut(need, at, stock / 2)];
  const far = (d: Division) => apart(jointsOf(plain.parts), jointsOf(d.parts));
  return [plain, tries.find((d) => far(d) >= STAGGER_MM - 1 && d.loose <= plain.loose) ?? tries.reduce((a, b) => (far(b) > far(a) && b.loose <= a.loose ? b : a))];
}

/**
 * Fills `strips` strips of `need` mm from stock of `stock` mm: whole sheets first, then one cut
 * piece per strip, from the shortest offcut that is long enough (≥ MIN_OFFCUT_MM kept), else
 * from a new sheet. The one place sheets are counted: the counts and the cutting diagram agree.
 */
function fillStrips(strips: number, need: number, stock: number, kerf = 0, least = MIN_PIECE_MM, at?: readonly number[], keep = MIN_OFFCUT_MM, bank: readonly Offcut[] = [], before = 0): { sheets: number; joints: number; loose: number; aligned: number; cuts: StripCut[]; left: Offcut[] } {
  const [plain, other] = stripParts(need, stock, least, at);
  let loose = 0;
  let sheets = before;
  let joints = 0;
  const offcuts = bank.map((o) => ({ ...o }));
  const cuts: StripCut[] = [];
  for (let s = 0; s < strips; s++) {
    let y = 0;
    const { parts, loose: n } = s % 2 ? other : plain;
    loose += n;
    for (const left of parts) {
      if (left >= stock - TOL_MM) {
        sheets++;
        cuts.push({ strip: s, at: y, length: left, sheet: sheets, cut: 'whole' });
        y += left;
        continue;
      }
      // best fit: the shortest offcut that is long enough
      let best = -1;
      for (let i = 0; i < offcuts.length; i++) if (offcuts[i]!.len + TOL_MM >= left && (best < 0 || offcuts[i]!.len < offcuts[best]!.len)) best = i;
      if (best >= 0) {
        const o = offcuts[best]!;
        cuts.push({ strip: s, at: y, length: left, sheet: o.sheet, cut: 'offcut' });
        const rest = o.len - left - kerf;
        if (rest >= keep) o.len = rest;
        else offcuts.splice(best, 1);
      } else {
        sheets++;
        cuts.push({ strip: s, at: y, length: left, sheet: sheets, cut: 'new' });
        const rest = stock - left - kerf;
        if (rest >= keep) offcuts.push({ len: rest, sheet: sheets });
      }
      y += left;
    }
    joints += Math.max(0, parts.length - 1);
  }
  const aligned = strips > 1 && apart(jointsOf(plain.parts), jointsOf(other.parts)) < STAGGER_MM - 1 ? strips - 1 : 0;
  return { sheets: sheets - before, joints, loose, aligned, cuts, left: offcuts };
}

/** Sheets for one surface in one orientation. */
export function layoutSurface(s: BoardSurface, size: SheetSize, orientation: Orientation, kerfMm = 0): SurfaceLayout {
  const c = cutSurface(s, size, orientation, kerfMm);
  return { surfaceId: c.surfaceId, orientation: c.orientation, sheets: c.sheets, buttJoints: c.buttJoints, strips: c.strips, loose: c.loose, aligned: c.aligned };
}

export interface SurfaceCuts extends SurfaceLayout {
  /** every piece, in hanging order */
  pieces: BoardPiece[];
  /** offcuts left over that are long enough to keep (≥ MIN_OFFCUT_MM), mm */
  offcutsMm: number[];
}
interface Cut {
  cuts: SurfaceCuts;
  /** every offcut there is after this surface, of others too */
  left: Offcut[];
}

/**
 * The cutting diagram of one surface: where each piece goes and which sheet it is cut from.
 * Surface coordinates: x along the run (walls) or length (ceilings), y up the wall or across.
 */
export function cutSurface(s: BoardSurface, size: SheetSize, orientation: Orientation, kerfMm = 0, leastMm = s.leastMm ?? MIN_PIECE_MM): SurfaceCuts {
  return cutFrom(s, size, orientation, kerfMm, leastMm, [], 0).cuts;
}
/** `bank`: offcuts of the surfaces before this one, `before`: the sheets they took */
function cutFrom(s: BoardSurface, size: SheetSize, orientation: Orientation, kerfMm: number, leastMm: number, bank: readonly Offcut[], before: number): Cut {
  if (!(s.runMm > TOL_MM) || !(s.acrossMm > TOL_MM)) return { cuts: { surfaceId: s.id, orientation, sheets: 0, buttJoints: 0, strips: 0, loose: 0, aligned: 0, pieces: [], offcutsMm: [] }, left: [...bank] };
  // vertical: strips across the run, each as long as the surface is high (or wide, for ceilings)
  const [span, need] = orientation === 'vertical' ? [s.runMm, s.acrossMm] : [s.acrossMm, s.runMm];
  // along the run the joints meet on studs: those between the strips of a wall hung upright, the ends of boards hung lying
  const across = orientation === 'vertical' && s.studsMm ? sharesAt(span, size.widthMm, s.studsMm, leastMm) : { parts: shares(span, size.widthMm, leastMm), loose: 0 };
  const widths = across.parts;
  const strips = widths.length;
  const from = widths.map((_, i) => widths.slice(0, i).reduce((t, w) => t + w, 0));
  const f = fillStrips(strips, need, size.lengthMm, kerfMm, leastMm, orientation === 'horizontal' ? s.studsMm : undefined, s.keepMm, bank, before);
  const pieces = f.cuts.map((c): BoardPiece => {
    const wide = widths[c.strip]!;
    const a = from[c.strip]!;
    const ripped = wide < size.widthMm - TOL_MM;
    const other = c.sheet <= before ? { elsewhere: true as const } : {};
    return orientation === 'vertical'
      ? { strip: c.strip, x: a, y: c.at, w: wide, h: c.length, sheet: c.sheet, cut: c.cut, ripped, ...other }
      : { strip: c.strip, x: c.at, y: a, w: c.length, h: wide, sheet: c.sheet, cut: c.cut, ripped, ...other };
  });
  return { cuts: { surfaceId: s.id, orientation, sheets: f.sheets, buttJoints: f.joints, strips, loose: across.loose + f.loose, aligned: f.aligned, pieces, offcutsMm: f.left.map((o) => o.len) }, left: f.left };
}

/** The cutting diagram in the orientation `bestLayout` chooses. */
export function bestCuts(s: BoardSurface, size: SheetSize, kerfMm = 0): SurfaceCuts {
  return cutSurface(s, size, bestLayout(s, size, kerfMm).orientation, kerfMm);
}

/** The better orientation for a surface: no joint without a stud behind it, fewer sheets, then fewer butt joints, then vertical. */
export function bestLayout(s: BoardSurface, size: SheetSize, kerfMm = 0): SurfaceLayout {
  return better(layoutSurface(s, size, 'vertical', kerfMm), layoutSurface(s, size, 'horizontal', kerfMm));
}
function better<T extends SurfaceLayout>(v: T, h: T): T {
  if (h.loose !== v.loose) return h.loose < v.loose ? h : v;
  if (h.sheets !== v.sheets) return h.sheets < v.sheets ? h : v;
  return h.buttJoints < v.buttJoints ? h : v;
}

/**
 * The cutting diagrams of all surfaces, in their order. Where offcuts are shared, a surface takes what those before it
 * left over: tried in the order given and from the largest surface down, and never with more sheets than without
 * sharing. The number of a sheet then runs through the home, so that a piece can be found.
 */
export function cutAll(surfaces: readonly BoardSurface[], size: SheetSize, kerfMm = 0): SurfaceCuts[] {
  if (!surfaces.some((s) => s.share)) return surfaces.map((s) => bestCuts(s, size, kerfMm));
  const order = surfaces.map((_, i) => i);
  const big = [...order].sort((a, b) => surfaces[b]!.runMm * surfaces[b]!.acrossMm - surfaces[a]!.runMm * surfaces[a]!.acrossMm || a - b);
  const run = (seq: readonly number[], shared: boolean) => {
    const out: SurfaceCuts[] = [];
    const last = new Map<number, number>();
    let bank: Offcut[] = [];
    let kept: Offcut[] = [];
    let used = 0;
    for (const i of seq) {
      const s = surfaces[i]!;
      const from = shared && s.share ? bank : [];
      const cut = (o: Orientation) => cutFrom(s, size, o, kerfMm, s.leastMm ?? MIN_PIECE_MM, from, used);
      const [v, h] = [cut('vertical'), cut('horizontal')];
      const { cuts, left } = better(v.cuts, h.cuts) === v.cuts ? v : h;
      for (let n = used + 1; n <= used + cuts.sheets; n++) last.set(n, i);
      used += cuts.sheets;
      if (from === bank) bank = left;
      else kept = [...kept, ...left];
      out[i] = cuts;
    }
    // what is left at the end belongs to the surface its sheet was bought for
    const end = [...bank, ...kept];
    out.forEach((c, i) => { c.offcutsMm = end.filter((o) => last.get(o.sheet) === i).map((o) => o.len); });
    return { out, used };
  };
  const tries = [run(order, true), run(big, true), run(order, false)];
  return tries.reduce((a, b) => (b.used < a.used ? b : a)).out;
}

const assumptionsFor = (surfaces: readonly BoardSurface[]): string[] => {
  const shared = surfaces.some((x) => x.share);
  const s = surfaces.find((x) => x.leastMm !== undefined || x.keepMm !== undefined);
  const inches = (mm: number) => `${+(mm / IN).toFixed(2)} in (${Math.round(mm)} mm)`;
  const base = shared ? SHEET_ASSUMPTIONS.map((t) => t.replace('cut pieces come from offcuts of the same surface first', 'cut pieces come first from offcuts, also those of other walls and ceilings')) : SHEET_ASSUMPTIONS;
  return s ? [...base.map((t) => t.replace('narrower than 6 in', `narrower than ${inches(s.leastMm ?? MIN_PIECE_MM)}, as entered for this project,`)), `Offcuts of ${inches(s.keepMm ?? MIN_OFFCUT_MM)} or longer are kept and used again${shared ? ', on any wall or ceiling: keep them, with the number of their sheet on them, until the last board is up' : ''}.`] : [...base];
};
export const SHEET_ASSUMPTIONS: readonly string[] = [
  'Heuristic layout: sheets in vertical or horizontal strips per surface, whichever needs fewer; cut pieces come from offcuts of the same surface first. Labelled proven optimal only where it reaches the area lower bound.',
  'No piece is cut narrower than 6 in where the piece before it can share its width: the two are cut to the same size. The two sides of a joint are never thinner than that.',
  'On interior walls every joint is on the middle of a stud of the framing drawn here. The studs behind the lining of a container, and what the ceiling is fastened to, are not in the design: shift those joints to them on site, or add backing.',
  'Boards that lie side by side do not end in line: their joints are 16 in or more apart where the surface is long enough for it. The maker’s instructions for hanging the board come first.',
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
    const layouts = cutAll(surfaces, size, kerfMm).map((c): SurfaceLayout => ({ surfaceId: c.surfaceId, orientation: c.orientation, sheets: c.sheets, buttJoints: c.buttJoints, strips: c.strips, loose: c.loose, aligned: c.aligned }));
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
      loose: layouts.reduce((t, l) => t + l.loose, 0),
      aligned: layouts.reduce((t, l) => t + l.aligned, 0),
      lowerBound,
      proven: sheets === lowerBound,
      layouts,
    };
  });
  const ranked = results
    .filter((r) => r.sheets > 0)
    .sort((a, b) => cmpArea(a.boardAreaM2, b.boardAreaM2) || a.buttJoints - b.buttJoints || a.size.lengthMm - b.size.lengthMm);
  return { surfaces: [...surfaces], results, recommended: ranked[0]?.size.id ?? null, assumptions: assumptionsFor(surfaces) };
}

/** Board kept for other work with the best size, and how much less it takes than the size that takes most; null without a size. */
export function sheetSavings(plan: SheetPlan): { reusableM2: number; savedM2: number; against: SheetSize } | null {
  const best = plan.results.find((r) => r.size.id === plan.recommended);
  if (!best) return null;
  const most = plan.results.filter((r) => r.sheets > 0).reduce((a, b) => (b.boardAreaM2 > a.boardAreaM2 ? b : a), best);
  const reusableM2 = cutAll(plan.surfaces, best.size).reduce((n, c) => n + c.offcutsMm.reduce((a, l) => a + l, 0) * best.size.widthMm, 0) / 1e6;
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
      const framed = e?.kind === 'wall' ? wallFrame(doc, e)?.frame : undefined;
      // the middle of every stud; over a door the short ones hold the joint, and the door itself is cut out
      const studsMm = framed && Math.abs(framed.lengthMm - L) < 2 ? [...new Set(framed.studs.map((q) => q.x + STUD_MM / 2))] : undefined;
      for (let n = 0; n < faces; n++) surfaces.push({ id: `${key}:face${n + 1}`, label: `${label} — face ${n + 1}`, kind: 'wall', runMm: L, acrossMm: H, from: `${label}: ${inputs.L!.from}; ${inputs.H!.from}`, ...(studsMm ? { studsMm } : {}) });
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
  return { surfaces: surfaces.map((s) => withLimits(doc, s)), skipped };
}

/** Sheet counts per stock size for the purchase step (the catalog's `sheetLayout` input). */
export interface PurchaseSheetCounts {
  /** `sheets`: to buy; `atHand`: what the project has already, taken off */
  sizes: { label: string; widthMm: number; lengthMm: number; sheets: number; proven: boolean; atHand?: number }[];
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
    sizes: plan.results.map((r) => {
      const atHand = sheetsAtHand(doc, r);
      return { label: r.size.label, widthMm: r.size.widthMm, lengthMm: r.size.lengthMm, sheets: r.sheets - atHand, proven: r.proven, ...(atHand ? { atHand } : {}) };
    }),
    ...(best ? { recommended: best.size.label } : {}),
  };
}

/** How many of the sheets a layout takes are there already. */
export const sheetsAtHand = (d: Pick<Design, 'boardCutting'>, r: Pick<SizeResult, 'size' | 'sheets'>): number => Math.min(r.sheets, d.boardCutting?.have?.[r.size.id as StockSize] ?? 0);

/** The owner's limits go with each surface, so that the diagrams, the counts and what is bought follow the same ones. */
const withLimits = (d: Design, s: BoardSurface): BoardSurface => (d.boardCutting ? { ...s, leastMm: boardCut(d, 'leastMm'), keepMm: boardCut(d, 'keepMm'), ...(d.boardCutting.share ? { share: true as const } : {}) } : s);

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
  return { ...planSheets(surfaces.map((s) => withLimits(doc, s)), [size], KERF_MM), size, kerfMm: KERF_MM, assumptions: FLOOR_SHEET_ASSUMPTIONS.map((t) => (doc.boardCutting?.share ? t.replace('Offcuts are used again within the same container only.', 'Offcuts are used again in the other containers too.') : t)) };
}
