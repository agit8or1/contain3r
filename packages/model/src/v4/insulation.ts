/**
 * Insulation design system (construction estimating directive §8, milestone 5).
 *
 * A SYSTEM is an ordered build-up of layers, from the outside in, around the container steel.
 * Each SURFACE CLASS of the containers (exterior walls, courtyard walls, walls shared with another
 * conditioned container, the exposed roof, a ceiling under a container above, the exposed floor…)
 * is given a system, project-wide and optionally per container. The takeoff turns the enabled
 * layers into quantities (packages/engine/src/insulation.ts compiles the assembly).
 *
 * Rules:
 * - Nothing is invented. R-values are the MANUFACTURER-RATED values the user enters from the
 *   product data, with their source; a layer without one leaves the nominal R-value unknown.
 *   Effective whole-assembly performance (thermal bridging through ribs, frames, furring and
 *   fasteners) is never computed from the nominal sum: it needs a thermal analysis.
 * - Mandatory energy targets come only from verified code sources (the code pack), never here.
 * - A shared conditioned wall is never insulated twice: by default it is only finished.
 * - Layers outside the steel apply only where the outside face is exposed; on a shared wall, a
 *   ceiling under another container or a floor on another container they are left out.
 */
import * as z from 'zod/mini';

export const LAYER_KINDS = [
  'siding',
  'ventilated-cavity',
  'air-water-barrier',
  'rigid-board',
  'container-steel',
  'exterior-coating',
  'spray-foam-closed',
  'spray-foam-open',
  'batt',
  'service-cavity',
  'vapor-retarder',
  'thermal-barrier',
  'drywall',
  'interior-finish',
  'custom',
] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];

export const LAYER_LABELS: Readonly<Record<LayerKind, string>> = {
  siding: 'Exterior siding',
  'ventilated-cavity': 'Drained ventilation cavity',
  'air-water-barrier': 'Air and water control layer',
  'rigid-board': 'Rigid insulation board',
  'container-steel': 'Container steel',
  'exterior-coating': 'Exterior protective coating',
  'spray-foam-closed': 'Closed-cell spray foam',
  'spray-foam-open': 'Open-cell spray foam',
  batt: 'Insulation batts',
  'service-cavity': 'Interior service cavity (furring or studs)',
  'vapor-retarder': 'Vapor retarder',
  'thermal-barrier': 'Thermal barrier',
  drywall: 'Interior drywall',
  'interior-finish': 'Interior finish',
  custom: 'Custom layer',
};

/** kinds that insulate (their R-value counts in the nominal sum) */
export const INSULATING_KINDS: ReadonlySet<LayerKind> = new Set(['rigid-board', 'spray-foam-closed', 'spray-foam-open', 'batt']);
/** foam plastics: need a thermal barrier between them and the interior */
export const FOAM_KINDS: ReadonlySet<LayerKind> = new Set(['spray-foam-closed', 'spray-foam-open']);

export const BOARD_MATERIALS = ['polyiso', 'xps', 'eps', 'mineral-wool'] as const;
export type BoardMaterial = (typeof BOARD_MATERIALS)[number];
export const BOARD_LABELS: Readonly<Record<BoardMaterial, string>> = {
  polyiso: 'Polyisocyanurate board',
  xps: 'Extruded polystyrene (XPS) board',
  eps: 'Expanded polystyrene (EPS) board',
  'mineral-wool': 'Mineral wool board',
};
export const BATT_MATERIALS = ['fiberglass', 'mineral-wool'] as const;
export type BattMaterial = (typeof BATT_MATERIALS)[number];
export const CAVITY_FRAMING = ['wood-furring', 'steel-furring', 'steel-stud', 'wood-stud', 'none'] as const;
export type CavityFraming = (typeof CAVITY_FRAMING)[number];
export const CAVITY_LABELS: Readonly<Record<CavityFraming, string>> = {
  'wood-furring': 'Wood furring strips',
  'steel-furring': 'Steel furring channel',
  'steel-stud': 'Steel studs',
  'wood-stud': 'Wood studs',
  none: 'No framing',
};
export const BARRIER_MATERIALS = ['gypsum', 'intumescent', 'other'] as const;
export type BarrierMaterial = (typeof BARRIER_MATERIALS)[number];
export const VAPOR_CLASSES = ['I', 'II', 'III'] as const;
export type VaporClass = (typeof VAPOR_CLASSES)[number];

/**
 * How a layer is held (owner's brief 2026-12-30, section 1). Absent = as designs before that date: the furring
 * inside is counted with screws into the container steel, and what holds the layers outside is not stated.
 */
export const LAYER_HOLDS = ['shell-fastened', 'shell-bonded', 'framing', 'self-supporting', 'clamped'] as const;
export type LayerHold = (typeof LAYER_HOLDS)[number];
export const HOLD_LABELS: Readonly<Record<LayerHold, string>> = {
  'shell-fastened': 'Fastened into the container steel',
  'shell-bonded': 'Glued to the container',
  framing: 'Fastened to an independent frame',
  'self-supporting': 'Stands by itself, free of the steel',
  clamped: 'Clamped to the container, without holes',
};
/** what a support that spares the steel has to show; the text says where it is documented */
export const SUPPORT_ITEMS = ['base', 'head', 'corners', 'lateral', 'span', 'movement', 'bond'] as const;
export type SupportItem = (typeof SUPPORT_ITEMS)[number];
export const SUPPORT_LABELS: Readonly<Record<SupportItem, string>> = {
  base: 'what it stands on, and that this carries it',
  head: 'what holds its top',
  corners: 'corners and returns',
  lateral: 'what keeps it from leaning or being pulled off',
  span: 'the table or calculation for its height or span, with board on one side',
  movement: 'room for movement, and transport where it is moved',
  bond: 'the approval of the adhesive for this coating, load, heat and moisture',
};
/** One place where the steel may be pierced after all: only with every field, and reviewed. */
export interface ShellException {
  /** the system and layer it is for */
  systemId: string;
  layerId: string;
  location: string;
  reason: string;
  sealing?: string;
  corrosion?: string;
  /** who reviewed it, and when; absent = proposed only */
  reviewedBy?: string;
}

export interface InsulationLayer {
  /** stable within its system */
  id: string;
  kind: LayerKind;
  enabled: boolean;
  /** shown instead of the kind's label */
  label?: string;
  /** thickness (insulation, cavity depth, board); affects the finished interior */
  thicknessMm?: number;
  /** rigid board material */
  board?: BoardMaterial;
  /** batt material */
  batt?: BattMaterial;
  /** service cavity framing and its spacing */
  framing?: CavityFraming;
  spacingIn?: number;
  /** a thermal-break strip under steel furring or studs */
  thermalBreak?: boolean;
  /** manufacturer-rated R-value per inch (ft²·°F·h/Btu per in), from the product data */
  rPerInch?: number;
  /** or the rated R-value of the whole layer (e.g. a batt labelled R-13) */
  rValue?: number;
  /** where the rating comes from (data sheet, label, evaluation report) */
  rSource?: string;
  /** container steel: cleaned and primed before anything is applied to it */
  prepared?: boolean;
  /** thermal barrier: what it is (gypsum board is taken off as drywall) */
  barrier?: BarrierMaterial;
  /** an approved thermal barrier for foam plastics (from the product listing); ½ in gypsum board counts without it */
  approvedBarrier?: boolean;
  /** vapor retarder class of the layer (vapor retarders, custom layers) */
  vaporClass?: VaporClass;
  /** custom layer: it is an air barrier */
  airBarrier?: boolean;
  /** custom layer: its takeoff item (measured in sf) */
  item?: string;
  /** how it is held; absent = not decided (see LAYER_HOLDS) */
  held?: LayerHold;
  /** where each part of its support is documented */
  support?: Partial<Record<SupportItem, string>>;
  /** length of the screws through this layer, mm: their tips must end before the steel */
  screwMm?: number;
}

export interface InsulationSystem {
  id: string;
  name: string;
  /** the preset it started from */
  preset?: PresetId;
  /** layers from the outside in */
  layers: InsulationLayer[];
}

export const SURFACE_CLASSES = ['exterior-wall', 'courtyard-wall', 'shared-wall', 'unconditioned-wall', 'roof', 'ceiling-shared', 'floor', 'floor-shared'] as const;
export type SurfaceClass = (typeof SURFACE_CLASSES)[number];
export const SURFACE_LABELS: Readonly<Record<SurfaceClass, string>> = {
  'exterior-wall': 'Exterior perimeter walls',
  'courtyard-wall': 'Courtyard walls',
  'shared-wall': 'Walls shared with another conditioned container',
  'unconditioned-wall': 'Walls shared with an unconditioned container',
  roof: 'Exposed roof (ceiling below it)',
  'ceiling-shared': 'Ceiling under a container above',
  floor: 'Exposed floor (underside open)',
  'floor-shared': 'Floor on a container below',
};
/** surfaces whose outside face is exposed (layers outside the steel apply) */
export const EXPOSED_SURFACES: ReadonlySet<SurfaceClass> = new Set(['exterior-wall', 'courtyard-wall', 'roof', 'floor']);
export const WALL_SURFACES: ReadonlySet<SurfaceClass> = new Set(['exterior-wall', 'courtyard-wall', 'shared-wall', 'unconditioned-wall']);

export const CLIMATES = ['hot-humid', 'mixed-humid', 'cold', 'marine', 'dry'] as const;
export type Climate = (typeof CLIMATES)[number];
export const CLIMATE_LABELS: Readonly<Record<Climate, string>> = {
  'hot-humid': 'Hot-humid (for example Jacksonville, Florida)',
  'mixed-humid': 'Mixed-humid',
  cold: 'Cold or very cold',
  marine: 'Marine',
  dry: 'Hot-dry or mixed-dry',
};

/** sides of a container as its openings name them: N = local −y face, E = +x, S = +y, W = −x; they turn with it */
export const FACE_SIDES = ['N', 'E', 'S', 'W'] as const;
export type FaceSide = (typeof FACE_SIDES)[number];
/** Another framing behind the board of one side only, such as a deeper one where a drain runs. All other layers stay. */
export interface FaceLining {
  framing: Exclude<CavityFraming, 'none'>;
  thicknessMm: number;
  held?: LayerHold;
}

export interface InsulationDesign {
  systems: Record<string, InsulationSystem>;
  /** surface class → system id; null or absent = not insulated or finished */
  surfaces: Partial<Record<SurfaceClass, string | null>>;
  /** container id → its own choices (override the project's) */
  containers?: Record<string, Partial<Record<SurfaceClass, string | null>>>;
  /** container id → side → its own framing behind the board */
  faces?: Record<string, Partial<Record<FaceSide, FaceLining>>>;
  /** containers that are not conditioned: nothing from the insulation design */
  unconditioned?: string[];
  /** average extra depth spray foam fills in the corrugation, in (from the profile drawing) */
  corrugationFillIn?: number;
  /** depth of the outlet and switch boxes used, from their data sheet, with room for the cable behind them, mm */
  boxDepthMm?: number;
  /** room inside one of these boxes, stamped in it or from its data sheet, cubic inches */
  boxCuIn?: number;
  /** tightest bend the maker of the cable allows, as a radius, mm */
  cableBendMm?: number;
  /** container id → sides whose outlets and switches sit on the lining, fed by a raceway, instead of in it */
  raceways?: Record<string, FaceSide[]>;
  /** climate for the moisture warnings (the code pack decides any requirement) */
  climate?: Climate;
  /** places where the steel may be pierced after all, by id */
  shellExceptions?: Record<string, ShellException>;
}

/* ------------------------------------------------------------------ presets */

export type PresetId = 'A' | 'A-roof' | 'B' | 'finish-only' | 'under-floor';
export const PRESET_LABELS: Readonly<Record<PresetId, string>> = {
  A: 'Preset A: exterior continuous insulation',
  'A-roof': 'Preset A, roof: continuous insulation above the steel',
  B: 'Preset B: exposed container exterior, interior spray foam',
  'finish-only': 'Finish only (no insulation)',
  'under-floor': 'Floor: spray foam under the steel, coated',
};

let seq = 0;
const lay = (kind: LayerKind, more: Partial<InsulationLayer> = {}): InsulationLayer => ({ id: `l${++seq}`, kind, enabled: true, ...more });

/**
 * The starting presets (directive §8). Thicknesses are starting values to change; R-values are
 * left empty (enter the rated value of the chosen product).
 */
export function presetLayers(id: PresetId): InsulationLayer[] {
  seq = 0;
  switch (id) {
    case 'A':
      return [
        lay('siding'),
        lay('ventilated-cavity', { thicknessMm: 19, spacingIn: 16 }),
        lay('air-water-barrier', { airBarrier: true }),
        lay('rigid-board', { board: 'polyiso', thicknessMm: 51 }),
        lay('container-steel', { prepared: true }),
        lay('service-cavity', { framing: 'wood-furring', thicknessMm: 38, spacingIn: 24 }),
        lay('drywall', { thicknessMm: 13 }),
        lay('interior-finish'),
      ];
    case 'A-roof':
      return [lay('air-water-barrier', { airBarrier: true }), lay('rigid-board', { board: 'polyiso', thicknessMm: 51 }), lay('container-steel', { prepared: true }), lay('service-cavity', { framing: 'wood-furring', thicknessMm: 38, spacingIn: 24 }), lay('drywall', { thicknessMm: 13 }), lay('interior-finish')];
    case 'B':
      return [
        lay('exterior-coating'),
        lay('container-steel'),
        lay('spray-foam-closed', { thicknessMm: 51 }),
        lay('service-cavity', { framing: 'wood-furring', thicknessMm: 38, spacingIn: 24 }),
        lay('thermal-barrier', { barrier: 'gypsum', thicknessMm: 13 }),
        lay('interior-finish'),
      ];
    case 'under-floor':
      return [lay('exterior-coating'), lay('spray-foam-closed', { thicknessMm: 51 }), lay('container-steel', { prepared: true })];
    case 'finish-only':
      return [lay('container-steel'), lay('service-cavity', { framing: 'wood-furring', thicknessMm: 19, spacingIn: 24 }), lay('drywall', { thicknessMm: 13 }), lay('interior-finish')];
  }
}

/** A new insulation design from preset A or B for every surface class. */
export function presetDesign(main: 'A' | 'B'): InsulationDesign {
  const sys = (id: string, preset: PresetId): InsulationSystem => ({ id, name: PRESET_LABELS[preset], preset, layers: presetLayers(preset) });
  const systems: Record<string, InsulationSystem> = { main: sys('main', main), finish: sys('finish', 'finish-only') };
  if (main === 'A') systems.roof = sys('roof', 'A-roof');
  return {
    systems,
    surfaces: {
      'exterior-wall': 'main',
      'courtyard-wall': 'main',
      'shared-wall': 'finish',
      'unconditioned-wall': 'main',
      roof: main === 'A' ? 'roof' : 'main',
      'ceiling-shared': 'finish',
      floor: null,
      'floor-shared': null,
    },
  };
}

/** The same design with the exposed floor insulated from below, which takes nothing from the height of the rooms. Only where no floor is chosen yet. Without a preset name: a file with one that an older version does not know loses its insulation there. */
export function withFloorInsulated(d: InsulationDesign): InsulationDesign {
  if (d.surfaces.floor || d.systems.floor) return d;
  return { ...d, systems: { ...d.systems, floor: { id: 'floor', name: PRESET_LABELS['under-floor'], layers: presetLayers('under-floor') } }, surfaces: { ...d.surfaces, floor: 'floor' } };
}

/** the system a container uses for a surface class (its own choice, else the project's) */
export function systemFor(d: InsulationDesign, containerId: string, s: SurfaceClass): InsulationSystem | null {
  const own = d.containers?.[containerId];
  const id = own && s in own ? own[s] : d.surfaces[s];
  return (id && d.systems[id]) || null;
}

/** the same system with the framing of one side; one without framing stays as it is */
export function withLining(s: InsulationSystem, f: FaceLining): InsulationSystem {
  return { ...s, layers: s.layers.map((l) => {
    if (l.kind !== 'service-cavity' || !l.enabled || l.framing === 'none') return l;
    const next: InsulationLayer = { ...l, framing: f.framing, thicknessMm: f.thicknessMm };
    // what was documented was for the other framing
    delete next.support;
    delete next.thermalBreak;
    delete next.held;
    return f.held ? { ...next, held: f.held } : next;
  }) };
}
/** the system behind one side of a container: `systemFor`, with the framing of that side where it has its own */
export function systemForSide(d: InsulationDesign, containerId: string, side: FaceSide, s: SurfaceClass): InsulationSystem | null {
  const sys = systemFor(d, containerId, s);
  const own = d.faces?.[containerId]?.[side];
  return sys && own ? withLining(sys, own) : sys;
}

/** layers outside the steel, the steel's index (−1 when there is none), layers inside */
export function splitAtSteel(layers: readonly InsulationLayer[]): { outside: InsulationLayer[]; steel: InsulationLayer | null; inside: InsulationLayer[] } {
  const i = layers.findIndex((l) => l.kind === 'container-steel');
  if (i < 0) return { outside: [], steel: null, inside: layers.filter((l) => l.enabled) };
  return { outside: layers.slice(0, i).filter((l) => l.enabled), steel: layers[i]!, inside: layers.slice(i + 1).filter((l) => l.enabled) };
}

/** thickness of the enabled layers inside the steel (what the finished interior loses), mm */
export const insideThicknessMm = (s: InsulationSystem | null) => (s ? splitAtSteel(s.layers).inside.reduce((t, l) => t + (l.thicknessMm ?? 0), 0) : 0);

/** layers that have to be held by something */
export const HELD_KINDS: ReadonlySet<LayerKind> = new Set(['siding', 'ventilated-cavity', 'rigid-board', 'service-cavity']);

/**
 * The same build-up with nothing fastened to the steel: what is screwed to it, or not decided, stands by itself.
 * Thicknesses stay, so no room changes; the supports are then missing and said to be. What someone decided
 * (a frame, clamps, an approved adhesive) and layers with an exception stay as they are.
 */
export function freeOfShell(d: InsulationDesign): InsulationDesign {
  const excepted = new Set(Object.values(d.shellExceptions ?? {}).map((e) => `${e.systemId}|${e.layerId}`));
  const free = (s: InsulationSystem, l: InsulationLayer): InsulationLayer =>
    HELD_KINDS.has(l.kind) && !(l.kind === 'service-cavity' && l.framing === 'none') && (l.held === undefined || l.held === 'shell-fastened') && !excepted.has(`${s.id}|${l.id}`) ? { ...l, held: 'self-supporting' } : l;
  const faces = d.faces && Object.fromEntries(Object.entries(d.faces).map(([id, m]) => [id, Object.fromEntries(Object.entries(m).map(([k, f]) => [k, f.held === undefined || f.held === 'shell-fastened' ? { ...f, held: 'self-supporting' as const } : f]))]));
  return { ...d, systems: Object.fromEntries(Object.entries(d.systems).map(([k, s]) => [k, { ...s, layers: s.layers.map((l) => free(s, l)) }])), ...(faces ? { faces } : {}) };
}

/* ------------------------------------------------------------------ schema */

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = z.string().check(z.regex(ID, 'letters, digits, _ and -'));
const txt = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const pos = (max: number) => z.number().check(z.gt(0), z.lte(max));

export const INSULATION_LIMITS = { systems: 40, layers: 16, containers: 2000 } as const;

export const insulationLayerSchema = z.object({
  id,
  kind: z.enum(LAYER_KINDS),
  enabled: z.boolean(),
  label: z.optional(txt(120)),
  thicknessMm: z.optional(z.number().check(z.gte(0), z.lte(600))),
  board: z.optional(z.enum(BOARD_MATERIALS)),
  batt: z.optional(z.enum(BATT_MATERIALS)),
  framing: z.optional(z.enum(CAVITY_FRAMING)),
  spacingIn: z.optional(pos(96)),
  thermalBreak: z.optional(z.boolean()),
  rPerInch: z.optional(pos(20)),
  rValue: z.optional(pos(200)),
  rSource: z.optional(txt(300)),
  prepared: z.optional(z.boolean()),
  barrier: z.optional(z.enum(BARRIER_MATERIALS)),
  approvedBarrier: z.optional(z.boolean()),
  vaporClass: z.optional(z.enum(VAPOR_CLASSES)),
  airBarrier: z.optional(z.boolean()),
  item: z.optional(z.string().check(z.regex(/^[a-z0-9][a-z0-9.-]{0,80}$/, 'item key: lower-case letters, digits, . and -'))),
  held: z.optional(z.enum(LAYER_HOLDS)),
  support: z.optional(z.partialRecord(z.enum(SUPPORT_ITEMS), txt(300))),
  screwMm: z.optional(pos(300)),
});
const shellExceptionSchema = z.object({ systemId: id, layerId: id, location: txt(200), reason: txt(500), sealing: z.optional(txt(300)), corrosion: z.optional(txt(300)), reviewedBy: z.optional(txt(200)) });
export const insulationSystemSchema = z.object({
  id,
  name: txt(120),
  preset: z.optional(z.enum(['A', 'A-roof', 'B', 'finish-only'])),
  layers: z.array(insulationLayerSchema).check(z.maxLength(INSULATION_LIMITS.layers)),
});
const faceSchema = z.object({ framing: z.enum(['wood-furring', 'steel-furring', 'steel-stud', 'wood-stud']), thicknessMm: pos(600), held: z.optional(z.enum(LAYER_HOLDS)) });
const surfaceMap = z.partialRecord(z.enum(SURFACE_CLASSES), z.nullable(id));
export const insulationDesignSchema = z.object({
  systems: z.record(id, insulationSystemSchema),
  surfaces: surfaceMap,
  containers: z.optional(z.record(z.string().check(z.maxLength(80)), surfaceMap)),
  faces: z.optional(z.record(z.string().check(z.maxLength(80)), z.partialRecord(z.enum(FACE_SIDES), faceSchema))),
  unconditioned: z.optional(z.array(z.string().check(z.maxLength(80))).check(z.maxLength(INSULATION_LIMITS.containers))),
  corrugationFillIn: z.optional(z.number().check(z.gte(0), z.lte(6))),
  boxDepthMm: z.optional(z.number().check(z.gt(0), z.lte(300))),
  boxCuIn: z.optional(z.number().check(z.gt(0), z.lte(500))),
  cableBendMm: z.optional(z.number().check(z.gt(0), z.lte(1000))),
  raceways: z.optional(z.record(z.string().check(z.maxLength(80)), z.array(z.enum(FACE_SIDES)).check(z.maxLength(4)))),
  climate: z.optional(z.enum(CLIMATES)),
  shellExceptions: z.optional(z.record(id, shellExceptionSchema)),
});

/** A rule the schema cannot state; null when the design is consistent. */
export function insulationProblem(d: InsulationDesign): string | null {
  const sys = Object.entries(d.systems);
  if (sys.length > INSULATION_LIMITS.systems) return `at most ${INSULATION_LIMITS.systems} systems`;
  for (const [k, s] of sys) {
    if (s.id !== k) return `system ${k}: id does not match its key`;
    const ids = new Set<string>();
    let steel = 0;
    for (const l of s.layers) {
      if (ids.has(l.id)) return `${s.name}: two layers with the id ${l.id}`;
      ids.add(l.id);
      if (l.kind === 'container-steel') steel++;
      if (l.kind === 'custom' && !l.item) return `${s.name}: a custom layer needs its takeoff item`;
    }
    if (steel !== 1) return `${s.name}: a system has exactly one container steel layer`;
  }
  const ref = (m: Partial<Record<SurfaceClass, string | null>>) => Object.values(m).find((v) => v && !d.systems[v]);
  const bad = ref(d.surfaces) ?? Object.values(d.containers ?? {}).map(ref).find(Boolean);
  if (bad) return `no system ${bad}`;
  return null;
}
