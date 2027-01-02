/**
 * Build plans (owner request 2026-12-22: "a full pdf of what all is needed, technical diagrams, cut
 * lists, sizes, electrical, plumbing … full build plans"): every drawing, schedule and list of one
 * design in one set, with an estimated cost (costs.ts). Drawings are vector sheets to scale; the rest are tables.
 *
 * All of it is preliminary and says so: engineering, electrical and plumbing design and the permit
 * are for licensed professionals.
 */
import { ceilingPlan } from './ceilings.js';
import { roomSpans, spanLines } from './roomspans.js';
import { MAJOR_OPENING_MM, steelMeasure, wholeWalls, type SteelMeasure } from './checks/steel.js';
import { cutKey, boardParts, stickParts } from './cutsheet.js';
import { drainSpace } from './checks/drain-space.js';
import { UTILITY_LABELS, UTILITY_MARKS, utilityEntries,
  AIR_LABELS,
  ELECTRICAL_NOTICE,
  GYPSUM_ITEM,
  ELECTRICAL_PLAN,
  FITTING_LABELS,
  HVAC_NOTICE,
  LINEAR_ASSUMPTIONS,
  PLUMBING_NOTICE,
  SHEET_SIZES,
  type SizeResult,
  cutAll,
  sheetsAtHand,
  boardSurfaces,
  floorSheetPlan,
  breakerSpaces,
  circuits,
  designSnapshot,
  designSteelCuts,
  HEADER_MM,
  STUD_MM,
  wallFrame,
  electricalMaterials,
  PROTECTION_PLACES,
  circuitProtection,
  loadInventory,
  hvacPlan,
  longestLineSet,
  hvacSummary,
  loadInputs,
  isHvac,
  energyLabel,
  equipment,
  openCircuits,
  planLinear,
  planLabels,
  planSheets,
  plumbingPlan, pipeCrossings, CROSSING_GAP_MM, WATER_INSULATION_MM,
  printed,
  projectEstimate,
  roomSize,
  supportPlan,
  USE_LABELS,
  floorClasses,
  type SnapRoom,
  type SnapZone,
  type AirSystem,
  type AreaKey,
  type PriceBook,
  type PlumbingPlan,
  type Snapshot,
  type StockResult,
  SERVICE_POINT_LABELS,
  servicePoints,
  hotWaits,
  turnings,
  noiseSources,
  turnName,
  COMPASS,
  energyYear,
  steelTemps,
  dampRooms,
  freshAirNeed,
  FRESH_AIR,
  FRESH_AIR_SOURCE,
  INSIDE_F,
  loadEstimate,
  LOAD_METHOD,
  ventGroups,
  FLOW_GPM,
  WAIT_GAL,
  wiringRuns,
  AIR_STATES,
  AIR_STATE_LABELS,
  AIR_STATE_NOTES,
  servedFloor,
  CROSSING_SERVICES,
  CROSSING_SIDES,
  crossingBook,
  crossingPlace,
} from '@contain3r/engine';
import { CROSSING_STATES, lotArea, inText, counted, ROOM_AIR, DEFAULT_PRECISION, ROOM_SORTS, atPrecision, type SpaceUse, ENERGIES, CONDITIONS, CONDITION_GROUPS, CONDITION_IDS, CONDITION_SOURCE_LABELS, conditionFiles, conditionProblems, conditionText, DEVICE_DEFS, FOUNDATION_LABELS, FURNITURE_DEFS, OPENING_DEFS, UNIT_WORKS, clearOf, type OpeningClear, type UnitPaper, WALL_DEFS, containerDims, containerLabel, deviceDef, isPowerDevice, formatArea, formatLength, type ContainerEntity, type Design, type DeviceType, type DrawingPrecision, type WallEntity } from '@contain3r/model/v4';
import { ASSUMED_CEILING_MM, ASSUMED_LINING_MM, containerRect, entityRect, facing, openingHost, openingPlacement, unionRect, wallKey, type Pt, type Room, type Rect, pocketCavity, rectsIntersect, wallObstacle } from '@contain3r/geometry';
import { brokenAtLettering, drawingFaults, type PaperSize, DRAWING_NOTICE, IMPERIAL_SCALES, METRIC_SCALES, PAPER, acrossBoxes, atOne, buildingExtents, chooseFrame, composeSheets, designExtents, deviceSymbol, dimensionString, isSite, keyPlan, lettersFor, magnified, makerLabel, planFoot, planParts, primBox, planSheet, shifted, stampMaker, textWidthMm, upright, wrapMm, type ComposeInput, type Composed, type KeyItem, type Part, type PlanPart, type Prim, type Sheet, type SheetOptions } from '@contain3r/render2d';
import { constructionReport, type ConstructionInput, type ConstructionSection } from './construction.js';
import { designFacts } from './checks/facts.js';
import { designHealth, healthSection } from './checks/health.js';
import { issueSection } from './checks/issues.js';
import { classText, documentClass, openBlockers, readiness, readySection } from './checks/readiness.js';
import { shadeSection } from './checks/shade.js';
import { lightSection } from './checks/surroundings.js';
import { elevationSet, sectionCuts, sectionLines } from './elevations.js';
import { riserPart } from './riser.js';
import { detailNotice, DETAIL_SCALES, detailSections, wallDetails } from './details.js';
import { upgradePlan } from './costing/upgrades.js';
import { layerCosts } from './costing/layers.js';
import { LIFE_SOURCE, lifecycle } from './costing/lifecycle.js';
import { climateWays } from './costing/climate-ways.js';
import { regionOf } from './costs.js';
import { heights, postPlaces, supportText } from './checks/heights.js';
import { PROPERTY_NOTICE, propertyPart, propertySections } from './propertysheet.js';
import { ROOF_NOTICE, roofPart, roofSection, roofJointSection, courtyardSection } from './roofsheet.js';
import { CUT, INK, STEEL, box, floorOf, line, text } from './sheetparts.js';
import { checkSections, type PlanChecks } from './checks/sections.js';
import { exportState, stateLines, stateSections, stateSummary, type ExportState } from './checks/export-state.js';
import { CLASH_NATURES, CLASH_TESTED, CLASH_TESTS, byNature, natureOf } from './checks/clash-kinds.js';
import { CONFLICT_NOTICE, CONFLICT_SEVERITY, conflicts } from './checks/conflicts.js';
import { containerSupplySection, containerValueSection } from './container-value.js';
import { about, costSections, planCost, type PlanCost } from './costs.js';
import { laborOf } from './costing/labor.js';
import { jobMoney } from './costing/job.js';
import { roomCosts } from './costing/rooms.js';
import { briefSections } from './brief.js';
import { ROOM_SHEET_NOTE, insideWalls, wallPart, wallWords, wetRooms } from './roomsheets.js';
import { standingFaults, standingSection, standings } from './checks/standing.js';
import { bathroomsText } from './checks/counts.js';
import { roofAreaSection, shapeSection } from './shape.js';
import { serviceSection } from './service-places.js';
import { networkSections, powerSections } from './systems-sheets.js';
import type { Cell, Column, Figure, ReportDoc, Section } from './doc.js';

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
/** Drawings made when asked for: they show again, for one reader, much of what the full package has already. */
export const EXTRA_PLAN_PARTS = {
  brief: 'The home in short, for its owner',
  dimensions: 'Dimensioned plans: the clear sizes of the rooms',
  ceilings: 'Ceiling plans with lights and switches',
  details: 'Wall, floor edge and ceiling details',
  wetrooms: 'Kitchens, bathrooms and laundries, enlarged',
} as const;
export type BuildPlanPart = keyof typeof BUILD_PLAN_PARTS | keyof typeof EXTRA_PLAN_PARTS;
/** Sets for one reader each. The summary, what is still open and the corrections made are in every one of them. */
export const BUILD_PLAN_PROFILES: Readonly<Record<string, { label: string; parts: readonly BuildPlanPart[] }>> = {
  full: { label: 'Full technical package', parts: Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[] },
  owner: { label: 'Homeowner summary', parts: ['views', 'plans', 'brief'] },
  money: { label: 'Budget and cost estimate', parts: ['costs'] },
  concept: { label: 'Architectural package', parts: ['views', 'plans', 'roof', 'elevations', 'schedules', 'wetrooms'] },
  budget: { label: 'Contractor bidding', parts: ['costs', 'plans', 'elevations', 'electrical', 'plumbing', 'hvac', 'schedules', 'cuts', 'materials'] },
  engineering: { label: 'Engineering coordination', parts: ['plans', 'foundation', 'roof', 'elevations', 'containers', 'framing', 'electrical', 'plumbing', 'hvac', 'systems', 'steps'] },
  structure: { label: 'Structural review', parts: ['plans', 'foundation', 'roof', 'elevations', 'containers', 'framing', 'systems', 'steps'] },
  power: { label: 'Electrical package', parts: ['plans', 'electrical', 'ceilings'] },
  water: { label: 'Plumbing package', parts: ['plans', 'foundation', 'plumbing', 'wetrooms'] },
  air: { label: 'Heating, cooling and ventilation package', parts: ['plans', 'hvac', 'ceilings'] },
  purchasing: { label: 'Material purchasing', parts: ['schedules', 'cuts', 'materials'] },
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

const NTS = 'Not to scale';
/** diagrams: the largest size at which they fit */
const NO_SCALE = Array.from({ length: 60 }, (_, n) => ({ ratio: Math.round(10 * 1.07 ** n * 100) / 100, label: NTS }));
/** paper mm kept round a part of a plan for the marks outside its walls and its match lines */
const AROUND = 16;
/** height of the foot of a sheet of enlarged parts, with its key plan, at lettering size 1 */
const KEY_FOOT = 27;
/** “C1 to C4”, “C1, C3 and C7” */
const listed = (xs: readonly (string | number)[]): string => {
  const no = xs.map((x) => Number(/\d+$/.exec(String(x))?.[0] ?? NaN));
  if (xs.length > 2 && no.every((n, i) => !i || n === no[i - 1]! + 1)) return `${xs[0]} to ${xs.at(-1)}`;
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : String(xs[0] ?? '');
};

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
  intake: { color: COLD, w: 0.5, dash: [2, 1] },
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
function containerSides(d: Design, c: ContainerEntity, mark: string, marks: ReadonlyMap<string, string>, names: ReadonlyMap<string, string>, steel: ReadonlyMap<string, string> = new Map(), precision?: DrawingPrecision): Part {
  const dims = containerDims(c);
  const r = containerRect(c);
  const H = dims.heightMm;
  const floor = floorOf(c);
  const alongX = r.maxX - r.minX >= r.maxY - r.minY;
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
  /** in rows of sides, each with room for its dimensions: numbers may stand beyond its ends */
  const SIDE = 28;
  const drawIn = (rows: (typeof sides)[number][][]) => (k: number): Prim[] => {
  const p: Prim[] = [];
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
    if (xs.length > 2) dimensionString(p, [side.from, side.to], X, baseY + 10, 'x', d.units, { out: 1 });
    dimensionString(p, [0, H], Y, cx - (w * k) / 2 - 5, 'y', d.units);
    p.push(text(cx, Y(H) - 2, side.name, 2.4, 'middle', true));
  };
  const cell = (side: (typeof sides)[number]) => (side.to - side.from) * k + SIDE;
  const wide = Math.max(...rows.map((r) => r.reduce((t, q) => t + cell(q), 0)));
  rows.forEach((r, n) => {
    let x = (wide - r.reduce((t, q) => t + cell(q), 0)) / 2;
    for (const q of r) {
      draw(q, x + cell(q) / 2, 11 + (n + 1) * H * k + n * 23);
      x += cell(q);
    }
  });
  p.push(text(0, 0, `Container ${mark}: ${containerLabel(c)}, sides from outside`, 3, 'start', true));
  return p;
  };
  return {
    id: c.id,
    draw: atOne(drawIn([[...long, ...ends]])),
    other: [atOne(drawIn([[long[0]!, ends[0]!], [long[1]!, ends[1]!]])), atOne(drawIn([[long[0]!], [long[1]!], ends]))],
  };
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
  /** whole studs to buy for it, as the quantities count them before waste */
  buy: number;
  /** pockets that doors slide into, and whether the wall is long enough for each */
  pockets: { id: string; from: number; to: number; fits: boolean }[];
}
/** The typical framing of an interior wall, from the same framing the quantities are counted on. Null where the wall has no framing in the takeoff. */
export function wallFraming(d: Design, wall: WallEntity, mark: string): (Framing & { draw: (X: (v: number) => number, Y: (h: number) => number, marks: ReadonlyMap<string, string>) => Prim[]; stops: number[] }) | null {
  const found = wallFrame(d, wall);
  if (!found) return null;
  const f = found.frame;
  const { lengthMm: len, heightMm: H } = f;
  const wood = found.assembly.lines.some((l) => l.item.startsWith('framing.stud-2x'));
  const of = (role: (typeof f.studs)[number]['role']) => f.studs.filter((x) => x.role === role).length;
  const draw = (X: (v: number) => number, Y: (h: number) => number, marks: ReadonlyMap<string, string>): Prim[] => {
    const out: Prim[] = [box(X(0), Y(0), X(len), Y(H), 0.13)];
    out.push(box(X(0), Y(0), X(len), Y(STUD_MM), 0.18));
    for (let n = 1; n < f.plates; n++) out.push(box(X(0), Y(H - n * STUD_MM), X(len), Y(H - (n - 1) * STUD_MM), 0.18));
    for (const x of f.studs) out.push(box(X(x.x), Y(x.h0), X(x.x + STUD_MM), Y(x.h1), 0.18));
    for (const h of f.openings) {
      if (h.low < 100) out.push(box(X(h.a), Y(0) + 0.2, X(h.b), Y(STUD_MM), 0, CUT)); // the plate is cut out at the door
      if (H - (f.plates - 1) * STUD_MM - h.high > 60) out.push(box(X(Math.max(0, h.from - STUD_MM)), Y(h.high), X(Math.min(len, h.to + STUD_MM)), Y(h.high + HEADER_MM), 0.25, STEEL));
      out.push(text((X(h.a) + X(h.b)) / 2, (Y(h.low) + Y(h.high)) / 2, marks.get(h.id) ?? '', 2, 'middle', true));
      if (h.pocket) {
        const [a, b] = [X(h.pocket.from), X(h.pocket.to)];
        out.push({ t: 'poly', pts: [{ x: a, y: Y(STUD_MM) }, { x: b, y: Y(STUD_MM) }, { x: b, y: Y(h.high) }, { x: a, y: Y(h.high) }], closed: true, w: 0.25, stroke: h.pocket.fits ? INK : '#b91c1c', dash: [1.6, 1] });
        out.push(text((a + b) / 2, (Y(h.low) + Y(h.high)) / 2, h.pocket.fits ? 'pocket' : 'pocket does not fit', 1.6));
      }
    }
    return out;
  };
  const pockets = f.openings.flatMap((h) => (h.pocket ? [{ id: h.id, ...h.pocket }] : []));
  return { wall, mark, lengthMm: len, heightMm: H, spacingMm: f.spacingMm, wood, studs: of('field') + of('king'), cripples: of('short'), jacks: of('jack'), buy: f.buy, pockets, draw, stops: [...new Set([0, ...f.openings.flatMap((h) => [h.a, h.b, ...(h.pocket ? [h.pocket.from, h.pocket.to] : [])]), len])].sort((p, q) => p - q) };
}

/** Walls that end against the pocket of a pocket door: no stud stands there to fasten them to. */
export function wallsAtPockets(d: Design): { door: string; wall: string }[] {
  const es = Object.values(d.entities);
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall');
  const lies = (w: WallEntity) => Math.abs(w.x2 - w.x1) > Math.abs(w.y2 - w.y1);
  return es.flatMap((o) => {
    const host = o.kind === 'opening' && o.hostId !== null ? d.entities[o.hostId] : undefined;
    const cavity = o.kind === 'opening' && host?.kind === 'wall' ? pocketCavity(d, o) : null;
    if (!cavity || host?.kind !== 'wall') return [];
    return walls.filter((w) => w.id !== host.id && w.levelId === host.levelId && lies(w) !== lies(host) && rectsIntersect(cavity.rect, wallObstacle(w, 0))).map((w) => ({ door: o.id, wall: w.id }));
  });
}

/** The elevation of an interior wall. */
const framedWall = (d: Design, w: NonNullable<ReturnType<typeof wallFraming>>, marks: ReadonlyMap<string, string>): Part => ({
  id: w.wall.id,
  draw: atOne((k) => {
    const X = (v: number) => v * k;
    const Y = (h: number) => -h * k;
    const p = w.draw(X, Y, marks);
    dimensionString(p, w.stops, X, 5, 'x', d.units);
    dimensionString(p, [0, w.heightMm], Y, -4, 'y', d.units);
    // its name stands over it, or from its left end where it is wider than the wall
    const mid = Math.max(X(w.lengthMm) / 2, 18);
    p.push(text(mid, Y(w.heightMm) - 5, `${w.mark}: ${WALL_DEFS[w.wall.type].label}`, 2.3, 'middle', true));
    p.push(text(mid, Y(w.heightMm) - 2, `${w.wood ? '2×4 wood studs' : 'Steel studs'} at ${formatLength(w.spacingMm, d.units)} on centre`, 1.7));
    return p;
  }),
});

const badge = (p: Pt, s: string, color: string): Prim[] => {
  const r = 3.3;
  // a long mark in a wider ring, so that it is not written smaller
  const wide = Math.max(1, s.length / 3.1);
  return [{ t: 'poly', pts: Array.from({ length: 16 }, (_, i) => ({ x: p.x + Math.cos((i / 8) * Math.PI) * r * wide, y: p.y + Math.sin((i / 8) * Math.PI) * r })), closed: true, w: 0.18, stroke: color, fill: '#ffffff' }, text(p.x, p.y + 0.9, s, s.length > 3 ? 1.5 : 1.6, 'middle', true, color)];
};

/** cables on the electrical plans: lighter than walls and symbols */
const CABLE = '#55657d';
/** One symbol of each device used, with its name: a key that finds room beside a plan. */
function electricalKey(d: Design, types: readonly DeviceType[]): Part {
  const inRows = (rows: number) => (): Prim[] => {
    const p: Prim[] = [text(0, 0, 'Electrical symbols used on these plans', 2.8, 'start', true)];
    // each column as wide as its longest name needs, so that no name runs into the symbols beside it
    const at: number[] = [5];
    for (let c = 0; (c + 1) * rows < types.length; c++) at.push(at[c]! + Math.max(66, 17 + Math.max(...types.slice(c * rows, (c + 1) * rows).map((t) => textWidthMm(deviceDef(t).label, 2, true)))));
    types.forEach((t, i) => {
      const x = at[Math.floor(i / rows)]!;
      const y = 9 + (i % rows) * 9;
      const k = 0.016;
      for (const q of deviceSymbol({ type: t, cx: 0, cy: 0, rot: 0 })) {
        const to = (v: Pt) => ({ x: x + v.x * k, y: y + v.y * k });
        if (q.t === 'line') p.push(line(to(q.a).x, to(q.a).y, to(q.b).x, to(q.b).y, 0.25, '#b91c1c'));
        else if (q.t === 'text') p.push(text(to(q.p).x, to(q.p).y + 0.6, q.s, 1.7, 'middle', true, '#b91c1c'));
        else p.push({ t: 'poly', pts: Array.from({ length: 20 }, (_, n) => ({ x: to(q.c).x + Math.cos((n / 10) * Math.PI) * q.r * k, y: to(q.c).y + Math.sin((n / 10) * Math.PI) * q.r * k })), closed: true, w: 0.25, stroke: '#b91c1c' });
      }
      const def = deviceDef(t);
      p.push(text(x + 9, y - 0.4, def.label, 2, 'start', true), text(x + 9, y + 2.2, def.mount === 'ceiling' ? 'On the ceiling' : `Middle ${formatLength(def.heightMm, d.units)} above the floor unless noted`, 1.6, 'start'));
    });
    return p;
  };
  const rows = [...new Set([1, 2, 3, 4].map((n) => Math.ceil(types.length / n)))];
  // beside a plan at its own size, on a sheet of its own up to twice that
  const [first, ...rest] = rows.map((n) => (k: number, L: number) => magnified(inRows(n)(), L * Math.max(1, k)));
  return { id: 'key', draw: first!, other: rest };
}

/** fittings that have no number, and why */
const NOT_COUNTED: readonly (readonly [string, string])[] = [
  ['Vent pipe and its fittings', 'Not counted: vents are not drawn'],
  ['Cleanouts', 'Not counted here: places are under “Places to keep reachable”'],
  ['Reducers', 'Not counted: where sizes change is for the plumber'],
  ['Hangers and straps', 'Not counted: spacing is by pipe and code'],
  ['Couplings', 'Unknown until the pipe is chosen: lengths differ'],
  ['Adapters', 'Unknown until pipe and fixtures are chosen'],
];
const cutTable = (d: Design, r: StockResult) => ({
  columns: [col('n', 'Piece', 7), col('c', 'Cut from it, in order', 88), col('l', 'Left over', 12)],
  // pieces used as they come are one line, with how many each place takes; then equal sticks on one line
  rows: [...wholePieces(d, r), ...[...r.cutList.filter((s) => !uncut(s, r)).reduce((m, s) => {
    const k = s.cuts.map((c) => `${formatLength(c.lengthMm, d.units)} (${c.label}${c.part ? `, part ${c.part[0]} of ${c.part[1]}` : ''})`).join(' + ');
    m.set(k, { n: (m.get(k)?.n ?? 0) + 1, left: s.leftoverMm });
    return m;
  }, new Map<string, { n: number; left: number }>())].map(([k, v]) => [`${v.n} ×`, k, formatLength(v.left, d.units)])],
});
const uncut = (s: StockResult['cutList'][number], r: StockResult) => s.cuts.length === 1 && Math.abs(s.cuts[0]!.lengthMm - r.stock.lengthMm) <= 1;
function wholePieces(d: Design, r: StockResult): string[][] {
  const by = new Map<string, number>();
  for (const s of r.cutList) if (uncut(s, r)) by.set(s.cuts[0]!.label, (by.get(s.cuts[0]!.label) ?? 0) + 1);
  const n = [...by.values()].reduce((a, x) => a + x, 0);
  return n ? [[`${n} ×`, `${formatLength(r.stock.lengthMm, d.units)}, no cut: ${[...by].map(([k, m]) => (m > 1 ? `${k} (${m})` : k)).join('; ')}`, formatLength(0, d.units)]] : [];
}

const FINISH_NOTE = {
  'insulation-design': 'Finished sizes are between the finished faces: inside the steel, less the layers of the insulation design.',
  assumed: `Finished sizes are between the finished faces. No insulation design is entered, so a wall lining of ${ASSUMED_LINING_MM} mm (2 1/2 in) and a ceiling of ${ASSUMED_CEILING_MM} mm (1 5/8 in) are ASSUMED.`,
} as const;
const ROOM_BASIS = { user: 'you', inferred: 'suggested by its furniture', none: 'use not said' } as const;
/** a place in a room, not a room of its own */
const PLACE_WORDS: Readonly<Record<SpaceUse, string>> = { ...USE_LABELS, living: 'Living', dining: 'Dining', office: 'Desk', bathroom: 'Bath', bedroom: 'Sleeping', mechanical: 'Equipment' };
const MIXED_ROOMS: ReadonlySet<SpaceUse> = new Set(['unassigned', 'great', 'kitchen', 'dining', 'multi']);
const AREAS: readonly [AreaKey, string, string][] = [
  ['nominalMm2', 'Nominal container area', 'Length × width by name, 40 × 8 ft: the figure containers are sold by'],
  ['groundMm2', 'Ground the building covers', 'All floors seen from above, counted once; courtyards, decks and patios are not in it'],
  ['grossMm2', 'Gross floor area', 'Outside faces of the containers, floor by floor; what overlaps is counted once'],
  ['enclosedMm2', 'Enclosed, inside the steel', 'Interior walls included'],
  ['finishedMm2', 'Finished usable floor', 'All rooms, between the finished faces, less openings over stairs'],
  ['thermalMm2', 'Inside the insulated shell', 'Finished floor of the containers not marked as unheated (the thermal envelope); which rooms a unit serves is below'],
  ['habitableMm2', 'Habitable', 'Part of the finished floor: living, sleeping, eating, cooking and working, without the halls through these rooms'],
  ['circulationMm2', 'Halls, landings and entries', 'Part of the finished floor: these rooms whole, with the stairs, closets and spare floor in them, and the halls through open rooms'],
  ['wetMm2', 'Bathrooms and laundry', 'Part of the finished floor'],
  ['storageMm2', 'Storage and closets', 'Part of the finished floor'],
  ['mechanicalMm2', 'Equipment rooms', 'Part of the finished floor'],
  ['unknownMm2', 'Use not said', 'Part of the finished floor: rooms with no name and nothing in them that says what they are'],
  ['furnishedMm2', 'Under furniture and fixtures', 'Of the finished floor, whatever the room; overlapping pieces once'],
  ['freeMm2', 'Free floor', 'Finished floor with nothing standing on it'],
  ['partitionMm2', 'Interior walls', 'Floor under them'],
  ['shellMm2', 'Steel walls and linings', 'Gross floor area less the floor between the finishes'],
  ['stairVoidMm2', 'Open over stairs', 'Not usable floor'],
  ['courtyardMm2', 'Courtyards', 'Outside, enclosed by containers; not in any area above'],
  ['deckMm2', 'Decks and patios', 'Outside; where two lie over each other the ground is counted once'],
  ['patioMm2', 'Patios', 'Part of decks and patios'],
  ['terraceMm2', 'Roof terraces', 'Part of decks and patios: on the roof of the floor below'],
  ['coveredMm2', 'Under separate roofs', 'Outside, may lie over a deck'],
];
/** One page for a reader with no time: what it is, what it costs and what is open. */
function summary(s: Snapshot, d: Design, state: ExportState, cost: PlanCost | null, kind: string, blockers: ReturnType<typeof openBlockers>): Section {
  const area = (n: number) => formatArea(n, d.units);
  const rooms = (...uses: SpaceUse[]) => s.rooms.filter((r) => uses.includes(r.use));
  const count = (...uses: SpaceUse[]) => {
    const r = rooms(...uses);
    return r.length ? `${r.length}: ${r.map((x) => x.name).join(', ')}` : 'None found in the drawing';
  };
  const left = cost ? cost.excluded.map((x) => inText(x.label)) : [];
  return {
    heading: 'Summary',
    pageBreak: true,
    table: {
      columns: [col('a', 'Subject', 22), col('t', 'In this design', 100)],
      rows: [
        ['Design', `${d.name}: ${s.containers.length} container${s.containers.length === 1 ? '' : 's'}, ${counted(s.levels.filter((l) => l.grossMm2 > 0).length, 'floor')}`],
        ['Kind of document', kind],
        ...blockers.map((b) => [`Open: ${inText(b.label)}`, b.count > 1 ? `${b.count} points. First: ${b.first}` : b.first]),
        ['Bedrooms', count('bedroom', 'guest')],
        ['Bathrooms', bathrooms(s)],
        ['Finished floor', area(s.total.finishedMm2)],
        ['Outside', s.total.courtyardMm2 + s.total.deckMm2 + s.total.coveredMm2 > 0.5 ? [s.total.courtyardMm2 > 0.5 ? `courtyards ${area(s.total.courtyardMm2)}` : '', s.total.deckMm2 > 0.5 ? `decks and patios ${area(s.total.deckMm2)}${s.total.courtyardMm2 > 0.5 ? ' (a deck in a courtyard is in both)' : ''}` : '', s.total.coveredMm2 > 0.5 ? `under separate roofs ${area(s.total.coveredMm2)}` : ''].filter(Boolean).join(', ') : 'Nothing drawn'],
        ...(cost?.rows.length ? [['Estimated cost', `${about(cost.totalCents)}, range ${about(cost.lowCents)} to ${about(cost.highCents)}: published averages, not a quote.${left.length ? ` Not in it: ${left.join('; ')}.` : ''}`]] : []),
        ...stateSummary(state),
      ],
    },
  };
}
const drainName = (r: { fixture?: string; main?: boolean }) => `${r.main ? 'Main drain' : 'Branch'} to ${r.fixture ?? 'a fixture'}`;
/** “2 full, 1 half: Bathroom 1, Half bathroom, Bathroom 2” */
function bathrooms(s: Snapshot): string {
  const list = s.rooms.filter((r) => r.use === 'bathroom');
  return list.length ? `${bathroomsText(s)}: ${list.map((r) => r.name).join(', ')}` : 'None found in the drawing';
}
/** The floor inside the shell by what serves it; nothing is called heated because its container is insulated. */
function airRows(d: Design, levels: readonly string[], area: (mm2: number) => string): string[][] {
  const f = servedFloor(d);
  return AIR_STATES.filter((k) => f.total[k] > 0.5).map((k) => [`Heating and cooling: ${AIR_STATE_LABELS[k].toLowerCase()}`, `Part of the finished floor. ${AIR_STATE_NOTES[k]}`, ...(levels.length > 1 ? levels.map((l) => area(f.byLevel.get(l)![k])) : []), area(f.total[k])]);
}
/** How much of the lot the building covers: only with the size of the lot entered. */
function coverageRow(s: Snapshot, d: Design, floors: number): string[] {
  const lot = d.property ? lotArea(d.property.corners) : Number(d.conditions?.lotSf?.value ?? 0) * 92903.04;
  return ['Site coverage', lot ? `Ground the building covers, of the ${formatArea(lot, d.units)} of the lot as entered; what else counts is a local rule` : 'The lot size is not entered (Site and ground)', ...(floors > 1 ? Array.from({ length: floors }, () => '') : []), lot ? `${((100 * s.total.groundMm2) / lot).toFixed(1)} %` : 'Not known'];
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
      paragraphs: [FINISH_NOTE[s.finishBasis], 'Measured from the outline of each space, never from the rectangle around it. The gross floor area is the finished floor, the interior walls, the openings over stairs and the steel walls with their linings, added together. The finished floor is the habitable floor, halls and entries, bathrooms and laundry, storage, equipment rooms and what has no use said, added together. The list of rooms says how much of each counts as habitable.'],
      table: {
        columns: [col('a', 'Area', 28), col('w', 'What it is', 60), ...(used.length > 1 ? used.map((l, n) => col(`l${n}`, l.name, 14)) : []), col('t', 'Whole building', 16)],
        rows: [
          ...AREAS.filter(([k]) => s.total[k] > 0.5 || ['finishedMm2', 'habitableMm2'].includes(k)).flatMap(([k, label, what]) => [
            [label, what, ...(used.length > 1 ? used.map((l) => (k === 'groundMm2' ? '' : area(l[k]))) : []), area(s.total[k])],
            ...(k === 'thermalMm2' ? airRows(d, used.map((l) => l.levelId), area) : []),
          ]),
          coverageRow(s, d, used.length),
        ],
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
/** What the layout takes out of the steel, beside the same layout with whole walls taken out: no word like “less” without both figures. */
function steelFigures(d: Design, len: (mm: number) => string): Section {
  const own = steelMeasure(d);
  const base = wholeWalls(d);
  const than = base && steelMeasure(base);
  const area = (m: SteelMeasure) => `${formatArea(m.removedMm2, d.units)} (${Math.round(m.share * 100)}% of all container walls)`;
  const row = (label: string, f: (m: SteelMeasure) => string | number) => [label, String(f(own)), ...(than ? [String(f(than))] : [])];
  const saved = than && than.removedMm2 > 0 ? 1 - own.removedMm2 / than.removedMm2 : 0;
  return {
    heading: 'Steel taken out, in figures',
    level: 2,
    paragraphs: [
      ...(than ? [`Compared with the same containers and rooms when every wall between two joined containers is taken out whole, from post to post and floor to top. ${saved > 0.005 ? `This layout takes out ${Math.round(saved * 100)}% less steel than that.` : 'This layout takes out the same: every such wall goes as a whole.'}`] : []),
      'These are measures of the drawing. How much steel is left does not say whether a container is strong enough: that is for the structural engineer, whatever the share.',
    ],
    table: {
      columns: [col('m', 'Measure', 40), col('o', 'This layout', 36), ...(than ? [col('b', 'With whole walls taken out', 36)] : [])],
      rows: [
        row('Steel wall taken out', area),
        row('Edges to cut', (m) => len(m.cutLengthMm)),
        row('Openings, and cuts for them', (m) => `${m.openings}, ${m.cuts}`),
        row('Longest opening in one line', (m) => len(m.longestMm)),
        row(`Openings of ${len(MAJOR_OPENING_MM)} or wider`, (m) => m.major),
        row('Containers cut', (m) => `${m.affected} of ${m.containers}`),
        row('Wall with most of its length cut', (m) => (m.worst ? `${m.worst.mark} ${m.worst.side}, ${Math.round(m.worst.share * 100)}%` : '—')),
        row('Cut nearest to a corner post', (m) => (m.post ? `${m.post.cut} in ${m.post.container} ${m.post.side}, ${len(m.post.mm)}` : '—')),
      ],
    },
  };
}
/** Every opening in container steel, and every steel wall with what is left of it. */
function steelSections(s: Snapshot, levelName: ReadonlyMap<string, string>, len: (mm: number) => string, units: Design['units']): Section[] {
  const rails = (x: Snapshot['structural'][number]) => [...(x.atTopRail ? ['reaches the top rail'] : []), ...(x.atBottomRail ? ['reaches the floor'] : [])].join(', ') || 'clear of both rails';
  return [
    {
      heading: 'Openings in container steel',
      level: 2,
      paragraphs: [`${s.structural.length} opening${s.structural.length === 1 ? '' : 's'} need${s.structural.length === 1 ? 's' : ''} ${s.steelCuts} cut${s.steelCuts === 1 ? '' : 's'}: where two containers share a wall, one opening is cut through both. Positions are along each wall from its west or north outside corner. An engineer must design the reinforcement of every one before steel is cut.`, 'As drawn is the size entered, or the whole shared wall. Open through is what is open in both walls, from steel to steel: where the end of one container meets the long side of another, the corner posts make it narrower than drawn. Frames and lining make the finished opening smaller still; it is not worked out here.'],
      table: {
        columns: [col('m', 'Mark', 6), col('w', 'Opening', 34), col('l', 'Floor', 11), col('d', 'As drawn', 20), col('s', 'Open through', 20), col('b', 'Bottom', 9), col('c', 'Cuts', 12), col('r', 'Rails', 20), col('e', 'Engineering', 30)],
        rows: s.structural.map((x) => [x.mark, x.label, levelName.get(x.levelId) ?? '', `${len(x.drawn.widthMm)} × ${len(x.drawn.heightMm)}`, x.clear ? `${len(x.clear.widthMm)} × ${len(x.clear.heightMm)}` : 'the cuts do not meet', len(x.sillMm), x.cuts.map((c) => c.id).join(', '), rails(x), ENGINEERING[x.engineering]]),
      },
    },
    {
      heading: 'Each cut in the steel',
      level: 2,
      paragraphs: ['One line for each wall that is cut. The distances to the corner posts and to the inside top are from typical inside sizes: measure the container before cutting. Where the cut reaches a post or a rail, the distance is 0.'],
      table: {
        columns: [col('i', 'Cut', 7), col('c', 'Container', 9), col('s', 'Side', 9), col('p', 'From the west or north corner', 28), col('z', 'Width × height', 22), col('a', 'Steel removed', 12), col('q', 'To the corner posts', 24), col('t', 'To the inside top', 13)],
        rows: s.structural.flatMap((x) => x.cuts.map((c) => [c.id, c.containerMark, c.side, `${len(c.fromMm)} to ${len(c.toMm)}`, `${len(c.toMm - c.fromMm)} × ${len(c.h1 - c.h0)}`, formatArea((c.toMm - c.fromMm) * (c.h1 - c.h0), units), `${len(c.toPostsMm[0])} and ${len(c.toPostsMm[1])}`, len(c.toTopMm)])),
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

/** Surfaces of one name, size and way to hang are one line with their number; sheets are those of all of them. */
/** Why the takeoff, its waste and the sheets of the cutting list are three figures, each from this design. */
/**
 * What the data sheets of the windows and outside doors say, and which of them say nothing yet. The size of the unit
 * is no clear opening, no glass and no rating: what is not entered is named, never worked out.
 */
export function unitSheets(d: Design, ids: readonly string[], marks: ReadonlyMap<string, string>): Section {
  const units = ids.flatMap((id) => { const o = d.entities[id]; return o?.kind === 'opening' && o.type !== 'cutout' && openingHost(d, o)?.kind === 'container' ? [o] : []; });
  const known = units.flatMap((o) => { const c = clearOf(o); return c ? [{ o, c }] : []; });
  const none = units.filter((o) => !clearOf(o)).map((o) => marks.get(o.id) ?? '');
  const len = (mm: number) => formatLength(mm, d.units);
  const yes = (v: boolean | undefined) => (v === undefined ? 'not entered' : v ? 'yes' : 'no');
  const paper = (c: OpeningClear, k: UnitPaper) => c.papers?.[k] ?? 'not entered';
  return {
    heading: 'Data sheets of windows and outside doors',
    level: 2,
    paragraphs: [
      units.length ? 'Which units are bought decides what is clear when they stand open, how much is glass, and what wind and impact they are tested for. Below is what was entered from their papers, as printed; it is not compared with what this place asks for.' : 'No window or outside door is drawn.',
      ...(none.length ? [`Nothing is entered yet for ${none.join(', ')}. Before they are ordered, write down for each: how it opens, the clear width and height, where the opening part begins, glass and opening for air, safety glass, design pressure, impact rating, product approval and installation instructions.`] : []),
    ],
    ...(known.length ? { table: {
      columns: [col('m', 'Mark', 6), col('w', 'How it opens', 14), col('c', 'Clear when open', 18), col('b', 'Begins above the bottom', 11), col('g', 'Glass', 10), col('a', 'Opening for air', 10), col('s', 'Safety glass', 9), col('n', 'Screen', 8), col('p', 'Design pressure', 14), col('i', 'Impact rating', 14), col('q', 'Product approval', 14), col('t', 'Installation', 16), col('o', 'From', 20)],
      rows: known.map(({ o, c }) => [marks.get(o.id) ?? '', c.works ? UNIT_WORKS[c.works] : 'not entered', c.widthMm && c.heightMm ? `${len(c.widthMm)} × ${len(c.heightMm)}` : c.works === 'fixed' ? 'none' : 'not entered', c.fromMm === undefined ? 'not entered' : len(c.fromMm), c.glassMm2 ? formatArea(c.glassMm2, d.units) : 'not entered', c.airMm2 ? formatArea(c.airMm2, d.units) : c.works === 'fixed' ? 'none' : 'not entered', yes(c.safetyGlass), yes(c.screen), paper(c, 'pressure'), paper(c, 'impact'), paper(c, 'approval'), paper(c, 'install'), c.source]),
    } } : {}),
  };
}
function boardFigures(d: Design, t: BuildPlansInput['takeoff'], best: SizeResult): string[] {
  const rs = t.records.filter((r) => r.itemKey === GYPSUM_ITEM && r.required !== null);
  const sum = (f: (r: (typeof rs)[number]) => number) => rs.reduce((n, r) => n + f(r), 0) * 92903.04;
  const [net, waste] = [sum((r) => r.required ?? 0), sum((r) => r.withWaste ?? 0)];
  const area = (mm2: number) => formatArea(mm2, d.units);
  const have = sheetsAtHand(d, best);
  const [covered, bought] = [best.surfaceAreaM2 * 1e6, best.boardAreaM2 * 1e6];
  return [
    `${area(net)} of wall and ceiling is measured with the openings taken off. The sheets are laid over doors and windows and cut out there, so the cutting list covers ${area(covered)}. ${best.sheets} sheets are ${area(bought)}: ${area(Math.max(0, bought - covered))} of them is cut off or left over, and nothing more is added for waste.`,
    ...(have ? [`${have} of them ${have === 1 ? 'is' : 'are'} at hand as entered, so ${best.sheets - have} ${best.sheets - have === 1 ? 'is' : 'are'} to buy. Look at the condition of those at hand first.`] : []),
    `The takeoff shows ${area(waste)}: the measured area with a flat share for waste. Use one or the other for buying, not both. These sheets are what the cutting list needs; a few more for breakage are for you to decide.`,
  ];
}
function alike(rows: Cell[][]): Cell[][] {
  const by = new Map<string, { row: Cell[]; n: number }>();
  for (const r of rows) {
    const k = JSON.stringify(r);
    const got = by.get(k);
    if (got) got.n++;
    else by.set(k, { row: r, n: 1 });
  }
  return [...by.values()].map(({ row: [s, z, c, o, p], n }) => (n === 1 ? [s!, z!, c!, o!, p!] : [`${s} (${n} alike)`, z!, Number(c) * n, o!, `each: ${p}`]));
}
/**
 * A column without an entry is left out, and one that says the same in every row is said once over the table: nothing
 * is lost, and the rows are short enough for one line.
 */
function sayOnce(s: Section) {
  const t = s.table!;
  if (t.total || t.rows.length < 5) return;
  const words = (r: Cell[], n: number) => { const v = r[n]; return v === null || v === undefined ? '' : String(v).trim(); };
  const same = t.columns.map((c, n) => n > 0 && (c.kind ?? 'text') === 'text' && !/^(120|240) V$/.test(words(t.rows[0]!, n)) && t.rows.every((r) => words(r, n) === words(t.rows[0]!, n)));
  if (t.columns.length - same.filter((x) => x).length < 2) return;
  const said = t.columns.flatMap((c, n) => (same[n] && words(t.rows[0]!, n) ? [`${c.label}: ${words(t.rows[0]!, n)}`] : []));
  if (said.length) s.paragraphs = [...(s.paragraphs ?? []), `In every row: ${said.join('. ')}.`];
  s.table = { ...t, columns: t.columns.filter((_, n) => !same[n]), rows: t.rows.map((r) => r.filter((_, n) => !same[n])) };
}

/** The whole set for a design. */
export function buildPlans(i: BuildPlansInput): BuildPlans {
  const precision = i.precision ?? DEFAULT_PRECISION;
  // what is remembered of a design has its sizes to the usual fraction: another fraction starts from a fresh copy
  const doc = precision === DEFAULT_PRECISION ? i.doc : { ...i.doc };
  return atPrecision(precision, () => plansOf({ ...i, doc, precision }));
}
function plansOf(i: BuildPlansInput): BuildPlans {
  const d = i.doc;
  const date = i.at.toISOString().slice(0, 10);
  const parts = new Set<BuildPlanPart>(i.parts ?? (Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[]));
  const sheets = new Map<string, Sheet>();
  /** worked out once, when a part of the set has it */
  let water: PlumbingPlan | null = null;
  /** where a sheet's drawing is now, when several floors share one */
  const moved = new Map<string, string>();
  // from the same design object as everything below: it cannot be about another state of the design
  const state = exportState(d, { takeoff: i.takeoff, ...(i.checks?.code ? { permitDate: i.checks.code.permitDate, reviews: i.checks.code.reviews } : {}) });
  const snap = designSnapshot(d);
  const cost = parts.has('costs') ? planCost(d) : null;
  const ready = readiness({ doc: d, takeoff: i.takeoff, prices: i.prices ?? null, now: i.at, ...(i.checks?.code ? { permitDate: i.checks.code.permitDate, reviews: i.checks.code.reviews } : {}) });
  const blockers = snap.containers.length ? openBlockers(ready, state.findings) : [];
  const noted = issueSection(d, state.findings);
  const sections: Section[] = [...(snap.containers.length ? [summary(snap, d, state, cost, classText(documentClass(ready)), blockers), readySection(ready), standingSection(standings(d, ready, planCost(d), state.findings), standingFaults(state.findings)), healthSection(designHealth(d, { takeoff: i.takeoff, findings: state.findings, ...(i.checks?.code ? { permitDate: i.checks.code.permitDate, reviews: i.checks.code.reviews } : {}) })), ...(noted ? [noted] : [])] : []), ...stateSections(state), ...checkSections(i.doc, i.takeoff, i.checks ?? {})];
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
  const figure = (ref: string, s: Sheet): Figure => {
    sheets.set(ref, s);
    return { ref, caption: `${s.title}${s.scale.ratio > 1 && s.scale.label !== NTS ? `, scale ${s.scale.label}` : ''}` };
  };
  const SCALES = d.units === 'metric' ? METRIC_SCALES : IMPERIAL_SCALES;
  /** plans of a floor are at most at 3/4 in to the foot (1:20) */
  const PLAN_SCALES = SCALES.filter((s) => s.ratio >= 16);
  /** a plan is read easily at 1/4 in to the foot (1:50) or larger: smaller ones are drawn again in parts */
  const EASY = d.units === 'metric' ? 50 : 48;
  // a few small drawings do not need the large sheet
  const papers = chosen ? [wide] : [wide, d.units === 'metric' ? PAPER.a3! : PAPER.ansiB!];
  type Laid = Omit<ComposeInput, 'design' | 'date' | 'papers' | 'scales'> & Partial<Pick<ComposeInput, 'papers' | 'scales'>>;
  const compose = (o: Laid): Composed => composeSheets({ design: d, date, papers, scales: SCALES, ...o });
  const figuresOf = (ref: string, c: Composed): Figure[] => c.sheets.map((s, n) => figure(`${ref}-${n}`, s));
  const northFoot = (key: readonly KeyItem[] = []): NonNullable<ComposeInput['foot']> => ({ heightMm: 15, draw: (_, w, scale, k) => planFoot(d.units, scale, k, w, key) });
  /** everything on a floor that belongs to the building: a sheet is fitted to it, not to the floors above and below */
  const onFloor = (id: string) => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.levelId === id)) });
  const bounds = new Map(d.levels.map((l) => [l.id, buildingExtents(onFloor(l.id))]));
  const whole = (k: number) => Math.round(1e6 / k) / 1e6;
  type PlanWish = SheetOptions & { design?: Design; key?: readonly KeyItem[] };
  const planOf = (levelId: string, { design, ...o }: PlanWish): Part => ({ id: levelId, draw: (k, L) => planSheet(design ?? d, levelId, { ...plan, extents: bounds.get(levelId) ?? null, ...o, letters: L, ratio: whole(k), bare: true }).prims });
  const cutsAway = (levelId: string) => ({
    x: es.flatMap((e) => (e.levelId !== levelId ? [] : e.kind === 'container' ? [containerRect(e).minX, containerRect(e).maxX] : e.kind === 'wall' && Math.abs(e.x1 - e.x2) < 1 ? [e.x1] : [])),
    y: es.flatMap((e) => (e.levelId !== levelId ? [] : e.kind === 'container' ? [containerRect(e).minY, containerRect(e).maxY] : e.kind === 'wall' && Math.abs(e.y1 - e.y2) < 1 ? [e.y1] : [])),
  });
  /** more on a drawing than it can show: words stand over words wherever they are put */
  const tooFull = (s: Sheet) => drawingFaults('', s).some((f) => f.includes('” over “'));
  type Split = { ratio: number; parts: PlanPart[]; things: Rect[] } | null;
  const splits = new Map<string, Split>();
  /**
   * The parts of a floor that is drawn too small to read: at least half as large again as the whole plan, on the
   * fewest sheets, and on those at the largest scale. The same for every trade. null: the whole plan is large enough.
   * `full`: its marks cannot be kept apart at that scale, which makes any scale too small.
   */
  const splitOf = (l: Level, parent: number, full = false): Split => {
    const key = `${l.id}|${parent}|${full}`;
    if (!splits.has(key)) splits.set(key, parent <= EASY && !full ? null : findSplit(l, parent));
    return splits.get(key)!;
  };
  const findSplit = (l: Level, parent: number): Split => {
    const things = es.flatMap((e) => (e.levelId === l.id && (e.kind === 'container' || (e.kind === 'outdoor' && !isSite(e) && e.type !== 'stairsInterior')) ? [entityRect(d, e)!] : []));
    let best: { split: NonNullable<Split>; n: number } | null = null;
    for (const s of SCALES.filter((x) => x.ratio <= EASY && x.ratio * 1.5 <= parent).reverse())
      for (const p of [wide, upright(wide)]) {
        const room = chooseFrame(p, LETTERS);
        const [w, h] = [room.maxX - room.minX - 2 * AROUND, room.maxY - room.minY - KEY_FOOT * LETTERS - 2 * AROUND - 4 * LETTERS];
        const parts = planParts(things, w * s.ratio, h * s.ratio, cutsAway(l.id));
        // larger still only while it takes no more sheets
        if (best && parts.length > best.n * 4) continue;
        const split = { ratio: s.ratio, parts, things };
        const n = partSheets('A', l, 'x', {}, split)?.sheets.length;
        if (n && (!best || n < best.n || (n === best.n && s.ratio < best.split.ratio))) best = { split, n };
      }
    return best?.split ?? null;
  };
  function partSheets(letter: string, l: Level, title: string, o: PlanWish, split: NonNullable<Split>): Composed | null {
    const no = (n: number) => `${letter}-${5 + l.n}${String(n + 1).padStart(2, '0')}`;
    const { ratio, parts: ps, things } = split;
    let on = new Map<string, number>();
    const { key, ...rest } = o;
    const lay = () => compose({
      papers: [wide],
      scales: SCALES.filter((s) => s.ratio === ratio),
      readable: ratio,
      parts: ps.map((p, n): Part => ({
        id: String(n),
        draw: (k, L) => planSheet(d, l.id, {
          ...plan, ...rest, letters: L, ratio: whole(k), bare: true, openingDims: false,
          part: { rect: p.rect, matches: p.next.map((m) => ({ side: m.side, label: `Match line: goes on in part ${m.part + 1}, sheet ${no(on.get(String(m.part)) ?? 0)}` })) },
          ...(ps.length > 1 ? { outside: (_P: unknown, b: Rect): Prim[] => [text((b.minX + b.maxX) / 2, b.maxY + 4 * L, `Part ${n + 1}`, 2.6, 'middle', true)] } : {}),
        }).prims,
      })),
      number: no,
      title: (ids) => `${title}${ps.length > 1 ? `, ${ids.length > 1 ? 'parts' : 'part'} ${listed(ids.map((i) => Number(i) + 1))} of ${ps.length}` : ''} — ${l.name}`,
      ...(o.notice ? { notice: o.notice } : {}),
      foot: {
        heightMm: KEY_FOOT,
        draw: (ids, w, scale, k) => [
          ...planFoot(d.units, scale, k, w - 62, key ?? []).map((q) => shifted(q, 0, KEY_FOOT - 15)),
          ...keyPlan(things, ps.map((p, n) => ({ rect: p.rect, label: String(n + 1), here: ids.includes(String(n)) })), 55, KEY_FOOT - 5).map((q) => shifted(q, w - 56, 4)),
          text(w - 28.5, 2.2, 'Key plan', 1.9, 'middle', true),
        ],
      },
    });
    try {
      // where each part goes on is known once they are laid out; the names are as long either way
      on = lay().on;
      return lay();
    } catch {
      return null;
    }
  }
  /** One floor of a drawing on a sheet, and larger parts of it where it is too small to read. `extra` stands beside a plan where that makes the plan no smaller. */
  const floors = (ref: string, letter: string, ls: readonly Level[], title: string, o: (l: Level) => PlanWish, more: { enlarged?: string; extra?: Part; extraTitle?: string } = {}): Figure[] => {
    const lay = (l: Level, extra: Part | null, scales = PLAN_SCALES, on = wide) =>
      compose({ papers: [on], scales, parts: [planOf(l.id, o(l)), ...(extra ? [extra] : [])], readable: Infinity, number: () => `${letter}-${101 + l.n}`, title: () => `${title}${extra ? ` and ${more.extraTitle}` : ''} — ${l.name}`, ...(o(l).notice ? { notice: o(l).notice! } : {}), foot: northFoot(o(l).key) });
    /** several floors on a sheet, each under its name, where that takes fewer sheets and makes none of them smaller */
    const together = (ratio: number, on: PaperSize): Figure[] | null => {
      if (ls.length < 2) return null;
      const parts = ls.map((l) => {
        const w = o(l);
        return planOf(l.id, { ...w, outside: (P: (x: number, y: number) => Pt, b: Rect) => { const marks = w.outside?.(P, b) ?? []; const low = Math.max(b.maxY, ...marks.map((q) => primBox(q, 1).maxY)); return [...marks, text((b.minX + b.maxX) / 2, low + 6 * lettersFor(on), l.name, 2.8, 'middle', true)]; } });
      });
      const first = o(ls[0]!);
      const keys = [...new Map(ls.flatMap((l) => o(l).key ?? []).map((k) => [JSON.stringify(k), k])).values()];
      const set = (extra: Part | null): Composed | null => {
        const n = new Map(ls.map((l) => [l.id, l.n]));
        try {
          return compose({
            papers: [on], scales: SCALES.filter((s) => s.ratio === ratio), readable: Infinity, parts: [...parts, ...(extra ? [extra] : [])], foot: northFoot(keys), ...(first.notice ? { notice: first.notice } : {}),
            number: (k) => `${letter}-${101 + k}`,
            title: (ids) => `${title}${extra && ids.includes(extra.id) ? ` and ${more.extraTitle}` : ''} — ${listed(ids.filter((x) => n.has(x)).map((x) => levelName.get(x) ?? ''))}`,
          });
        } catch {
          return null;
        }
      };
      const alone = set(null);
      if (!alone || alone.sheets.length >= ls.length) return null;
      const both = more.extra ? set(more.extra) : null;
      const c = both && both.sheets.length === alone.sheets.length ? both : alone;
      for (const l of ls) moved.set(`${letter}-${101 + l.n}`, `${letter}-${101 + c.on.get(l.id)!}`);
      return [...c.sheets.map((s, n) => figure(`${ref}-${n}`, s)), ...(more.extra && c === alone ? symbols(more.extra) : [])];
    };
    const own = ls.map((l) => lay(l, null));
    // a small home is at 1/2 in to the foot (1:25) on the small sheet, too
    const less = papers[1];
    if (less) {
      const small = ls.map((l) => { try { return lay(l, null, PLAN_SCALES.filter((s) => s.ratio <= 25), less); } catch { return null; } });
      if (small.every((c) => c && !(more.enlarged && tooFull(c.sheets[0]!)))) {
        const at = Math.max(...small.map((c) => c!.sheets[0]!.scale.ratio));
        const shared = together(at, less);
        if (shared) return shared;
        return ls.map((l) => figure(`${ref}-${l.n}`, lay(l, null, SCALES.filter((s) => s.ratio === at), less).sheets[0]!)).concat(more.extra ? symbols(more.extra) : []);
      }
    }
    // floors are drawn at one scale unless one gains much by its own
    const least = Math.max(...own.map((c) => c.sheets[0]!.scale.ratio));
    if (own.every((c) => c.sheets[0]!.scale.ratio * 1.5 > least) && !(more.enlarged && ls.some((l, i) => splitOf(l, least, tooFull(own[i]!.sheets[0]!))))) {
      const shared = together(least, wide);
      if (shared) return shared;
    }
    let extra = more.extra ?? null;
    const out: Figure[] = [];
    for (const [i, l] of ls.entries()) {
      const mine = own[i]!.sheets[0]!.scale.ratio;
      const scales = SCALES.filter((s) => s.ratio === (mine * 1.5 <= least ? mine : least));
      let c = mine === scales[0]!.ratio ? own[i]! : lay(l, null, scales);
      if (extra) {
        let both: Composed | null = null;
        try { both = lay(l, extra, scales); } catch { /* no room for it here */ }
        if (both?.sheets.length === 1) [c, extra] = [both, null];
      }
      out.push(figure(`${ref}-${l.n}`, c.sheets[0]!));
      const split = more.enlarged ? splitOf(l, scales[0]!.ratio, tooFull(c.sheets[0]!)) : null;
      const parts = split ? partSheets(letter, l, more.enlarged!, o(l), split) : null;
      if (parts) out.push(...parts.sheets.map((s, n) => figure(`${ref}-${l.n}-part-${n + 1}`, s)));
    }
    if (extra) out.push(...symbols(extra));
    return out;
  };
  const symbols = (key: Part) => figuresOf('electrical-key', compose({ parts: [key], scales: [2, 1.75, 1.5, 1.25, 1].map((x) => ({ ratio: 1 / x, label: NTS })), readable: 1, papers: papers.slice(-1), number: (n) => `E-${String(n + 1).padStart(3, '0')}`, title: () => 'Electrical symbols' }));
  type Level = (typeof levels)[number];
  const levels = d.levels.map((l, n) => ({ ...l, n })).filter((l) => containers.some((c) => c.levelId === l.id));

  if (i.checks?.plan && containers.length) {
    const found = conflicts(d);
    sections.push({
      heading: 'Conflicts between trades',
      pageBreak: true,
      paragraphs: [CONFLICT_NOTICE, found.length ? `Found: ${byNature(found).map((x) => `${inText(x.label)} ${x.count}`).join(', ')}. An unverified route is a sketch to settle, not a clash of built parts.` : 'None of the tests found a conflict. What is not tested is listed below.'],
      ...(found.length ? { table: { columns: [col('i', 'No.', 11), col('k', 'Kind', 16), col('s', 'Weight', 12), col('l', 'Floor', 11), col('t', 'Found', 48), col('n', 'To find out', 28), col('f', 'Way out', 34), col('d', 'Sheets', 11)], rows: found.map((c) => [c.id, CLASH_NATURES[natureOf(c)], CONFLICT_SEVERITY[c.severity], levelName.get(c.levelId) ?? '', c.text, c.need, c.fix, c.sheets.join(', ')]) } } : {}),
    }, {
      heading: 'What was tested for conflicts',
      level: 2,
      paragraphs: ['Not tested, or tested in part, does not mean that the way is clear.'],
      table: { columns: [col('w', 'System', 34), col('t', 'Tested', 16), col('h', 'How, or why not', 90)], rows: CLASH_TESTS.map((x) => [x.what, CLASH_TESTED[x.tested], x.how]) },
    });
  }
  if (cost) {
    sections.push(...costSections(cost, projectEstimate({ doc: d, takeoff: i.takeoff, prices: i.prices ?? null, now: i.at, rooms: i.rooms }), BUILD_PLAN_PARTS.costs, laborOf(d, cost), { rooms: roomCosts(d, cost), job: jobMoney(d, cost) }));
    const extra = upgradePlan(d, regionOf(d)?.pct);
    const wanted = extra.lines.filter((l) => l.quantity > 0);
    const money = (c: number | null) => (c === null ? 'no price' : `$${Math.round(c / 100).toLocaleString('en-US')}`);
    if (wanted.length)
      sections.push({
        heading: 'Optional upgrades',
        level: 2,
        paragraphs: [
          `What this home can have besides what it needs: drawn on the plans, or chosen. It is not in the total of the home. By published averages and the prices entered: ${money(extra.cents)} (${money(extra.lowCents)} to ${money(extra.highCents)}); with the home ${money(cost.totalCents + extra.cents)}.${extra.open.length ? ` Without a price, and not in these sums: ${extra.open.join(', ')}.` : ''}`,
          `Sources: ${[...new Map(wanted.flatMap((l) => (l.own ? [] : (l.price?.sources ?? []))).map((x) => [x.url, `${x.title} (${x.date})`])).values()].join('; ') || 'prices entered'}.`,
        ],
        table: {
          columns: [col('u', 'Upgrade', 30), col('q', 'How many', 12), col('e', 'For one', 12), col('s', 'Together', 12), col('r', 'Range', 20), col('n', 'Needs', 54)],
          rows: wanted.map((l) => [l.label, `${Number(l.quantity.toFixed(1)).toLocaleString('en-US')}${l.unit === 'each' ? '' : ` ${l.unit}`}`, l.eachCents === null ? 'no price' : `$${(l.eachCents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}${l.own ? ', yours' : ''}`, money(l.cents), l.cents === null || l.own ? '—' : `${money(l.lowCents)} to ${money(l.highCents)}`, l.needs]),
        },
      });
    const layers = layerCosts(d, cost);
    if (layers.length)
      sections.push({
        heading: 'What each layer of the walls and roof costs',
        level: 2,
        paragraphs: ['For one square foot, at the rates of the estimate above, and for the whole surface less its openings. It explains the estimate; do not add it. A layer without a price has none in the estimate either.'],
        table: { columns: [col('m', 'Mark', 9), col('s', 'Surface', 26), col('l', 'Layer', 40), col('a', 'Area', 16), col('r', 'A sq ft', 14), col('c', 'Together', 18)], rows: layers.map((x): string[] => [x.mark, x.surface, x.name, formatArea(x.areaSf * 92903.04, d.units), x.cents === null ? 'no price' : `$${(x.cents / 100).toFixed(2)}`, x.cents === null ? '—' : money(Math.round(x.cents * x.areaSf))]) },
      });
    const life = lifecycle(d, cost);
    sections.push({
      heading: 'What the home costs over the years',
      level: 2,
      paragraphs: [
        `Built, used and kept up: ${life.totals.map((t) => `${t.years} years at least ${money(t.cents)}${t.presentCents === null ? '' : ` (${money(t.presentCents)} in today’s value)`}`).join('; ')}. ${life.rates.inflation || life.rates.energy ? `Prices rise by ${life.rates.inflation}% a year and electricity by ${life.rates.energy}%, as entered` : 'At the prices of today; no rise is entered'}${life.rates.discount === null ? '' : `, discounted at ${life.rates.discount}%`}.`,
        `To lay aside each year for upkeep and what wears out: about ${money(life.reserveCents)}. ${life.yearly.map((y) => `${y.label} ${money(y.cents)}${y.source ? ` (${y.source.title}, ${y.source.date})` : ', as entered'}`).join('; ')}. ${life.energyCents === null ? '' : `Electricity ${money(life.energyCents)} a year${life.energyOpen.length ? ', as far as it is known' : ''}.`}`,
        `Not counted: ${life.open.join('; ')}. Service lives are the middle of ${LIFE_SOURCE.title} (${LIFE_SOURCE.date}), a guide and no promise. It compares designs with the same things entered, and names none the cheapest to keep.`,
      ],
      ...(life.items.length ? { table: { columns: [col('i', 'Wears out', 44), col('y', 'Lasts, years', 16), col('a', 'As in the chart', 34), col('c', 'Anew, today', 18), col('t', 'Times in 30 years', 20)], rows: life.items.map((i): string[] => [i.label, `${i.years}${i.own ? ', yours' : ''}`, i.as, money(i.cents), String(i.times)]) } } : {}),
    });
    const value = containerValueSection(d, cost);
    if (value) sections.push(value);
    const kinds = containerSupplySection(d);
    if (kinds) sections.push(kinds);
  }

  const pictures = parts.has('views') || parts.has('brief') ? planViews(d) : [];
  // the first one is on the page of the home in short
  const views = parts.has('views') ? pictures : pictures.slice(0, 1);
  const later = parts.has('brief') ? views.slice(1) : views;
  // the owner sees the home before the lists of what is open: these follow at the end
  const brief = parts.has('brief') && containers.length ? briefSections(d, snap, state.findings, planCost(d), views[0] ? { ref: views[0].ref, caption: `${views[0].caption} (not to scale)` } : null) : null;
  const lists = brief ? sections.splice(0, sections.length, brief.home) : [];
  if (later.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.views,
      pageBreak: true,
      paragraphs: ['Pictures of the design as drawn in the app, not to scale. Take dimensions from the plans, elevations and sections.'],
      figures: later.map((v) => ({ ref: v.ref, caption: `${v.caption} (not to scale)` })),
    });
  if (parts.has('plans')) {
    const lotPart = propertyPart(d);
    // fixtures have the marks of the plumbing plan behind their names, where that plan is in the set
    const fixtureMarks = parts.has('plumbing') ? new Map((water ??= plumbingPlan(d)).fixtures.map((f) => [f.id, f.mark])) : null;
    /** what the lines and marks of the floor plan are, those that are on it */
    const planKey = (l: Level): KeyItem[] => {
      const here = es.filter((e) => e.levelId === l.id);
      const kinds = Object.entries({ D: 'D doors', W: 'W windows', O: 'O openings' }).flatMap(([k, v]) => (here.some((e) => marks.get(e.id)?.startsWith(k)) ? [v] : []));
      return [
        { label: 'Steel wall', w: 0.5 },
        ...(here.some((e) => e.kind === 'join') ? [{ label: 'Steel wall taken out', w: 0.18, dash: [2, 1.2] }] : []),
        ...(l.n > 0 ? [{ label: 'Containers below', w: 0.13, color: '#9ca3af', dash: [1.2, 1] }] : []),
        ...(kinds.length ? [{ label: `${kinds.join(', ')}: in the schedules` }] : []),
        ...(fixtureMarks && here.some((e) => fixtureMarks.has(e.id)) ? [{ label: 'P fixtures: on the plumbing plan' }] : []),
        ...(parts.has('elevations') ? [{ label: 'Arrows A, B: sections. Elevations have the name of the side they show' }] : []),
      ];
    };
    const tags = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => [
      ...es.flatMap((o) => {
        const p = o.kind === 'opening' && o.levelId === levelId ? openingPlacement(o, openingHost(d, o)) : null;
        if (!p) return [];
        // the same distance from the wall on paper at any scale
        const at = P(p.center.x, p.center.y);
        return badge({ x: at.x + p.normal.x * 5, y: at.y + p.normal.y * 5 }, marks.get(o.id)!, INK);
      }),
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
        // a name wider than its container is written in more lines: the next container has its own
        const [p, q] = [P(r.minX, r.minY), P(r.maxX, r.maxY)];
        const lines = wrapMm(containerLabel(c), (Math.abs(q.x - p.x) - 1) / LETTERS, 1.6);
        return [text(m.x, m.y - 0.4, cNo.get(c.id)!, 3.2, 'middle', true), ...lines.map((s, n) => text(m.x, m.y + 3.6 + n * 2.2, s, 1.6))];
      });
    // the container layout: the boxes and the walls removed between them, without the rooms
    const bare: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind === 'container' || e.kind === 'join')) };
    const labels = planLabels(d, i.precision);
    // the boxes of all floors beside each other: nothing on them needs a large scale
    const layouts = compose({
      parts: levels.map((l) => planOf(l.id, { design: bare, openingDims: false, overlay: (P) => [...layout(l.id)(P), ...removed(l.id, P)], outside: (_, b) => [text((b.minX + b.maxX) / 2, b.maxY + 7, l.name, 2.8, 'middle', true)] })),
      readable: 2 * EASY,
      number: (n) => `S-${101 + n}`,
      title: (ids) => `Container layout and walls removed — ${listed(ids.map((id) => levelName.get(id) ?? ''))}`,
      foot: northFoot(),
    });
    for (const l of levels) moved.set(`S-${101 + l.n}`, `S-${101 + layouts.on.get(l.id)!}`);
    sections.push({
      heading: BUILD_PLAN_PARTS.plans,
      pageBreak: true,
      paragraphs: ['Marks: C containers, D doors, W windows, O cut-outs, IW interior walls, S openings in container steel, CY courtyards, P plumbing fixtures; three figures, such as 101, are rooms. The same marks are used on every sheet and in every schedule.', `Every sheet names its size and its scale. ${chosen ? `They are drawn on ${wide.label}: print` : `Most are ${wide.label}: printed on ${d.units === 'metric' ? 'A3' : '17 × 11 in'} paper they are at exactly half their scale; print the others`} at 100%. A floor that is too small to read as a whole follows in enlarged parts, with a key plan and with match lines that name the sheet where the drawing goes on; dimensions are on the whole plan.`],
      figures: [
        // what stands round the home is on a sheet of its own, so that it does not make the plans smaller
        ...(es.some(isSite) ? [figure('site', compose({ parts: [planOf(d.levels[0]!.id, { site: true, openingDims: false, extents: designExtents(onFloor(d.levels[0]!.id)), furniture: 'none' })], readable: Infinity, papers: [wide], number: () => 'A-001', title: () => `Site plan, conceptual — ${d.levels[0]!.name}`, foot: northFoot() }).sheets[0]!)] : []),
        ...(lotPart ? [figure('property', compose({ parts: [lotPart], readable: Infinity, papers: [wide], notice: PROPERTY_NOTICE, number: () => 'A-002', title: () => 'Site plan' }).sheets[0]!)] : []),
        ...floors('plan', 'A', levels, 'Floor plan', (l) => ({ key: planKey(l), labels: labels, clear: 4, overlay: tags(l.id), ...(fixtureMarks ? { pieceMark: (id: string) => fixtureMarks.get(id) } : {}), ...(parts.has('elevations') ? { outside: (P: (x: number, y: number) => Pt, b: Rect) => sectionLines(onFloor(l.id), P, b, sectionCuts(d)) } : {}) }), { enlarged: 'Enlarged floor plan' }),
        ...figuresOf('layout', layouts),
      ],
    });
    sections.push(...propertySections(d, len));
    sections.push(...measured(snap, d, len));
  }
  if (parts.has('foundation') && containers.length) foundation();
  if (parts.has('roof') && containers.length) sections.push({ ...roofSection(d, cNo, len, BUILD_PLAN_PARTS.roof), figures: [...figuresOf('roof', compose({ parts: [roofPart(d, cNo, snap.courtyards)], readable: 2 * EASY, notice: ROOF_NOTICE, number: (n) => `A-${151 + n}`, title: () => 'Roof plan', foot: northFoot() }))] });
  const covering = parts.has('roof') ? roofAreaSection(d) : null;
  if (covering) sections.push(covering);
  const shape = parts.has('roof') && containers.length ? shapeSection(d, cost) : null;
  if (shape) sections.push(shape);
  const seams = parts.has('roof') ? roofJointSection(d, cNo, len) : null;
  if (seams) sections.push(seams);
  const rain = parts.has('roof') ? courtyardSection(d, len) : null;
  if (rain) sections.push(rain);
  if (parts.has('elevations') && containers.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.elevations,
      pageBreak: true,
      paragraphs: [
        'The home from outside on each side, and cut through along lines A and B of the floor plans. Heights are from the underside of the lowest containers: the ground, foundation and finished grade are not in the design. Planting, paths and fences are left out.',
        'The sections show what the cut goes through, in black and grey, and nothing behind it. Stairs are dashed; the opening in the floor above them is not drawn. Decks and roofs are outlines at a drawn thickness, and a pitched roof has the slope drawn in 3D; their structure is not designed here.',
      ],
      figures: figuresOf('elevation', compose(elevationSet(d, marks, i.rooms))),
    });
  const framed = parts.has('framing') ? walls.flatMap((w) => wallFraming(d, w, wNo.get(w.id)!) ?? []) : [];
  const frames = framed.map((f) => framedWall(d, f, marks));
  // the framing of a few walls has no sheet of its own where the sheets of the containers have room for it
  let framedOn: string[] = [];
  const containerFigures = () => {
    const boxes = containers.map((c) => containerSides(d, c, cNo.get(c.id)!, marks, cNo, sNo, i.precision));
    const isWall = new Set(frames.map((f) => f.id));
    const title = (ids: readonly string[]) => {
      const [cs, ws] = [ids.filter((x) => !isWall.has(x)), ids.filter((x) => isWall.has(x))];
      const framing = ws.length ? `nterior wall framing, ${listed(ws.map((x) => wNo.get(x)!))}` : '';
      return cs.length ? `Container${cs.length > 1 ? 's' : ''} ${listed(cs.map((x) => cNo.get(x)!))}: sides from outside${framing && `; i${framing}`}` : `I${framing}`;
    };
    const lay = (ps: Part[]) => compose({ parts: ps, readable: EASY, number: (n) => `A-${301 + n}`, title });
    const alone = lay(boxes);
    const both = frames.length && frames.length <= 4 ? lay([...boxes, ...frames]) : null;
    if (!both || both.sheets.length > alone.sheets.length || both.sheets[0]!.scale.ratio > EASY) return figuresOf('container', alone);
    framedOn = [...new Set(frames.map((f) => `A-${301 + both.on.get(f.id)!}`))];
    return figuresOf('container', both);
  };
  if (parts.has('containers') && containers.length)
    sections.push({
      heading: BUILD_PLAN_PARTS.containers,
      pageBreak: true,
      paragraphs: [
        'Each container seen from outside. White: steel cut away. Sill: the height of its bottom edge above the floor. Dashed outline: a wall removed between two containers. Heights are from the container floor (dashed line). Cuts and removed walls weaken a container: an engineer must design the framing before any steel is cut.',
        'Sizes are of the design’s openings. Take the rough opening from the door or window ordered before cutting.',
      ],
      figures: containerFigures(),
      table: {
        columns: [col('m', 'Mark', 6), col('t', 'Container', 30), col('l', 'Floor', 12), col('s', 'Outside size (length × width × height)', 40), col('n', 'Openings cut', 10, 'number')],
        rows: containers.map((c) => {
          const s = containerDims(c);
          return [cNo.get(c.id)!, containerLabel(c), levelName.get(c.levelId) ?? '', `${len(s.lengthMm)} × ${len(s.widthMm)} × ${len(s.heightMm)}`, es.filter((o) => o.kind === 'opening' && o.hostId === c.id).length];
        }),
      },
    });
  if (parts.has('containers') && snap.structural.length) sections.push(...steelSections(snap, levelName, len, d.units), steelFigures(d, len));
  if (parts.has('framing') && walls.length) {
    const wallAt = (w: WallEntity) => {
      const at = (x: number, y: number) => `${from('x', x)} E, ${from('y', y)} S`;
      return `${at(w.x1, w.y1)} to ${at(w.x2, w.y2)}`;
    };
    sections.push({
      heading: BUILD_PLAN_PARTS.framing,
      pageBreak: true,
      paragraphs: ['Typical framing of walls that carry no load. Header and fixing sizes are not designed here. The takeoff counts the studs drawn here. Studs to buy: the whole ones, with those the short pieces are cut from; the takeoff adds waste to them.', ...(framed.some((f) => f.pockets.length) ? ['Nothing stands in a pocket a door slides into: no stud, box, pipe or cable, and no screw longer than the board. Its size is the width of the door again; take the rough opening from the kit ordered.'] : []), ...framed.flatMap((f) => f.pockets.filter((p) => !p.fits).map((p) => `The pocket of ${marks.get(p.id) ?? 'a door'} is longer than what is left of wall ${f.mark}: another door or side is needed.`)), ...(framed.some((f) => f.pockets.length) ? wallsAtPockets(d) : []).map((x) => `Wall ${wNo.get(x.wall) ?? ''} ends against the pocket of ${marks.get(x.door) ?? 'a door'}: no stud stands there. Fasten it to the plates and the header, or slide the door the other way.`), ...(framedOn.length ? [`Drawn beside the sides of the containers, on sheet ${framedOn.join(' and ')}.`] : [])],
      table: {
        columns: [col('m', 'Wall', 7), col('l', 'Floor', 12), col('t', 'Type', 24), col('at', 'Centre line, from the building datum', 34), col('len', 'Length', 12), col('h', 'Height', 12), col('s', 'Full studs', 9, 'number'), col('j', 'Studs beside openings', 11, 'number'), col('c', 'Short studs', 9, 'number'), col('n', 'Studs to buy', 9, 'number')],
        rows: framed.map((f) => [f.mark, levelName.get(f.wall.levelId) ?? '', WALL_DEFS[f.wall.type].label, wallAt(f.wall), len(f.lengthMm), len(f.heightMm), f.studs, f.jacks, f.cripples, f.buy]),
      },
      ...(framedOn.length ? {} : { figures: figuresOf('framing', compose({ parts: frames, readable: EASY, number: (n) => `A-${401 + n}`, title: (ids) => `Interior wall framing, ${listed(ids.map((id) => wNo.get(id)!))}` })) }),
    });
  }
  if (parts.has('dimensions')) dimensions();
  if (parts.has('electrical')) electrical();
  if (parts.has('ceilings')) ceilings();
  if (parts.has('wetrooms')) enlargedRooms();
  if (parts.has('details') && containers.length) {
    const defs = wallDetails(d, len);
    const [head, ...rest] = detailSections(d, defs, EXTRA_PLAN_PARTS.details, (id) => levelName.get(id) ?? '', (id) => cNo.get(id) ?? wNo.get(id) ?? '');
    const names = new Map(defs.map((x) => [x.id, x.title]));
    sections.push({ ...head!, ...(defs.length ? { figures: figuresOf('details', compose({ parts: defs.map((x) => x.part), scales: DETAIL_SCALES[d.units === 'metric' ? 'metric' : 'imperial'], readable: 8, notice: detailNotice(d), number: (n) => `A-${901 + n}`, title: (ids) => (ids.length === 1 ? names.get(ids[0]!)! : 'Wall, floor edge and ceiling details') })) } : {}) }, ...rest);
  }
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
    sections.push(unitSheets(d, openings.map((o) => o.id), marks));
    const habitableText = (r: SnapRoom) => { const a = floorClasses(r).habitable; return a > 0.5 ? formatArea(a, d.units) : '—'; };
    if (snap.rooms.length)
      sections.push({
        heading: 'Rooms',
        level: 2,
        paragraphs: [`${FINISH_NOTE[snap.finishBasis]} Width runs east to west, depth north to south. Ceilings are measured before beams, ducts and dropped ceilings, which are not in it.`],
        table: {
          columns: [col('m', 'Mark', 6), col('r', 'Room', 24), col('b', 'Name from', 14), col('l', 'Floor', 11), col('a', 'Finished floor', 13), col('q', 'Of it habitable', 13), col('i', 'Inside the steel', 13), col('s', 'Width × depth between finishes', 26), col('n', 'Narrowest', 11), col('h', 'Ceiling', 11)],
          rows: snap.rooms.map((r) => [r.mark, r.name, ROOM_BASIS[r.basis], levelName.get(r.levelId) ?? '', formatArea(r.usableMm2, d.units), habitableText(r), formatArea(r.rawMm2, d.units), roomSize(r, len), r.narrowMm ? len(r.narrowMm) : '—', len(r.ceilingMm)]),
        },
      });
    const parted = snap.rooms.filter((r) => r.zones.length);
    // what a person calls the room comes before what the furniture says
    const usedAs = (r: SnapRoom, z: SnapZone) => (z.uses.length ? z.uses.map((u, i) => (i ? PLACE_WORDS[u].toLowerCase() : PLACE_WORDS[u])).join(', ') : MIXED_ROOMS.has(r.use) ? 'Open floor' : r.sort ? ROOM_SORTS[r.sort].label : USE_LABELS[r.use]);
    if (parted.length)
      sections.push({
        heading: 'Rooms over several containers',
        level: 2,
        paragraphs: ['The share of each container in a room that goes through more than one, and what is done there. These areas are part of the room above, not in addition to it; the strips where walls were removed belong to the room only.'],
        table: { columns: [col('m', 'Room', 24), col('c', 'Container', 10), col('u', 'Used as', 30), col('a', 'Finished floor', 14)], rows: parted.flatMap((r) => r.zones.map((z) => [`${r.mark} ${r.name}`, cNo.get(z.containerId) ?? '', usedAs(r, z), formatArea(z.areaMm2, d.units)])) },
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
              ...f.zones.map((z) => [room, `${PLACE_WORDS[z.use]} area`, formatArea(z.areaMm2, d.units), '', '']),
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
      const placed: Pt[] = [];
      for (const u of h.units) {
        if (u.levelId !== levelId) continue;
        // beside its symbol, on the side it faces, never over it
        const e = d.entities[u.id];
        const f = e?.kind !== 'device' ? { x: 0, y: 0 } : deviceDef(e.type).mount === 'wall' || e.type === 'heatPump' ? facing(e.rot) : { x: 1, y: 0 };
        const q = P(u.at.x, u.at.y);
        const reach = e?.kind === 'device' ? Math.max(0, ...deviceSymbol(e).flatMap((g) => (g.t === 'line' ? [g.a, g.b] : g.t === 'text' ? [] : [{ x: g.c.x + f.x * g.r, y: g.c.y + f.y * g.r }])).map((p) => { const v = P(p.x, p.y); return (v.x - q.x) * f.x + (v.y - q.y) * f.y; })) : 0;
        const off = Math.max(13, reach + 5);
        // further out, or a little to one side, where another mark is there already
        const spots = [0, 1, 2].flatMap((n) => [0, 1, -1, 2, -2].map((s) => ({ x: q.x + f.x * (off + n * 7) - f.y * s * 7, y: q.y + f.y * (off + n * 7) + f.x * s * 7 })));
        const free = spots.find((v) => placed.every((w) => Math.abs(w.x - v.x) > 9 || Math.abs(w.y - v.y) > 6)) ?? spots[0]!;
        placed.push(free);
        out.push(...badge(free, u.mark, INK));
      }
      return out;
    };
    const key = drawn.map((k) => ({ label: AIR_LABELS[k].replace(/,.*/, ''), ...AIR[k] }));
    const open = [
      ...(h.unserved.length ? [`${h.unserved.length} room${h.unserved.length === 1 ? ' has' : 's have'} no unit or grille of ${h.unserved.length === 1 ? 'its' : 'their'} own.`] : []),
      ...h.unvented.map((v) => (v.what === 'bathroom' ? `${v.room} (${levelName.get(v.levelId)}): no exhaust fan.` : `${v.room} (${levelName.get(v.levelId)}): no range hood over the stove.`)),
    ];
    sections.push({
      heading: BUILD_PLAN_PARTS.hvac,
      pageBreak: true,
      paragraphs: [HVAC_NOTICE, ...hvacSummary(h), ...(open.length ? [`Open: ${open.join(' ')}`] : [])],
      table: {
        columns: [col('m', 'Mark', 7), col('u', 'Unit', 34), col('l', 'Floor', 12), col('r', 'Room', 22), col('a', 'Finished floor', 12), col('o', 'Joined to', 10), col('n', 'Run', 12), col('s', 'Size', 20)],
        rows: h.units.map((u) => [u.mark, u.label, levelName.get(u.levelId) ?? '', u.room, u.areaMm2 === null ? '—' : formatArea(u.areaMm2, d.units), u.outdoor ?? '—', u.runMm ? len(u.runMm) : '—', 'By the contractor']),
      },
      figures: floors('hvac', 'M', levels.filter((l) => h.units.some((u) => u.levelId === l.id)), 'Heating, cooling and ventilation plan', (l) => ({ openingDims: false, clear: 9, key, notice: HVAC_NOTICE, furniture: 'outline', devices: (e) => isHvac(e) || e.type === 'exhaustFan' || e.type === 'thermostat', overlay: air(l.id) }), { enlarged: 'Enlarged heating, cooling and ventilation plan' }),
    });
    const lines = h.units.filter((u) => u.type === 'miniSplit' && u.outdoor && u.runMm);
    const top = longestLineSet(d, h);
    if (top)
      sections.push({
        heading: 'Line sets, one by one',
        level: 2,
        paragraphs: [
          `The longest is ${top.mark} to ${top.outdoor}, about ${len(top.lengthMm)}. Whether that is allowed depends on the equipment: its papers give the longest line, all lines of one outdoor unit together, the greatest difference in height, the refrigerant to add, and which indoor units it takes. No equipment is chosen here, so none of these is checked.${top.oneMoreMm ? ` With one more outdoor unit the longest would be about ${len(top.oneMoreMm)}.` : ''}`,
        ],
        table: {
          columns: [col('m', 'Indoor unit', 12), col('r', 'Room', 26), col('o', 'Outdoor unit', 14), col('l', 'Length with 10% for bends', 20), col('h', 'Up or down', 14), col('p', 'Limit of the equipment', 24)],
          rows: lines.map((u) => [u.mark, u.room, u.outdoor!, len(u.runMm!), u.liftMm ? len(u.liftMm) : '—', 'Not known: none chosen']),
          total: ['All lines', '', '', len(lines.reduce((n, u) => n + u.runMm!, 0)), '', ''],
        },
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
        paragraphs: ['A unit or grille serves the room it is in. A room with only a door between it and a served room is listed as not served: with the door closed it is neither heated nor cooled. A closed closet stays damp in a humid climate: a door that lets air through, or a grille, is for the contractor to choose.'],
        table: { columns: [col('l', 'Floor', 14), col('r', 'Room', 34), col('s', 'State', 24), col('u', 'Served by', 24), col('a', 'Finished floor', 14)], rows: servedFloor(d).rooms.map(({ room, state }) => [at(room.room), room.name, AIR_STATE_LABELS[state], h.zones.find((z) => z.room.key === room.key)?.marks.join(', ') ?? (room.room.tag.air ? `No unit; decided: ${inText(ROOM_AIR[room.room.tag.air].label)}` : 'No unit of its own'), formatArea(room.usableMm2, d.units)]) },
      });
    if (h.ends.length)
      sections.push({
        heading: 'Where air and condensate leave the building',
        level: 2,
        paragraphs: ['Every run ends on an outside wall. Condensate needs a steady fall, which is not worked out. Distances from windows, doors and other intakes follow from the code and the product.'],
        table: { columns: [col('m', 'Mark', 8), col('w', 'What', 18), col('l', 'Floor', 14), col('s', 'Outside wall', 14), col('n', 'To look at', 44)], rows: h.ends.map((e) => [e.mark, e.what === 'exhaust' ? 'Exhaust air' : e.what === 'intake' ? 'Outside air in' : 'Condensate', levelName.get(e.levelId) ?? '', e.side, e.what === 'exhaust' && e.nearOpening ? 'Close to a window or door: choose another place' : '-']) },
      });
    const ways = climateWays(d);
    const usd = (c: number) => `$${(Math.round(c / 10000) * 100).toLocaleString('en-US')}`;
    if (ways)
      sections.push({
        heading: 'Ways to heat and cool this home',
        level: 2,
        paragraphs: [
          `${cost ? 'By published national averages, installed; nothing' : 'What each costs is in the cost pages, when they are chosen. Nothing'} is sized, because that takes a load calculation.${ways.peak.heatBtuh !== null ? ` Through walls, windows and leaks about ${Math.round(ways.peak.heatBtuh / 100) * 100} Btu/h leave it on the coldest design day${ways.peak.coolBtuh !== null ? ` and ${Math.round(ways.peak.coolBtuh / 100) * 100} enter on the hottest, before sun, people and damp air` : ''}: a size to talk about.` : ''}`,
          ...(ways.indirect.length ? [`Without air of their own as drawn: ${ways.indirect.join(', ')}. That is no fault by itself: it needs a way for the air that somebody decided on, and an open door is none.`] : []),
        ],
        table: {
          columns: [col('w', 'Way', 20), col('o', 'What', 34), ...(cost ? [col('p', 'Average', 11), col('r', 'Range', 18)] : []), col('g', 'For it', 32), col('b', 'Against it', 40)],
          rows: ways.ways.map((w) => [w.label, w.what, ...(cost ? [w.cents ? usd(w.cents.mid) : 'No price', w.cents ? `${usd(w.cents.low)} to ${usd(w.cents.high)}` : '—'] : []), w.good, w.bad]),
        },
      });
    const all = energyYear(d);
    if (all.kwh > 0)
      sections.push({
        heading: 'Electricity in a year',
        level: 2,
        paragraphs: [
          `${all.open.length ? 'At least' : 'About'} ${Math.round(all.kwh).toLocaleString('en-US')} kWh${cost && all.dollars !== null ? `, $${Math.round(all.dollars).toLocaleString('en-US')} at $${d.energyFigures!.priceKwh} a kWh` : ''}${all.eui !== null ? `, ${all.eui.toFixed(1)} kBtu for each square foot of finished floor` : ''}. Worked out from the figures entered, by degree days: a screening to compare plans with, no simulation, no proof for an energy code, and no ground to call the home efficient.${all.open.length ? ` Not known: ${all.open.join(', ')}.` : ''}`,
          ...(all.freshAirKwh !== null ? [`Fresh air at the rate of ASHRAE 62.2 takes along about ${Math.round(all.freshAirKwh).toLocaleString('en-US')} kWh of heat in a heating season; a unit with heat recovery keeps part of it. It is in none of the lines.`] : []),
        ],
        table: { columns: [col('w', 'What', 34), col('k', 'kWh a year', 18), col('h', 'How, or what is missing', 88)], rows: all.lines.map((l): string[] => [l.label, l.kwh === null ? 'Not known' : Math.round(l.kwh).toLocaleString('en-US'), l.kwh === null ? `Not entered: ${l.missing.join(', ')}` : l.how]) },
      });
    const near = noiseSources(d);
    if (near.length)
      sections.push({
        heading: 'Machines and pipes near bedrooms',
        level: 2,
        paragraphs: ['By place only. How loud a machine is stands on its data sheet; no rating is given here.'],
        table: { columns: [col('w', 'What', 56), col('d', 'Away', 16), col('h', 'What helps', 76)], rows: near.map((n): string[] => [n.text, n.what === 'outdoor-unit' ? formatLength(n.distanceMm, d.units) : 'in it', n.help]) },
      });
    const sun = turnings(d);
    if (sun)
      sections.push({
        heading: 'Which way the home stands',
        level: 2,
        paragraphs: [`Windows and outside doors toward the low sun of morning (east) and afternoon (west), which comes in under a roof, and the same home turned or mirrored on the lot.${sun.known ? '' : ' Which way the plan faces is not entered: its top is taken to face north.'} Geometry only: no weather, trees or shade of its own. The building costs the same whichever way it stands; the way in, pipes and setbacks can change.`],
        table: { columns: [col('h', 'Home', 50), col('n', 'North', 18), col('e', 'East', 18), col('s', 'South', 18), col('w', 'West', 18)], rows: [sun.now, ...sun.all.filter((t) => t !== sun.now).slice(0, 4)].map((t, n): string[] => [n ? `${turnName(t)[0]!.toUpperCase()}${turnName(t).slice(1)}` : 'As it stands', ...COMPASS.map((k) => formatArea(t.sf[k] * 92903.04, d.units))]) },
      });
    const fresh = freshAirNeed(d);
    const damp = dampRooms(d);
    if (fresh)
      sections.push({
        heading: 'Fresh air and damp rooms',
        level: 2,
        paragraphs: [
          `For ${Math.round(fresh.floorSf).toLocaleString('en-US')} sq ft and ${fresh.bedrooms} ${fresh.bedrooms === 1 ? 'bedroom' : 'bedrooms'} the ASHRAE 62.2 standard asks for about ${Math.ceil(fresh.wholeCfm)} cubic feet of outside air a minute, all the time: ${FRESH_AIR.perSf} for each square foot and ${FRESH_AIR.perPerson} for each bedroom and one more. ${fresh.unit ? 'A unit that brings it in is drawn: compare it with its data sheet.' : 'No unit that brings it in is drawn.'} Each bathroom ${FRESH_AIR.bathNow} when used, or ${FRESH_AIR.bathAlways} always; the kitchen ${FRESH_AIR.kitchenNow} when used. The code adopted at the place may ask for other figures. Source: ${FRESH_AIR_SOURCE.title}.`,
          'Fans that blow out need air that comes in, or they pull it through seams and, with a gas appliance, back down its flue. Cooling alone does not keep a home dry: on mild humid days it hardly runs.',
          ...(damp.length ? [] : ['Every bathroom, kitchen and closed room has a way out for damp air drawn or decided.']),
        ],
        ...(damp.length ? { table: { columns: [col('r', 'Room', 36), col('f', 'Damp from', 28), col('o', 'Not settled', 76)], rows: damp.map((x): string[] => [x.name, x.from, x.open]) } } : {}),
      });
    const steel = steelTemps(d);
    if (steel.rows.length)
      sections.push({
        heading: 'Whether damp air condenses on the steel',
        level: 2,
        paragraphs: [
          `The warmth of the first cold face room air can reach, from the R-values of the layers inside and outside of it, in steady cold, at ${INSIDE_F.heat} °F inside. ${steel.missing.length ? `Not entered: ${steel.missing.join(', ')}.` : `Room air at the humidity entered has its dew point at ${steel.dewF!.toFixed(0)} °F.`} Steel ribs, posts and rails are colder than this, and drying is not worked out: it finds build-ups to question and approves none.`,
        ],
        table: {
          columns: [col('m', 'Mark', 8), col('s', 'Surface', 26), col('o', 'R outside', 11), col('i', 'R inside', 11), col('t', 'Face in winter', 15), col('h', 'Dry up to', 15), col('x', 'What it means', 60)],
          rows: steel.rows.map((r) => [r.mark, r.label, r.outsideR.toFixed(1), r.insideR.toFixed(1), r.winterF === null ? 'Not known' : `${r.winterF.toFixed(0)} °F`, r.maxRhPct === null ? 'Not known' : `${Math.floor(r.maxRhPct)}% humidity`, r.text]),
        },
      });
    const area = (mm2: number) => (mm2 ? formatArea(mm2, d.units) : '-');
    if (h.zones.length)
      sections.push({
        heading: 'What the design gives for a load calculation',
        level: 2,
        paragraphs: [`No load is worked out and no unit is sized: that is ACCA Manual J and Manual S work, and Manual D for ducts, by the contractor. ${d.insulation ? 'The insulation chosen is in the construction sections.' : 'No insulation is chosen yet.'} Not known here: outdoor design temperatures, the values of windows and doors, and air leakage. North is the north of the plan.`],
        table: { columns: [col('r', 'Room', 30), col('a', 'Finished floor', 14), col('h', 'Ceiling', 12), col('n', 'Openings north', 14), col('e', 'East', 12), col('s', 'South', 12), col('w', 'West', 12)], rows: loadInputs(d).map((r) => [r.name, formatArea(r.areaMm2, d.units), len(r.ceilingMm), area(r.outsideOpenings.North), area(r.outsideOpenings.East), area(r.outsideOpenings.South), area(r.outsideOpenings.West)]) },
      });
  }

  const report = (s: readonly ConstructionSection[]) => constructionReport({ project: i.project, at: i.at, doc: d, takeoff: i.takeoff, prices: null }, { prices: false, sections: s }).sections;
  if (parts.has('cuts')) {
    const system = d.units === 'metric' ? 'metric' : 'imperial';
    sections.push({ heading: BUILD_PLAN_PARTS.cuts, pageBreak: true, paragraphs: ['Cut the longest pieces first and measure on site before cutting. The number before each line is how many pieces of stock are cut that way.', ...LINEAR_ASSUMPTIONS] });
    // every piece by the number its wall, door or window has on the plans, not “interior wall”
    const place = (id: string) => wNo.get(id) ?? marks.get(id);
    const takeoff = { records: i.takeoff.records.map((r) => (place(r.subject.id) ? { ...r, subject: { ...r.subject, label: `${place(r.subject.id)} ${r.subject.label}` } } : r)) };
    const drawn: Part[] = [];
    for (const item of planLinear(d, takeoff, system).items) {
      const r = item.results.find((x) => x.stock.id === item.recommended);
      if (r) drawn.push(...stickParts(item.itemKey, item.label, r, len));
      if (r) sections.push({ heading: `${item.label}: ${r.sticks} pieces of ${r.stock.label}`, level: 2, table: cutTable(d, r) });
    }
    const { surfaces } = boardSurfaces(d, takeoff);
    if (surfaces.length) {
      const plan = planSheets(surfaces, SHEET_SIZES.filter((z) => z.system === system));
      const best = plan.results.find((r) => r.size.id === plan.recommended);
      if (best) drawn.push(...boardParts('board', surfaces, best.size, len));
      if (best)
        sections.push({
          heading: `Gypsum board: ${best.sheets} sheets of ${best.size.label}`,
          level: 2,
          paragraphs: [...boardFigures(d, i.takeoff, best), ...plan.assumptions],
          table: {
            columns: [col('s', 'Surface', 34), col('z', 'Size', 20), col('n', 'Sheets', 8, 'number'), col('o', 'Hang', 12), col('c', 'Pieces to cut (width × length)', 60)],
            rows: alike(cutAll(surfaces, best.size).map((c, n) => {
              const x = surfaces[n]!;
              const by = new Map<string, number>();
              for (const q of c.pieces) if (q.cut !== 'whole' || q.ripped) {
                const k = `${len(Math.min(q.w, q.h))} × ${len(Math.max(q.w, q.h))}`;
                by.set(k, (by.get(k) ?? 0) + 1);
              }
              return [x.label, `${len(x.runMm)} × ${len(x.acrossMm)}`, c.sheets, c.orientation, [...by].map(([k, n]) => `${n} of ${k}`).join('; ') || 'whole sheets only'];
            })),
          },
        });
    }
    const floor = floorSheetPlan(d);
    if (floor) {
      drawn.push(...boardParts('floor', floor.surfaces, floor.size, len, floor.kerfMm));
      sections.push({
        heading: `Replacement floor: ${floor.results[0]!.sheets} sheets of ${floor.size.label}`,
        level: 2,
        paragraphs: floor.assumptions,
        table: {
          columns: [col('s', 'Floor', 34), col('z', 'Size', 20), col('n', 'Sheets', 8, 'number'), col('o', 'Laid', 12)],
          rows: cutAll(floor.surfaces, floor.size, floor.kerfMm).map((c, n) => { const x = floor.surfaces[n]!; return [x.label, `${len(x.runMm)} × ${len(x.acrossMm)}`, c.sheets, c.orientation === 'vertical' ? 'across' : 'lengthwise']; }),
        },
      });
    }
    if (drawn.length)
      sections.push({
        heading: 'Cutting diagrams',
        level: 2,
        paragraphs: cutKey(!!d.boardCutting?.share),
        figures: figuresOf('cutting', compose({ parts: drawn, readable: EASY, number: (n) => `A-${951 + n}`, title: (_, n, of) => `Cutting diagrams${of > 1 ? `, ${n + 1} of ${of}` : ''}` })),
      });
    sections.push(...report(parts.has('schedules') ? ['steel'] : ['openings', 'steel']).map((s): Section => ({ ...s, level: 2 })));
  }
  if (parts.has('materials')) {
    sections.push({ heading: BUILD_PLAN_PARTS.materials, pageBreak: true }, ...report(['takeoff', 'equipment']).map((s): Section => ({ ...s, level: 2 })));
    const wires = electricalMaterials(d);
    if (wires.length) sections.push({ heading: 'Electrical material', level: 2, paragraphs: ['Counted from the electrical plan. Cable is measured along the walls and over the ceiling, with 15% added.'], table: { columns: [col('i', 'Item', 50), col('q', 'Quantity', 10, 'quantity'), col('u', 'Unit', 8)], rows: wires.map((m) => [m.label, m.qty, m.unit]) } });
    const { pipe, fittings } = water ?? plumbingPlan(d);
    // not a second time in a set that has the plumbing pages
    if (water && (pipe.length || fittings.length)) sections.push({ heading: 'Pipe, fittings and valves', level: 2, paragraphs: ['Listed once in this set, under Plumbing plans and fixture schedule: “Pipe lengths” and “Fittings and valves”.'] });
    else if (pipe.length) sections.push({ heading: 'Pipe', level: 2, paragraphs: ['Measured on the schematic runs, with a drop at each supply. Vents are not in these lengths.'], table: pipeTable(pipe) });
    if (!water && fittings.length) sections.push(fittingsTable(fittings));
  }
  if (parts.has('systems')) sections.push({ heading: BUILD_PLAN_PARTS.systems, pageBreak: true }, ...report(['structure', 'welding', 'waterproofing', 'insulation', 'roofing']).map((s): Section =>
    // the same openings, with nothing entered for any of them, are already listed with their places
    s.key === 'structure' && s.table?.rows.length && parts.has('elevations') && snap.structural.every((x) => x.engineering === 'unresolved')
      ? { ...s, level: 2, table: undefined, paragraphs: [`All ${snap.structural.length} places where container steel is cut are listed once in this set, under “Openings in container steel”. No reinforcement is entered for any of them: every one is UNRESOLVED and needs a licensed engineer.`] }
      : { ...s, level: 2 }));
  if (parts.has('steps')) sections.push({ heading: BUILD_PLAN_PARTS.steps, pageBreak: true }, ...report(['engineering', 'checklist']).map((s): Section => ({ ...s, level: 2 })));

  function fittingsTable(fittings: PlumbingPlan['fittings']): Section {
    return {
      heading: 'Fittings and valves',
      level: 2,
      paragraphs: ['Counted: every turn of a schematic run is an elbow, every branch a tee. Estimated: the usual valves, traps and flanges of the fixtures that are drawn, one set each. Not counted, or unknown, is said in its row: nothing there is zero. The plumber’s layout decides the final list.'],
      table: { columns: [col('f', 'Fitting', 34), col('s', 'For', 14), col('z', 'Usual size', 12), col('n', 'Number', 10, 'number', '-'), col('h', 'How known', 40)], rows: [...fittings.map((f): Cell[] => [FITTING_LABELS[f.kind], SYSTEM[f.system], inches(f.sizeIn), f.qty, f.kind === 'elbow' || f.kind === 'tee' ? 'Counted' : 'Estimated']), ...NOT_COUNTED.map(([what, why]): Cell[] => [what, '-', '-', null, why])] },
    };
  }
  function pipeTable(pipe: PlumbingPlan['pipe']) {
    // hot pipe along its whole length; for cold pipe it depends on the climate and on where the pipe lies
    const cover = { hot: (mm: number) => `${len(mm)}, for this pipe size`, cold: () => 'Where it can freeze or drip: by climate', drain: () => '-' };
    return { columns: [col('s', 'System', 20), col('d', 'Usual size', 14), col('l', 'Length', 16), col('i', 'Pipe insulation', 36)], rows: pipe.map((p) => [SYSTEM[p.system], inches(p.sizeIn), len(p.lengthMm), cover[p.system](p.lengthMm)]) };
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
    // supports side by side under two containers that meet: both are drawn, and their marks stand together at the first
    const named = sp.points.map((p, n) => ({ ...p, said: sp.points.slice(0, n).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 300) ? '' : sp.points.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 300).map((q) => q.mark).join(', ') }));
    const posts = postPlaces(d);
    const entries = utilityEntries(d);
    /** each where it comes in, or as near as it is clear of the others and of the marks of the supports: then a line leads to the place */
    const utilityMarks = (P: (x: number, y: number) => Pt): Prim[] => {
      const R = 3.6;
      const rings: Pt[] = [];
      const names = named.map((p) => { const c = P(p.x, p.y); return { minX: c.x - 1.6, maxX: c.x + 2.2 + p.said.length * 1.3, minY: c.y - 4, maxY: c.y + 1.6 }; });
      const clear = (c: Pt) => rings.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > 2 * R) && names.every((b) => c.x + R < b.minX || c.x - R > b.maxX || c.y + R < b.minY || c.y - R > b.maxY);
      return entries.flatMap((u): Prim[] => {
        if (!u.at) return [];
        const at = P(u.at.x, u.at.y);
        const steps = [0, ...Array.from({ length: 30 }, (_, k) => [k + 1, -k - 1]).flat()];
        const c = steps.flatMap((k) => [{ x: at.x + k, y: at.y }, { x: at.x, y: at.y + k }]).find(clear) ?? at;
        rings.push(c);
        const far = Math.hypot(c.x - at.x, c.y - at.y);
        return [...(far > R ? [line(at.x, at.y, c.x + ((at.x - c.x) * 3.3) / far, c.y + ((at.y - c.y) * 3.3) / far, 0.13, COLD)] : []), ...badge(c, UTILITY_MARKS[u.utility], COLD)];
      });
    };
    const overlay = (P: (x: number, y: number) => Pt): Prim[] => [
      ...gx.flatMap((x, n) => { const p = P(x, low.minY); const q = P(x, low.maxY); return [line(p.x, p.y, q.x, q.y + 10, 0.13, '#555', [4, 1, 1, 1]), ...badge({ x: q.x, y: q.y + 13 }, String(n + 1), INK)]; }),
      ...gy.flatMap((y, n) => { const p = P(low.minX, y); const q = P(low.maxX, y); return [line(p.x, p.y, q.x + 10, q.y, 0.13, '#555', [4, 1, 1, 1]), ...badge({ x: q.x + 13, y: q.y }, letter(n), INK)]; }),
      ...named.flatMap((p): Prim[] => {
        const c = P(p.x, p.y);
        const r = p.kind === 'corner' ? 1.5 : 1.1;
        return [{ t: 'poly', pts: [{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y - r }, { x: c.x + r, y: c.y + r }, { x: c.x - r, y: c.y + r }], closed: true, w: 0.35, stroke: INK, fill: '#fff' }, ...(p.said ? [text(c.x + 2.2, c.y - 2, p.said, 1.8, 'start', true)] : [])];
      }),
      ...posts.flatMap((p): Prim[] => { const c = P(p.x, p.y); return [{ t: 'poly', pts: [{ x: c.x, y: c.y - 1.9 }, { x: c.x + 1.9, y: c.y }, { x: c.x, y: c.y + 1.9 }, { x: c.x - 1.9, y: c.y }], closed: true, w: 0.35, stroke: '#b91c1c', fill: '#fff', dash: [0.8, 0.5] }, text(c.x + 2.4, c.y - 1.6, p.mark, 1.8, 'start', true, '#b91c1c')]; }),
      ...utilityMarks(P),
      ...containers.filter((c) => c.levelId === ground.id).map((c) => { const m = P(c.cx, c.cy); return text(m.x, m.y, cNo.get(c.id)!, 3, 'middle', true, '#555'); }),
    ];
    const boxesOnly: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind === 'container')) };
    sections.push({
      heading: BUILD_PLAN_PARTS.foundation,
      pageBreak: true,
      paragraphs: [status, 'Positions come from the containers alone and are measured. Footing or pier size, depth, reinforcement, anchors and soil bearing are not given: the engineer designs them for the site. Site drainage is not drawn.', ...supportText(d, len), ...(sp.unplaced ? [`${sp.unplaced} extra support${sp.unplaced === 1 ? ' is' : 's are'} entered by number only and cannot be drawn.`] : [])],
      figures: figuresOf('foundation', compose({ parts: [planOf(ground.id, { design: boxesOnly, openingDims: false, clear: 4, extents: low, overlay })], scales: PLAN_SCALES, readable: EASY, number: (n) => `S-${201 + n}`, title: () => `Foundation support plan, conceptual${assumed ? ' (assumed)' : ''} — ${ground.name}`, notice: 'Conceptual: positions only. Sizes, depth, reinforcement and anchors by a licensed engineer.', foot: northFoot() })),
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
    const hs = heights(d, (water ??= plumbingPlan(d)));
    if (hs)
      sections.push({
        heading: 'Heights from the floor to the sewer',
        level: 2,
        paragraphs: [
          `One set of heights for the foundation and the drains, for planning.${hs.missing.length ? ` Not entered: ${hs.missing.join(', ')}.` : ''} Pipes that pass steel rails or supports need the engineer’s consent there.`,
          ...hs.needs.map((x) => `${x.label}: the finished floor at ${x.floorFt.toFixed(2)} ft or higher${x.raiseMm === null ? '' : x.raiseMm > 1 ? `, ${len(x.raiseMm)} above the one entered` : ', as it is now'}.`),
          ...(hs.needs.some((x) => x.raiseMm !== null && x.raiseMm > 1) ? [`Instead of raising the home: fixtures nearer to where the drain leaves, or the inlet on another side. Every foot less of drain is ${len(hs.perFootMm)} less of height. Or a pump that lifts the waste, which needs power.`] : []),
        ],
        table: {
          columns: [col('h', 'Height', 40), col('f', 'From the finished floor', 20), col('e', 'Elevation', 14), col('s', 'Comes from', 36)],
          rows: hs.rows.map((x) => [x.label, x.mm === null ? 'Not known' : Math.abs(x.mm) < 1 ? '0' : `${len(Math.abs(x.mm))} ${x.mm < 0 ? 'below' : 'above'}`, x.elevationFt === null ? '—' : `${x.elevationFt.toFixed(2)} ft`, x.from]),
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
  function dimensions() {
    const rooms = snap.rooms.filter((r) => r.finished);
    if (!rooms.length) return;
    const stairs = es.flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? [entityRect(d, e)!] : []));
    const names = rooms.map((r) => ({ levelId: r.levelId, lines: [`${r.mark} ${r.name}`, formatArea(r.usableMm2, d.units)], mark: r.mark, rects: r.finished!.rects, at: r.finished!.labelAt }));
    sections.push({
      heading: EXTRA_PLAN_PARTS.dimensions,
      pageBreak: true,
      paragraphs: ['The lines inside the rooms are clear sizes between finished walls. The insulation, linings and finishes of this design decide them: measure again on site before anything is ordered or cut. A room that is not a rectangle has a line for each of its widths and depths. The places of inside walls are in the table of wall framing, those of doors and windows in their schedules.'],
      figures: floors('dimensions', 'AD', levels.filter((l) => rooms.some((r) => r.levelId === l.id)), 'Dimensioned plan', (l) => ({ clear: 4, furniture: 'none', labels: names, overlay: (P: (x: number, y: number) => Pt) => rooms.flatMap((r, n) => (r.levelId === l.id ? spanLines(roomSpans(r.finished!.rects), P, len, LETTERS, names[n]!, stairs) : [])) }), { enlarged: 'Enlarged dimensioned plan' }),
    });
  }
  function enlargedRooms() {
    const rooms = wetRooms(snap, d);
    if (!rooms.length) return;
    const all = rooms.map((w) => ({ w, walls: insideWalls(d, w) }));
    const floorsOf = (id: string): Part => {
      const { w } = all.find((x) => x.w.room.key === id)!;
      const r = { minX: w.rect.minX - 250, minY: w.rect.minY - 250, maxX: w.rect.maxX + 250, maxY: w.rect.maxY + 250 };
      return { id, draw: (k, L) => planSheet(d, w.room.levelId, { ...plan, letters: L, ratio: whole(k), bare: true, openingDims: false, extents: r, part: { rect: r, matches: [] }, labels: [], outside: (_P: unknown, b: Rect): Prim[] => [text((b.minX + b.maxX) / 2, b.maxY + 4 * L, `${w.label}, plan`, 2.4, 'middle', true)] }).prims };
    };
    const title = new Map(all.flatMap(({ w, walls }) => [[w.room.key, `${w.label}, plan`] as const, ...walls.map((x) => [x.id, x.title] as const)]));
    const drawn = all.flatMap(({ w, walls }) => [floorsOf(w.room.key), ...walls.map((x) => wallPart(d, x))]);
    const sheet = compose({ parts: drawn, scales: SCALES.filter((s) => s.ratio >= 16), readable: d.units === 'metric' ? 25 : 24, number: (n) => `A-${701 + n}`, title: (ids) => { const names = [...new Set(ids.map((id) => title.get(id)!.split(/, (?:plan|looking)/)[0]!))]; return names.length > 2 ? 'Enlarged rooms and their walls' : `Enlarged: ${listed(names)}`; } });
    sections.push({
      heading: EXTRA_PLAN_PARTS.wetrooms,
      pageBreak: true,
      paragraphs: [ROOM_SHEET_NOTE],
      figures: figuresOf('wetroom', sheet),
      table: {
        columns: [col('r', 'Room', 34), col('v', 'Seen', 16), col('p', 'At this wall, from left to right', 60), col('h', 'Ceiling', 16), col('s', 'Sheet', 12)],
        rows: all.flatMap(({ w, walls }) => walls.map((x) => [w.label, x.title.split(', ').at(-1)!, wallWords(x), len(x.ceilingMm), `A-${701 + (sheet.on.get(x.id) ?? 0)}`])),
      },
    });
  }
  function ceilings() {
    const c = ceilingPlan(d);
    const things = c.rooms.flatMap((r) => r.things);
    if (!things.length) {
      sections.push({ heading: EXTRA_PLAN_PARTS.ceilings, pageBreak: true, paragraphs: ['This design has nothing on its ceilings. Lay out the electrical work (File → Build plans → Lay out electrical), then make the plans again.'] });
      return;
    }
    const names = c.rooms.flatMap((r) => (r.room.finished ? [{ levelId: r.room.levelId, lines: [`${r.room.mark} ${r.room.name}`, `Ceiling ${len(r.heightMm)}`], mark: r.room.mark, rects: r.room.finished.rects, at: r.room.finished.labelAt }] : []));
    const dark = c.rooms.filter((r) => r.things.some((x) => x.switches === 0));
    sections.push({
      heading: EXTRA_PLAN_PARTS.ceilings,
      pageBreak: true,
      paragraphs: [
        ELECTRICAL_NOTICE,
        'The ceilings seen from above, as the floor plan: north is where it is there. Lights and the switches of the same room on the same circuit have the same letter. A bathroom fan has the letter of the lights, and a switch of its own beside theirs. Symbols that would cover each other are drawn a little apart: the list below has the places.',
        'Ceiling heights are from finished floor to finished ceiling, the lowest of the containers of the room. Beams where walls were removed, ducts and pipes below the ceiling are not in them.',
        ...(dark.length ? [`No switch on the circuit of the lights in: ${dark.map((r) => r.room.name).join(', ')}.`] : []),
      ],
      figures: floors('ceiling', 'RC', levels.filter((l) => things.some((x) => x.levelId === l.id)), 'Ceiling plan with lights', () => ({ openingDims: false, clear: 9, notice: ELECTRICAL_NOTICE, furniture: 'none', labels: names, devices: (e) => c.marks.has(e.id), deviceMarks: (e) => c.marks.get(e.id) }), { enlarged: 'Enlarged ceiling plan' }),
    });
    sections.push({
      heading: 'Ceilings of the rooms',
      level: 2,
      table: {
        columns: [col('r', 'Room', 30), col('l', 'Floor', 14), col('h', 'Ceiling height', 16), col('f', 'Ceiling finish', 30), col('n', 'On the ceiling and walls', 50)],
        rows: c.rooms.map((r) => {
          const n = new Map<string, number>();
          for (const x of r.things) n.set(x.label, (n.get(x.label) ?? 0) + 1);
          return [`${r.room.mark} ${r.room.name}`, levelName.get(r.room.levelId) ?? '', len(r.heightMm), r.finish ?? 'Not chosen', [...n].map(([k, q]) => counted(q, k)).join(', ') || '—'];
        }),
      },
    });
    sections.push({
      heading: 'Where things go on the ceilings',
      level: 2,
      paragraphs: ['To the middle of each, from the finished wall, or the edge of the room, on its west and on its north side.'],
      table: {
        columns: [col('m', 'Mark', 8), col('t', 'What', 40), col('r', 'Room', 28), col('w', 'From the west', 18), col('n', 'From the north', 18), col('s', 'Switches', 12)],
        rows: things.filter((x) => x.westMm !== null && x.northMm !== null).map((x) => [x.mark, x.label, x.room, len(x.westMm!), len(x.northMm!), x.switches === null ? '—' : x.switches || 'None']),
      },
    });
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
    const wires = wiringRuns(d, cs).filter((w) => w.pts.length > 1);
    // stretches many circuits share are one line: which circuit a device is on is said by its number
    const cables = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => {
      const once = new Set<string>();
      return wires.flatMap((w) => (w.levelId !== levelId ? [] : w.pts.slice(1).flatMap((b, i): Prim[] => {
        const ends = [w.pts[i]!, b].map((q) => `${Math.round(q.x)},${Math.round(q.y)}`).sort().join(' ');
        if (once.has(ends)) return [];
        once.add(ends);
        return [{ t: 'poly', pts: [P(w.pts[i]!.x, w.pts[i]!.y), P(b.x, b.y)], closed: false, w: 0.18, stroke: CABLE, dash: [1.2, 0.8] }];
      })));
    };
    const cableKey: KeyItem[] = wires.length ? [{ label: 'Cable over the ceiling, schematic', w: 0.18, color: CABLE, dash: [1.2, 0.8] }] : [];
    sections.push({
      heading: BUILD_PLAN_PARTS.electrical,
      pageBreak: true,
      paragraphs: [ELECTRICAL_NOTICE, `Planning layout: outlets at most ${len(ELECTRICAL_PLAN.outletSpacing)} apart along a wall. The small number beside a device is its circuit in the panel schedule. Symbols that would cover each other are drawn a little apart: do not measure from a symbol.${wires.length ? ' Dashed lines show how the cables could run over the ceiling, square to the walls, from the panel from device to device; circuits that share a way share a line. The electrician decides the real way, and an engineer where cables pass through steel.' : ''}`],
      figures: floors('electrical', 'E', levels, 'Electrical plan', (l) => ({ openingDims: false, key: cableKey, overlay: cables(l.id), clear: 9, notice: ELECTRICAL_NOTICE, furniture: 'outline', devices: (e) => !isHvac(e) || !!e.circuit, deviceMarks: (e) => (e.circuit && no.has(e.circuit) ? String(no.get(e.circuit)) : undefined) }), { enlarged: 'Enlarged electrical plan', extra: electricalKey(d, (Object.keys(DEVICE_DEFS) as DeviceType[]).filter((t) => devices.some((e) => e.type === t))), extraTitle: 'symbols' }),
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
          return [n + 1, c.name, `${c.amps} A, ${c.poles === 2 ? '240 V' : '120 V'}`, c.cable, [...by].map(([k, q]) => counted(q, k)).join(', '), [...(g.ground.length ? [`ground fault: ${g.ground.map((p) => PROTECTION_PLACES[p]).join(', ')}`] : []), ...(g.arc ? ['arc fault: rooms'] : [])].join('; ') || '-', `about ${len(Math.round(c.cableMm / 304.8) * 304.8)}`];
        }),
      },
    });
    sections.push({
      heading: 'Load inventory',
      level: 2,
      paragraphs: [`What the electrician’s load calculation has to take in, for ${Math.round(designSnapshot(d).rooms.reduce((s, r) => s + r.usableMm2, 0) / 92903.04).toLocaleString('en-US')} sq ft of finished floor. This is not a load calculation: it is what has to go into one. The next table begins it, as far as ratings are entered.`],
      table: {
        columns: [col('c', 'Circuit', 30), col('w', 'What it feeds', 44), col('q', 'Count', 8, 'number'), col('v', 'Voltage', 10), col('r', 'Rating', 30)],
        rows: loadInventory(d, cs).map((x) => [x.circuit, x.what, x.count, `${x.volts} V`, x.plate ? 'Not entered: from the data plate' : 'By the method of the code']),
      },
    });
    const load = loadEstimate(d);
    if (load) {
      const va = (n: number) => `${Math.round(n).toLocaleString('en-US')} VA`;
      const least = load.missing.length ? 'at least ' : 'about ';
      sections.push({
        heading: 'Preliminary load calculation',
        level: 2,
        paragraphs: [
          `By ${LOAD_METHOD}. Later editions count differently, and the one adopted at the place decides. It comes to ${least}${va(load.totalVa)}, ${least}${Math.ceil(load.amps)} A at 240 V. ${load.missing.length ? `That is no answer yet: no rating is entered for ${[...new Set(load.missing)].join(', ')}.` : 'Every rating is as entered from the data plates.'}`,
          load.serviceAmps === null ? 'No service size is entered, and none is assumed to be enough.' : load.enough === false ? `The service entered, ${load.serviceAmps} A, is too small for it.` : load.enough ? `The service entered, ${load.serviceAmps} A, is not exceeded, with ${Math.floor(load.serviceAmps - load.amps)} A left. The electrician confirms it.` : `Whether the service entered, ${load.serviceAmps} A, is enough is not known until the ratings are complete.`,
          'Fans, the range hood, the refrigerator and the washer are taken to be on the general circuits. Pool equipment and workshop machines are not drawn, so they are not in it.',
        ],
        table: {
          columns: [col('w', 'What', 46), col('r', 'How it counts', 54), col('v', 'Load', 20)],
          rows: [
            ['Lights and outlets', `${Math.round(load.floorSf).toLocaleString('en-US')} sq ft over the outside of the containers, 3 VA each`, va(load.lightingVa)],
            ['Kitchen and laundry circuits', `${load.circuits} at 1,500 VA`, va(load.circuitVa)],
            ...load.items.filter((q) => q.kind === 'fixed').map((q) => [`${q.label}${q.place ? `, ${q.place}` : ''}`, q.why ?? 'its data plate', q.watts === null ? 'Not entered' : va(q.watts)]),
            ['All of these', 'the first 10,000 VA in full, 40% of the rest', va(load.generalVa)],
            ...load.items.filter((q) => q.kind !== 'fixed').map((q) => [`${q.label}${q.place ? `, ${q.place}` : ''}`, q.kind === 'car' ? 'in full, to be careful' : (q.why ?? 'heating and cooling in full'), q.watts === null ? 'Not entered' : va(q.watts)]),
            ['Together', '', `${load.missing.length ? 'at least ' : ''}${va(load.totalVa)}`],
          ],
        },
      });
    }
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
    const machines = serviceSection(d);
    if (machines) sections.push(machines);
    sections.push(...networkSections(d), ...powerSections(d));
    const loose = openCircuits(d);
    if (loose.length)
      sections.push({
        heading: 'Not in the panel schedule yet',
        level: 2,
        paragraphs: ['These are on the plans and have no circuit. The breaker spaces above do not include them.'],
        table: { columns: [col('d', 'Device', 40), col('l', 'Floor', 14), col('w', 'What is missing', 60)], rows: loose.map(({ device: e, why }) => [deviceDef(e.type).label, levelName.get(e.levelId) ?? '', why === 'product' ? isPowerDevice(e.type) ? 'The product: breaker, wire and switching follow from its data plate and the electrician’s design' : d.energy?.water ? `The product (${ENERGIES[d.energy.water].toLowerCase()}, as chosen): its supply follows from its data plate` : 'The product: electric or gas, its breaker, wire and vent follow from its data plate' : 'A circuit: choose one in its properties, or lay out electrical again']) },
      });
  }
  /** Every place where a service passes the steel or the floor, on one drawing for all trades: from the register the lists are made of. */
  function passages() {
    const book = crossingBook(d);
    if (!book.list.length) return;
    const marks = snap.marks.containers;
    const color = { plumbing: WASTE, electrical: INK, hvac: COLD } as const;
    const points = (levelId: string) => (P: (x: number, y: number) => Pt): Prim[] => {
      // what belongs to one fixture or unit at one place has one label
      const spots = new Map<string, { at: Pt; name: string; letters: string[]; trade: keyof typeof color }>();
      for (const { x } of book.list) {
        if (x.levelId !== levelId || !x.at) continue;
        const [name, ...rest] = x.mark.split('-');
        const key = `${name} ${Math.round(x.at.x / 300)} ${Math.round(x.at.y / 300)}`;
        const s = spots.get(key) ?? { at: P(x.at.x, x.at.y), name: name!, letters: [], trade: x.trade };
        s.letters.push(rest.join('-'));
        spots.set(key, s);
      }
      const out: Prim[] = [];
      const placed: Pt[] = [...spots.values()].map((s) => s.at);
      for (const s of spots.values()) {
        const at = [7, 11, 15, 19].flatMap((far) => Array.from({ length: 8 }, (_, k) => ({ x: s.at.x + Math.cos((k * Math.PI) / 4) * far, y: s.at.y + Math.sin((k * Math.PI) / 4) * far }))).find((q) => placed.every((m) => m === s.at ? Math.hypot(m.x - q.x, m.y - q.y) > 5 : Math.hypot(m.x - q.x, m.y - q.y) > 7.5)) ?? s.at;
        placed.push(at);
        out.unshift({ t: 'poly', pts: [s.at, at], closed: false, w: 0.18, stroke: color[s.trade] });
        out.push({ t: 'poly', pts: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: s.at.x + Math.cos((k * Math.PI) / 4) * 0.8, y: s.at.y + Math.sin((k * Math.PI) / 4) * 0.8 })), closed: true, w: 0.3, stroke: color[s.trade] }, ...badge(at, s.name, color[s.trade]));
      }
      return out;
    };
    const place = (x: (typeof book.list)[number]['x']) => (!x.at ? 'not known' : [x.fromWestMm === null ? '' : `${crossingPlace(x.fromWestMm, d)} from west`, x.fromNorthMm === null ? '' : `${crossingPlace(x.fromNorthMm, d)} from north`].filter(Boolean).join(', '));
    sections.push({
      heading: 'Where services pass the steel and the floor',
      level: 2,
      pageBreak: true,
      paragraphs: [
        `${book.list.length} places for all trades on one drawing; ${book.settled} ${book.settled === 1 ? 'is' : 'are'} settled by what is entered${book.problems ? `, ${book.problems} do not fit` : ''}. They are not holes yet: the trade gives the size, the structural engineer agrees to the place before steel is cut. The mark on the drawing is the part before the dash.`,
      ],
      table: {
        columns: [col('m', 'Mark', 9), col('s', 'Service', 22), col('c', 'Container', 9), col('t', 'Through', 11), col('p', 'Place on it', 27), col('d', 'Pipe', 7), col('h', 'Hole', 7), col('a', 'State', 18), col('o', 'Near, or does not fit', 32)],
        rows: book.list.map(({ x, entry, problems }) => [x.mark, CROSSING_SERVICES[x.service], (x.containerId && marks.get(x.containerId)) ?? '—', x.side ? CROSSING_SIDES[x.side] : x.through, place(x), x.pipeIn === null ? 'open' : `${x.pipeIn} in`, entry.holeIn === undefined ? 'open' : `${entry.holeIn} in`, CROSSING_STATES[entry.state ?? 'open'], [...problems, ...x.near].join('; ')]),
      },
      figures: floors('crossings', 'X', levels.filter((l) => book.list.some(({ x }) => x.at && x.levelId === l.id)), 'Services through steel and floor', (l) => ({ openingDims: false, clear: 9, furniture: 'outline', overlay: points(l.id), key: [{ label: 'Plumbing', w: 0.5, color: WASTE }, { label: 'Electrical', w: 0.5, color: INK }, { label: 'Heating, cooling, air', w: 0.5, color: COLD }] }), { enlarged: 'Enlarged plan of services through steel' }),
    });
  }
  function plumbing() {
    const w = (water ??= plumbingPlan(d));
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
    const key: KeyItem[] = [...(['cold', 'hot', 'drain'] as const).map((k) => ({ label: SYSTEM[k], w: k === 'drain' ? 0.5 : 0.35, color: PIPE[k], dash: k === 'hot' ? [2, 1] : undefined })), ...(['cold', 'hot', 'drain'] as const).filter((k) => w.runs.some((r) => r.system === k && r.outdoorsMm)).map((k) => ({ label: `${SYSTEM[k]} outdoors`, w: k === 'drain' ? 0.5 : 0.35, color: PIPE[k], dash: [0.6, 0.9] })), { label: 'IN: water in and drain out, place to be confirmed' }, { label: 'V: shut-off valve   C: drain cleanout, places proposed' }];
    sections.push({
      heading: BUILD_PLAN_PARTS.plumbing,
      pageBreak: true,
      paragraphs: [PLUMBING_NOTICE, ...(w.noHeater ? ['No water heater is drawn in this design: add one so the hot water runs start at it.'] : [])],
      table: {
        columns: [col('m', 'Mark', 6), col('f', 'Fixture', 26), col('l', 'Floor', 12), col('c', 'Cold', 7), col('h', 'Hot', 7), col('d', 'Usual drain', 12), col('n', 'Note', 40)],
        rows: w.fixtures.map((f) => [f.mark, f.label, levelName.get(f.levelId) ?? '', f.cold ? 'yes' : '—', f.hot ? 'yes' : '—', f.drainIn ? inches(f.drainIn) : '—', f.note ?? '']),
      },
      figures: floors('plumbing', 'P', levels.filter((l) => w.fixtures.some((f) => f.levelId === l.id)), 'Plumbing plan', (l) => ({ openingDims: false, key, notice: PLUMBING_NOTICE, furniture: 'outline', overlay: pipes(l.id) }), { enlarged: 'Enlarged plumbing plan' }),
    });
    sections.push({
      heading: 'Riser diagrams',
      level: 2,
      paragraphs: ['The same pipes as on the plans, seen at an angle with the floors above each other, not to scale. Water and drains are apart. Vents are not designed: every trap needs one, so each drain is marked. ' + (drainSpace(d, w, len)?.outside ? 'Whether the drains have enough fall to the sewer or septic inlet is said below, from the elevations entered.' : 'Whether the drains have enough fall is not known: the height of the floor, of the ground and of the sewer or septic inlet, and the way to it, are not all entered.')],
      figures: figuresOf('riser', compose({ parts: [riserPart(d, w, 'supply'), riserPart(d, w, 'drain')], scales: NO_SCALE, readable: Infinity, notice: PLUMBING_NOTICE, number: (n) => `P-${201 + n}`, title: (ids) => (ids.length > 1 ? 'Water and drain riser diagrams' : ids[0] === 'supply' ? 'Water riser diagram' : 'Drain riser diagram') })),
    });
    passages();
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
        paragraphs: [`A drain is named after the fixture at its far end, and is not that fixture: other drains join it on the way, and it has the size of the largest of them. From the bottom of the pipe up to the steel frame of its floor, at 1/4 in per foot. ${drainSpace(d, w, len)?.text ?? ''} A floor above needs this height below its frame too: a lowered ceiling, or a wall for the drain. Rails, joists and supports on the way, vents and cleanouts are for the plumber and the engineer.`],
        table: {
          columns: [col('f', 'Drain', 18), col('c', 'Also takes the water of', 20), col('l', 'Floor', 14), col('z', 'Usual size', 12), col('s', 'Length', 14), col('a', 'Below the frame at the fixture', 22), col('b', 'Below the frame where it joins', 22)],
          rows: [...falls].sort((a, b) => (a.fixture ?? '').localeCompare(b.fixture ?? '', 'en', { numeric: true })).map((r) => [drainName(r), r.carries?.join(', ') ?? 'none', levelName.get(r.levelId) ?? '', inches(r.sizeIn), len(r.pts.slice(1).reduce((u, q, n) => u + Math.abs(q.x - r.pts[n]!.x) + Math.abs(q.y - r.pts[n]!.y), 0)), len(r.belowMm!.to), len(r.belowMm!.from)]),
        },
      });
    const waits = hotWaits(w);
    if (waits.length)
      sections.push({
        heading: 'How long hot water takes',
        level: 2,
        paragraphs: [`What stands in the pipe runs off cold first. From the heater along the hot runs as drawn, in plastic tube of the usual size, at the largest flow a new faucet or shower head may have by federal law (${FLOW_GPM.faucet} and ${FLOW_GPM.shower} gallons a minute): with a smaller one it takes longer. Homes with the WaterSense label keep it to ${WAIT_GAL} gallon. ${waits.some((x) => x.gallons > WAIT_GAL) ? 'For those above it: a heater nearer to them, a second small one, or a pump that moves the water round when asked, which needs power.' : 'All of them keep to that.'}`],
        table: {
          columns: [col('m', 'Mark', 7), col('f', 'Fixture', 28), col('l', 'Pipe from the heater', 18), col('g', 'Cold water first', 16), col('s', 'At least', 14), col('k', 'Within WaterSense', 16)],
          rows: waits.map((x) => [x.fixture.mark, x.fixture.label, len(x.lengthMm), `${x.gallons.toFixed(2)} gal`, `${Math.round(x.seconds)} seconds`, x.gallons > WAIT_GAL ? 'No' : 'Yes']),
        },
      });
    const vents = ventGroups(d, w);
    if (vents.length)
      sections.push({
        heading: 'How the traps could share vents',
        level: 2,
        paragraphs: [`Every trap needs air behind it. Grouped by the distance from a trap to its vent in the International Plumbing Code (5 ft for a 1 1/4 in trap, 6 for 1 1/2, 8 for 2, 12 for 3; the Uniform Plumbing Code allows much less, and then there are more groups), one vent in each of these ${vents.length === 1 ? 'places' : `${vents.length} places`} could serve them. Each goes up through the roof unless they are joined below it: a hole in a steel roof needs its own flashing. Sizes, heights of the joints and what else the code allows are the plumber’s; nothing of this is in the pipe lengths or the estimate.`],
        table: {
          columns: [col('m', 'Vent', 7), col('l', 'Floor', 14), col('a', 'Near', 10), col('f', 'Serves', 44), col('h', 'Up to above the roof', 18)],
          rows: vents.map((v) => [v.mark, levelName.get(v.levelId) ?? '', v.fixtures.find((f) => f.at === v.at)?.mark ?? '', v.fixtures.map((f) => `${f.mark} ${f.label}`).join(', '), len(v.riseMm)]),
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
          columns: [col('f', 'Drain', 18), col('l', 'Floor', 14), col('n', 'Crossings', 10, 'number'), col('o', 'Water passes', 20), col('d', 'Lowest point of the drain there', 26), col('w', 'Lowest point of the water pipe', 26)],
          rows: drains.sort((a, b) => (a[0]!.drain ?? '').localeCompare(b[0]!.drain ?? '', 'en', { numeric: true })).map((c) => {
            const u = c.filter((x) => x.passes === 'under').length;
            return [falls.filter((r) => r.levelId === c[0]!.levelId && r.fixture === c[0]!.drain).map(drainName)[0] ?? c[0]!.drain ?? '', levelName.get(c[0]!.levelId) ?? '', c.length, !u ? 'over the drain' : u === c.length ? 'under the drain' : `${c.length - u} over, ${u} under`, `${len(Math.max(...c.map((x) => x.drainBottomMm)))} below the frame`, `${len(Math.max(...c.map((x) => x.waterBottomMm)))} below the frame`];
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

  if (brief) sections.push(...brief.rest, ...lists.map((s, n) => (n ? s : { ...s, pageBreak: true })));
  for (const c of sections) if (c.heading === 'Conflicts between trades') for (const r of c.table?.rows ?? []) r[6] = [...new Set(String(r[6]).split(', ').map((x) => moved.get(x) ?? x))].join(', ');
  for (const c of sections) if (c.table) sayOnce(c);
  const maker = makerLabel(i.project);
  // drawn here line by line, not by planSheet, which does this itself
  for (const [k, s] of sheets) if (/^(riser|elevation)/.test(k)) sheets.set(k, { ...s, prims: brokenAtLettering(s.prims) });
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
        ['Kind of document', documentClass(ready).label],
        ...stateLines(state),
        ...(blockers.length ? [['Open before building', blockers.map((b) => `${b.label} (${b.count})`).join(', ')] as [string, string]] : []),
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
