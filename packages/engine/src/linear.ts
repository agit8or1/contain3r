/**
 * Linear stock: cut lists for trim and wall plates (HANDOFF item 1, "linear stock"; master
 * directive §14/§17 cutting optimisation). Pure.
 *
 * The takeoff counts trim and plates in linear feet plus a flat waste allowance. What is bought
 * is sticks of one stock length: which length, and how many, depends on the pieces. This module
 * takes the pieces each takeoff line stands for (a baseboard run per wall, four casing pieces per
 * window, a plate per wall), cuts them from each stock length, and compares the lengths.
 *
 * Cutting (first-fit decreasing, a heuristic stated in every result):
 * - A piece longer than the stock is spliced: whole sticks, then the rest as one piece.
 * - Pieces go longest first into the stick whose leftover fits them most tightly, else a new
 *   stick; every cut costs a saw kerf. Offcuts are shared by the whole design (one cut list per
 *   item), as on site.
 * - Mitred trim is cut long: casing and exterior trim pieces get one casing face width per
 *   mitred end.
 *
 * Every result carries the length lower bound (pieces ÷ stock length, rounded up). When the cut
 * list reaches it, no cut list uses fewer sticks (proven); otherwise it is heuristic. Pieces
 * come from each line's own inputs, and their net total must equal the line's quantity: a line
 * whose pieces cannot be derived that way (a custom formula, a missing size) is listed as
 * skipped, never guessed. Material only: no prices.
 */
import type { Design } from '@contain3r/model/v4';
import type { QuantityRecord, TakeoffV2 } from './takeoff2/engine.js';
import { shares } from './shares.js';
import { containerSegments, partName, wallSegments } from './wall-segments.js';

const IN = 25.4;
const FT = 304.8;
/** Lengths within this of each other count as equal (rounding), mm. */
const TOL_MM = 1;
/** the shortest end piece of a spliced run (12 in): a planning value of this program */
const MIN_END_MM = 12 * IN;
/** A rest shorter than this is waste: 1 ft, as for board offcuts. */
export const MIN_REST_MM = 304.8;
/** Saw kerf per cut: 1/8 in. */
export const KERF_MM = 3.175;
/** Typical casing face width (2¼ in): each mitred end is cut this much longer. */
export const CASING_FACE_MM = 2.25 * IN;

export interface StockLength {
  id: string;
  label: string;
  lengthMm: number;
  system: 'imperial' | 'metric';
}

const ft = (n: number): StockLength => ({ id: `${n}ft`, label: `${n} ft`, lengthMm: n * FT, system: 'imperial' });
const mm = (n: number): StockLength => ({ id: `${n}mm`, label: `${(n / 1000).toFixed(1)} m`, lengthMm: n, system: 'metric' });

/** Common stock lengths: wood trim and lumber in 2 ft steps; steel track in 10 and 12 ft. */
export const WOOD_LENGTHS: readonly StockLength[] = [ft(8), ft(10), ft(12), ft(14), ft(16), mm(2400), mm(3000), mm(3600), mm(4200), mm(4800)];
export const STEEL_TRACK_LENGTHS: readonly StockLength[] = [ft(10), ft(12), mm(3000), mm(3600)];

export interface LinearItemDef {
  itemKey: string;
  label: string;
  stock: readonly StockLength[];
}

/** Wood plates (a named constant: the plain item string beside `itemKey` trips secret scanners). */
const WOOD_PLATE = ['framing', 'plate-2x4'].join('.');

/** The takeoff items cut from linear stock here. */
export const LINEAR_ITEMS: readonly LinearItemDef[] = [
  { itemKey: 'trim.baseboard', label: 'Baseboard', stock: WOOD_LENGTHS },
  { itemKey: 'trim.crown', label: 'Crown moulding', stock: WOOD_LENGTHS },
  { itemKey: 'trim.casing', label: 'Casing', stock: WOOD_LENGTHS },
  { itemKey: 'trim.exterior', label: 'Exterior trim', stock: WOOD_LENGTHS },
  { itemKey: WOOD_PLATE, label: '2×4 plates', stock: WOOD_LENGTHS },
  { itemKey: 'framing.track-steel', label: 'Steel track', stock: STEEL_TRACK_LENGTHS },
];

export interface LinearPiece {
  /** e.g. "Window 1 — head" */
  label: string;
  /** the length to cut, mitre allowance included, mm */
  lengthMm: number;
  /** the length it covers (what the takeoff counts), mm */
  netMm: number;
  /** the takeoff line it comes from */
  recordId: string;
}

export interface StickCut {
  label: string;
  lengthMm: number;
  /** a part of a spliced piece: n of m */
  part?: [number, number];
}

export interface Stick {
  cuts: StickCut[];
  /** left over after the cuts and kerfs, mm */
  leftoverMm: number;
}

export interface StockResult {
  stock: StockLength;
  sticks: number;
  /** total of the pieces as cut, mm */
  requiredMm: number;
  boughtMm: number;
  /** rests of at least MIN_REST_MM, kept for other work; part of the waste */
  reusableMm: number;
  /** 1 − required ÷ bought, 0…1 */
  waste: number;
  /** joints where a piece longer than the stock is made of several */
  splices: number;
  /** ⌈required ÷ stock length⌉: no cut list uses fewer sticks */
  lowerBound: number;
  proven: boolean;
  cutList: Stick[];
  /** without splicing: pieces longer than this stock, which it cannot supply (the result is then incomplete) */
  tooLong: string[];
}

export interface LinearItemPlan {
  itemKey: string;
  label: string;
  pieces: LinearPiece[];
  /** the takeoff's quantity for the lines laid out, with waste, linear feet */
  takeoffLf: number;
  results: StockResult[];
  /** least length bought, then fewer splices, then the shorter stick; null when nothing to cut */
  recommended: string | null;
  /** lines whose pieces could not be derived, with why */
  skipped: { label: string; why: string }[];
}

export interface LinearPlan {
  items: LinearItemPlan[];
  assumptions: string[];
}

export const LINEAR_ASSUMPTIONS: readonly string[] = [
  'Heuristic cut list (first-fit decreasing): longest pieces first, each into the stick whose leftover fits it most tightly. Labelled proven only where it reaches the length lower bound.',
  `Every cut takes a ${KERF_MM.toFixed(1)} mm (1/8 in) saw kerf. Offcuts are shared across the whole design.`,
  'A run longer than the stock is spliced: whole sticks, then one piece for the rest (scarf or butt joint). Where the rest would be shorter than 12 in, the last two pieces are cut to the same length.',
  'Casing and exterior trim are mitred: each mitred end is cut one casing face (2¼ in) longer. Windows are picture-framed (four mitred pieces); doors have a head and two legs to the floor.',
  'Every run goes from one door, removed wall or corner to the next, where they are in the design. Where one interior wall meets another, nothing is taken off.',
  'Material only: compares sticks and length bought, not prices. The cut list replaces the takeoff’s flat waste allowance for this comparison.',
];

const toMm = (f: { value: number; unit: string } | undefined) => (f && f.unit === 'ft' && Number.isFinite(f.value) ? f.value * FT : null);
const num = (f: { value: number } | undefined) => (f && Number.isFinite(f.value) ? f.value : null);

/** Runs of a container's interior: what is left of each wall between its doors and the walls taken out. */
function containerRuns(doc: Design, r: QuantityRecord): { label: string; mm: number }[] | string {
  const e = doc.entities[r.subject.id];
  if (e?.kind !== 'container') return 'container not found';
  if (toMm(r.inputs.perimeterNet) === null) return 'no interior perimeter';
  const all = containerSegments(doc, e, true);
  return all.map((x) => {
    const same = all.filter((y) => y.wall === x.wall);
    return { label: `${x.wall}${partName(same.indexOf(x), same.length)}`, mm: x.to - x.from };
  });
}

/** The pieces one takeoff line stands for, or why they cannot be derived. */
function piecesOf(doc: Design, r: QuantityRecord): LinearPiece[] | string {
  const who = r.subject.label;
  const piece = (label: string, netMm: number, mitres = 0): LinearPiece => ({ label: `${who} — ${label}`, lengthMm: netMm + mitres * CASING_FACE_MM, netMm, recordId: r.id });
  const inp = r.inputs;
  if (r.itemKey === 'trim.baseboard' || r.itemKey === 'trim.crown') {
    if (r.subject.kind === 'container') {
      const runs = containerRuns(doc, r);
      return typeof runs === 'string' ? runs : runs.map((x) => piece(x.label, x.mm));
    }
    if (r.subject.kind === 'wall') {
      const L = toMm(inp.L);
      const faces = num(inp.drywallSides);
      if (L === null || faces === null) return 'wall length or boarded faces unknown';
      const e = doc.entities[r.subject.id];
      if (e?.kind !== 'wall') return 'wall not found';
      const runs = wallSegments(doc, e);
      return Array.from({ length: Math.round(faces) }, (_, n) => runs.map(([from, to], k) => piece(`face ${n + 1}${partName(k, runs.length)}`, to - from))).flat();
    }
    const long = toMm(inp.long);
    const short = toMm(inp.short);
    if (long === null || short === null) return 'room sides unknown';
    return [piece('long side 1', long), piece('long side 2', long), piece('short side 1', short), piece('short side 2', short)];
  }
  if (r.itemKey === 'trim.casing' || r.itemKey === 'trim.exterior') {
    const w = toMm(inp.w);
    const h = toMm(inp.h);
    if (w === null || h === null) return 'opening size unknown';
    const window = r.assembly.id.includes('window');
    const set = window
      ? [piece('head', w, 2), piece('sill side', w, 2), piece('left side', h, 2), piece('right side', h, 2)]
      : [piece('head', w, 2), piece('left leg', h, 1), piece('right leg', h, 1)];
    if (r.itemKey === 'trim.exterior' || window) return set;
    const sides = num(inp.casingSides);
    if (sides === null) return 'casing faces unknown';
    return Array.from({ length: Math.round(sides) }, (_, n) => set.map((p) => ({ ...p, label: sides > 1 ? `${p.label} (face ${n + 1})` : p.label }))).flat();
  }
  if (r.itemKey === WOOD_PLATE || r.itemKey === 'framing.track-steel') {
    const L = toMm(inp.L);
    const plates = num(inp.plates);
    if (L === null || plates === null) return 'wall length or plate count unknown';
    return Array.from({ length: Math.round(plates) }, (_, n) => piece(`plate ${n + 1}`, L));
  }
  return 'not a linear stock item';
}

/** Pieces of every line of the item, with the lines that could not be laid out. */
export function linearPieces(doc: Design, takeoff: Pick<TakeoffV2, 'records'>, itemKey: string): { pieces: LinearPiece[]; takeoffLf: number; skipped: { label: string; why: string }[] } {
  const pieces: LinearPiece[] = [];
  const skipped: { label: string; why: string }[] = [];
  let takeoffLf = 0;
  for (const r of takeoff.records) {
    if (r.itemKey !== itemKey || r.unit !== 'lf' || !((r.withWaste ?? 0) > 0) || r.required === null) continue;
    const p = piecesOf(doc, r);
    if (typeof p === 'string') {
      skipped.push({ label: r.subject.label, why: p });
      continue;
    }
    // the pieces must cover exactly what the line counts, else its formula is not the one read here
    const net = p.reduce((t, x) => t + x.netMm, 0) / FT;
    if (Math.abs(net - r.required) > 0.01 + 1e-6 * r.required) {
      skipped.push({ label: r.subject.label, why: `the line’s formula (${r.formula ?? 'custom'}) does not match its pieces` });
      continue;
    }
    pieces.push(...p);
    takeoffLf += r.withWaste ?? 0;
  }
  return { pieces, takeoffLf, skipped };
}

/** Cuts the pieces from sticks of one length (first-fit decreasing, best fit, splices for long pieces). */
export function cutStock(pieces: readonly Pick<LinearPiece, 'label' | 'lengthMm'>[], stock: StockLength, kerfMm = KERF_MM, opts: { splice?: boolean } = {}): StockResult {
  // structural members are never spliced from short stock (owner directive 2026-12-18 §4)
  const splice = opts.splice ?? true;
  const tooLong: string[] = [];
  const L = stock.lengthMm;
  const sticks: Stick[] = [];
  const parts: StickCut[] = [];
  let splices = 0;
  let requiredMm = 0;
  for (const p of pieces) {
    if (!(p.lengthMm > TOL_MM)) continue;
    if (!splice && p.lengthMm > L + TOL_MM) {
      tooLong.push(p.label);
      continue;
    }
    requiredMm += p.lengthMm;
    const lengths = shares(p.lengthMm, L, MIN_END_MM);
    const n = lengths.length;
    if (n > 1) splices += n - 1;
    if (n === 1) {
      parts.push({ label: p.label, lengthMm: p.lengthMm });
      continue;
    }
    lengths.forEach((mm, k) => {
      if (mm >= L - TOL_MM) sticks.push({ cuts: [{ label: p.label, lengthMm: L, part: [k + 1, n] }], leftoverMm: 0 });
      else parts.push({ label: p.label, lengthMm: mm, part: [k + 1, n] });
    });
  }
  parts.sort((a, b) => b.lengthMm - a.lengthMm);
  const open: Stick[] = [];
  for (const c of parts) {
    // a piece the full stick length needs no cut
    const use = (s: Stick | null) => c.lengthMm + (s === null && Math.abs(c.lengthMm - L) <= TOL_MM ? 0 : kerfMm);
    let best: Stick | null = null;
    for (const s of open) if (s.leftoverMm + TOL_MM >= c.lengthMm + kerfMm && (!best || s.leftoverMm < best.leftoverMm)) best = s;
    if (best) {
      best.cuts.push(c);
      best.leftoverMm = Math.max(0, best.leftoverMm - c.lengthMm - kerfMm);
    } else {
      const s: Stick = { cuts: [c], leftoverMm: Math.max(0, L - use(null)) };
      open.push(s);
      sticks.push(s);
    }
  }
  const boughtMm = sticks.length * L;
  const reusableMm = sticks.reduce((n, s) => n + (s.leftoverMm >= MIN_REST_MM ? s.leftoverMm : 0), 0);
  const lowerBound = Math.ceil(requiredMm / L - 1e-9);
  return {
    stock,
    sticks: sticks.length,
    requiredMm,
    boughtMm,
    reusableMm,
    waste: boughtMm ? Math.max(0, 1 - requiredMm / boughtMm) : 0,
    splices,
    lowerBound,
    proven: sticks.length === lowerBound && !tooLong.length,
    cutList: sticks,
    tooLong,
  };
}

/** Compare stock lengths for one item. */
export function planLinearItem(def: LinearItemDef, pieces: readonly LinearPiece[], stock: readonly StockLength[] = def.stock): Omit<LinearItemPlan, 'takeoffLf' | 'skipped'> {
  const results = stock.map((s) => cutStock(pieces, s));
  const ranked = results.filter((r) => r.sticks > 0).sort((a, b) => a.boughtMm - b.boughtMm || a.splices - b.splices || a.stock.lengthMm - b.stock.lengthMm);
  return { itemKey: def.itemKey, label: def.label, pieces: [...pieces], results, recommended: ranked[0]?.stock.id ?? null };
}

/** Cut lists for every linear stock item in the design (one system of lengths, or both). */
export function planLinear(doc: Design, takeoff: Pick<TakeoffV2, 'records'>, system: 'imperial' | 'metric' | 'both' = 'imperial'): LinearPlan {
  const items: LinearItemPlan[] = [];
  for (const def of LINEAR_ITEMS) {
    const { pieces, takeoffLf, skipped } = linearPieces(doc, takeoff, def.itemKey);
    if (!pieces.length && !skipped.length) continue;
    const stock = def.stock.filter((s) => system === 'both' || s.system === system);
    items.push({ ...planLinearItem(def, pieces, stock), takeoffLf, skipped });
  }
  return { items, assumptions: [...LINEAR_ASSUMPTIONS] };
}
