/**
 * Takeoff v2 (ROADMAP T1): design → facts → assemblies → QuantityRecords.
 *
 * Facts are measured from the model per SUBJECT (a container, an interior wall, an opening, a
 * join, an outdoor item or floor area, a bathroom, a kitchen or bath fixture). Each subject has
 * SLOTS; the assembly for a slot is the item's own choice, else the project's choice, else the
 * built-in default (design.takeoff, MATERIAL-ESTIMATING §9). Custom assemblies come from the
 * design file and are validated before use.
 *
 * Each subject lists the exact inputs it depends on (entity objects, hosted openings, neighbours,
 * the product selection, the chosen assemblies and their parameter overrides). The editor's
 * updates are immutable, so an unchanged input is the same object: a subject is recomputed only
 * when one of its inputs changed, and a record keeps its identity (and `revision`) while its
 * values do not change. The result always equals a full recompute (property-tested).
 *
 * Units in formulas are feet, square feet and inches as the parameter names say (…_in, …_ft).
 * Interior container sizes are typical published figures (unverified), as in the space panel.
 */
import { openingUnitKey, openingUnitLabel } from '@contain3r/catalog';
import { counted, inText, keepsRoof,
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS, OUTDOOR_DEFS,
  MEMBER_ROLE_LABELS,
  PROJECT_ELEMENT,
  engineeredElements,
  CONNECTION_METHOD_LABELS,
  DOOR_FINISHES,
  DOOR_OPERATION_LABELS,
  bifoldPanelCount,
  hingedLeaves,
  resolveDoor,
  assemblySchema,
  containerDims,
  mmToFt,
  sqMmToSqFt,
  type ContainerEntity,
  type Design,
  type FurnitureEntity,
  type JoinEntity,
  type JointKind,
  type ProtectedSurface,
  type OpeningEntity,
  type OutdoorEntity,
  type ProductSelection,
  type TakeoffSettings,
  type TakeoffUnit,
  type WallEntity,
  foundationRecord,
} from '@contain3r/model/v4';
import { frameWall, hostOfWall, type WallFrame } from '../framing.js';
import { TOUCH_TOL, containerRect, containerSurfaces, detectRooms, detectSpaces, envelope, interiorRect, intersectionArea, joinCut, netCuts, openingNeighbour, openingPieces, outdoorFloor, overlappedBy, removalPieces, removedFromContainer, retainedSections, removalGroup, sharedFace, sideNames, type JoinCut, type Rect, type Room, type SteelCut, type WallRun } from '@contain3r/geometry';
import { insulationAssemblyFor } from '../insulation.js';
import { connectionFacts, cutGeometry, memberFacts } from '../structure.js';
import { WEATHERPROOFING_BASIS, jointAssembly, penetrationAssembly, protectionAssembly, sealLabel, weatherproofingSurvey } from '../weatherproofing.js';
import { ROOFING_BASIS, drainsAssembly, guttersAssembly, roofAssembly, roofingSurvey, type RoofFacts } from '../roofing.js';
import { FOUNDATION_BASIS, bridgeAssembly, floorTreatmentOf, foundationAssembly, foundationSurvey, subfloorAssembly } from '../foundation.js';
import { ASSEMBLY_LIST, CONNECTION_ASSEMBLY, SLOTS, floorAssemblyFor, SUBJECT_FACTS, slotDef, type Assembly, type AssemblyLine, type Confidence, type Engineering, type ParamDef } from './assemblies.js';
import { compile, evaluate, parse, variables } from './expr.js';

export interface FactValue {
  value: number;
  unit: string;
  from: string;
}

export interface QuantityRecord {
  /** stable: assembly + subject + item */
  id: string;
  itemKey: string;
  label: string;
  unit: TakeoffUnit;
  /** quantity before waste; null for a gap */
  required: number | null;
  /** after waste and the line's rounding; null for a gap */
  withWaste: number | null;
  /** why there is no quantity (missing specification, missing design, invalid assembly) */
  gap: string | undefined;
  waste: { factor: number; param: string; source: string } | null;
  rounding: 'none' | 'ceil';
  formula: string | null;
  /** the facts and parameters the formula reads, with their units and origin */
  inputs: Record<string, FactValue>;
  sources: { entityId: string; facet?: string }[];
  confidence: Confidence;
  assembly: { id: string; version: number; custom: boolean };
  slot: string;
  engineering: Engineering | undefined;
  assumptions: string[];
  subject: { kind: Assembly['subject']; id: string; label: string };
  levelId: string | null;
  trade: string;
  csi: string;
  /** design revision at which this record was last computed */
  revision: number;
}

export interface ItemTotal {
  itemKey: string;
  label: string;
  unit: TakeoffUnit;
  required: number;
  /** Σ required × (1 + waste), rounded once after summing when the item's lines round up */
  withWaste: number;
  records: number;
  /** weakest confidence among the item's quantified records (gaps excluded) */
  confidence: Confidence;
  gaps: number;
  trade: string;
  csi: string;
}

export interface TakeoffV2 {
  designRevision: number;
  records: QuantityRecord[];
  items: ItemTotal[];
  byConfidence: Record<Confidence, number>;
  gaps: number;
  /** subjects whose facts were recomputed by this update */
  recomputed: string[];
  /** ids of records added, changed or removed by this update */
  changed: string[];
}

/** Per-design parameter overrides: assembly id → parameter → value. */
export type ParamOverrides = Readonly<Record<string, Readonly<Record<string, number>>>>;

type Facts = {
  values: Record<string, FactValue>;
  sources: QuantityRecord['sources'];
  names: Record<string, string>;
  assumptions: string[];
  gap?: string;
  /** absent facts a line may need, with what to enter (structure: entered by the user) */
  missing?: Record<string, string>;
};
interface Resolved {
  slot: string;
  assembly: Assembly;
  errors: string[];
}
interface Subject {
  key: string;
  kind: Assembly['subject'];
  id: string;
  label: string;
  levelId: string | null;
  deps: unknown[];
  slots: Resolved[];
  facts: () => Facts;
  /** the approved, current engineering document covering it: its preliminary-engineering lines are engineer-specified */
  engineered?: string;
}

const ft = (mm: number) => mmToFt(mm);
const sf = (mm2: number) => sqMmToSqFt(mm2);
const fv = (value: number, unit: string, from: string): FactValue => ({ value, unit, from });
/** mm → ft conversions of exact inch sizes land a hair off (15.999999999999995 sf): round to 1e-9 */
const r9 = (x: number) => Math.round(x * 1e9) / 1e9;
/** where a compiled assembly's missing specifications are entered */
const DESIGN_PANEL: Record<string, string> = {
  [WEATHERPROOFING_BASIS]: 'Quantities → Weatherproofing',
  [ROOFING_BASIS]: 'Quantities → Roofing and drainage',
  [FOUNDATION_BASIS]: 'Quantities → Foundation and floors',
};
const ROOF_FACT_NOTES: Record<keyof RoofFacts, [string, string]> = {
  plan: ['sf', 'roof plan area open to the sky (external footprint less containers above)'],
  openEdge: ['ft', 'edges open to outdoors or an open courtyard (they get the overhang)'],
  cornerNet: ['ea', 'outward less inward corners between open edges'],
  eave: ['ft', 'eave edges open to outdoors or an open courtyard'],
  eaveEnds: ['ea', 'eave ends at outward less inward corners'],
  rake: ['ft', 'rake edges (plan length)'],
  rakeEnds: ['ea', 'rake ends at outward less inward corners'],
  high: ['ft', 'high edges of a flat or shed roof'],
  highEnds: ['ea', 'high-edge ends at outward less inward corners'],
  ridge: ['ft', 'ridge of a gable'],
  ridgeEnds: ['ea', 'ridge ends over an open rake'],
  wallEdge: ['ft', 'edges against a wall (a container above or a taller one; a covered courtyard’s edges)'],
  across: ['ft', 'length along the eaves (panel count)'],
  opens: ['ea', 'roof openings'],
  openArea: ['sf', 'roof openings, area'],
  openPerim: ['ft', 'roof openings, perimeter'],
  toYard: ['ft', 'eave draining into an open courtyard'],
  noWalls: ['yes = 1', 'no edge of this roof meets a wall'],
};
const ROOF_ZERO: Record<string, number> = { gutter: 0, gutterEnds: 0, runs: 0, downspouts: 0, downspoutLen: 0, drains: 0, overflows: 0 };
const CONF_RANK: Record<Confidence, number> = { measured: 0, 'engineer-specified': 1, derived: 2, allowance: 3, 'preliminary-engineering': 4 };

/** A barn door leaf runs 2 in (50.8 mm) past each jamb and the head (a drawing and takeoff value). */
export const BARN_LEAF_OVERLAP_MM = 50.8;

/** Heights of a join's removal above the interior floor, within an interior height H (mm). */
export function removalHeights(f: Pick<JoinCut, 'sillMm' | 'headMm'>, H: number): [number, number] {
  const h0 = Math.min(H, Math.max(0, f.sillMm ?? 0));
  const h1 = Math.min(H, Math.max(h0, f.headMm ?? H));
  return [h0, h1];
}

export function interiorSize(c: ContainerEntity): { L: number; W: number; H: number; status: string } {
  if (c.spec === 'custom') {
    const d = containerDims(c);
    return { L: Math.max(0, d.lengthMm - 160), W: Math.max(0, d.widthMm - 86), H: Math.max(0, d.heightMm - 198), status: 'custom size less typical wall allowances (assumed)' };
  }
  const i = CONTAINER_SPECS[c.spec].interior;
  return { L: i.lengthMm, W: i.widthMm, H: i.heightMm, status: 'typical published interior, unverified' };
}

const name = (c: ContainerEntity) => c.label || (c.spec === 'custom' ? 'custom container' : CONTAINER_SPECS[c.spec].shortLabel);

export type EffectiveParam = ParamDef & { overridden: boolean; default: number | null };
/** Effective parameters: defaults with the design's overrides applied (finite, ≥ 0 only). */
export function effectiveParams(a: Assembly, overrides?: ParamOverrides): Record<string, EffectiveParam> {
  const o = overrides?.[a.id];
  const out: Record<string, EffectiveParam> = {};
  for (const [k, d] of Object.entries(a.params)) {
    const v = o?.[k];
    out[k] =
      typeof v === 'number' && Number.isFinite(v) && v >= 0
        ? { ...d, value: v, source: 'design override (user)', overridden: true, default: d.value }
        : { ...d, overridden: false, default: d.value };
  }
  return out;
}

/* ------------------------------------------------------------------ assembly validation and resolution */

const validated = new WeakMap<Assembly, string[]>();
/** Problems with an assembly (empty = usable): structure, formulas, names it reads, units per item. */
export function validateAssembly(a: Assembly): string[] {
  const hit = validated.get(a);
  if (hit) return hit;
  const errs: string[] = [];
  const shape = assemblySchema.safeParse(a);
  if (!shape.success) errs.push(...shape.error.issues.map((i) => `${i.path.join('.') || 'assembly'}: ${i.message}`));
  const def = slotDef(a.slot);
  if (!def) errs.push(`unknown slot “${a.slot}”`);
  else if (def.subject !== a.subject) errs.push(`slot “${a.slot}” is for ${def.subject} items, not ${a.subject}`);
  const facts = SUBJECT_FACTS[a.subject] ?? {};
  const allowed = new Set([...Object.keys(facts), ...Object.keys(a.params ?? {})]);
  for (const [i, l] of (a.lines ?? []).entries()) {
    for (const [what, src] of [
      ['formula', l.formula],
      ['condition', l.when],
    ] as const) {
      if (!src) continue;
      try {
        for (const v of variables(parse(src))) if (!allowed.has(v)) errs.push(`line ${i + 1} (${l.label}): ${what} reads “${v}”, which is neither a fact of a ${a.subject} nor a parameter`);
      } catch (e) {
        errs.push(`line ${i + 1} (${l.label}): ${what}: ${(e as Error).message}`);
      }
    }
  }
  const units = new Map<string, string>();
  for (const b of ASSEMBLY_LIST) for (const l of b.lines) units.set(l.item, l.unit);
  for (const l of a.lines ?? []) {
    const u = units.get(l.item);
    if (u && u !== l.unit && !l.item.includes('{')) errs.push(`item ${l.item} is measured in ${u} elsewhere, not ${l.unit}`);
  }
  validated.set(a, errs);
  return errs;
}

const BUILTIN = new Map(ASSEMBLY_LIST.map((a) => [a.id, a]));
/** Assemblies that can fill a slot: built-ins and the design's custom ones. */
export function assembliesForSlot(slot: string, settings?: TakeoffSettings): Assembly[] {
  return [...ASSEMBLY_LIST.filter((a) => a.slot === slot), ...Object.values(settings?.custom ?? {}).filter((a) => a.slot === slot)];
}
export function findAssembly(id: string, settings?: TakeoffSettings): Assembly | undefined {
  return settings?.custom?.[id] ?? BUILTIN.get(id);
}
/** Slots an item takes off (for choosing its own assemblies). */
export function slotsForEntity(e: Design['entities'][string], doc: Design): string[] {
  switch (e.kind) {
    case 'container':
      return ['container.box', 'container.interior', 'container.floor', 'container.exterior', 'container.anchors', 'container.subfloor'];
    case 'wall':
      return [e.type === 'partition' ? 'wall.partition' : 'wall.interior'];
    case 'join':
      return ['join.removal', 'cut.method', 'join.bridge'];
    case 'outdoor':
      return OUTDOOR_SLOT[e.type] ? [OUTDOOR_SLOT[e.type]!] : [];
    case 'furniture':
      return FURNITURE_SLOTS.has(furnitureSlot(e.type)) ? [furnitureSlot(e.type)] : [];
    case 'opening': {
      const h = e.hostId === null ? undefined : doc.entities[e.hostId];
      const door = OPENING_DEFS[e.type].kind === 'door';
      if (e.type === 'cutout') return h ? [...(h.kind === 'container' ? ['opening.cut', 'cut.method'] : []), 'opening.cutout'] : [];
      const s = ['opening.unit'];
      if (h?.kind === 'container') s.push('opening.cut', 'cut.method');
      if (h?.kind === 'container' || h?.kind === 'wall') s.push(door ? 'opening.door' : 'opening.window', ...(door ? ['opening.hardware', 'opening.door-finish'] : []));
      return s;
    }
    default:
      return [];
  }
}

/** 'none' switches a slot off (e.g. no floor finish in a storage container). */
export const NONE = 'none';

function resolver(settings: TakeoffSettings | undefined, extra?: ReadonlyMap<string, Assembly>) {
  const cache = new Map<string, Resolved | null>();
  const resolve = (slot: string, id: string): Resolved | null => {
    const k = `${slot}\n${id}`;
    if (cache.has(k)) return cache.get(k)!;
    let r: Resolved | null = null;
    if (id !== NONE) {
      const a = extra?.get(id) ?? findAssembly(id, settings);
      if (a && a.slot === slot) r = { slot, assembly: a, errors: a.custom ? validateAssembly(a) : [] };
      else r = { slot, assembly: BUILTIN.get(slotDef(slot)!.default)!, errors: [] };
    }
    cache.set(k, r);
    return r;
  };
  /** the item's own setting, else the default its finish implies (`dflt`), else the project's, else the slot default */
  return (slot: string, entityId: string, dflt?: string | null): Resolved | null =>
    resolve(slot, settings?.entities?.[entityId]?.[slot] ?? dflt ?? settings?.slots?.[slot] ?? slotDef(slot)!.default);
}

/* ------------------------------------------------------------------ neighbour grid */

/** Uniform grid over container footprints (one per level), for neighbour queries. */
class Grid {
  private cells = new Map<number, ContainerEntity[]>();
  constructor(private readonly size = 4000) {}
  private range(r: Rect): [number, number, number, number] {
    return [Math.floor(r.minX / this.size), Math.floor(r.maxX / this.size), Math.floor(r.minY / this.size), Math.floor(r.maxY / this.size)];
  }
  add(c: ContainerEntity, r: Rect) {
    const [x0, x1, y0, y1] = this.range(r);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const k = x * 1_000_003 + y;
        const a = this.cells.get(k);
        if (a) a.push(c);
        else this.cells.set(k, [c]);
      }
  }
  /** Candidates in insertion (design) order, each once. */
  near(r: Rect): ContainerEntity[] {
    const [x0, x1, y0, y1] = this.range(r);
    if (x0 === x1 && y0 === y1) return this.cells.get(x0 * 1_000_003 + y0) ?? [];
    const seen = new Set<ContainerEntity>();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const c of this.cells.get(x * 1_000_003 + y) ?? []) seen.add(c);
    return [...seen];
  }
}

const OUTDOOR_SLOT: Record<string, string> = {
  deck: 'outdoor.deck',
  patio: 'outdoor.patio',
  porch: 'outdoor.porch',
  framedFloor: 'outdoor.framed-floor',
  stairs: 'outdoor.stairs',
  stairsInterior: 'outdoor.stairs-interior',
  roofFlat: 'outdoor.roof-flat',
  roofPitched: 'outdoor.roof-gable',
};
/** shorter runs of counter are built as the long one */
const furnitureSlot = (type: string) => `furniture.${/^counter(Medium|Small)$/.test(type) ? 'counter' : type}`;
const FURNITURE_SLOTS = new Set(SLOTS.filter((s) => s.subject === 'furniture').map((s) => s.slot));

/* ------------------------------------------------------------------ subjects */

/** The framing of one interior wall as the quantities count it, with the assembly chosen for it. Null where it has none (finish left out). */
export function wallFrame(doc: Design, w: WallEntity): { frame: WallFrame; assembly: Assembly } | null {
  const slot = w.type === 'partition' ? 'wall.partition' : 'wall.interior';
  const r = resolver(doc.takeoff)(slot, w.id);
  if (!r) return null;
  const prm = effectiveParams(r.assembly, doc.takeoff?.overrides);
  const es = Object.values(doc.entities);
  const host = hostOfWall(w, es.filter((e): e is ContainerEntity => e.kind === 'container'));
  const H = host ? interiorSize(host).H : (prm.defaultHeight_ft?.value ?? 8) * 304.8;
  const ops = es.filter((e): e is OpeningEntity => e.kind === 'opening' && e.hostId === w.id);
  return { frame: frameWall(w, ops, H, Math.max(1, prm.studSpacing_in?.value ?? 16) * 25.4, prm.plates?.value ?? 2), assembly: r.assembly };
}

function subjects(doc: Design, overrides: ParamOverrides | undefined, rooms: readonly Room[] | undefined): Subject[] {
  /* insulation design (milestone 5): its compiled assembly is each container's default interior */
  const ins = doc.insulation;
  const insulated = new Map<string, Assembly>();
  const interiorDefault = (c: ContainerEntity): string | null => {
    if (!ins) return null;
    const a = insulationAssemblyFor(ins, c.id);
    if (!a) return NONE;
    insulated.set(a.id, a);
    return a.id;
  };
  /* weatherproofing design (milestone 7): compiled assemblies for joints, openings, penetrations, surfaces */
  const wp = doc.weatherproofing;
  const compiledWp = (a: Assembly): string => {
    insulated.set(a.id, a);
    return a.id;
  };
  /* roofing and foundation designs (milestone 8) */
  const rf = doc.roofing;
  const fd = doc.foundation;
  const pick = resolver(doc.takeoff, insulated);
  /** resolve slots for an item; deps get the resolved assemblies and their overrides */
  const use = (entityId: string, slots: string[], defaults?: Readonly<Record<string, string | null>>) => {
    const rs: Resolved[] = [];
    const deps: unknown[] = [];
    for (const s of slots) {
      const r = pick(s, entityId, defaults?.[s]);
      deps.push(r?.assembly ?? NONE, r ? overrides?.[r.assembly.id] : undefined);
      if (r) rs.push(r);
    }
    return { rs, deps };
  };
  const containers: ContainerEntity[] = [];
  const walls: WallEntity[] = [];
  const openings: OpeningEntity[] = [];
  const joins: JoinEntity[] = [];
  const outdoor: OutdoorEntity[] = [];
  const furniture: FurnitureEntity[] = [];
  const hosted = new Map<string, OpeningEntity[]>();
  const joinsOf = new Map<string, JoinEntity[]>();
  for (const id in doc.entities) {
    const e = doc.entities[id]!;
    switch (e.kind) {
      case 'container':
        containers.push(e);
        break;
      case 'wall':
        walls.push(e);
        break;
      case 'opening':
        openings.push(e);
        if (e.hostId !== null) {
          const a = hosted.get(e.hostId);
          if (a) a.push(e);
          else hosted.set(e.hostId, [e]);
        }
        break;
      case 'join':
        joins.push(e);
        for (const k of [e.a, e.b]) {
          const a = joinsOf.get(k);
          if (a) a.push(e);
          else joinsOf.set(k, [e]);
        }
        break;
      case 'outdoor':
        outdoor.push(e);
        break;
      case 'furniture':
        furniture.push(e);
        break;
    }
  }

  const rect = new Map<ContainerEntity, Rect>();
  const grids = new Map<string, Grid>();
  for (const c of containers) {
    const r = containerRect(c);
    rect.set(c, r);
    let g = grids.get(c.levelId);
    if (!g) grids.set(c.levelId, (g = new Grid()));
    g.add(c, r);
  }
  const levelIdx = new Map(doc.levels.map((l, i) => [l.id, i]));
  const levelAbove = (id: string) => doc.levels[(levelIdx.get(id) ?? -2) + 1]?.id ?? null;
  const levelBelow = (id: string) => ((levelIdx.get(id) ?? 0) > 0 ? doc.levels[levelIdx.get(id)! - 1]!.id : null);
  const yardRuns = new Map<string, WallRun[]>();
  if (ins)
    for (const l of doc.levels)
      if (grids.has(l.id)) for (const w of envelope(doc, l.id).walls) if (w.faces === 'courtyard') (yardRuns.get(w.containerId) ?? yardRuns.set(w.containerId, []).get(w.containerId)!).push(w);
  const uncon = new Set(ins?.unconditioned ?? []);
  const selOf = new Map<string, ProductSelection>();
  for (const s of Object.values(doc.selections ?? {})) if (s.slot === 'main') selOf.set(s.entityId, s);
  const isDoor = (o: OpeningEntity) => OPENING_DEFS[o.type].kind === 'door';

  /* rooms with their own floor (a room floor chosen, or a bathroom, which is tiled): their floor
     is taken off in the room, and that area comes off the containers' floors (no double count) */
  const needRooms = Object.values(doc.spaces).some((t) => t.use === 'bathroom' || t.floor);
  const rmList = needRooms ? (rooms ?? detectRooms(doc, detectSpaces(doc)).rooms) : [];
  const ownFloor = rmList.filter((rm) => rm.tag.floor || (rm.tag.use === 'bathroom' && pick('room.bathroom', rm.key) !== null));
  const floorTaken = new Map<string, { mm2: number; rooms: string[] }>();
  for (const rm of ownFloor)
    for (const [cid, a] of Object.entries(rm.floorByContainer)) {
      const t = floorTaken.get(cid) ?? { mm2: 0, rooms: [] };
      t.mm2 += a;
      t.rooms.push(rm.tag.name || rm.tag.use);
      floorTaken.set(cid, t);
    }

  const out: Subject[] = [];

  /* ---------------------------------------------------------------- containers */
  const C_SLOTS = ['container.box', 'container.interior', 'container.floor', 'container.exterior', 'container.anchors', 'container.subfloor'];
  for (const c of containers) {
    const r = rect.get(c)!;
    const g = grids.get(c.levelId)!;
    const neighbours = g.near({ minX: r.minX - TOUCH_TOL, minY: r.minY - TOUCH_TOL, maxX: r.maxX + TOUCH_TOL, maxY: r.maxY + TOUCH_TOL }).filter((o) => o !== c && sharedFace(r, rect.get(o)!));
    const up = levelAbove(c.levelId);
    const above = up ? (grids.get(up)?.near(r) ?? []).filter((o) => intersectionArea(r, rect.get(o)!) > 0) : [];
    const myOpenings = hosted.get(c.id) ?? [];
    // openings in a wall shared with a touching container are interior passages, not in the skin
    const outerOpenings = myOpenings.filter((o) => !openingNeighbour(o, c, neighbours));
    const myJoins = joinsOf.get(c.id) ?? [];
    const partners = myJoins.map((j) => doc.entities[j.a === c.id ? j.b : j.a]);
    const onGround = levelIdx.get(c.levelId) === 0 ? 1 : 0;
    const down = levelBelow(c.levelId);
    const below = down ? (grids.get(down)?.near(r) ?? []).filter((o) => intersectionArea(r, rect.get(o)!) > 0) : [];
    const yards = yardRuns.get(c.id);
    const yardKey = yards?.map((w) => `${w.axis}${w.at}:${w.from}-${w.to}`).join(',');
    const { rs, deps } = use(c.id, C_SLOTS, {
      'container.floor': floorAssemblyFor('container', c.finishes?.floor?.id),
      'container.interior': interiorDefault(c),
      'container.subfloor': fd ? compiledWp(subfloorAssembly(fd, floorTreatmentOf(fd, c.id))) : null,
    });
    const taken = floorTaken.get(c.id);
    out.push({
      key: `container:${c.id}`,
      kind: 'container',
      id: c.id,
      label: name(c),
      levelId: c.levelId,
      deps: [c, up, onGround, ...myOpenings, '|', ...myJoins, '|', ...partners, '|', ...neighbours, '|', ...above, '|', ...below, '|', ...deps, taken?.mm2, taken?.rooms.join('+'), yardKey, ins?.unconditioned?.join(','), !!wp, !!wp?.protection['exterior-walls'], !!wp?.protection.roof, !!rf, !!fd],
      slots: rs,
      facts: () => {
        const i = interiorSize(c);
        const ext = containerDims(c);
        const openArea = myOpenings.reduce((s, o) => s + o.widthMm * Math.min(o.heightMm, i.H), 0);
        let removed = 0;
        let removedLen = 0;
        // per shared wall, the union of its removals: overlapping removals never count twice
        // (a removal that starts above the floor leaves the wall, and its trim, along the floor)
        const perWall = new Map<string, JoinCut[]>();
        for (const j of myJoins) {
          const p = doc.entities[j.a === c.id ? j.b : j.a];
          if (p?.kind !== 'container') continue;
          const f = joinCut(c, p, j);
          if (!f) continue;
          const l = perWall.get(p.id);
          if (l) l.push(f);
          else perWall.set(p.id, [f]);
        }
        for (const cuts of perWall.values()) {
          const u = removedFromContainer(c, cuts, i.H);
          removed += u.areaMm2;
          removedLen += u.floorLenMm;
        }
        const shared = neighbours.reduce((s, o) => s + sharedFace(r, rect.get(o)!)!.length, 0);
        const covered = above.reduce((s, o) => s + intersectionArea(r, rect.get(o)!), 0);
        const gross = 2 * (i.L + i.W) * i.H;
        const skinRoof = Math.max(0, ext.lengthMm * ext.widthMm - covered);
        const src = `${name(c)} interior (${i.status})`;
        const doors = myOpenings.filter(isDoor);
        // insulation surfaces (packages/geometry/src/surfaces.ts): outside and inside faces per class
        const sfc = containerSurfaces({
          c,
          interior: i,
          heightMm: ext.heightMm,
          neighbours: neighbours.map((o) => ({ c: o, conditioned: !uncon.has(o.id) })),
          removedMm2: new Map([...perWall].map(([k, cuts]) => [k, removedFromContainer(c, cuts, i.H).areaMm2])),
          openings: myOpenings,
          coveredAboveMm2: covered,
          onBelowMm2: below.reduce((s, o) => s + intersectionArea(r, rect.get(o)!), 0),
          ...(yards ? { courtyardRuns: yards } : {}),
        });
        const yardNote = ins ? '' : ' (courtyards are told apart only with an insulation design)';
        return {
          values: {
            extOut: fv(sf(sfc.exteriorOut), 'sf', `exterior walls not facing a courtyard, outside face (external size) less openings${yardNote}`),
            extIn: fv(sf(sfc.exteriorIn), 'sf', `exterior walls not facing a courtyard, inside face (interior size) less openings${yardNote}`),
            extLen: fv(ft(sfc.exteriorLenMm), 'ft', 'length of exterior walls not facing a courtyard (external)'),
            yardOut: fv(sf(sfc.courtyardOut), 'sf', 'walls facing a courtyard, outside face less openings'),
            yardIn: fv(sf(sfc.courtyardIn), 'sf', 'walls facing a courtyard, inside face less openings'),
            yardLen: fv(ft(sfc.courtyardLenMm), 'ft', 'length of walls facing a courtyard (external)'),
            sharedIn: fv(sf(sfc.sharedIn), 'sf', 'walls against a conditioned container, inside face less passages and removals'),
            unconIn: fv(sf(sfc.unconditionedIn), 'sf', 'walls against an unconditioned container, inside face less passages and removals'),
            ...(ins?.faces?.[c.id] ? Object.fromEntries((Object.entries(sideNames(c)) as [keyof typeof sfc.insideOf, string][]).flatMap(([at, side]) => ([['extIn', 'exterior', 'exterior walls'], ['yardIn', 'courtyard', 'walls facing a courtyard'], ['sharedIn', 'shared', 'walls against a conditioned container'], ['unconIn', 'unconditioned', 'walls against an unconditioned container']] as const).map(([k, of, words]) => [`${k}${side}`, fv(sf(sfc.insideOf[at][of]), 'sf', `${words} on side ${side} of the container, inside face less openings and removals`)]))) : {}),
            roofOut: fv(sf(sfc.roofOut), 'sf', 'roof not under a container above, external footprint'),
            roofIn: fv(sf(sfc.roofIn), 'sf', 'ceiling below the exposed roof, interior'),
            ceilShIn: fv(sf(sfc.ceilingSharedIn), 'sf', 'ceiling under a container above, interior'),
            floorOut: fv(sf(sfc.floorOut), 'sf', 'floor with its underside open, external footprint'),
            floorIn: fv(sf(sfc.floorIn), 'sf', 'floor with its underside open, interior'),
            floorShIn: fv(sf(sfc.floorSharedIn), 'sf', 'floor resting on a container below, interior'),
            L: fv(ft(i.L), 'ft', `${src}: length`),
            W: fv(ft(i.W), 'ft', `${src}: width`),
            H: fv(ft(i.H), 'ft', `${src}: height`),
            wallGross: fv(sf(gross), 'sf', `${src}: 2 × (L + W) × H`),
            openingArea: fv(sf(openArea), 'sf', `${counted(myOpenings.length, 'opening')} in this container (width × height)`),
            removedArea: fv(sf(removed), 'sf', `${counted(myJoins.length, 'wall removal')}: shared length inside the container × H`),
            wallNet: fv(sf(Math.max(0, gross - openArea - removed)), 'sf', `wall area ${sf(gross).toFixed(2)} − openings ${sf(openArea).toFixed(2)} − removed walls ${sf(removed).toFixed(2)} sf`),
            ceiling: fv(sf(i.L * i.W), 'sf', `${src}: L × W`),
            floor: taken
              ? fv(sf(Math.max(0, i.L * i.W - taken.mm2)), 'sf', `${src}: L × W ${sf(i.L * i.W).toFixed(2)} − ${sf(taken.mm2).toFixed(2)} sf with its own floor (${taken.rooms.join(', ')})`)
              : fv(sf(i.L * i.W), 'sf', `${src}: L × W`),
            perimeterNet: fv(ft(Math.max(0, 2 * (i.L + i.W) - removedLen)), 'ft', `interior perimeter ${ft(2 * (i.L + i.W)).toFixed(2)} − removed walls ${ft(removedLen).toFixed(2)} ft`),
            doorWidth: fv(ft(doors.reduce((s, o) => s + o.widthMm, 0)), 'ft', `${counted(doors.length, 'door')} in this container`),
            skinWalls: fv(
              sf(Math.max(0, (2 * (ext.lengthMm + ext.widthMm) - shared) * ext.heightMm - outerOpenings.reduce((s, o) => s + o.widthMm * o.heightMm, 0))),
              'sf',
              `${name(c)} external size (ISO 668): (perimeter − ${ft(shared).toFixed(2)} ft shared with neighbours) × height − exterior openings${outerOpenings.length < myOpenings.length ? ` (${myOpenings.length - outerOpenings.length} in a shared wall left out)` : ''}`,
            ),
            skinRoof: fv(sf(skinRoof), 'sf', `${name(c)} external footprint − ${sf(covered).toFixed(1)} sf under containers above`),
            roofSeam: wp
              ? fv(0, 'ft', 'measured once per seam by the weatherproofing design (joint sealing)')
              : fv(skinRoof > 0 ? ft(shared) / 2 : 0, 'ft', 'half of the edges shared with neighbouring containers (when the roof is exposed)'),
            coatWalls: fv(wp?.protection['exterior-walls'] ? 0 : 1, 'yes = 1', wp?.protection['exterior-walls'] ? 'protected by the weatherproofing design' : 'no protection system in a weatherproofing design'),
            coatRoof: fv(
              wp?.protection.roof || rf ? 0 : 1,
              'yes = 1',
              wp?.protection.roof ? 'protected by the weatherproofing design' : rf && keepsRoof(rf, c.id) ? 'the original roof is kept as it is (roofing design)' : rf ? 'covered or coated by the roofing design' : 'no protection system in a weatherproofing design',
            ),
            roofDesign: fv(rf ? 1 : 0, 'yes = 1', rf ? 'the roofing design takes off the roof, its slope and drainage' : 'no roofing design'),
            foundationDesign: fv(fd ? 1 : 0, 'yes = 1', fd ? 'the foundation design takes off supports and anchorage' : 'no foundation design'),
            onGround: fv(onGround, 'yes = 1', onGround ? 'on the lowest level' : 'on an upper level'),
          },
          sources: [{ entityId: c.id }, ...myOpenings.map((o) => ({ entityId: o.id, facet: 'opening' })), ...myJoins.map((j) => ({ entityId: j.id, facet: 'wall removal' }))],
          names: { spec: c.spec === 'custom' ? 'custom' : c.spec, specLabel: c.spec === 'custom' ? 'Custom container' : CONTAINER_SPECS[c.spec].label },
          assumptions: [],
        };
      },
    });
  }

  /* ---------------------------------------------------------------- interior walls */
  for (const w of walls) {
    const slot = w.type === 'partition' ? 'wall.partition' : 'wall.interior';
    // the container most of it stands in: the middle of a wall that goes from one into the next lies in the seam
    const wr: Rect = { minX: Math.min(w.x1, w.x2), maxX: Math.max(w.x1, w.x2), minY: Math.min(w.y1, w.y2), maxY: Math.max(w.y1, w.y2) };
    const host = hostOfWall(w, grids.get(w.levelId)?.near(wr) ?? []) ?? undefined;
    const hostH = host ? interiorSize(host).H : null;
    const ops = hosted.get(w.id) ?? [];
    const { rs, deps } = use(w.id, [slot]);
    out.push({
      key: `wall:${w.id}`,
      kind: 'wall',
      id: w.id,
      label: w.type === 'partition' ? 'partition' : 'interior wall',
      levelId: w.levelId,
      deps: [w, host?.spec, host?.custom?.heightMm, ...ops, ...deps],
      slots: rs,
      facts: () => {
        const prm = rs[0] ? effectiveParams(rs[0].assembly, overrides) : {};
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const H = hostH ?? (prm.defaultHeight_ft?.value ?? 8) * 304.8;
        const doors = ops.filter(isDoor);
        const frame = frameWall(w, ops, H, Math.max(1, prm.studSpacing_in?.value ?? 16) * 25.4, prm.plates?.value ?? 2);
        const pockets = frame.openings.flatMap((o) => (o.pocket ? [o.pocket.to - o.pocket.from] : []));
        return {
          values: {
            studs: fv(frame.buy, 'ea', 'the framing drawn for this wall: full studs, those beside openings, and whole studs the short ones are cut from'),
            pocketWidth: fv(ft(pockets.reduce((s, x) => s + x, 0)), 'ft', `${counted(pockets.length, 'pocket')} a door slides into`),
            L: fv(ft(len), 'ft', 'wall length (end to end)'),
            H: fv(ft(H), 'ft', host ? `interior height of ${name(host)} (${interiorSize(host).status})` : 'defaultHeight_ft (the wall is not inside a container)'),
            nOpenings: fv(ops.length, 'ea', 'openings in this wall'),
            nWide: fv(ops.filter((o) => o.widthMm > 4 * 304.8).length, 'ea', 'openings wider than 4 ft'),
            openingWidth: fv(ft(ops.reduce((s, o) => s + o.widthMm, 0)), 'ft', 'sum of opening widths'),
            openingArea: fv(sf(ops.reduce((s, o) => s + o.widthMm * Math.min(o.heightMm, H), 0)), 'sf', 'sum of opening width × height'),
            doorWidth: fv(ft(doors.reduce((s, o) => s + o.widthMm, 0)), 'ft', `${counted(doors.length, 'door')} in this wall`),
          },
          sources: [{ entityId: w.id }, ...ops.map((o) => ({ entityId: o.id, facet: 'opening' }))],
          names: {},
          assumptions: [],
        };
      },
    });
  }

  /* ---------------------------------------------------------------- steel cuts (directive 2026-12-18 §3)
     every opening in a container wall and every wall removal, net of overlaps (removals first,
     then openings by id), worked out up front: the net numbers are deps of the subjects that use
     them, so a cut that changes another cut's net steel recomputes both */
  const heightOf = (c: ContainerEntity) => interiorSize(c).H;
  const nbOf = new Map<OpeningEntity, ContainerEntity | null>();
  const steelCuts: SteelCut[] = [];
  for (const o of openings) {
    const hostE = o.hostId === null ? undefined : doc.entities[o.hostId];
    if (hostE?.kind !== 'container') continue;
    const hr = rect.get(hostE)!;
    const nb = openingNeighbour(o, hostE, grids.get(hostE.levelId)?.near({ minX: hr.minX - TOUCH_TOL, minY: hr.minY - TOUCH_TOL, maxX: hr.maxX + TOUCH_TOL, maxY: hr.maxY + TOUCH_TOL }) ?? []);
    nbOf.set(o, nb);
    const ro = selOf.get(o.id)?.product.roughOpening;
    steelCuts.push({ ownerId: o.id, kind: 'opening', pieces: openingPieces(o, hostE, nb, ro ? ro.widthMm : o.widthMm, ro ? ro.heightMm : o.heightMm, heightOf) });
  }
  for (const j of joins) {
    const a = doc.entities[j.a];
    const b = doc.entities[j.b];
    if (a?.kind === 'container' && b?.kind === 'container') steelCuts.push({ ownerId: j.id, kind: 'removal', pieces: removalPieces(a, b, j, heightOf) });
  }
  const net = netCuts(steelCuts);

  /* ---------------------------------------------------------------- openings */
  for (const o of openings) {
    const def = OPENING_DEFS[o.type];
    const hostE = o.hostId === null ? undefined : doc.entities[o.hostId];
    const hostKind = hostE?.kind === 'container' ? 'container' : hostE?.kind === 'wall' ? 'wall' : 'none';
    // in a wall shared with a touching container: an interior passage through both walls
    const nb = nbOf.get(o) ?? null;
    const nc = net.get(o.id);
    const outside = hostKind === 'container' && !nb;
    const sel = selOf.get(o.id);
    const cutout = o.type === 'cutout';
    const slots = cutout ? (hostKind === 'none' ? [] : ['opening.cutout']) : ['opening.unit'];
    if (hostKind === 'container') slots.push('opening.cut');
    if (hostKind !== 'none' && !cutout) slots.push(def.kind === 'door' ? 'opening.door' : 'opening.window');
    if (hostKind !== 'none' && !cutout && def.kind === 'door') slots.push('opening.hardware', 'opening.door-finish');
    const sealed = !!wp && outside && !cutout;
    if (sealed) slots.push('opening.seal');
    const { rs, deps } = use(o.id, slots, sealed ? { 'opening.seal': compiledWp(jointAssembly(wp, def.kind === 'door' ? 'door' : 'window')) } : undefined);
    out.push({
      key: `opening:${o.id}`,
      kind: 'opening',
      id: o.id,
      label: def.label,
      levelId: o.levelId,
      deps: [o, hostKind, hostE, nb, sel, nc?.areaMm2, nc?.cutLenMm, sealed, ...deps],
      slots: rs,
      facts: () => {
        const ro = sel?.product.roughOpening;
        const w = ro ? ro.widthMm : o.widthMm;
        const h = ro ? ro.heightMm : o.heightMm;
        const from = ro ? `rough opening of ${sel!.product.manufacturer} ${sel!.product.model ?? sel!.product.name} (${ro.source})` : 'opening size in the design (no product with a rough opening selected)';
        const leaves = hingedLeaves(o.type);
        const door = resolveDoor(o);
        const op = door?.operation;
        const pairs = op === 'bifold' ? bifoldPanelCount(o.widthMm) / 2 : 0;
        // leaf area, both faces: the opening's width × height; a barn leaf runs past both jambs and the head
        const overlapMm = op === 'barn' ? BARN_LEAF_OVERLAP_MM : 0;
        const leafMm2 = door ? 2 * (w + 2 * overlapMm) * (h + overlapMm) : 0;
        const fin = door ? `${DOOR_FINISHES[door.finish].label}${door.defaulted.includes('finish') ? ' (the type’s default: choose it in the door’s properties)' : ''}` : 'window';
        return {
          values: {
            w: fv(ft(w), 'ft', `width: ${from}`),
            h: fv(ft(h), 'ft', `height: ${from}`),
            exterior: fv(outside ? 1 : 0, 'yes = 1', outside ? 'in a container wall facing outdoors (exterior)' : nb ? `in the wall shared with ${name(nb)} (interior passage)` : 'in an interior wall'),
            casingSides: fv(outside ? 1 : 2, 'ea', outside ? 'inside face only' : 'both faces'),
            panels: fv(nb ? 2 : 1, 'ea', nb ? `both steel walls: this container and ${name(nb)}` : 'one steel wall'),
            ...(nc
              ? {
                  cutArea: fv(r9(sf(nc.areaMm2)), 'sf', nc.overlaps.length ? `w × h × panels less steel already removed by ${counted(nc.overlaps.length, 'overlapping cut')}` : 'w × h × panels'),
                  cutLen: fv(r9(ft(nc.cutLenMm)), 'ft', nc.overlaps.length ? `2 × (w + h) × panels less edges already cut by ${counted(nc.overlaps.length, 'overlapping cut')}` : '2 × (w + h) × panels'),
                }
              : {}),
            leaves: fv(leaves, 'ea', def.kind === 'door' ? `${def.label}: ${leaves} hinged leaf/leaves` : 'window'),
            pocket: fv(op === 'pocket' ? 1 : 0, 'yes = 1', op ? DOOR_OPERATION_LABELS[op] : 'window'),
            barn: fv(op === 'barn' ? 1 : 0, 'yes = 1', op ? DOOR_OPERATION_LABELS[op] : 'window'),
            bifoldPairs: fv(pairs, 'ea', op === 'bifold' ? `${pairs * 2} panels: 2 up to 36 in wide, else 4 (opening ${ft(o.widthMm).toFixed(2)} ft)` : 'not a bifold door'),
            leafW: fv(ft(door ? w + 2 * overlapMm : 0), 'ft', op === 'barn' ? 'opening width + 2 × 2 in past the jambs' : door ? 'opening width' : 'window'),
            leafArea: fv(sf(leafMm2), 'sf', door ? (op === 'barn' ? `2 faces × (width + 2 × 2 in overlap) × (height + 2 in)` : '2 faces × width × height') : 'window'),
            painted: fv(door?.finish === 'painted' ? 1 : 0, 'yes = 1', fin),
            stained: fv(door?.finish === 'stained' ? 1 : 0, 'yes = 1', fin),
            sealDesign: fv(sealed ? 1 : 0, 'yes = 1', sealed ? 'flashed and sealed by the weatherproofing design' : outside ? 'no weatherproofing design' : 'not an exterior opening'),
          },
          sources: [{ entityId: o.id }, ...(o.hostId ? [{ entityId: o.hostId, facet: 'host' }] : [])],
          names: (() => {
            // one line per type, place and size (MATERIAL-ESTIMATING.md §13); a chosen product has its own line
            const chosen = sel ? `${sel.product.manufacturer} ${sel.product.model ?? sel.product.name}` : undefined;
            const u = { type: o.type, ...(hostKind === 'none' ? {} : { place: outside ? ('exterior' as const) : ('interior' as const) }), widthMm: o.widthMm, heightMm: o.heightMm };
            return {
              type: o.type,
              typeLabel: chosen ? `${def.label}: ${chosen}` : def.label,
              unit: openingUnitKey({ ...u, ...(sel ? { productId: sel.product.productId } : {}) }).slice('opening.'.length),
              unitLabel: openingUnitLabel(def.label, u, chosen),
            };
          })(),
          assumptions: hostKind === 'none' ? ['Not placed in a wall: installation items are not taken off.'] : [],
        };
      },
    });
  }

  /* ---------------------------------------------------------------- joins */
  // other joins between the same two containers (several removals in one shared wall)
  const siblings = (j: JoinEntity) => (joinsOf.get(j.a) ?? []).filter((x) => x.id !== j.id && ((x.a === j.a && x.b === j.b) || (x.a === j.b && x.b === j.a)));
  for (const j of joins) {
    const a = doc.entities[j.a];
    const b = doc.entities[j.b];
    const { rs, deps } = use(j.id, ['join.removal', 'join.bridge'], { 'join.bridge': fd?.bridges?.enabled ? compiledWp(bridgeAssembly(fd)) : null });
    out.push({
      key: `join:${j.id}`,
      kind: 'join',
      id: j.id,
      label: 'wall removal',
      levelId: j.levelId,
      deps: [j, a, b, '|', ...siblings(j), '|', ...deps],
      slots: rs,
      facts: (): Facts => {
        const f = a?.kind === 'container' && b?.kind === 'container' ? joinCut(a, b, j) : null;
        const group = f ? removalGroup(doc, [j, ...siblings(j)]) : [];
        const dup = f ? overlappedBy(group, j.id) : null;
        if (dup)
          return {
            values: {},
            sources: [{ entityId: j.id }, { entityId: dup.id, facet: 'wall removal' }],
            names: {},
            assumptions: [],
            gap: 'This removal overlaps another removal in the same shared wall: its quantities are left out so no steel is counted twice (the interior walls lose the union of the two). Move or resize one of them so they no longer overlap, or delete one.',
          };
        if (!f || a?.kind !== 'container' || b?.kind !== 'container')
          return {
            values: {},
            sources: [{ entityId: j.id }],
            names: {},
            assumptions: [],
            gap: j.removal ? 'The removal no longer lies on the shared wall: check its offset and width, move the containers back together, or delete the wall removal.' : 'The two containers no longer share a wall: move them back together or delete the wall removal.',
          };
        const hc = Math.min(interiorSize(a).H, interiorSize(b).H);
        const [h0, h1] = removalHeights(f, hc);
        const inner = (c: ContainerEntity) => {
          const ir = interiorRect(c);
          const [lo, hi] = f.axis === 'x' ? [ir.minY, ir.maxY] : [ir.minX, ir.maxX];
          return Math.max(0, Math.min(f.to, hi) - Math.max(f.from, lo));
        };
        const span = f.full ? 'the whole shared wall' : `a ${ft(f.to - f.from).toFixed(2)} × ${ft(h1 - h0).toFixed(2)} ft opening`;
        return {
          values: {
            Lr: fv(ft(f.to - f.from), 'ft', f.full ? `shared wall length of ${name(a)} and ${name(b)} (external)` : `removal width (offset ${ft(f.from - f.face.from).toFixed(2)} ft along the shared wall)`),
            La: fv(ft(inner(a)), 'ft', `removed panel length inside ${name(a)}${f.full ? ' (between its corner posts)' : ''}`),
            Lb: fv(ft(inner(b)), 'ft', `removed panel length inside ${name(b)}${f.full ? ' (between its corner posts)' : ''}`),
            Hc: fv(ft(hc), 'ft', 'lower of the two interior heights (typical published, unverified)'),
            Hr: fv(ft(h1 - h0), 'ft', f.full ? 'removal height: floor to ceiling (Hc)' : `removal height: ${ft(h0).toFixed(2)} to ${ft(h1).toFixed(2)} ft above the floor`),
          },
          assumptions: [
            `Removes ${span} in both containers’ walls.`,
            ...retainedSections(group)
              .filter((r) => r.between.includes(j.id) && r.between[0] === j.id)
              .map((r) => `Keeps ${ft(r.to - r.from).toFixed(2)} ft of the shared wall between this removal and the next one (a retained intermediate section).`),
          ],
          sources: [{ entityId: j.id }, { entityId: a.id, facet: 'side wall' }, { entityId: b.id, facet: 'side wall' }],
          names: {},
        };
      },
    });
  }

  /* ---------------------------------------------------------------- steel cuts: cutting and fabrication */
  for (const c of steelCuts) {
    const n = net.get(c.ownerId)!;
    const e = doc.entities[c.ownerId]!;
    const { rs, deps } = use(c.ownerId, ['cut.method']);
    let dup: JoinEntity | null = null;
    if (e.kind === 'join') dup = overlappedBy(removalGroup(doc, [e, ...siblings(e)]), e.id);
    const removal = c.kind === 'removal';
    const label = removal ? 'wall removal cut' : `${OPENING_DEFS[(e as OpeningEntity).type].label} cut`;
    out.push({
      key: `cut:${c.ownerId}`,
      kind: 'cut',
      id: c.ownerId,
      label,
      levelId: e.levelId,
      deps: [n.areaMm2, n.cutLenMm, n.panels, n.overlaps.join(','), dup?.id, c.pieces.length, ...deps],
      slots: rs,
      facts: (): Facts => {
        const sources = [{ entityId: c.ownerId }, ...[...new Set(c.pieces.map((p) => p.containerId))].map((id) => ({ entityId: id, facet: 'steel wall' }))];
        if (dup) return { values: {}, sources, names: {}, assumptions: [], gap: 'This removal overlaps another removal in the same shared wall: its cutting is left out so nothing is charged twice. Move or resize one of them, or delete one.' };
        if (!c.pieces.length)
          return { values: {}, sources, names: {}, assumptions: [], gap: removal ? 'The wall removal no longer lies on a shared wall: nothing to cut.' : 'The opening no longer lies in a container wall: nothing to cut.' };
        const walls = c.pieces.length === 2 ? 'both steel walls' : 'one steel wall';
        const less = n.overlaps.length ? `, less what ${counted(n.overlaps.length, 'earlier overlapping cut')} already removed or cut` : '';
        return {
          values: {
            area: fv(r9(sf(n.areaMm2)), 'sf', `steel removed, ${walls}${less}`),
            cutLen: fv(r9(ft(n.cutLenMm)), 'ft', `edges cut, ${walls}${less}`),
            openings: fv(n.areaMm2 > 1 ? 1 : 0, 'ea', n.areaMm2 > 1 ? (removal ? 'one wall removal (one logical opening)' : 'one opening') : 'every bit of this cut was already removed by an earlier cut'),
            panels: fv(n.panels, 'ea', `${counted(n.panels, 'steel wall')} with steel removed by this cut`),
          },
          sources,
          names: {},
          assumptions: n.overlaps.length ? ['Overlaps an earlier cut: only the steel and edges that cut did not already remove are charged here.'] : [],
        };
      },
    });
  }

  /* ---------------------------------------------------------------- structural members and connections (directive §4, §5) */
  const st = doc.structure;
  if (st && (Object.keys(st.members).length || Object.keys(st.connections).length)) {
    const cutOf = new Map(steelCuts.map((c) => [c.ownerId, c]));
    const engineered = engineeredElements(doc);
    const elementLabel = (id: string | null) => {
      if (id === null) return 'project';
      const e = doc.entities[id];
      return e?.kind === 'join' ? 'wall removal' : e?.kind === 'opening' ? inText(OPENING_DEFS[e.type].label) : 'element';
    };
    const geomOf = (id: string | null) => (id === null ? null : cutGeometry(cutOf.get(id)));
    const cutDeps = (id: string | null) => {
      const c = id === null ? undefined : cutOf.get(id);
      return c ? c.pieces.map((p) => `${p.containerId}:${p.rect.from},${p.rect.to},${p.rect.h0},${p.rect.h1}`).join(';') : null;
    };
    for (const m of Object.values(st.members)) {
      const sec = m.sectionId ? st.sections[m.sectionId] : undefined;
      const { rs, deps } = use(m.id, ['member.steel']);
      const eng = engineered.get(m.elementId ?? PROJECT_ELEMENT);
      out.push({
        key: `member:${m.id}`,
        kind: 'member',
        id: m.id,
        label: `${MEMBER_ROLE_LABELS[m.role].toLowerCase()} (${elementLabel(m.elementId)})`,
        levelId: m.elementId ? (doc.entities[m.elementId]?.levelId ?? null) : null,
        deps: [m, sec, cutDeps(m.elementId), eng?.title, ...deps],
        slots: rs,
        ...(eng ? { engineered: eng.title } : {}),
        facts: (): Facts => {
          const f = memberFacts(m, sec, geomOf(m.elementId), elementLabel(m.elementId));
          return { ...f, sources: [{ entityId: m.id }, ...(m.elementId ? [{ entityId: m.elementId, facet: 'reinforced element' }] : [])] };
        },
      });
    }
    for (const c of Object.values(st.connections)) {
      const { rs, deps } = use(c.id, ['connection.method'], { 'connection.method': CONNECTION_ASSEMBLY[c.method] ?? null });
      const eng = engineered.get(c.elementId ?? PROJECT_ELEMENT);
      out.push({
        key: `connection:${c.id}`,
        kind: 'connection',
        id: c.id,
        label: `${CONNECTION_METHOD_LABELS[c.method]} (${elementLabel(c.elementId)})`,
        levelId: c.elementId ? (doc.entities[c.elementId]?.levelId ?? null) : null,
        deps: [c, cutDeps(c.elementId), eng?.title, ...deps],
        slots: rs,
        ...(eng ? { engineered: eng.title } : {}),
        facts: (): Facts => {
          const f = connectionFacts(c, geomOf(c.elementId), elementLabel(c.elementId));
          return { ...f, sources: [{ entityId: c.id }, ...(c.elementId ? [{ entityId: c.elementId, facet: 'connected element' }] : [])] };
        },
      });
    }
  }

  /* ---------------------------------------------------------------- weatherproofing: joints, penetrations, protected surfaces (directive §6, §7) */
  if (wp) {
    const sv = weatherproofingSurvey(doc);
    const levelName = new Map(doc.levels.map((l) => [l.id, l.name]));
    for (const [k, t] of sv.joints.byKindLevel) {
      const [kind, levelId] = k.split('|') as [JointKind, string];
      const id = `${kind}:${levelId}`;
      const { rs, deps } = use(id, ['seal.joint'], { 'seal.joint': compiledWp(jointAssembly(wp, kind)) });
      out.push({
        key: `seal:${id}`,
        kind: 'seal',
        id,
        label: sealLabel(kind, levelName.get(levelId)),
        levelId,
        deps: [t.lengthMm, t.runs, t.containerIds.join(','), ...deps],
        slots: rs,
        facts: (): Facts => ({
          values: {
            len: fv(r9(ft(t.lengthMm)), 'ft', `${counted(t.runs, 'run')} on ${levelName.get(levelId) ?? levelId}, each joint once`),
            runs: fv(t.runs, 'ea', kind === 'exterior-corner' ? 'corners' : 'separate seams'),
            count: fv(0, 'ea', 'not a penetration'),
          },
          sources: t.containerIds.map((c) => ({ entityId: c, facet: 'joint' })),
          names: {},
          assumptions: [],
        }),
      });
    }
    if (wp.joints.movement?.enabled) {
      const { rs, deps } = use('movement', ['seal.joint'], { 'seal.joint': compiledWp(jointAssembly(wp, 'movement')) });
      out.push({
        key: 'seal:movement',
        kind: 'seal',
        id: 'movement',
        label: sealLabel('movement'),
        levelId: null,
        deps,
        slots: rs,
        facts: (): Facts => ({ values: { len: fv(0, 'ft', 'entered as the movement joint length'), runs: fv(1, 'ea', 'one'), count: fv(0, 'ea', 'not a penetration') }, sources: [], names: {}, assumptions: [] }),
      });
    }
    for (const p of Object.values(wp.penetrations)) {
      const { rs, deps } = use(p.id, ['seal.penetration'], { 'seal.penetration': compiledWp(penetrationAssembly(wp, p)) });
      const host = p.containerId ? doc.entities[p.containerId] : undefined;
      out.push({
        key: `seal:pen:${p.id}`,
        kind: 'seal',
        id: p.id,
        label: `${p.kind} penetrations${p.label ? ` (${p.label})` : ''}`,
        levelId: host?.levelId ?? null,
        deps: [p, ...deps],
        slots: rs,
        facts: (): Facts => ({
          values: { count: fv(p.count, 'ea', 'entered in the weatherproofing design'), len: fv(0, 'ft', 'not a joint'), runs: fv(p.count, 'ea', 'one per penetration') },
          sources: host ? [{ entityId: host.id, facet: 'penetrated container' }] : [],
          names: {},
          assumptions: [],
        }),
      });
    }
    let edgeMm = 0;
    for (const n of net.values()) edgeMm += n.cutLenMm;
    for (const surface of Object.keys(wp.protection) as ProtectedSurface[]) {
      const { rs, deps } = use(surface, ['protection.surface'], { 'protection.surface': compiledWp(protectionAssembly(wp, surface)) });
      const flatMm2 = surface === 'exterior-walls' ? sv.wallsMm2 : surface === 'roof' ? sv.roofMm2 : surface === 'underbody' ? sv.underbodyMm2 : 0;
      const what =
        surface === 'exterior-walls'
          ? 'exterior wall runs (outside and courtyards) × container height, less exterior openings'
          : surface === 'roof'
            ? 'container roofs not under a container above'
            : surface === 'underbody'
              ? 'container undersides not resting on a container below'
              : 'no flat area (cut edges)';
      out.push({
        key: `protection:${surface}`,
        kind: 'protection',
        id: surface,
        label: `${surface.replace('-', ' ')} protection`,
        levelId: null,
        deps: [flatMm2, edgeMm, ...deps],
        slots: rs,
        facts: (): Facts => ({
          values: { flat: fv(r9(sf(flatMm2)), 'sf', what), edgeLen: fv(r9(ft(edgeMm)), 'ft', `${counted(net.size, 'cut')} in container walls, edges net of overlaps`) },
          sources: [],
          names: {},
          assumptions: [],
        }),
      });
    }
  }

  /* ---------------------------------------------------------------- roofing and drainage (directive §10, milestone 8) */
  if (rf) {
    const sv = roofingSurvey(doc)!;
    const roofSubject = (key: string, id: string, label: string, levelId: string | null, slot: string, asm: Assembly, values: Record<string, FactValue>, sources: Facts['sources'], extra: unknown[]) => {
      const { rs, deps } = use(id, [slot], { [slot]: compiledWp(asm) });
      const all: Record<string, FactValue> = {};
      for (const k of Object.keys(ROOF_FACT_NOTES)) all[k] = fv(0, ROOF_FACT_NOTES[k as keyof RoofFacts][0], 'not part of this roof subject');
      for (const k of Object.keys(ROOF_ZERO)) all[k] = fv(0, 'ea', 'not part of this roof subject');
      Object.assign(all, values);
      out.push({ key, kind: 'roof', id, label, levelId, deps: [...extra, ...deps], slots: rs, facts: (): Facts => ({ values: all, sources, names: {}, assumptions: [] }) });
    };
    const levelName = new Map(doc.levels.map((l) => [l.id, l.name]));
    for (const pl of sv.plans) {
      const cid = pl.part.containerId;
      const f = sv.facts.get(cid)!;
      const c = doc.entities[cid];
      const values: Record<string, FactValue> = {};
      for (const [k, [unit, note]] of Object.entries(ROOF_FACT_NOTES)) values[k] = fv(r9(f[k as keyof RoofFacts]), unit, `${note}${k === 'eave' && pl.low ? `: drains ${pl.auto ? 'by default ' : ''}to the ${pl.low} side` : ''}`);
      roofSubject(`roof:${cid}`, cid, `roof of ${c?.kind === 'container' ? name(c) : cid}`, pl.part.levelId, 'roof.surface', roofAssembly(rf, doc, pl.config, pl.pitchIn12, false, pl.factory), values, [{ entityId: cid, facet: 'roof' }], [pl.config, pl.pitchIn12, pl.low, ...Object.values(f)]);
    }
    if (rf.courtyards?.covered)
      for (const y of sv.courtyards) {
        const open = y.areaMm2 - y.coveredAboveMm2;
        if (open <= 1) continue;
        roofSubject(
          `roof:${y.id}`,
          y.id,
          `roof over the courtyard (${levelName.get(y.levelId) ?? y.levelId})`,
          y.levelId,
          'roof.surface',
          roofAssembly(rf, doc, 'flat', rf.pitchIn12, true),
          { plan: fv(r9(sf(open)), 'sf', 'courtyard open to the sky (Roofing: courtyards covered)'), wallEdge: fv(r9(ft(y.perimeterMm)), 'ft', 'courtyard perimeter: where the courtyard roof meets the containers') },
          y.containerIds.map((id) => ({ entityId: id, facet: 'courtyard' })),
          [open, y.perimeterMm],
        );
      }
    for (const g of sv.gutters)
      roofSubject(
        `roof:gutters:${g.levelId}`,
        `gutters:${g.levelId}`,
        `gutters (${levelName.get(g.levelId) ?? g.levelId})`,
        g.levelId,
        'roof.gutters',
        guttersAssembly(rf),
        {
          gutter: fv(r9(g.gutter), 'ft', 'eaves open to outdoors or an open courtyard, collinear eaves joined'),
          gutterEnds: fv(g.gutterEnds, 'ea', 'gutter ends at outward less inward corners (overhang)'),
          runs: fv(g.runs, 'ea', 'separate gutter runs'),
          downspouts: fv(g.downspouts, 'ea', rf.gutters?.maxRunPerDownspoutFt ? `each run ÷ ${rf.gutters.maxRunPerDownspoutFt} ft, rounded up` : 'needs the longest run per downspout'),
          downspoutLen: fv(g.downspoutLen, 'ft', 'downspouts × the height of their roof above the lowest floor'),
        },
        g.containerIds.map((id) => ({ entityId: id, facet: 'gutter' })),
        [g.gutter, g.gutterEnds, g.runs, g.downspouts, g.downspoutLen],
      );
    const dr = rf.drainage;
    if (dr && (dr.drains > 0 || (dr.overflowCount ?? 0) > 0))
      roofSubject('roof:drains', 'drains', 'roof drains', null, 'roof.drains', drainsAssembly(rf), { drains: fv(dr.drains, 'ea', 'entered in the roofing design'), overflows: fv(dr.overflowCount ?? 0, 'ea', 'entered in the roofing design') }, [], [dr.drains, dr.overflowCount, dr.overflow]);
  }

  /* ---------------------------------------------------------------- foundation (directive §11, milestone 8) */
  if (fd) {
    const fs = foundationSurvey(doc)!;
    const { rs, deps } = use('foundation', ['foundation.system'], { 'foundation.system': compiledWp(foundationAssembly(fd, foundationRecord(doc) === 'current')) });
    out.push({
      key: 'foundation:system',
      kind: 'foundation',
      id: 'foundation',
      label: 'foundation',
      levelId: doc.levels[0]?.id ?? null,
      deps: [fs.supports, fs.corners, fs.outlineFt, fs.underWallsFt, fs.footSf, fs.slabSf, ...deps],
      slots: rs,
      facts: (): Facts => ({
        values: {
          supports: fv(fs.supports, 'ea', `${fs.corners} corner, ${fs.intermediate} intermediate, ${counted(fs.extra, 'extra support')} under ${counted(fs.ground.length, 'ground container')}`),
          corners: fv(fs.corners, 'ea', fd.shareCorners ? 'corner castings, once where they meet' : 'four corner castings per ground container'),
          outline: fv(r9(fs.outlineFt), 'ft', 'outer perimeter and courtyard perimeter of the ground level'),
          underWalls: fv(r9(fs.underWallsFt), 'ft', 'outline plus faces shared between containers, once'),
          foot: fv(r9(fs.footSf), 'sf', 'footprint of the ground containers'),
          slabArea: fv(r9(fs.slabSf), 'sf', fs.slabSf > fs.footSf ? 'footprint plus covered, conditioned courtyards' : 'footprint of the ground containers'),
        },
        sources: fs.ground.map((c) => ({ entityId: c.id, facet: 'foundation' })),
        names: {},
        assumptions: [],
      }),
    });
  }

  /* ---------------------------------------------------------------- outdoor items and floor areas */
  for (const e of outdoor) {
    const slot = OUTDOOR_SLOT[e.type];
    if (!slot) continue;
    const { rs, deps } = use(e.id, [slot]);
    // a floor is measured as in the area table; a roof as drawn, for it may lie over containers
    const floor = OUTDOOR_DEFS[e.type].kind === 'deck' ? outdoorFloor(doc, e, grids.has(e.levelId) ? containers.filter((c) => c.levelId === e.levelId).map((c) => rect.get(c)!) : []) : null;
    const [w, h] = floor ? [floor.rect.maxX - floor.rect.minX, floor.rect.maxY - floor.rect.minY] : [e.widthMm, e.depthMm];
    const area = floor?.areaMm2 ?? w * h;
    out.push({
      key: `outdoor:${e.id}`,
      kind: 'outdoor',
      id: e.id,
      label: e.type,
      levelId: e.levelId,
      deps: [e, w, h, area, ...deps],
      slots: rs,
      facts: () => ({
        values: {
          A: fv(sf(area), 'sf', floor && area < w * h - 1 ? 'plan width × depth, less what containers stand on' : 'plan width × depth'),
          long: fv(ft(Math.max(w, h)), 'ft', 'longer plan side'),
          short: fv(ft(Math.min(w, h)), 'ft', 'shorter plan side'),
        },
        sources: [{ entityId: e.id }],
        names: {},
        assumptions: [],
      }),
    });
  }

  /* ---------------------------------------------------------------- kitchen and bath fixtures */
  for (const f of furniture) {
    const slot = furnitureSlot(f.type);
    if (!FURNITURE_SLOTS.has(slot)) continue;
    const d = FURNITURE_DEFS[f.type];
    const { rs, deps } = use(f.id, [slot]);
    out.push({
      key: `furniture:${f.id}`,
      kind: 'furniture',
      id: f.id,
      label: d.label,
      levelId: f.levelId,
      deps: [f.type, f.levelId, ...deps],
      slots: rs,
      facts: () => ({
        values: {
          long: fv(ft(Math.max(d.widthMm, d.depthMm)), 'ft', `${d.label} footprint, longer side (catalog size)`),
          short: fv(ft(Math.min(d.widthMm, d.depthMm)), 'ft', `${d.label} footprint, shorter side (catalog size)`),
          A: fv(sf(d.widthMm * d.depthMm), 'sf', `${d.label} footprint (catalog size)`),
        },
        sources: [{ entityId: f.id }],
        names: {},
        assumptions: [],
      }),
    });
  }

  /* ---------------------------------------------------------------- rooms with their own floor */
  const wallDoors = new Map<string, OpeningEntity[]>();
  for (const o of openings) if (o.hostId && isDoor(o) && doc.entities[o.hostId]?.kind === 'wall') wallDoors.set(o.hostId, [...(wallDoors.get(o.hostId) ?? []), o]);
  for (const rm of ownFloor) {
    const bath = rm.tag.use === 'bathroom';
    const floor = rm.tag.floor;
    const slotsOf = [...(bath ? ['room.bathroom'] : []), ...(floor ? ['room.floor'] : [])];
    const { rs, deps } = use(rm.key, slotsOf, { 'room.floor': floorAssemblyFor('room', floor?.id) });
    const doors = rm.wallIds.flatMap((w) => wallDoors.get(w) ?? []);
    out.push({
      key: `room:${rm.key}`,
      kind: 'room',
      id: rm.key,
      label: rm.tag.name || (bath ? 'bathroom' : `${rm.tag.use === 'unassigned' ? 'room' : rm.tag.use}`),
      levelId: rm.levelId,
      deps: [rm.areaMm2, rm.widthMm, rm.depthMm, rm.rectangular, rm.tag.name, rm.tag.use, floor?.id, rm.containerIds.join('+'), rm.wallIds.join('+'), ...doors, ...deps],
      slots: rs,
      facts: () => ({
        values: {
          A: fv(sf(rm.areaMm2), 'sf', 'room net floor area (typical interior sizes, unverified)'),
          P: fv(ft(2 * (rm.widthMm + rm.depthMm)), 'ft', rm.rectangular ? 'room perimeter 2 × (width + depth)' : 'bounding-box perimeter (the room is not rectangular)'),
          doorWidth: fv(ft(doors.reduce((t, o) => t + o.widthMm, 0)), 'ft', `${counted(doors.length, 'door')} in the room’s interior walls`),
          tileFloor: fv(bath && !floor ? 1 : 0, 'yes = 1', bath && !floor ? 'bathroom floor tiled (no other floor chosen)' : floor ? `own floor chosen: ${floor.id}` : 'not a bathroom'),
        },
        sources: [...rm.containerIds.map((id) => ({ entityId: id, facet: 'room' })), ...rm.wallIds.map((id) => ({ entityId: id, facet: 'room boundary' }))],
        names: {},
        assumptions: rm.rectangular ? [] : ['Perimeter from the bounding box: the room is not rectangular.'],
      }),
    });
  }
  return out;
}

/* ------------------------------------------------------------------ evaluation */

const fill = (s: string, names: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => names[k] ?? k);
const varCache = new Map<string, string[]>();
/** Variables of a formula, computed once per formula text. */
function formulaVars(src: string): string[] {
  let v = varCache.get(src);
  if (!v) varCache.set(src, (v = [...variables(compile(src))]));
  return v;
}

/** What the formulas of an assembly can use for one subject: what is measured, then the parameters. */
function variablesOf(facts: Facts, params: Record<string, EffectiveParam>): Record<string, number> {
  const vars: Record<string, number> = {};
  for (const k in facts.values) vars[k] = facts.values[k]!.value;
  for (const k in params) if (params[k]!.value !== null) vars[k] = params[k]!.value!;
  return vars;
}

function evaluateLine(a: Assembly, slot: string, line: AssemblyLine, sub: Subject, facts: Facts, params: Record<string, EffectiveParam>, vars: Readonly<Record<string, number>>, revision: number): QuantityRecord | null {
  const missing: string[] = [];
  const entered: string[] = [];
  const need = (src: string | undefined) => {
    if (!src) return true;
    let ok = true;
    for (const v of formulaVars(src))
      if (!(v in vars)) {
        ok = false;
        const p = params[v];
        if (p && !missing.includes(p.label)) missing.push(p.label);
        const m = facts.missing?.[v];
        if (m && !entered.includes(m)) entered.push(m);
      }
    return ok;
  };
  if (line.when !== undefined && !facts.gap && need(line.when) && !(evaluate(compile(line.when), vars) > 0)) return null;
  let gap = facts.gap ?? line.gap;
  let required: number | null = null;
  let withWaste: number | null = null;
  let waste: QuantityRecord['waste'] = null;
  const inputs: Record<string, FactValue> = {};
  if (!gap && line.formula) {
    const okF = need(line.formula);
    const okW = !line.waste || line.waste in vars;
    const wp = line.waste ? params[line.waste] : undefined;
    if (!okW && wp && !missing.includes(wp.label)) missing.push(wp.label);
    if (entered.length) gap = `Missing specification: ${entered.join('; ')} (Quantities → Structure).${missing.length ? ` Also: ${missing.join('; ')} (Takeoff settings → ${a.label}).` : ''}`;
    else if (!okF || !okW || missing.length) gap = `Missing specification: ${missing.join('; ') || 'a parameter'} (${DESIGN_PANEL[a.custom?.basedOn ?? ''] ?? `Takeoff settings → ${a.label}`}).`;
    else {
      const ast = compile(line.formula);
      required = evaluate(ast, vars);
      for (const k of formulaVars(line.formula)) {
        const f = facts.values[k];
        const p = params[k];
        inputs[k] = f ?? fv(vars[k]!, p!.unit, `${p!.label} — ${p!.source}`);
      }
      const w = line.waste ? params[line.waste] : undefined;
      const factor = w ? vars[line.waste!]! : 0;
      const raw = required * (1 + factor);
      withWaste = line.rounding === 'ceil' ? Math.ceil(raw - 1e-9) : raw;
      waste = w ? { factor, param: line.waste!, source: w.source } : null;
    }
  }
  const itemKey = fill(line.item, facts.names);
  const eng = sub.engineered !== undefined && line.confidence === 'preliminary-engineering';
  // one literal with every key in a fixed order: all records share one object shape (fast loops)
  return {
    id: `${a.id}|${sub.key}|${itemKey}`,
    itemKey,
    label: fill(line.label, facts.names),
    unit: line.unit,
    required,
    withWaste,
    gap: gap || undefined,
    waste,
    rounding: line.rounding,
    formula: line.formula ?? null,
    inputs,
    sources: facts.sources,
    confidence: eng ? 'engineer-specified' : line.confidence,
    assembly: { id: a.id, version: a.version, custom: !!a.custom },
    slot,
    engineering: eng ? undefined : line.engineering,
    assumptions: eng ? [...facts.assumptions, ...(line.assumptions ?? []), `From the approved engineering document “${sub.engineered}”.`] : [...facts.assumptions, ...(line.assumptions ?? [])],
    subject: { kind: sub.kind, id: sub.id, label: sub.label },
    levelId: sub.levelId,
    trade: line.trade,
    csi: line.csi,
    revision,
  };
}

function invalidRecord(r: Resolved, sub: Subject, revision: number): QuantityRecord {
  return {
    id: `${r.assembly.id}|${sub.key}|assembly.invalid`,
    itemKey: 'assembly.invalid',
    label: `Custom assembly “${r.assembly.label}” cannot be used`,
    unit: 'ea',
    required: null,
    withWaste: null,
    gap: `The custom assembly has errors: ${r.errors.slice(0, 5).join('; ')}`,
    waste: null,
    rounding: 'none',
    formula: null,
    inputs: {},
    sources: [{ entityId: sub.id }],
    confidence: 'derived',
    assembly: { id: r.assembly.id, version: r.assembly.version, custom: true },
    slot: r.slot,
    engineering: undefined,
    assumptions: [],
    subject: { kind: sub.kind, id: sub.id, label: sub.label },
    levelId: sub.levelId,
    trade: 'settings',
    csi: '',
    revision,
  };
}

/** Value equality of two records, ignoring `revision`. */
function sameRecord(a: QuantityRecord, b: QuantityRecord): boolean {
  if (a.required !== b.required || a.withWaste !== b.withWaste || a.label !== b.label || a.gap !== b.gap || a.formula !== b.formula || a.levelId !== b.levelId) return false;
  if (a.subject.label !== b.subject.label || a.engineering !== b.engineering || a.assembly.version !== b.assembly.version) return false;
  if ((a.waste?.factor ?? -1) !== (b.waste?.factor ?? -1) || a.waste?.source !== b.waste?.source) return false;
  if (!sameList(a.assumptions, b.assumptions)) return false;
  if (a.sources.length !== b.sources.length || a.sources.some((x, i) => x.entityId !== b.sources[i]!.entityId || x.facet !== b.sources[i]!.facet)) return false;
  const ka = Object.keys(a.inputs);
  if (ka.length !== Object.keys(b.inputs).length) return false;
  for (const k of ka) {
    const x = a.inputs[k]!;
    const y = b.inputs[k];
    if (!y || x.value !== y.value || x.unit !== y.unit || x.from !== y.from) return false;
  }
  return true;
}
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export interface TakeoffV2Options {
  /** parameter overrides; defaults to design.takeoff.overrides */
  overrides?: ParamOverrides;
  /** rooms already detected by the caller (detectRooms), to avoid detecting them twice */
  rooms?: readonly Room[];
}

export class TakeoffV2Engine {
  private cache = new Map<string, { deps: unknown[]; records: QuantityRecord[] }>();

  update(doc: Design, revision = 0, opts: TakeoffV2Options = {}): TakeoffV2 {
    const overrides = opts.overrides ?? doc.takeoff?.overrides;
    const subs = subjects(doc, overrides, opts.rooms);
    const next = new Map<string, { deps: unknown[]; records: QuantityRecord[] }>();
    const recomputed: string[] = [];
    const records: QuantityRecord[] = [];
    const paramCache = new Map<Assembly, Record<string, EffectiveParam>>();
    for (const s of subs) {
      const c = this.cache.get(s.key);
      let recs: QuantityRecord[];
      if (c && c.deps.length === s.deps.length && c.deps.every((d, i) => Object.is(d, s.deps[i]))) recs = c.records;
      else {
        recomputed.push(s.key);
        const facts = s.facts();
        const prior = new Map((c?.records ?? []).map((r) => [r.id, r]));
        recs = [];
        for (const r of s.slots) {
          if (r.errors.length) {
            const x = invalidRecord(r, s, revision);
            const old = prior.get(x.id);
            recs.push(old && sameRecord(old, x) ? old : x);
            continue;
          }
          let params = paramCache.get(r.assembly);
          if (!params) paramCache.set(r.assembly, (params = effectiveParams(r.assembly, overrides)));
          const vars = variablesOf(facts, params);
          for (const line of r.assembly.lines) {
            const x = evaluateLine(r.assembly, r.slot, line, s, facts, params, vars, revision);
            if (!x) continue;
            const old = prior.get(x.id);
            recs.push(old && sameRecord(old, x) ? old : x);
          }
        }
      }
      next.set(s.key, { deps: s.deps, records: recs });
      for (const r of recs) records.push(r);
    }
    // changes come only from recomputed subjects and from subjects that disappeared
    const changed: string[] = [];
    for (const key of recomputed) {
      const before = this.cache.get(key)?.records ?? [];
      const after = next.get(key)!.records;
      const ids = new Set<string>();
      for (const r of after) {
        ids.add(r.id);
        if (!before.includes(r)) changed.push(r.id);
      }
      for (const r of before) if (!ids.has(r.id)) changed.push(r.id);
    }
    for (const [key, c] of this.cache) if (!next.has(key)) for (const r of c.records) changed.push(r.id);
    this.cache = next;
    let gaps = 0;
    for (const r of records) if (r.required === null) gaps++;
    return { designRevision: revision, records, items: totals(records), byConfidence: byConfidence(records), gaps, recomputed, changed: changed.sort() };
  }
}

function byConfidence(records: readonly QuantityRecord[]): Record<Confidence, number> {
  const out: Record<Confidence, number> = { measured: 0, derived: 0, 'preliminary-engineering': 0, 'engineer-specified': 0, allowance: 0 };
  for (const r of records) if (r.required !== null) out[r.confidence]++;
  return out;
}

/** Totals per item: sum before rounding, then round once (ceil when every line of the item rounds up). Gaps are counted, not summed. */
export function totals(records: readonly QuantityRecord[]): ItemTotal[] {
  type Acc = ItemTotal & { raw: number; ceil: boolean; seen: boolean };
  const m = new Map<string, Acc>();
  for (const r of records) {
    let t = m.get(r.itemKey);
    if (!t) {
      t = { itemKey: r.itemKey, label: r.label.replace(/\s*\([^)]*\)\s*$/, ''), unit: r.unit, required: 0, withWaste: 0, records: 0, confidence: 'derived', gaps: 0, trade: r.trade, csi: r.csi, raw: 0, ceil: true, seen: false };
      m.set(r.itemKey, t);
    }
    if (t.unit !== r.unit) throw new Error(`item ${r.itemKey} has two units (${t.unit}, ${r.unit})`);
    t.records++;
    if (r.required === null) {
      t.gaps++;
      continue;
    }
    if (!t.seen || CONF_RANK[r.confidence] > CONF_RANK[t.confidence]) t.confidence = r.confidence;
    t.seen = true;
    t.required += r.required;
    t.raw += r.required * (1 + (r.waste?.factor ?? 0));
    if (r.rounding !== 'ceil') t.ceil = false;
  }
  const out: ItemTotal[] = [];
  for (const t of m.values())
    out.push({
      itemKey: t.itemKey,
      label: t.label,
      unit: t.unit,
      required: t.required,
      withWaste: t.ceil && t.seen ? Math.ceil(t.raw - 1e-9) : t.raw,
      records: t.records,
      confidence: t.confidence,
      gaps: t.gaps,
      trade: t.trade,
      csi: t.csi,
    });
  return out.sort((a, b) => a.trade.localeCompare(b.trade) || a.itemKey.localeCompare(b.itemKey));
}

/** Non-incremental reference implementation. */
export function computeTakeoffV2(doc: Design, revision = 0, opts: TakeoffV2Options = {}): TakeoffV2 {
  return new TakeoffV2Engine().update(doc, revision, opts);
}
