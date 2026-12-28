/**
 * Build plans (owner request 2026-12-22: "a full pdf of what all is needed, technical diagrams, cut
 * lists, sizes, electrical, plumbing … full build plans"): every drawing, schedule and list of one
 * design in one set, with an estimated cost (costs.ts). Drawings are vector sheets to scale; the rest are tables.
 *
 * All of it is preliminary and says so: engineering, electrical and plumbing design and the permit
 * are for licensed professionals.
 */
import { drainSpace } from './checks/drain-space.js';
import { UTILITY_LABELS, UTILITY_MARKS, utilityEntries,
  AIR_LABELS,
  ELECTRICAL_NOTICE,
  ELECTRICAL_PLAN,
  FITTING_LABELS,
  HVAC_NOTICE,
  LINEAR_ASSUMPTIONS,
  PLUMBING_NOTICE,
  SHEET_SIZES,
  bestCuts,
  boardSurfaces,
  breakerSpaces,
  circuits,
  designSnapshot,
  designSteelCuts,
  electricalMaterials,
  PROTECTION_PLACES,
  circuitProtection,
  loadInventory,
  hvacPlan,
  hvacSummary,
  loadInputs,
  isHvac,
  energyLabel,
  equipment,
  openCircuits,
  interiorSize,
  planLinear,
  planLabels,
  planSheets,
  plumbingPlan, pipeCrossings, CROSSING_GAP_MM, WATER_INSULATION_MM,
  printed,
  projectEstimate,
  roomSize,
  supportPlan,
  USE_LABELS,
  type AirSystem,
  type AreaKey,
  type PriceBook,
  type PlumbingPlan,
  type Snapshot,
  type StockResult,
  SERVICE_POINT_LABELS,
  servicePoints,
} from '@contain3r/engine';
import { type SpaceUse, ENERGIES, CONDITIONS, CONDITION_GROUPS, CONDITION_IDS, CONDITION_SOURCE_LABELS, conditionFiles, conditionProblems, conditionText, DEVICE_DEFS, FOUNDATION_LABELS, FURNITURE_DEFS, OPENING_DEFS, WALL_DEFS, containerDims, containerLabel, deviceDef, formatArea, formatLength, type ContainerEntity, type Design, type DeviceType, type DrawingPrecision, type WallEntity } from '@contain3r/model/v4';
import { ASSUMED_CEILING_MM, ASSUMED_LINING_MM, containerRect, facing, openingHost, openingPlacement, unionRect, wallKey, wallLength, type Pt, type Room, type Rect } from '@contain3r/geometry';
import { DRAWING_NOTICE, PAPER, acrossBoxes, bestSheet, blankSheet, buildingExtents, designExtents, isSite, sheetRoom, lettersFor, lineKey, planParts, upright, deviceSymbol, dimensionString, makerLabel, planSheet, stampMaker, type Prim, type Sheet, type SheetOptions } from '@contain3r/render2d';
import { constructionReport, type ConstructionInput, type ConstructionSection } from './construction.js';
import { designFacts } from './checks/facts.js';
import { designHealth, healthSection } from './checks/health.js';
import { shadeSection } from './checks/shade.js';
import { lightSection } from './checks/surroundings.js';
import { elevationSheets, sectionLines, sectionSheet } from './elevations.js';
import { riserSheet } from './riser.js';
import { roofSection, roofSheet } from './roofsheet.js';
import { CUT, INK, STEEL, box, floorOf, line, pickScale, text } from './sheetparts.js';
import { checkSections, type PlanChecks } from './checks/sections.js';
import { exportState, stateLines, stateSections, stateSummary, type ExportState } from './checks/export-state.js';
import { CONFLICT_NOTICE, CONFLICT_SEVERITY, conflicts } from './checks/conflicts.js';
import { about, costSections, planCost, type PlanCost } from './costs.js';
import type { Column, Figure, ReportDoc, Section } from './doc.js';

export const BUILD_PLAN_PARTS = {
  costs: 'Estimated cost with breakdown',
  views: '3D views: outside, roof and ceilings off, each floor',
  plans: 'Floor plans and container layout',
  foundation: 'Foundation support plan (conceptual)',
  roof: 'Roof plan and drainage',
  elevations: 'Building elevations and sections',
  containers: 'Container elevations with every cut',
  framing: 'Interior wall framing',
  electrical: 'Electrical plans and panel schedule',
  plumbing: 'Plumbing plans and fixture schedule',
  hvac: 'Heating, cooling and ventilation plans',
  schedules: 'Door, window and room schedules',
  cuts: 'Cut lists: lumber, trim, board and steel',
  materials: 'Bill of materials',
  systems: 'Structure, waterproofing, insulation and roofing',
  steps: 'Outstanding engineering and construction checklist',
} as const;
export type BuildPlanPart = keyof typeof BUILD_PLAN_PARTS;
/** Sets for one reader each. The summary, what is still open and the corrections made are in every one of them. */
export const BUILD_PLAN_PROFILES: Readonly<Record<string, { label: string; parts: readonly BuildPlanPart[] }>> = {
  full: { label: 'Full technical package', parts: Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[] },
  owner: { label: 'Owner overview', parts: ['costs', 'views', 'plans'] },
  concept: { label: 'Architectural concept', parts: ['views', 'plans', 'roof', 'elevations', 'schedules'] },
  budget: { label: 'Contractor budgeting', parts: ['costs', 'plans', 'elevations', 'electrical', 'plumbing', 'hvac', 'schedules', 'cuts', 'materials'] },
  engineering: { label: 'Engineering coordination', parts: ['plans', 'foundation', 'roof', 'elevations', 'containers', 'framing', 'electrical', 'plumbing', 'hvac', 'systems', 'steps'] },
};

/** A 3D picture for the set: where from (x east, y up, z south) and what is left out. The app draws it. */
export interface PlanView {
  ref: string;
  caption: string;
  from: readonly [number, number, number];
  hidden: readonly ('roofs' | 'ceilings' | 'furniture' | 'site' | 'electrical')[];
  /** this floor alone */
  floor?: string;
  /** floors pulled apart */
  explode?: boolean;
  wallOpacity?: number;
}

/** The 3D pictures of a design: outside from two corners, roof off, ceilings off, each floor from above, shell and wiring. */
export function planViews(d: Design): PlanView[] {
  const es = Object.values(d.entities);
  const floors = d.levels.filter((l) => es.some((e) => e.kind === 'container' && e.levelId === l.id));
  if (!floors.length) return [];
  const BARE = ['roofs', 'ceilings', 'site'] as const;
  // lights and fans hang from the ceilings: left out with them, or they hide what is below
  const OPEN = [...BARE, 'electrical'] as const;
  const HIGH = [0.4, 1.15, 0.75] as const;
  const many = floors.length > 1;
  const out: Omit<PlanView, 'ref'>[] = [
    { caption: 'Outside from the south-east, roof on', from: [0.55, 0.5, 0.9], hidden: [] },
    { caption: 'Outside from the north-west, roof on', from: [-0.55, 0.5, -0.9], hidden: [] },
    { caption: 'Roof off, ceilings on', from: HIGH, hidden: ['roofs', 'site'] },
    ...(many ? [{ caption: 'Floors pulled apart, roof and ceilings off', from: [0.55, 0.62, 0.9] as const, hidden: OPEN, explode: true }] : []),
    ...floors.flatMap((l) => [
      { caption: `${many ? `${l.name}: ` : ''}roof and ceilings off`, from: HIGH, hidden: OPEN, floor: l.id },
      { caption: `${many ? `${l.name}: ` : ''}layout from straight above`, from: [0, 1, 0] as const, hidden: OPEN, floor: l.id },
    ]),
    { caption: 'Containers and walls without furniture, roof and ceilings off', from: [-0.4, 1.15, 0.75], hidden: [...OPEN, 'furniture'] },
    ...(es.some((e) => e.kind === 'device') ? floors.map((l) => ({ caption: `${many ? `${l.name}: ` : ''}outlets, switches and lights through see-through walls`, from: HIGH, hidden: [...BARE, 'furniture'] as const, floor: l.id, wallOpacity: 0.3 })) : []),
  ];
  return out.map((v, n) => ({ ...v, caption: `${v.caption[0]!.toUpperCase()}${v.caption.slice(1)}`, ref: `view-${n + 1}` }));
}

export interface BuildPlans {
  /** 3D pictures the app draws, by figure ref */
  views: PlanView[];
  doc: ReportDoc;
  /** drawings by figure ref */
  sheets: Map<string, Sheet>;
}
/** Sheets the plans can be drawn on. */
export const PLAN_PAPERS: Readonly<Record<string, string>> = Object.fromEntries(Object.values(PAPER).map((p) => [p.id, p.label]));
export interface BuildPlansInput extends Omit<ConstructionInput, 'prices' | 'alternatives'> {
  rooms: readonly Room[];
  parts?: readonly BuildPlanPart[];
  /** approved products and their prices, for the cost pages */
  prices?: PriceBook | null;
  /** fraction of an inch dimensions are printed to (default 1/8) */
  precision?: DrawingPrecision;
  /** sheet of the plans, a key of PAPER; without it the one that suits the units */
  paper?: string;
  /** checks printed before the drawings */
  checks?: PlanChecks;
}

const COLD = '#1d4ed8';
const HOT = '#b91c1c';
const WASTE = '#166534';
const PIPE = { cold: COLD, hot: HOT, drain: WASTE } as const;
const AIR: Readonly<Record<AirSystem, { color: string; w: number; dash?: number[] }>> = {
  lineset: { color: '#b45309', w: 0.5 },
  condensate: { color: '#0891b2', w: 0.35, dash: [1, 1] },
  supply: { color: COLD, w: 0.6 },
  return: { color: '#7c3aed', w: 0.6, dash: [3, 1.5] },
  exhaust: { color: WASTE, w: 0.5, dash: [2, 1] },
};
const SYSTEM = { cold: 'Cold water', hot: 'Hot water', drain: 'Drain' } as const;
const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text', empty?: string): Column => ({ key, label, kind, width, ...(empty ? { empty } : {}) });

/** The one definition of the marks is the design snapshot's. */
export { openingMarks } from '@contain3r/engine';

const inches = (n: number) => {
  const w = Math.floor(n);
  const f = { 0: '', 25: '1/4', 5: '1/2', 75: '3/4' }[String(n - w).slice(2) || '0'] ?? '';
  return `${w || !f ? w : ''}${w && f ? '-' : ''}${f} in`;
};

/** The four sides of a container as seen from outside, with every opening and wall removal dimensioned. */
export function containerElevation(d: Design, c: ContainerEntity, mark: string, marks: ReadonlyMap<string, string>, names: ReadonlyMap<string, string>, number: string, date: string, steel: ReadonlyMap<string, string> = new Map(), precision?: DrawingPrecision): Sheet {
  const dims = containerDims(c);
  const r = containerRect(c);
  const H = dims.heightMm;
  const floor = floorOf(c);
  const alongX = r.maxX - r.minX >= r.maxY - r.minY;
  const L = dims.lengthMm;
  const Wd = dims.widthMm;
  const cuts = designSteelCuts(d);
  const size = printed(d, precision);
  const sides = [
    { name: 'North side', axis: 'y' as const, at: r.minY, from: r.minX, to: r.maxX, flip: true },
    { name: 'South side', axis: 'y' as const, at: r.maxY, from: r.minX, to: r.maxX, flip: false },
    { name: 'East side', axis: 'x' as const, at: r.maxX, from: r.minY, to: r.maxY, flip: true },
    { name: 'West side', axis: 'x' as const, at: r.minX, from: r.minY, to: r.maxY, flip: false },
  ];
  const long = sides.filter((s) => (s.axis === 'y') === alongX);
  const ends = sides.filter((s) => (s.axis === 'y') !== alongX);
  const probe = blankSheet(d, { title: '', scale: '', number, date, ratio: 1 });
  const A = probe.area;
  const scale = pickScale(d, Math.max(L, 2 * Wd), 3 * H, A.maxX - A.minX - 30, A.maxY - A.minY - 78);
  const k = 1 / scale.ratio;
  const title = `Container ${mark}: ${containerLabel(c)} — sides from outside`;
  const s = blankSheet(d, { title, scale: scale.label, number, date, ratio: scale.ratio });
  const p = s.prims;
  const rowH = (A.maxY - A.minY) / 3;
  const draw = (side: (typeof sides)[number], cx: number, baseY: number) => {
    const w = side.to - side.from;
    const X = (v: number) => cx + (side.flip ? (side.from + side.to) / 2 - v : v - (side.from + side.to) / 2) * k;
    const Y = (h: number) => baseY - h * k;
    p.push(box(X(side.from), Y(0), X(side.to), Y(H), 0.5, STEEL));
    p.push(line(X(side.from), Y(floor), X(side.to), Y(floor), 0.13, undefined, [1.5, 1]));
    const stops = [side.from, side.to];
    const key = wallKey(c, side.axis, side.at);
    for (const cut of cuts)
      for (const piece of cut.pieces) {
        if (piece.wall !== key) continue;
        const q = piece.rect;
        const [x0, x1] = [X(q.from), X(q.to)].sort((a, b) => a - b) as [number, number];
        p.push(box(x0, Y(floor + q.h0), x1, Y(floor + q.h1), 0.35, CUT, cut.kind === 'removal' ? [2, 1] : undefined));
        const m = { x: (x0 + x1) / 2, y: (Y(floor + q.h0) + Y(floor + q.h1)) / 2 };
        const e = d.entities[cut.ownerId];
        const other = e?.kind === 'join' ? names.get(e.a === c.id ? e.b : e.a) : null;
        const label = e?.kind === 'join' ? `${steel.has(cut.ownerId) ? `${steel.get(cut.ownerId)}: open` : 'Open'} to ${other ?? 'next container'}` : (marks.get(cut.ownerId) ?? '');
        p.push(text(m.x, m.y - 0.6, label, 2.2, 'middle', true));
        if (x1 - x0 > 14) p.push(text(m.x, m.y + 2, `${size(q.to - q.from)} × ${size(q.h1 - q.h0)}`, 1.7));
        if (q.h0 > 1 && x1 - x0 > 14) p.push(text(m.x, m.y + 4.2, `sill ${size(q.h0)}`, 1.5));
        stops.push(q.from, q.to);
      }
    // exact positions: a rounded one would not add up to the overall size
    const xs = stops.sort((a, b) => a - b).filter((v, n, all) => !n || v - all[n - 1]! > 0.5);
    dimensionString(p, xs, X, baseY + 5, 'x', d.units);
    if (xs.length > 2) dimensionString(p, [side.from, side.to], X, baseY + 10, 'x', d.units);
    dimensionString(p, [0, H], Y, cx - (w * k) / 2 - 5, 'y', d.units);
    p.push(text(cx, Y(H) - 2, side.name, 2.4, 'middle', true));
  };
  const mid = (A.minX + A.maxX) / 2;
  draw(long[0]!, mid, A.minY + rowH - 14);
  draw(long[1]!, mid, A.minY + 2 * rowH - 14);
  draw(ends[0]!, mid - (Wd * k) / 2 - 18, A.minY + 3 * rowH - 14);
  draw(ends[1]!, mid + (Wd * k) / 2 + 18, A.minY + 3 * rowH - 14);
  return s;
}

interface Framing {
  wall: WallEntity;
  mark: string;
  lengthMm: number;
  heightMm: number;
  spacingMm: number;
  wood: boolean;
  /** full-height studs, short studs over openings, and the studs beside openings */
  studs: number;
  cripples: number;
  jacks: number;
}
const STUD_MM = 38.1;
/** The typical framing of an interior wall: studs at the spacing of its assembly, plates, and a framed opening at each door. */
export function wallFraming(d: Design, wall: WallEntity, mark: string): Framing & { draw: (X: (v: number) => number, Y: (h: number) => number, marks: ReadonlyMap<string, string>) => Prim[]; stops: number[] } {
  const len = wallLength(wall);
  const host = Object.values(d.entities).find((e): e is ContainerEntity => {
    if (e.kind !== 'container' || e.levelId !== wall.levelId) return false;
    const r = containerRect(e);
    const x = (wall.x1 + wall.x2) / 2;
    const y = (wall.y1 + wall.y2) / 2;
    return x >= r.minX - 1 && x <= r.maxX + 1 && y >= r.minY - 1 && y <= r.maxY + 1;
  });
  const H = host ? interiorSize(host).H : 2400;
  const wood = wall.type === 'interior';
  const spacingMm = (wood ? 16 : 24) * 25.4;
  const top = wood ? 2 * STUD_MM : STUD_MM;
  const holes = Object.values(d.entities)
    .flatMap((e) => (e.kind === 'opening' && e.hostId !== null && e.hostId === wall.id ? [e] : []))
    .map((o) => ({ o, a: Math.max(0, o.offsetMm - o.widthMm / 2), b: Math.min(len, o.offsetMm + o.widthMm / 2), low: o.sillMm, high: Math.min(H - top, o.sillMm + o.heightMm) }));
  const full: number[] = [];
  const short: { x: number; h0: number; h1: number }[] = [];
  for (let x = 0; x < len - STUD_MM; x += spacingMm) {
    const h = holes.find((q) => x + STUD_MM > q.a - 2 * STUD_MM && x < q.b + 2 * STUD_MM);
    if (!h) full.push(x);
    else if (x >= h.a && x + STUD_MM <= h.b) {
      if (H - top - h.high > 200) short.push({ x, h0: h.high + 90, h1: H - top });
      if (h.low > 100) short.push({ x, h0: STUD_MM, h1: h.low - STUD_MM });
    }
  }
  full.push(len - STUD_MM);
  const kings = holes.flatMap((h) => [h.a - 2 * STUD_MM, h.b + STUD_MM]).filter((x) => x >= 0 && x <= len - STUD_MM);
  const jacks = holes.flatMap((h) => [{ x: h.a - STUD_MM, h: h.high }, { x: h.b, h: h.high }]).filter((j) => j.x >= 0 && j.x <= len - STUD_MM);
  const draw = (X: (v: number) => number, Y: (h: number) => number, marks: ReadonlyMap<string, string>): Prim[] => {
    const out: Prim[] = [box(X(0), Y(0), X(len), Y(H), 0.13)];
    out.push(box(X(0), Y(0), X(len), Y(STUD_MM), 0.18), box(X(0), Y(H - STUD_MM), X(len), Y(H), 0.18));
    if (wood) out.push(box(X(0), Y(H - 2 * STUD_MM), X(len), Y(H - STUD_MM), 0.18));
    for (const x of [...full, ...kings]) out.push(box(X(x), Y(STUD_MM), X(x + STUD_MM), Y(H - top), 0.18));
    for (const j of jacks) out.push(box(X(j.x), Y(STUD_MM), X(j.x + STUD_MM), Y(j.h), 0.18));
    for (const q of short) out.push(box(X(q.x), Y(q.h0), X(q.x + STUD_MM), Y(q.h1), 0.18));
    for (const h of holes) {
      if (h.low < 100) out.push(box(X(h.a), Y(0) + 0.2, X(h.b), Y(STUD_MM), 0, CUT)); // the plate is cut out at the door
      if (H - top - h.high > 60) out.push(box(X(h.a - STUD_MM), Y(h.high), X(h.b + STUD_MM), Y(h.high + 90), 0.25, STEEL));
      out.push(text((X(h.a) + X(h.b)) / 2, (Y(h.low) + Y(h.high)) / 2, marks.get(h.o.id) ?? '', 2, 'middle', true));
    }
    return out;
  };
  return { wall, mark, lengthMm: len, heightMm: H, spacingMm, wood, studs: full.length + kings.length, cripples: short.length, jacks: jacks.length, draw, stops: [0, ...holes.flatMap((h) => [h.a, h.b]), len] };
}

/** Elevations of the interior walls, six to a sheet. */
function framingSheets(d: Design, walls: readonly ReturnType<typeof wallFraming>[], marks: ReadonlyMap<string, string>, date: string): Sheet[] {
  const out: Sheet[] = [];
  const cols = 3;
  const per = 6;
  for (let i = 0; i < walls.length; i += per) {
    const list = walls.slice(i, i + per);
    const number = `A-${401 + out.length}`;
    const A = blankSheet(d, { title: '', scale: '', number, date, ratio: 1 }).area;
    const cw = (A.maxX - A.minX) / cols;
    const ch = (A.maxY - A.minY) / 2;
    const scale = pickScale(d, Math.max(...list.map((w) => w.lengthMm)), Math.max(...list.map((w) => w.heightMm)), cw - 22, ch - 28);
    const k = 1 / scale.ratio;
    const s = blankSheet(d, { title: `Interior wall framing, ${list[0]!.mark} to ${list.at(-1)!.mark}`, scale: scale.label, number, date, ratio: scale.ratio });
    list.forEach((w, n) => {
      const cx = A.minX + cw * ((n % cols) + 0.5) + 4;
      const base = A.minY + ch * (Math.floor(n / cols) + 1) - 13;
      const X = (v: number) => cx + (v - w.lengthMm / 2) * k;
      const Y = (h: number) => base - h * k;
      s.prims.push(...w.draw(X, Y, marks));
      dimensionString(s.prims, w.stops, X, base + 5, 'x', d.units);
      dimensionString(s.prims, [0, w.heightMm], Y, X(0) - 4, 'y', d.units);
      s.prims.push(text(cx, Y(w.heightMm) - 5, `${w.mark}: ${WALL_DEFS[w.wall.type].label}`, 2.3, 'middle', true));
      s.prims.push(text(cx, Y(w.heightMm) - 2, `${w.wood ? '2×4 wood studs' : 'Steel studs'} at ${formatLength(w.spacingMm, d.units)} on centre`, 1.7));
    });
    out.push(s);
  }
  return out;
}

const badge = (p: Pt, s: string, color: string): Prim[] => {
  const r = 3.3;
  return [{ t: 'poly', pts: Array.from({ length: 16 }, (_, i) => ({ x: p.x + Math.cos((i / 8) * Math.PI) * r, y: p.y + Math.sin((i / 8) * Math.PI) * r })), closed: true, w: 0.18, stroke: color, fill: '#ffffff' }, text(p.x, p.y + 0.9, s, s.length > 3 ? 1.3 : 1.6, 'middle', true, color)];
};

/** One symbol of each device used, with its name, as a sheet of its own. */
function electricalLegend(d: Design, types: readonly DeviceType[], date: string): Sheet {
  const s = blankSheet(d, { title: 'Electrical symbols', scale: 'Not to scale', number: 'E-001', date, ratio: 1, notice: ELECTRICAL_NOTICE });
  const { minX, maxX, minY } = s.area;
  const apart = Math.min(190, (maxX - minX) / Math.ceil(types.length / 11));
  s.prims.push(text(minX, minY + 6, 'Electrical symbols used on these plans', 4, 'start', true));
  types.forEach((t, i) => {
    const x = minX + 12 + Math.floor(i / 11) * apart;
    const y = minY + 24 + (i % 11) * 17;
    const k = 0.028;
    for (const q of deviceSymbol({ type: t, cx: 0, cy: 0, rot: 0 })) {
      const at = (p: Pt) => ({ x: x + p.x * k, y: y + p.y * k });
      if (q.t === 'line') s.prims.push(line(at(q.a).x, at(q.a).y, at(q.b).x, at(q.b).y, 0.3, '#b91c1c'));
      else if (q.t === 'text') s.prims.push(text(at(q.p).x, at(q.p).y + 0.9, q.s, 2.6, 'middle', true, '#b91c1c'));
      else s.prims.push({ t: 'poly', pts: Array.from({ length: 20 }, (_, n) => ({ x: at(q.c).x + Math.cos((n / 10) * Math.PI) * q.r * k, y: at(q.c).y + Math.sin((n / 10) * Math.PI) * q.r * k })), closed: true, w: 0.3, stroke: '#b91c1c' });
    }
    const def = deviceDef(t);
    s.prims.push(text(x + 14, y - 0.5, def.label, 3, 'start', true), text(x + 14, y + 3.5, def.mount === 'ceiling' ? 'On the ceiling' : `Middle ${formatLength(def.heightMm, d.units)} above the floor unless noted`, 2.2, 'start'));
  });
  return s;
}

const cutTable = (d: Design, r: StockResult) => ({
  columns: [col('n', 'Piece', 7), col('c', 'Cut from it, in order', 88), col('l', 'Left over', 12)],
  // equal sticks on one line
  rows: [...r.cutList.reduce((m, s) => {
    const k = s.cuts.map((c) => `${formatLength(c.lengthMm, d.units)} (${c.label}${c.part ? `, part ${c.part[0]} of ${c.part[1]}` : ''})`).join(' + ');
    m.set(k, { n: (m.get(k)?.n ?? 0) + 1, left: s.leftoverMm });
    return m;
  }, new Map<string, { n: number; left: number }>())].map(([k, v]) => [`${v.n} ×`, k, formatLength(v.left, d.units)]),
});

const FINISH_NOTE = {
  'insulation-design': 'Finished sizes are between the finished faces: inside the steel, less the layers of the insulation design.',
  assumed: `Finished sizes are between the finished faces. No insulation design is entered, so a wall lining of ${ASSUMED_LINING_MM} mm (2 1/2 in) and a ceiling of ${ASSUMED_CEILING_MM} mm (1 5/8 in) are ASSUMED.`,
} as const;
const ROOM_BASIS = { user: 'you', inferred: 'its furniture', none: 'not known' } as const;
const AREAS: readonly [AreaKey, string, string][] = [
  ['nominalMm2', 'Nominal container area', 'Length × width by name, 40 × 8 ft: the figure containers are sold by'],
  ['grossMm2', 'Building footprint, gross', 'Outside faces of the containers; what overlaps is counted once'],
  ['enclosedMm2', 'Enclosed, inside the steel', 'Interior walls included'],
  ['finishedMm2', 'Finished usable floor', 'All rooms, between the finished faces, less openings over stairs'],
  ['conditionedMm2', 'Heated and cooled', 'Finished floor of the containers not marked as unheated'],
  ['habitableMm2', 'Habitable', 'Living, sleeping, eating and cooking; rooms with no known use are left out'],
  ['serviceMm2', 'Storage, closets and equipment', 'Part of the finished floor'],
  ['partitionMm2', 'Interior walls', 'Floor under them'],
  ['shellMm2', 'Steel walls and linings', 'Footprint less the floor between the finishes'],
  ['stairVoidMm2', 'Open over stairs', 'Not usable floor'],
  ['courtyardMm2', 'Courtyards', 'Outside, enclosed by containers; not in any area above'],
  ['deckMm2', 'Decks and patios', 'Outside'],
  ['coveredMm2', 'Under separate roofs', 'Outside, may lie over a deck'],
];
/** One page for a reader with no time: what it is, what it costs and what is open. */
function summary(s: Snapshot, d: Design, state: ExportState, cost: PlanCost | null): Section {
  const area = (n: number) => formatArea(n, d.units);
  const rooms = (...uses: SpaceUse[]) => s.rooms.filter((r) => uses.includes(r.use));
  const count = (...uses: SpaceUse[]) => {
    const r = rooms(...uses);
    return r.length ? `${r.length}: ${r.map((x) => x.name).join(', ')}` : 'None found in the drawing';
  };
  const left = cost ? cost.excluded.map((x) => x.label.toLowerCase()) : [];
  return {
    heading: 'Summary',
    pageBreak: true,
    table: {
      columns: [col('a', 'Subject', 22), col('t', 'In this design', 100)],
      rows: [
        ['Design', `${d.name}: ${s.containers.length} container${s.containers.length === 1 ? '' : 's'}, ${s.levels.filter((l) => l.grossMm2 > 0).length} floor(s)`],
        ['Bedrooms', count('bedroom', 'guest')],
        ['Bathrooms', count('bathroom')],
        ['Finished floor', area(s.total.finishedMm2)],
        ['Outside', s.total.courtyardMm2 + s.total.deckMm2 + s.total.coveredMm2 > 0.5 ? [s.total.courtyardMm2 > 0.5 ? `courtyards ${area(s.total.courtyardMm2)}` : '', s.total.deckMm2 > 0.5 ? `decks and patios ${area(s.total.deckMm2)}${s.total.courtyardMm2 > 0.5 ? ' (a deck in a courtyard is in both)' : ''}` : '', s.total.coveredMm2 > 0.5 ? `under separate roofs ${area(s.total.coveredMm2)}` : ''].filter(Boolean).join(', ') : 'Nothing drawn'],
        ...(cost?.rows.length ? [['Estimated cost', `${about(cost.totalCents)}, range ${about(cost.lowCents)} to ${about(cost.highCents)}: published averages, not a quote.${left.length ? ` Not in it: ${left.join('; ')}.` : ''}`]] : []),
        ...stateSummary(state),
      ],
    },
  };
}
/** Areas, container sizes and what the consistency check of the geometry found. */
function measured(s: Snapshot, d: Design, len: (mm: number) => string): Section[] {
  if (!s.containers.length) return [];
  const used = s.levels.filter((l) => l.grossMm2 > 0);
  const size = (x: { L: number; W: number; H: number }) => `${len(x.L)} × ${len(x.W)} × ${len(x.H)}`;
  const area = (n: number) => (n > 0.5 ? formatArea(n, d.units) : '—');
  return [
    {
      heading: 'Areas',
      pageBreak: true,
      paragraphs: [FINISH_NOTE[s.finishBasis], 'Measured from the outline of each space, never from the rectangle around it. The footprint is the finished floor, the interior walls, the openings over stairs and the steel walls with their linings, added together.'],
      table: {
        columns: [col('a', 'Area', 28), col('w', 'What it is', 60), ...(used.length > 1 ? used.map((l, n) => col(`l${n}`, l.name, 14)) : []), col('t', 'Whole building', 16)],
        rows: AREAS.filter(([k]) => s.total[k] > 0.5 || ['finishedMm2', 'habitableMm2'].includes(k)).map(([k, label, what]) => [label, what, ...(used.length > 1 ? used.map((l) => area(l[k])) : []), area(s.total[k])]),
      },
    },
    {
      heading: 'Container sizes',
      level: 2,
      paragraphs: [`Outside sizes are ISO 668 sizes over the corner castings, in millimetres: 12,192 × 2,438 × 2,896 for a 40 ft high cube. Its width is therefore 0.4 mm under 8 ft, and what is added up from many containers can differ by a fraction of an inch from whole feet. Inside sizes are typical published ones. No container was measured: measure each one, and enter it as a custom size if it differs, before anything is cut or ordered.`],
      table: {
        columns: [col('m', 'Mark', 6), col('c', 'Container', 26), col('n', 'Nominal', 12), col('o', 'Outside (L × W × H)', 34), col('i', 'Inside the steel, typical', 34), col('f', `Between finishes${s.finishBasis === 'assumed' ? ', assumed lining' : ''}`, 34)],
        rows: s.containers.map((c) => [c.mark, c.label, c.nominalFt ? `${c.nominalFt.L} × ${c.nominalFt.W} ft` : 'custom', size(c.exterior), size(c.interior), size(c.finished)]),
      },
    },
    {
      heading: 'Geometry check',
      level: 2,
      paragraphs: [s.issues.length ? 'Found before these plans were made. Resolve the errors before relying on any drawing here.' : 'Before these plans were made, the program looked for overlapping containers, small gaps, dimension strings that do not add up, openings that run into corner posts or top rails, joined containers that share no wall, and areas that do not add up. It found none. This is a check of the drawing, not of the building.'],
      ...(s.issues.length ? { table: { columns: [col('s', 'Kind', 12), col('t', 'Found', 90)], rows: s.issues.map((x) => [x.severity === 'error' ? 'Error' : 'Warning', x.text]) } } : {}),
    },
  ];
}
const ENGINEERING = { unresolved: 'UNRESOLVED: no reinforcement entered', entered: 'UNRESOLVED: reinforcement entered, no engineering document', documented: 'UNRESOLVED unless the structure section records an engineer’s approval; a document is on file' } as const;
/** Every opening in container steel, and every steel wall with what is left of it. */
function steelSections(s: Snapshot, levelName: ReadonlyMap<string, string>, len: (mm: number) => string): Section[] {
  const rails = (x: Snapshot['structural'][number]) => [...(x.atTopRail ? ['reaches the top rail'] : []), ...(x.atBottomRail ? ['reaches the floor'] : [])].join(', ') || 'clear of both rails';
  return [
    {
      heading: 'Openings in container steel',
      level: 2,
      paragraphs: [`${s.structural.length} opening${s.structural.length === 1 ? '' : 's'} need${s.structural.length === 1 ? 's' : ''} ${s.steelCuts} cut${s.steelCuts === 1 ? '' : 's'}: where two containers share a wall, one opening is cut through both. Positions are along each wall from its west or north outside corner. An engineer must design the reinforcement of every one before steel is cut.`],
      table: {
        columns: [col('m', 'Mark', 6), col('w', 'Opening', 34), col('l', 'Floor', 11), col('s', 'Width × height', 22), col('b', 'Bottom', 9), col('c', 'Cut in', 44), col('r', 'Rails', 20), col('e', 'Engineering', 30)],
        rows: s.structural.map((x) => [x.mark, x.label, levelName.get(x.levelId) ?? '', `${len(x.widthMm)} × ${len(x.heightMm)}`, len(x.sillMm), x.cuts.map((c) => `${c.containerMark} ${c.side}: ${len(c.fromMm)} to ${len(c.toMm)}`).join('; '), rails(x), ENGINEERING[x.engineering]]),
      },
    },
    {
      heading: 'What is left of each cut wall',
      level: 2,
      paragraphs: ['Lengths along the wall, seen in plan: a stretch counts as cut where an opening of any height is in it. The corner posts are included in the stretches left.'],
      table: {
        columns: [col('c', 'Container', 9), col('s', 'Side', 9), col('l', 'Wall length', 12), col('x', 'Cut', 12), col('p', 'Share cut', 9), col('r', 'Left standing, from the west or north corner', 60)],
        rows: s.walls.map((w) => [w.containerMark, w.side, len(w.lengthMm), len(w.cutMm), `${Math.round(w.removedPct)}%`, w.remaining.map((r) => `${len(r.from)} to ${len(r.to)}`).join('; ') || 'nothing']),
      },
    },
  ];
}

/** The whole set for a design. */
export function buildPlans(i: BuildPlansInput): BuildPlans {
  const d = i.doc;
  const date = i.at.toISOString().slice(0, 10);
  const parts = new Set<BuildPlanPart>(i.parts ?? (Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[]));
  const sheets = new Map<string, Sheet>();
  // from the same design object as everything below: it cannot be about another state of the design
  const state = exportState(d, { takeoff: i.takeoff, ...(i.checks?.code ? { permitDate: i.checks.code.permitDate, reviews: i.checks.code.reviews } : {}) });
  const snap = designSnapshot(d);
  const cost = parts.has('costs') ? planCost(d) : null;
  const sections: Section[] = [...(snap.containers.length ? [summary(snap, d, state, cost), healthSection(designHealth(d, { takeoff: i.takeoff, findings: state.findings, ...(i.checks?.code ? { permitDate: i.checks.code.permitDate, reviews: i.checks.code.reviews } : {}) }))] : []), ...stateSections(state), ...checkSections(i.doc, i.takeoff, i.checks ?? {})];
  const len = printed(d, i.precision);
  const es = Object.values(d.entities);
  const containers = es.filter((e): e is ContainerEntity => e.kind === 'container');
  // a place on a container edge is written as on the drawings, which count the rounding of each box before it
  const edgesOf = (lo: (q: Rect) => number, hi: (q: Rect) => number) => [...new Set(containers.flatMap((c) => { const q = containerRect(c); return [Math.round(lo(q)), Math.round(hi(q))]; }))].sort((a, b) => a - b);
  const edges = { x: edgesOf((q) => q.minX, (q) => q.maxX), y: edgesOf((q) => q.minY, (q) => q.maxY) };
  const from = (axis: 'x' | 'y', v: number) => {
    const n = edges[axis].findIndex((e) => Math.abs(e - v) <= 1);
    const mm = v - snap.datum[axis];
    return len(n > 0 && d.units !== 'metric' ? acrossBoxes(mm, n) : mm);
  };
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall');
  const levelName = new Map(d.levels.map((l) => [l.id, l.name]));
  const { openings: marks, containers: cNo, walls: wNo, structural: sNo } = snap.marks;
  // plans are on a sheet twice the size of the others unless the reader chose one, so symbols and pipes stay apart
  const chosen = i.paper ? PAPER[i.paper] : undefined;
  const wide = chosen ?? (d.units === 'metric' ? PAPER.a1! : PAPER.ansiD!);
  const LETTERS = lettersFor(wide);
  const plan = { letters: LETTERS, site: false, ...(i.precision ? { precision: i.precision } : {}) };
  const extents = buildingExtents(d);
  // they stand upright when the home is drawn larger that way
  const paper = bestSheet(extents, wide, d.units, LETTERS);
  const figure = (ref: string, s: Sheet): Figure => {
    sheets.set(ref, s);
    return { ref, caption: `${s.title}${s.scale.ratio > 1 ? `, scale ${s.scale.label}` : ''}` };
  };
  // where the whole plan is drawn too small to read, its parts follow at a scale that can be read
  const cutsAway = {
    x: es.flatMap((e) => (e.kind === 'container' ? [containerRect(e).minX, containerRect(e).maxX] : e.kind === 'wall' && Math.abs(e.x1 - e.x2) < 1 ? [e.x1] : [])),
    y: es.flatMap((e) => (e.kind === 'container' ? [containerRect(e).minY, containerRect(e).maxY] : e.kind === 'wall' && Math.abs(e.y1 - e.y2) < 1 ? [e.y1] : [])),
  };
  const split = extents
    ? [wide, upright(wide)].flatMap((p) => { const x = planParts(extents, p, d.units, LETTERS, cutsAway); return x ? [{ ...x, paper: p }] : []; }).sort((a, b) => a.parts.length - b.parts.length)[0]
    : undefined;
  /** The parts of one floor of a drawing, each naming the sheet that goes on beside it. */
  const enlarged = (ref: string, letter: string, l: { id: string; n: number }, title: string, o: SheetOptions): Figure[] => {
    if (!split) return [];
    const { parts: ps, cols } = split;
    const boxes = es.filter((e) => e.kind === 'container' && e.levelId === l.id).map((e) => containerRect(e as ContainerEntity));
    const used = ps.filter((p) => boxes.some((b) => b.minX < p.rect.maxX - 1 && b.maxX > p.rect.minX + 1 && b.minY < p.rect.maxY - 1 && b.maxY > p.rect.minY + 1));
    const no = (n: number) => `${letter}-${5 + l.n}${String(n + 1).padStart(2, '0')}`;
    return used.map((p, n) => {
      const to = (side: 'left' | 'right' | 'top' | 'bottom', dc: number, dr: number) => {
        const m = p.col + dc < 0 || p.col + dc >= cols ? -1 : used.findIndex((q) => q.col === p.col + dc && q.row === p.row + dr);
        return m < 0 ? [] : [{ side, label: `Match line: goes on at ${no(m)}` }];
      };
      return figure(`${ref}-${l.n}-part-${n + 1}`, planSheet(d, l.id, { ...plan, ...o, openingDims: false, paper: split.paper, ratio: split.ratio, date, sheetNumber: no(n), title: `${title}, part ${n + 1} of ${used.length}`, part: { rect: p.rect, matches: [...to('left', -1, 0), ...to('right', 1, 0), ...to('top', 0, -1), ...to('bottom', 0, 1)] } }));
    });
  };
  const levels = d.levels.map((l, n) => ({ ...l, n })).filter((l) => containers.some((c) => c.levelId === l.id));

  if (i.checks?.plan && containers.length) {
    const found = conflicts(d);
    sections.push({
      heading: 'Conflicts between trades',
      pageBreak: true,
      paragraphs: [CONFLICT_NOTICE, found.length ? `${found.length} found.` : 'None of the tests found a conflict.'],
      ...(found.length ? { table: { columns: [col('i', 'No.', 8), col('s', 'Kind', 12), col('l', 'Floor', 11), col('t', 'Found', 48), col('n', 'To find out', 28), col('f', 'Way out', 34), col('d', 'Sheets', 11)], rows: found.map((c) => [c.id, CONFLICT_SEVERITY[c.severity], levelName.get(c.levelId) ?? '', c.text, c.need, c.fix, c.sheets.join(', ')]) } } : {}),
    });
  }
  if (cost) sections.push(...costSections(cost, projectEstimate({ doc: d, takeoff: i.takeoff, prices: i.prices ?? null, now: i.at, rooms: i.rooms }), BUILD_PLAN_PARTS.costs));

  const views = parts.has('views') ? planViews(d) : [];
  if (views.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.views,
      pageBreak: true,
      paragraphs: ['Pictures of the design as drawn in the app, not to scale. Take dimensions from the plans, elevations and sections.'],
      figures: views.map((v) => ({ ref: v.ref, caption: `${v.caption} (not to scale)` })),
    });
  if (parts.has('plans')) {
    const tags = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => [
      ...es.flatMap((o) => {
        const p = o.kind === 'opening' && o.levelId === levelId ? openingPlacement(o, openingHost(d, o)) : null;
        if (!p) return [];
        // the same distance from the wall on paper at any scale
        const at = P(p.center.x, p.center.y);
        return badge({ x: at.x + p.normal.x * 5, y: at.y + p.normal.y * 5 }, marks.get(o.id)!, INK);
      }),
      ...(parts.has('elevations') ? sectionLines(d, P, sheetRoom(paper)) : []),
    ];
    // the mark of each removed wall, on its dashed line
    const cuts = designSteelCuts(d);
    const removed = (levelId: string, P: (x: number, y: number) => Pt): Prim[] =>
      snap.structural.filter((x) => x.kind === 'removal' && x.levelId === levelId).flatMap((x) => {
        const piece = cuts.find((c) => c.ownerId === x.id)!.pieces[0]!;
        const [id, face] = piece.wall.split('|') as [string, string];
        const r = containerRect(d.entities[id] as ContainerEntity);
        const mid = (piece.rect.from + piece.rect.to) / 2;
        const low = face[1] === '-';
        return badge(face[0] === 'y' ? P(mid, low ? r.minY : r.maxY) : P(low ? r.minX : r.maxX, mid), x.mark, INK);
      });
    const layout = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] =>
      containers.filter((c) => c.levelId === levelId).flatMap((c) => {
        const r = containerRect(c);
        const m = P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
        return [text(m.x, m.y - 0.4, cNo.get(c.id)!, 3.2, 'middle', true), text(m.x, m.y + 3.6, containerLabel(c), 1.6)];
      });
    // the container layout: the boxes and the walls removed between them, without the rooms
    const bare: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind === 'container' || e.kind === 'join')) };
    sections.push({
      heading: BUILD_PLAN_PARTS.plans,
      pageBreak: true,
      paragraphs: ['Marks: C containers, D doors, W windows, O cut-outs, IW interior walls, S openings in container steel, CY courtyards, P plumbing fixtures; three figures, such as 101, are rooms. The same marks are used on every sheet and in every schedule.', `The plans are ${paper.label}. ${chosen ? 'Print them at 100% on that size: their scale is right then.' : `Printed on ${d.units === 'metric' ? 'A3' : '17 × 11 in'} paper they are at exactly half their scale.`} ${split ? 'Enlarged parts follow, with match lines that name the sheet where the drawing goes on; dimensions are on the whole plan. ' : ''}The other drawings are to scale on ${d.units === 'metric' ? 'A3' : '17 × 11 in'} paper at 100%.`],
      figures: [
        // what stands round the home is on a sheet of its own, so that it does not make the plans smaller
        ...(es.some(isSite) ? [figure('site', planSheet(d, d.levels[0]!.id, { ...plan, site: true, openingDims: false, paper: bestSheet(designExtents(d), wide, d.units, LETTERS), extents: designExtents(d), date, sheetNumber: 'A-001', title: 'Site plan, conceptual', furniture: 'none' }))] : []),
        ...levels.flatMap((l) => [
        figure(`plan-${l.n}`, (planSheet(d, l.id, { ...plan, paper, labels: planLabels(d, i.precision), clear: 4, extents, date, sheetNumber: `A-${101 + l.n}`, overlay: tags(l.id) }))),
        figure(`layout-${l.n}`, (planSheet(bare, l.id, { ...plan, openingDims: false, paper, extents, date, sheetNumber: `S-${101 + l.n}`, title: 'Container layout and walls removed', overlay: (P) => [...layout(l.id)(P), ...removed(l.id, P)] }))),
        ...enlarged('plan', 'A', l, 'Enlarged floor plan', { labels: planLabels(d, i.precision), overlay: tags(l.id) }),
        ]),
      ],
    });
    sections.push(...measured(snap, d, len));
  }
  if (parts.has('foundation') && containers.length) foundation();
  if (parts.has('roof') && containers.length) sections.push({ ...roofSection(d, cNo, len, BUILD_PLAN_PARTS.roof), figures: [figure('roof', roofSheet(d, cNo, snap.courtyards, date, 'A-151'))] });
  if (parts.has('elevations') && containers.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.elevations,
      pageBreak: true,
      paragraphs: [
        'The home from outside on each side, and cut through along lines A and B of the floor plans. Heights are from the underside of the lowest containers: the ground, foundation and finished grade are not in the design. Planting, paths and fences are left out.',
        'The sections show what the cut goes through, in black and grey, and nothing behind it. Stairs are dashed; the opening in the floor above them is not drawn. Decks and roofs are outlines at a drawn thickness, and a pitched roof has the slope drawn in 3D; their structure is not designed here.',
      ],
      figures: [...elevationSheets(d, marks, date).map((s, n) => figure(`elevation-${n}`, s)), figure('sections', sectionSheet(d, i.rooms, date))],
    });
  if (parts.has('containers') && containers.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.containers,
      pageBreak: true,
      paragraphs: [
        'Each container seen from outside. White: steel cut away. Sill: the height of its bottom edge above the floor. Dashed outline: a wall removed between two containers. Heights are from the container floor (dashed line). Cuts and removed walls weaken a container: an engineer must design the framing before any steel is cut.',
        'Sizes are of the design’s openings. Take the rough opening from the door or window ordered before cutting.',
      ],
      figures: containers.map((c, n) => figure(`container-${n}`, containerElevation(d, c, cNo.get(c.id)!, marks, cNo, `A-${301 + n}`, date, sNo, i.precision))),
      table: {
        columns: [col('m', 'Mark', 6), col('t', 'Container', 30), col('l', 'Floor', 12), col('s', 'Outside size (length × width × height)', 40), col('n', 'Openings cut', 10, 'number')],
        rows: containers.map((c) => {
          const s = containerDims(c);
          return [cNo.get(c.id)!, containerLabel(c), levelName.get(c.levelId) ?? '', `${len(s.lengthMm)} × ${len(s.widthMm)} × ${len(s.heightMm)}`, es.filter((o) => o.kind === 'opening' && o.hostId === c.id).length];
        }),
      },
    });
  if (parts.has('containers') && snap.structural.length) sections.push(...steelSections(snap, levelName, len));
  if (parts.has('framing') && walls.length) {
    const wallAt = (w: WallEntity) => {
      const at = (x: number, y: number) => `${from('x', x)} E, ${from('y', y)} S`;
      return `${at(w.x1, w.y1)} to ${at(w.x2, w.y2)}`;
    };
    const framed = walls.map((w) => wallFraming(d, w, wNo.get(w.id)!));
    sections.push({
      heading: BUILD_PLAN_PARTS.framing,
      pageBreak: true,
      paragraphs: ['Typical framing of walls that carry no load. Header and fixing sizes are not designed here. The takeoff counts studs by its own assembly, so its total can differ from these drawings.'],
      table: {
        columns: [col('m', 'Wall', 7), col('l', 'Floor', 12), col('t', 'Type', 24), col('at', 'Centre line, from the building datum', 34), col('len', 'Length', 12), col('h', 'Height', 12), col('s', 'Full studs', 9, 'number'), col('j', 'Studs beside openings', 11, 'number'), col('c', 'Short studs', 9, 'number')],
        rows: framed.map((f) => [f.mark, levelName.get(f.wall.levelId) ?? '', WALL_DEFS[f.wall.type].label, wallAt(f.wall), len(f.lengthMm), len(f.heightMm), f.studs, f.jacks, f.cripples]),
      },
      figures: framingSheets(d, framed, marks, date).map((s, n) => figure(`framing-${n}`, s)),
    });
  }
  if (parts.has('electrical')) electrical();
  let water: PlumbingPlan | null = null;
  if (parts.has('plumbing')) plumbing();
  if (parts.has('hvac')) hvac();
  if (parts.has('hvac') && containers.length) {
    const seen = designFacts(d);
    const shade = shadeSection(d, seen, marks, 'What shades the glass');
    sections.push(lightSection(d, seen, 'Light, air and sun'), ...(shade ? [shade] : []));
  }

  if (parts.has('schedules')) {
    const productOf = (id: string) => {
      const p = Object.values(d.selections ?? {}).find((s) => s.entityId === id && s.slot === 'main')?.product;
      return p ? [p.manufacturer, p.model ?? p.name].filter(Boolean).join(' ') : 'not chosen';
    };
    const openings = [...snap.openings].sort((a, b) => a.mark.localeCompare(b.mark, 'en', { numeric: true }));
    sections.push({
      heading: BUILD_PLAN_PARTS.schedules,
      pageBreak: true,
      paragraphs: ['Position: along the wall from the corner or end named, facing a container wall from outside, to the near edge and to the middle of the opening. Bottom and top are above the container floor.', 'Sizes are of the unit. The rough opening is the one the maker of the chosen product publishes; until a product is chosen it is not known. The clear opening, which decides whether a window or door counts as a way out, is not known either.'],
      table: {
        columns: [col('m', 'Mark', 6), col('t', 'Door, window or cut-out', 24), col('l', 'Floor', 11), col('w', 'In', 6), col('p', 'Measured from', 20), col('a', 'Near edge', 11), col('c', 'Middle', 11), col('s', 'Width × height', 20), col('h', 'Bottom', 10), col('q', 'Top', 10), col('r', 'Rough opening', 20), col('b', 'Product', 20)],
        rows: openings.map((o) => [o.mark, OPENING_DEFS[o.type].label, levelName.get(o.levelId) ?? '', o.hostId ? (cNo.get(o.hostId) ?? wNo.get(o.hostId) ?? '') : 'not on a wall', o.datum.replace(/^[^,]*, /, ''), o.hostId ? len(o.from.near) : '—', o.hostId ? len(o.from.centre) : '—', `${len(o.widthMm)} × ${len(o.heightMm)}`, len(o.sillMm), len(o.headMm), o.type === 'cutout' ? 'as drawn' : o.rough ? `${len(o.rough.widthMm)} × ${len(o.rough.heightMm)}` : 'Missing: choose a product', o.type === 'cutout' ? '—' : productOf(o.id)]),
      },
    });
    if (snap.rooms.length)
      sections.push({
        heading: 'Rooms',
        level: 2,
        paragraphs: [`${FINISH_NOTE[snap.finishBasis]} Width runs east to west, depth north to south. Ceilings are measured before beams, ducts and dropped ceilings, which are not in it.`],
        table: {
          columns: [col('m', 'Mark', 6), col('r', 'Room', 24), col('b', 'Name from', 14), col('l', 'Floor', 11), col('a', 'Finished floor', 13), col('i', 'Inside the steel', 13), col('s', 'Width × depth between finishes', 26), col('n', 'Narrowest', 11), col('h', 'Ceiling', 11)],
          rows: snap.rooms.map((r) => [r.mark, r.name, ROOM_BASIS[r.basis], levelName.get(r.levelId) ?? '', formatArea(r.usableMm2, d.units), formatArea(r.rawMm2, d.units), roomSize(r, len), r.narrowMm ? len(r.narrowMm) : '—', len(r.ceilingMm)]),
        },
      });
    const zoned = snap.rooms.filter((r) => r.zones.some((z) => z.use !== 'unassigned'));
    if (zoned.length)
      sections.push({
        heading: 'Areas within open rooms',
        level: 2,
        paragraphs: ['An open room over several containers, by container and by what stands in it. These areas are part of the room above, not in addition to it; the strips where walls were removed belong to the room only.'],
        table: { columns: [col('m', 'Room', 24), col('c', 'Container', 10), col('u', 'Used as', 20), col('a', 'Finished floor', 14)], rows: zoned.flatMap((r) => r.zones.map((z) => [`${r.mark} ${r.name}`, cNo.get(z.containerId) ?? '', z.use === 'unassigned' ? 'Not known' : USE_LABELS[z.use], formatArea(z.areaMm2, d.units)])) },
      });
    const open = snap.rooms.flatMap((r) => (r.floor && (r.floor.halls.length || r.floor.zones.length > 1) && r.zones.length ? [{ r, f: r.floor }] : []));
    if (open.length)
      sections.push({
        heading: 'How the floor of open rooms is used',
        level: 2,
        paragraphs: ['Worked out from what stands in the room and how wide the floor is, with the furniture as drawn. No wall is meant where one part ends. The parts add up to the finished floor of the room, before openings for stairs. A place for an activity takes in the floor within reach of its furniture; a hall is free floor at least twice as long as wide, measured to walls and furniture.'],
        table: {
          columns: [col('m', 'Room', 24), col('p', 'Part', 24), col('a', 'Finished floor', 14), col('w', 'Narrowest', 14), col('l', 'Length', 14)],
          rows: open.flatMap(({ r, f }) => {
            const room = `${r.mark} ${r.name}`;
            const rest = ([['Open floor', f.openMm2], ['Corners too narrow to use', f.cornersMm2], ['Under other furniture and stairs', f.otherMm2]] as const).filter(([, a]) => a >= 0.05e6);
            return [
              ...f.zones.map((z) => [room, `${USE_LABELS[z.use]} area`, formatArea(z.areaMm2, d.units), '', '']),
              ...f.halls.map((h) => [room, h.name, formatArea(h.areaMm2, d.units), len(h.widthMm), len(h.lengthMm)]),
              ...rest.map(([label, a]) => [room, label, formatArea(a, d.units), '', '']),
            ];
          }),
        },
      });
    const counts = new Map<string, number>();
    for (const e of es) if (e.kind === 'furniture') counts.set(FURNITURE_DEFS[e.type].label, (counts.get(FURNITURE_DEFS[e.type].label) ?? 0) + 1);
    if (counts.size) sections.push({ heading: 'Fixtures, appliances and furniture', level: 2, table: { columns: [col('i', 'Item', 40), col('n', 'Number', 10, 'number')], rows: [...counts].sort((a, b) => a[0].localeCompare(b[0])) } });
  }

  function hvac() {
    const h = hvacPlan(d);
    if (!h.units.length) {
      sections.push({ heading: BUILD_PLAN_PARTS.hvac, pageBreak: true, paragraphs: ['This design has no heating, cooling or fans. Lay them out (File → Build plans → Lay out heating and cooling), then make the plans again.'] });
      return;
    }
    const drawn = Object.keys(AIR_LABELS).filter((k) => h.runs.some((r) => r.system === k)) as AirSystem[];
    const air = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => {
      const out: Prim[] = h.runs.filter((r) => r.levelId === levelId).map((r) => ({ t: 'poly', pts: r.pts.map((q) => P(q.x, q.y)), closed: false, w: AIR[r.system].w, stroke: AIR[r.system].color, ...(AIR[r.system].dash ? { dash: AIR[r.system].dash } : {}) }));
      for (const u of h.units) {
        if (u.levelId !== levelId) continue;
        // beside its symbol, on the side it faces, never over it
        const e = d.entities[u.id];
        const f = e?.kind !== 'device' ? { x: 0, y: 0 } : deviceDef(e.type).mount === 'wall' || e.type === 'heatPump' ? facing(e.rot) : { x: 1, y: 0 };
        const q = P(u.at.x, u.at.y);
        out.push(...badge({ x: q.x + f.x * 13, y: q.y + f.y * 13 }, u.mark, INK));
      }
      return out;
    };
    const legend = (s: Sheet): Sheet => lineKey(s, drawn.map((k) => ({ label: AIR_LABELS[k].replace(/,.*/, ''), ...AIR[k] })), LETTERS);
    const open = [
      ...(h.unserved.length ? [`${h.unserved.length} room${h.unserved.length === 1 ? ' has' : 's have'} no unit or grille of ${h.unserved.length === 1 ? 'its' : 'their'} own.`] : []),
      ...h.unvented.map((v) => (v.what === 'bathroom' ? `${v.room} (${levelName.get(v.levelId)}): no exhaust fan.` : `${v.room} (${levelName.get(v.levelId)}): no range hood over the stove.`)),
    ];
    sections.push({
      heading: BUILD_PLAN_PARTS.hvac,
      pageBreak: true,
      paragraphs: [HVAC_NOTICE, ...hvacSummary(h), ...(open.length ? [`Open: ${open.join(' ')}`] : [])],
      table: {
        columns: [col('m', 'Mark', 7), col('u', 'Unit', 34), col('l', 'Floor', 12), col('r', 'Room', 22), col('a', 'Room area', 12), col('o', 'Joined to', 10), col('n', 'Run', 12), col('s', 'Size', 20)],
        rows: h.units.map((u) => [u.mark, u.label, levelName.get(u.levelId) ?? '', u.room, u.areaMm2 === null ? '—' : formatArea(u.areaMm2, d.units), u.outdoor ?? '—', u.runMm ? len(u.runMm) : '—', 'By the contractor']),
      },
      figures: levels.filter((l) => h.units.some((u) => u.levelId === l.id)).flatMap((l) => [figure(`hvac-${l.n}`, (legend(planSheet(d, l.id, { ...plan, openingDims: false, clear: 9, paper, extents, date, sheetNumber: `M-${101 + l.n}`, title: 'Heating, cooling and ventilation plan', notice: HVAC_NOTICE, furniture: 'outline', devices: (e) => isHvac(e) || e.type === 'exhaustFan' || e.type === 'thermostat', overlay: air(l.id) })))), ...enlarged('hvac', 'M', l, 'Enlarged heating, cooling and ventilation plan', { clear: 9, notice: HVAC_NOTICE, furniture: 'outline', devices: (e) => isHvac(e) || e.type === 'exhaustFan' || e.type === 'thermostat', overlay: air(l.id) })]),
    });
    hvacDetails(h);
    if (h.totals.length) sections.push({ heading: 'Line set, drain, duct and exhaust lengths', level: 2, paragraphs: ['Measured on the schematic runs, with 10% added for bends. Sizes, insulation and fittings are not designed.'], table: { columns: [col('s', 'Run', 56), col('n', 'Number', 10, 'number'), col('l', 'Length', 16)], rows: h.totals.map((t) => [AIR_LABELS[t.system], h.runs.filter((r) => r.system === t.system).length, len(t.lengthMm)]) } });
  }

  function hvacDetails(h: ReturnType<typeof hvacPlan>) {
    const at = (r: Room) => levelName.get(r.levelId) ?? '';
    if (h.zones.length)
      sections.push({
        heading: 'Rooms heated and cooled',
        level: 2,
        paragraphs: ['A unit or grille serves the room it is in. Air reaches the other rooms only through open doors: with the door closed they are not heated or cooled.'],
        table: { columns: [col('l', 'Floor', 14), col('r', 'Room', 34), col('u', 'Served by', 40)], rows: [...h.zones.map((z) => [at(z.room), z.name, z.marks.join(', ')]), ...h.indirect.map((z) => [at(z.room), z.name, 'No unit of its own'])] },
      });
    if (h.ends.length)
      sections.push({
        heading: 'Where air and condensate leave the building',
        level: 2,
        paragraphs: ['Every run ends on an outside wall. Condensate needs a steady fall, which is not worked out. Distances from windows, doors and other intakes follow from the code and the product.'],
        table: { columns: [col('m', 'Mark', 8), col('w', 'What', 18), col('l', 'Floor', 14), col('s', 'Outside wall', 14), col('n', 'To look at', 44)], rows: h.ends.map((e) => [e.mark, e.what === 'exhaust' ? 'Exhaust air' : 'Condensate', levelName.get(e.levelId) ?? '', e.side, e.what === 'exhaust' && e.nearOpening ? 'Close to a window or door: choose another place' : '-']) },
      });
    const area = (mm2: number) => (mm2 ? formatArea(mm2, d.units) : '-');
    if (h.zones.length)
      sections.push({
        heading: 'What the design gives for a load calculation',
        level: 2,
        paragraphs: [`No load is worked out and no unit is sized: that is ACCA Manual J and Manual S work, and Manual D for ducts, by the contractor. ${d.insulation ? 'The insulation chosen is in the construction sections.' : 'No insulation is chosen yet.'} Not known here: outdoor design temperatures, the values of windows and doors, and air leakage. North is the north of the plan.`],
        table: { columns: [col('r', 'Room', 30), col('a', 'Floor area', 14), col('h', 'Ceiling', 12), col('n', 'Openings north', 14), col('e', 'East', 12), col('s', 'South', 12), col('w', 'West', 12)], rows: loadInputs(d).map((r) => [r.name, formatArea(r.areaMm2, d.units), len(r.ceilingMm), area(r.outsideOpenings.North), area(r.outsideOpenings.East), area(r.outsideOpenings.South), area(r.outsideOpenings.West)]) },
      });
  }

  const report = (s: readonly ConstructionSection[]) => constructionReport({ project: i.project, at: i.at, doc: d, takeoff: i.takeoff, prices: null }, { prices: false, sections: s }).sections;
  if (parts.has('cuts')) {
    const system = d.units === 'metric' ? 'metric' : 'imperial';
    sections.push({ heading: BUILD_PLAN_PARTS.cuts, pageBreak: true, paragraphs: ['Cut the longest pieces first and measure on site before cutting. The number before each line is how many pieces of stock are cut that way.', ...LINEAR_ASSUMPTIONS] });
    for (const item of planLinear(d, i.takeoff, system).items) {
      const r = item.results.find((x) => x.stock.id === item.recommended);
      if (r) sections.push({ heading: `${item.label}: ${r.sticks} pieces of ${r.stock.label}`, level: 2, table: cutTable(d, r) });
    }
    const { surfaces } = boardSurfaces(d, i.takeoff);
    if (surfaces.length) {
      const plan = planSheets(surfaces, SHEET_SIZES.filter((z) => z.system === system));
      const best = plan.results.find((r) => r.size.id === plan.recommended);
      if (best)
        sections.push({
          heading: `Gypsum board: ${best.sheets} sheets of ${best.size.label}`,
          level: 2,
          paragraphs: plan.assumptions,
          table: {
            columns: [col('s', 'Surface', 34), col('z', 'Size', 20), col('n', 'Sheets', 8, 'number'), col('o', 'Hang', 12), col('c', 'Pieces to cut (width × length)', 60)],
            rows: surfaces.map((x) => {
              const c = bestCuts(x, best.size);
              const by = new Map<string, number>();
              for (const q of c.pieces) if (q.cut !== 'whole' || q.ripped) {
                const k = `${len(Math.min(q.w, q.h))} × ${len(Math.max(q.w, q.h))}`;
                by.set(k, (by.get(k) ?? 0) + 1);
              }
              return [x.label, `${len(x.runMm)} × ${len(x.acrossMm)}`, c.sheets, c.orientation, [...by].map(([k, n]) => `${n} of ${k}`).join('; ') || 'whole sheets only'];
            }),
          },
        });
    }
    sections.push(...report(parts.has('schedules') ? ['steel'] : ['openings', 'steel']).map((s): Section => ({ ...s, level: 2 })));
  }
  if (parts.has('materials')) {
    sections.push({ heading: BUILD_PLAN_PARTS.materials, pageBreak: true }, ...report(['takeoff', 'equipment']).map((s): Section => ({ ...s, level: 2 })));
    const wires = electricalMaterials(d);
    if (wires.length) sections.push({ heading: 'Electrical material', level: 2, paragraphs: ['Counted from the electrical plan. Cable is measured along the walls and over the ceiling, with 15% added.'], table: { columns: [col('i', 'Item', 50), col('q', 'Quantity', 10, 'quantity'), col('u', 'Unit', 8)], rows: wires.map((m) => [m.label, m.qty, m.unit]) } });
    const { pipe, fittings } = water ?? plumbingPlan(d);
    if (pipe.length) sections.push({ heading: 'Pipe', level: 2, paragraphs: ['Measured on the schematic runs, with a drop at each supply. Vents are not in these lengths.'], table: pipeTable(pipe) });
    if (fittings.length) sections.push(fittingsTable(fittings));
  }
  if (parts.has('systems')) sections.push({ heading: BUILD_PLAN_PARTS.systems, pageBreak: true }, ...report(['structure', 'welding', 'waterproofing', 'insulation', 'roofing']).map((s): Section => ({ ...s, level: 2 })));
  if (parts.has('steps')) sections.push({ heading: BUILD_PLAN_PARTS.steps, pageBreak: true }, ...report(['engineering', 'checklist']).map((s): Section => ({ ...s, level: 2 })));

  function fittingsTable(fittings: PlumbingPlan['fittings']): Section {
    return {
      heading: 'Fittings and valves',
      level: 2,
      paragraphs: ['Counted from the schematic runs: a turn is an elbow, a branch is a tee, and each fixture has its usual stop valves and trap. Vents, cleanouts, hangers, couplings and reducers are not counted. The plumber’s layout decides the final list.'],
      table: { columns: [col('f', 'Fitting', 34), col('s', 'For', 14), col('z', 'Usual size', 12), col('n', 'Number', 10, 'number')], rows: fittings.map((f) => [FITTING_LABELS[f.kind], SYSTEM[f.system], inches(f.sizeIn), f.qty]) },
    };
  }
  function pipeTable(pipe: PlumbingPlan['pipe']) {
    return { columns: [col('s', 'System', 20), col('d', 'Usual size', 14), col('l', 'Length', 16)], rows: pipe.map((p) => [SYSTEM[p.system], inches(p.sizeIn), len(p.lengthMm)]) };
  }
  function foundation() {
    const sp = supportPlan(d);
    const ground = d.levels[0]!;
    const assumed = sp.basis === 'assumed';
    const status = { assumed: 'ASSUMED: no foundation is chosen in this design. One support under every container corner is drawn, shared where corners meet. The average cost counts the same supports.', entered: 'PRELIMINARY: supports as entered in the foundation design. No engineer’s document is recorded.', documented: `Supports as entered in the foundation design. A document is recorded (${d.foundation?.engineered?.reference ?? 'no reference given'}); the document decides, not this drawing.` }[sp.basis];
    const letter = (n: number): string => (n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26));
    // the sheet is fitted to the ground containers; grid lines start at them, away from the dimensions
    const low = unionRect(containers.filter((c) => c.levelId === ground.id).map(containerRect)) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    // lines closer than this would print on top of each other: they share the bubble of the first
    const spaced = (vs: readonly number[]) => vs.filter((v, n) => n === 0 || v - vs[n - 1]! > 600);
    const [gx, gy] = [spaced(sp.gridX), spaced(sp.gridY)];
    const near = (vs: readonly number[], v: number) => vs.reduce((b, x, n) => (Math.abs(x - v) < Math.abs(vs[b]! - v) ? n : b), 0);
    const entries = utilityEntries(d);
    const overlay = (P: (x: number, y: number) => Pt): Prim[] => [
      ...gx.flatMap((x, n) => { const p = P(x, low.minY); const q = P(x, low.maxY); return [line(p.x, p.y, q.x, q.y + 10, 0.13, '#555', [4, 1, 1, 1]), ...badge({ x: q.x, y: q.y + 13 }, String(n + 1), INK)]; }),
      ...gy.flatMap((y, n) => { const p = P(low.minX, y); const q = P(low.maxX, y); return [line(p.x, p.y, q.x + 10, q.y, 0.13, '#555', [4, 1, 1, 1]), ...badge({ x: q.x + 13, y: q.y }, letter(n), INK)]; }),
      ...sp.points.flatMap((p): Prim[] => {
        const c = P(p.x, p.y);
        const r = p.kind === 'corner' ? 1.5 : 1.1;
        return [{ t: 'poly', pts: [{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y - r }, { x: c.x + r, y: c.y + r }, { x: c.x - r, y: c.y + r }], closed: true, w: 0.35, stroke: INK, fill: '#fff' }, text(c.x + 2.2, c.y - 2, p.mark, 1.8, 'start', true)];
      }),
      ...entries.flatMap((u, n): Prim[] => {
        if (!u.at) return [];
        // water and drain come in at one place: beside each other
        const c = P(u.at.x, u.at.y);
        const same = entries.slice(0, n).filter((q) => q.at && q.at.x === u.at!.x && q.at.y === u.at!.y).length;
        return badge({ x: c.x + same * 9, y: c.y }, UTILITY_MARKS[u.utility], COLD);
      }),
      ...containers.filter((c) => c.levelId === ground.id).map((c) => { const m = P(c.cx, c.cy); return text(m.x, m.y, cNo.get(c.id)!, 3, 'middle', true, '#555'); }),
    ];
    const boxesOnly: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind === 'container')) };
    sections.push({
      heading: BUILD_PLAN_PARTS.foundation,
      pageBreak: true,
      paragraphs: [status, 'Positions come from the containers alone and are measured. Footing or pier size, depth, reinforcement, anchors and soil bearing are not given: the engineer designs them for the site. Site drainage is not drawn.', ...(sp.unplaced ? [`${sp.unplaced} extra support${sp.unplaced === 1 ? ' is' : 's are'} entered by number only and cannot be drawn.`] : [])],
      figures: [figure('foundation', planSheet(boxesOnly, ground.id, { ...plan, openingDims: false, clear: 4, paper, extents: low, date, sheetNumber: 'S-201', title: `Foundation support plan, conceptual${assumed ? ' (assumed)' : ''}`, notice: 'Conceptual: positions only. Sizes, depth, reinforcement and anchors by a licensed engineer.', overlay }))],
    });
    sections.push({
      heading: 'Support points',
      level: 2,
      paragraphs: [`Measured from the north-west outside corner of the lowest containers. System: ${sp.system ? FOUNDATION_LABELS[sp.system] : 'not chosen'}.`],
      table: {
        columns: [col('m', 'Mark', 7), col('g', 'Grid', 9), col('k', 'Under', 26), col('c', 'Containers', 24), col('e', 'East', 14), col('s', 'South', 14), col('z', 'Size and depth', 22)],
        rows: sp.points.map((p) => [p.mark, `${letter(near(gy, p.y))}-${near(gx, p.x) + 1}`, p.kind === 'corner' ? (p.containers.length > 1 ? 'corner castings that meet' : 'corner casting') : 'long side, evenly spaced', p.containers.map((c) => cNo.get(c)).join(', '), from('x', p.x), from('y', p.y), 'By the engineer']),
      },
    });
    if (entries.length)
      sections.push({
        heading: 'Where utilities come in',
        level: 2,
        paragraphs: ['Places for planning, marked on the foundation plan: from the pipes and the panel as drawn, measured from the north-west outside corner of the lowest containers. The utilities and the licensed trades decide the real points.'],
        table: {
          columns: [col('m', 'Mark', 7), col('u', 'Utility', 24), col('e', 'East', 12), col('s', 'South', 12), col('l', 'At the lot', 24), col('o', 'To settle', 46)],
          rows: entries.map((u) => [u.at ? UTILITY_MARKS[u.utility] : '—', UTILITY_LABELS[u.utility], u.at ? len(u.at.x - snap.datum.x) : 'not known', u.at ? len(u.at.y - snap.datum.y) : 'not known', u.lot ?? 'Not entered', u.open]),
        },
      });
    sections.push(siteTable());
  }
  function siteTable(): (typeof sections)[number] {
    const c = d.conditions ?? {};
    const open = CONDITION_IDS.filter((id) => !c[id]).length;
    const files = conditionFiles(c);
    return {
      heading: 'Conditions at the site',
      level: 2,
      paragraphs: [`As entered in this design; the program looks none of it up and derives no size from it. ${open} of ${CONDITION_IDS.length} are not entered. The engineer and the building department decide the values to design for.`, ...conditionProblems(c), ...(files.length ? [`Files attached to this design, to hand over with these plans: ${files.map((f, n) => `${n + 1}. ${f.name} (${Math.max(1, Math.round(f.bytes / 1024))} KB, fingerprint ${f.sha256.slice(0, 12)})`).join('; ')}. The program does not read them.`] : [])],
      table: {
        columns: [col('g', 'Subject', 20), col('k', 'Condition', 28), col('v', 'Entered', 30), col('s', 'Source', 36)],
        rows: CONDITION_IDS.map((id) => [CONDITION_GROUPS[CONDITIONS[id].group], CONDITIONS[id].label, c[id] ? conditionText(id, c[id]) : 'Not entered', c[id] ? [CONDITION_SOURCE_LABELS[c[id].source], c[id].reference, c[id].file && `file ${files.findIndex((f) => f.sha256 === c[id]!.file!.sha256) + 1}`].filter(Boolean).join(': ') : '']),
      },
    };
  }
  function electrical() {
    const devices = es.flatMap((e) => (e.kind === 'device' && (!isHvac(e) || e.circuit) ? [e] : []));
    if (!devices.some((e) => !isHvac(e))) {
      sections.push({ heading: BUILD_PLAN_PARTS.electrical, pageBreak: true, paragraphs: ['This design has no outlets, switches or lights. Lay them out (File → Build plans → Lay out electrical), then make the plans again.'] });
      return;
    }
    const cs = circuits(d);
    const guard = circuitProtection(d, cs);
    const no = new Map(cs.map((c, n) => [c.name, n + 1]));
    sections.push({
      heading: BUILD_PLAN_PARTS.electrical,
      pageBreak: true,
      paragraphs: [ELECTRICAL_NOTICE, `Planning layout: outlets at most ${len(ELECTRICAL_PLAN.outletSpacing)} apart along a wall. The small number beside a device is its circuit in the panel schedule. Symbols that would cover each other are drawn a little apart: do not measure from a symbol.`],
      figures: [figure('electrical-key', electricalLegend(d, (Object.keys(DEVICE_DEFS) as DeviceType[]).filter((t) => devices.some((e) => e.type === t)), date)), ...levels.flatMap((l) => [figure(`electrical-${l.n}`, (planSheet(d, l.id, { ...plan, openingDims: false, clear: 9, paper, extents, date, sheetNumber: `E-${101 + l.n}`, title: 'Electrical plan', notice: ELECTRICAL_NOTICE, furniture: 'outline', devices: (e) => !isHvac(e) || !!e.circuit, deviceMarks: (e) => (e.circuit && no.has(e.circuit) ? String(no.get(e.circuit)) : undefined) }))), ...enlarged('electrical', 'E', l, 'Enlarged electrical plan', { notice: ELECTRICAL_NOTICE, furniture: 'outline', devices: (e) => !isHvac(e) || !!e.circuit, deviceMarks: (e) => (e.circuit && no.has(e.circuit) ? String(no.get(e.circuit)) : undefined) })])],
    });
    sections.push({
      heading: 'Panel schedule',
      level: 2,
      paragraphs: [`${cs.length} circuits, ${breakerSpaces(cs)} breaker spaces. The electrician sizes the panel and the service from a load calculation, and decides where ground-fault and arc-fault protection is needed: the column “Protection to decide” says where the devices are, not what the code asks for. Cable lengths follow a schematic route with 15% added: they are for budgeting, not for cutting.`],
      table: {
        columns: [col('n', 'No.', 5, 'number'), col('c', 'Circuit', 28), col('b', 'Breaker', 14), col('w', 'Usual cable (copper)', 16), col('d', 'Devices', 38), col('p', 'Protection to decide', 24), col('l', 'Cable', 12)],
        rows: cs.map((c, n) => {
          const g = guard.get(c.name)!;
          const by = new Map<string, number>();
          for (const e of c.devices) by.set(deviceDef(e.type).label, (by.get(deviceDef(e.type).label) ?? 0) + 1);
          return [n + 1, c.name, `${c.amps} A, ${c.poles === 2 ? '240 V' : '120 V'}`, c.cable, [...by].map(([k, q]) => `${q} ${k.toLowerCase()}`).join(', '), [...(g.ground.length ? [`ground fault: ${g.ground.map((p) => PROTECTION_PLACES[p]).join(', ')}`] : []), ...(g.arc ? ['arc fault: rooms'] : [])].join('; ') || '-', `about ${len(Math.round(c.cableMm / 304.8) * 304.8)}`];
        }),
      },
    });
    sections.push({
      heading: 'Load inventory',
      level: 2,
      paragraphs: [`What the electrician’s load calculation has to take in, for ${Math.round(designSnapshot(d).rooms.reduce((s, r) => s + r.usableMm2, 0) / 92903.04).toLocaleString('en-US')} sq ft of finished floor. This is not a load calculation: no ratings are entered, so none are given and the service is not sized.`],
      table: {
        columns: [col('c', 'Circuit', 30), col('w', 'What it feeds', 44), col('q', 'Count', 8, 'number'), col('v', 'Voltage', 10), col('r', 'Rating', 30)],
        rows: loadInventory(d, cs).map((x) => [x.circuit, x.what, x.count, `${x.volts} V`, x.plate ? 'Not entered: from the data plate' : 'By the method of the code']),
      },
    });
    const gear = equipment(d);
    if (gear.length)
      sections.push({
        heading: 'Equipment and its connections',
        level: 2,
        paragraphs: ['Every appliance and unit on the plans. No product is chosen in this design, so no rating is given: voltage, breaker and the free space around it have to be compared with the data plate and instructions of each one. “To settle” is what is open besides that. “Electric” is only said of what comes in no other kind, or was chosen.'],
        table: {
          columns: [col('e', 'Equipment', 26), col('r', 'Where', 20), col('g', 'Energy', 11), col('s', 'Circuit drawn', 24), col('w', 'Water', 14), col('a', 'Air', 18), col('o', 'To settle', 54)],
          rows: gear.map((q) => [q.label, `${q.place}${levels.length > 1 ? `, ${levelName.get(q.levelId) ?? ''}` : ''}`, energyLabel(q.energy), q.supply ? `${q.supply.circuit}, ${q.supply.amps} A, ${q.supply.volts} V` : 'none', q.water.join(', ') || '—', q.air ?? '—', q.open.join('; ') || 'The product']),
        },
      });
    const loose = openCircuits(d);
    if (loose.length)
      sections.push({
        heading: 'Not in the panel schedule yet',
        level: 2,
        paragraphs: ['These are on the plans and have no circuit. The breaker spaces above do not include them.'],
        table: { columns: [col('d', 'Device', 40), col('l', 'Floor', 14), col('w', 'What is missing', 60)], rows: loose.map(({ device: e, why }) => [deviceDef(e.type).label, levelName.get(e.levelId) ?? '', why === 'product' ? d.energy?.water ? `The product (${ENERGIES[d.energy.water].toLowerCase()}, as chosen): its supply follows from its data plate` : 'The product: electric or gas, its breaker, wire and vent follow from its data plate' : 'A circuit: choose one in its properties, or lay out electrical again']) },
      });
  }
  function plumbing() {
    const w = (water = plumbingPlan(d));
    if (!w.fixtures.length) {
      sections.push({ heading: BUILD_PLAN_PARTS.plumbing, pageBreak: true, paragraphs: ['This design has no fixtures that need water or a drain.'] });
      return;
    }
    const ground = w.fixtures[0]!.levelId;
    const reach = servicePoints(d, w);
    const pipes = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => {
      const out: Prim[] = [];
      for (const r of w.runs) if (r.levelId === levelId) out.push({ t: 'poly', pts: r.pts.map((q) => P(q.x, q.y)), closed: false, w: r.system === 'drain' ? 0.5 : 0.35, stroke: PIPE[r.system], ...(r.outdoorsMm ? { dash: [0.6, 0.9] } : r.system === 'hot' ? { dash: [2, 1] } : {}) });
      for (const f of w.fixtures) if (f.levelId === levelId) out.push(...badge(P(f.at.x, f.at.y), f.mark, INK));
      if (w.service && levelId === ground) {
        const p = P(w.service.x, w.service.y);
        out.push(...badge(p, 'IN', COLD));
      }
      // valves and cleanouts stand beside the marks that are there, with a line to their place
      const marks = [...w.fixtures.filter((f) => f.levelId === levelId).map((f) => P(f.at.x, f.at.y)), ...(w.service && levelId === ground ? [P(w.service.x, w.service.y)] : [])];
      for (const r of reach) {
        if (r.levelId !== levelId || r.kind === 'filter') continue;
        const p = P(r.at.x, r.at.y);
        const at = [8, 12, 16].flatMap((far) => Array.from({ length: 8 }, (_, k) => ({ x: p.x + Math.cos((k * Math.PI) / 4) * far, y: p.y + Math.sin((k * Math.PI) / 4) * far }))).find((q) => marks.every((m) => Math.hypot(m.x - q.x, m.y - q.y) > 7)) ?? p;
        marks.push(at);
        const color = r.kind === 'shutoff' ? COLD : WASTE;
        out.unshift({ t: 'poly', pts: [p, at], closed: false, w: 0.18, stroke: color });
        out.push(...badge(at, r.mark, color));
      }
      return out;
    };
    const legend = (s: Sheet): Sheet => lineKey(s, [...(['cold', 'hot', 'drain'] as const).map((k) => ({ label: SYSTEM[k], w: k === 'drain' ? 0.5 : 0.35, color: PIPE[k], dash: k === 'hot' ? [2, 1] : undefined })), { label: 'IN: water in and drain out, place to be confirmed' }, { label: 'V: shut-off valve   C: drain cleanout, places proposed' }], LETTERS);
    sections.push({
      heading: BUILD_PLAN_PARTS.plumbing,
      pageBreak: true,
      paragraphs: [PLUMBING_NOTICE, ...(w.noHeater ? ['No water heater is drawn in this design: add one so the hot water runs start at it.'] : [])],
      table: {
        columns: [col('m', 'Mark', 6), col('f', 'Fixture', 26), col('l', 'Floor', 12), col('c', 'Cold', 7), col('h', 'Hot', 7), col('d', 'Usual drain', 12), col('n', 'Note', 40)],
        rows: w.fixtures.map((f) => [f.mark, f.label, levelName.get(f.levelId) ?? '', f.cold ? 'yes' : '—', f.hot ? 'yes' : '—', f.drainIn ? inches(f.drainIn) : '—', f.note ?? '']),
      },
      figures: levels.filter((l) => w.fixtures.some((f) => f.levelId === l.id)).flatMap((l) => [figure(`plumbing-${l.n}`, (legend(planSheet(d, l.id, { ...plan, openingDims: false, paper, extents, date, sheetNumber: `P-${101 + l.n}`, title: 'Plumbing plan', notice: PLUMBING_NOTICE, furniture: 'outline', overlay: pipes(l.id) })))), ...enlarged('plumbing', 'P', l, 'Enlarged plumbing plan', { notice: PLUMBING_NOTICE, furniture: 'outline', overlay: pipes(l.id) })]),
    });
    sections.push({
      heading: 'Riser diagrams',
      level: 2,
      paragraphs: ['The same pipes as on the plans, seen at an angle with the floors above each other, not to scale. Water and drains are apart. Vents are not designed: every trap needs one, so each drain is marked. Whether the drains have enough fall is not known: the height of the sewer or septic inlet and of the ground is not in the design.'],
      figures: [figure('riser-supply', riserSheet(d, w, 'supply', date, 'P-201')), figure('riser-drain', riserSheet(d, w, 'drain', date, 'P-202'))],
    });
    const run = (k: 'cold' | 'hot' | 'drain') => {
      const all = w.runs.filter((r) => r.system === k);
      const out = all.reduce((t, r) => t + (r.outdoorsMm ?? 0), 0);
      return { out, home: all.reduce((t, r) => t + r.pts.slice(1).reduce((u, q, n) => u + Math.abs(q.x - r.pts[n]!.x) + Math.abs(q.y - r.pts[n]!.y), 0), 0) - out };
    };
    const outdoors = (['cold', 'hot', 'drain'] as const).some((k) => run(k).out > 300);
    sections.push({
      heading: 'Where the pipes run',
      level: 2,
      paragraphs: [
        `Every run is schematic: its place in the plan is worked out, and for drains the height they need. Runs stay within the outline of the home where there is a way${outdoors ? '; those over open ground are drawn dotted' : ', and here all of them do'}.`,
        ...(w.drain ? [`The longest drain is about ${len(w.drain.longestMm)}. At the usual 1/4 in per foot it falls ${len(w.drain.fallMm)} before it leaves the home.`] : []),
      ],
      table: {
        columns: [col('s', 'System', 14), col('h', 'Within the home', 16), col('o', 'Over open ground', 16), col('u', 'To settle', 76)],
        rows: (['cold', 'hot', 'drain'] as const).filter((k) => w.runs.some((r) => r.system === k)).map((k) => {
          const r = run(k);
          return [SYSTEM[k], len(r.home), r.out > 300 ? len(r.out) : 'none', [k === 'drain' ? 'below the floor or in it; height and slope; vents; cleanouts; where it passes steel rails and supports' : 'in walls, floor or ceiling; insulation; where it passes steel', ...(r.out > 300 ? ['depth and protection from frost outdoors'] : [])].join('; ')];
        }),
      },
    });
    const falls = w.runs.filter((r) => r.system === 'drain' && r.belowMm);
    if (falls.length)
      sections.push({
        heading: 'Heights of the drains',
        level: 2,
        paragraphs: [`From the bottom of the pipe up to the steel frame of its floor, at 1/4 in per foot. ${drainSpace(d, w, len)?.text ?? ''} A floor above needs this height below its frame too: a lowered ceiling, or a wall for the drain. Rails, joists and supports on the way, vents and cleanouts are for the plumber and the engineer.`],
        table: {
          columns: [col('f', 'To fixture', 12), col('l', 'Floor', 14), col('z', 'Usual size', 12), col('s', 'Length', 14), col('a', 'Below the frame at the fixture', 22), col('b', 'Below the frame where it joins', 22)],
          rows: [...falls].sort((a, b) => (a.fixture ?? '').localeCompare(b.fixture ?? '', 'en', { numeric: true })).map((r) => [r.fixture ?? '', levelName.get(r.levelId) ?? '', inches(r.sizeIn), len(r.pts.slice(1).reduce((u, q, n) => u + Math.abs(q.x - r.pts[n]!.x) + Math.abs(q.y - r.pts[n]!.y), 0)), len(r.belowMm!.to), len(r.belowMm!.from)]),
        },
      });
    const crossings = pipeCrossings(w);
    if (crossings.length) {
      const drains = [...new Set(crossings.map((c) => `${c.levelId}|${c.drain ?? ''}`))].map((k) => crossings.filter((c) => `${c.levelId}|${c.drain ?? ''}` === k));
      const under = crossings.filter((c) => c.passes === 'under').length;
      sections.push({
        heading: 'Where water pipes cross drains',
        level: 2,
        paragraphs: [`Both hung under the steel frame of their floor. A drain falls on its way out, so a water pipe passes over it once there is room, and under it before that. Here ${!under ? (crossings.length === 1 ? 'the one crossing goes over' : `all ${crossings.length} crossings go over`) : `${crossings.length - under} of ${crossings.length} crossings go over and ${under} under`}. Counted with ${len(WATER_INSULATION_MM)} of insulation around the water pipe and ${len(CROSSING_GAP_MM)} between the two, planning values of this program. The plumber may choose other heights, or run the water in the walls.`],
        table: {
          columns: [col('f', 'Drain to fixture', 16), col('l', 'Floor', 14), col('n', 'Crossings', 10, 'number'), col('o', 'Water passes', 20), col('d', 'Lowest point of the drain there', 26), col('w', 'Lowest point of the water pipe', 26)],
          rows: drains.sort((a, b) => (a[0]!.drain ?? '').localeCompare(b[0]!.drain ?? '', 'en', { numeric: true })).map((c) => {
            const u = c.filter((x) => x.passes === 'under').length;
            return [c[0]!.drain ?? '', levelName.get(c[0]!.levelId) ?? '', c.length, !u ? 'over the drain' : u === c.length ? 'under the drain' : `${c.length - u} over, ${u} under`, `${len(Math.max(...c.map((x) => x.drainBottomMm)))} below the frame`, `${len(Math.max(...c.map((x) => x.waterBottomMm)))} below the frame`];
          }),
        },
      });
    }
    if (reach.length)
      sections.push({
        heading: 'Places to keep reachable',
        level: 2,
        paragraphs: ['What somebody has to get at once walls and cabinets are up. V and C are on the plumbing plans; a filter is at its unit. The places are proposed by this program from the runs that are drawn: the plumber, the code and the product instructions decide where and how many. The meters are where the utilities put them and are not drawn.'],
        table: {
          columns: [col('m', 'Mark', 7), col('k', 'Kind', 16), col('w', 'What', 44), col('l', 'Floor', 14), col('r', 'To keep', 56)],
          rows: reach.map((r) => [r.mark, SERVICE_POINT_LABELS[r.kind], r.what, levelName.get(r.levelId) ?? '', r.keep]),
        },
      });
    sections.push({ heading: 'Pipe lengths', level: 2, table: pipeTable(w.pipe) });
    sections.push(fittingsTable(w.fittings));
  }

  const maker = makerLabel(i.project);
  for (const [k, s] of sheets) sheets.set(k, stampMaker(s, maker, i.project.revision));
  return {
    sheets,
    views,
    doc: {
      title: 'Build plans',
      subtitle: i.project.name,
      meta: [
        ['Design', i.project.name],
        ['Revision', String(i.project.revision)],
        ['Date', date],
        ...stateLines(state),
        ['Containers', `${containers.length} on ${levels.length} floor${levels.length === 1 ? '' : 's'}`],
        ...(cost?.rows.length ? [['Estimated cost', `${about(cost.totalCents)}, range ${about(cost.lowCents)} to ${about(cost.highCents)}. Published averages, not a quote; see what is not in it`] as [string, string]] : []),
        ['Drawing sheets', String(sheets.size)],
        ['Made with', maker],
      ],
      cover: { notice: `${DRAWING_NOTICE} The structural, electrical, plumbing and HVAC work must be designed and approved by licensed professionals, and permits obtained, before anything is built or cut.` },
      contents: true,
      sections,
      footer: `Preliminary build plans made with ${maker}. Not engineering, not a permit approval.`,
    },
  };
}
