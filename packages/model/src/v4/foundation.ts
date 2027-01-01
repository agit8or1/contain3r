/**
 * Foundations and floor connections (construction estimating directive 2026-12-18 §11, milestone 8).
 *
 * A foundation SYSTEM for the containers on the lowest level (concrete piers, continuous footings,
 * a slab, grade beams on piers, or piles), the SUPPORT POINTS (corner castings, intermediate
 * supports along the long sides, extra supports the engineer adds), anchor plates and bolts, floor
 * bridges across wall removals between containers, what is done with each container's factory floor
 * (kept, encapsulated or replaced; leveling), moisture and pest protection.
 *
 * Rules (CLAUDE.md, MATERIAL-ESTIMATING.md §1): actual quantities when the specification exists
 * (sizes, depths, bars, plates, bolts entered from the engineer's drawings); otherwise the lines are
 * gaps and the support count stands as an ENGINEERING ALLOWANCE (preliminary engineering). Four
 * corner supports are never assumed sufficient after structural modifications
 * (packages/engine/src/foundation.ts warns). The foundation itself is always engineered: soil,
 * wind, flood and frost depth are site facts Contain3r does not have.
 */
import * as z from 'zod/mini';
import type { EngineeredRecord } from './approvals.js';

export const FOUNDATION_SYSTEMS = ['piers', 'continuous-footing', 'slab', 'grade-beams', 'piles'] as const;
export type FoundationSystem = (typeof FOUNDATION_SYSTEMS)[number];
export const FOUNDATION_LABELS: Readonly<Record<FoundationSystem, string>> = {
  piers: 'Concrete piers at the support points',
  'continuous-footing': 'Continuous footings',
  slab: 'Slab foundation',
  'grade-beams': 'Grade beams on piers',
  piles: 'Piles at the support points',
};

/** where a continuous footing or grade beam runs */
export const RUNS = ['outline', 'under-walls'] as const;
export type FootingRuns = (typeof RUNS)[number];
export const RUN_LABELS: Readonly<Record<FootingRuns, string>> = {
  outline: 'Under the outline (outer perimeter and courtyards)',
  'under-walls': 'Under every container wall (shared walls once)',
};

export const FLOOR_TREATMENTS = ['retain', 'encapsulate', 'replace'] as const;
export type FloorTreatment = (typeof FLOOR_TREATMENTS)[number];
export const FLOOR_TREATMENT_LABELS: Readonly<Record<FloorTreatment, string>> = {
  retain: 'Keep the factory floor',
  encapsulate: 'Keep and encapsulate (seal) the factory floor',
  replace: 'Replace the factory floor',
};

export const PILE_KINDS = ['helical', 'driven', 'drilled'] as const;
export type PileKind = (typeof PILE_KINDS)[number];
export const PEST_TREATMENTS = ['none', 'soil', 'mesh', 'bait'] as const;
export type PestTreatment = (typeof PEST_TREATMENTS)[number];
export const PEST_LABELS: Readonly<Record<PestTreatment, string>> = {
  none: 'None',
  soil: 'Soil treatment (termiticide) around and under the foundation',
  mesh: 'Physical barrier (stainless mesh or particle barrier)',
  bait: 'Bait stations around the perimeter',
};
export const BRIDGE_MATERIALS = ['steel-plate', 'threshold', 'custom'] as const;
export type BridgeMaterial = (typeof BRIDGE_MATERIALS)[number];
export const BRIDGE_LABELS: Readonly<Record<BridgeMaterial, string>> = {
  'steel-plate': 'Steel plate across the joint',
  threshold: 'Floor threshold or transition strip',
  custom: 'Custom floor bridge',
};

export interface ConcreteRuns {
  widthIn?: number;
  depthIn?: number;
  runs: FootingRuns;
  /** continuous bars along the run, their stock length and lap */
  bars?: number;
  stockFt?: number;
  lapIn?: number;
}

export interface FoundationDesign {
  system: FoundationSystem;
  /** containers' corner castings that meet share one support */
  shareCorners?: boolean;
  /** intermediate supports along each long side, every ground container unless changed */
  intermediatePerSide?: number;
  /** extra support points from the engineer (posts, columns, bridges) */
  extraSupports?: number;
  /** per container (ground level for supports; any level for the floor) */
  containers: Record<string, { intermediatePerSide?: number; floor?: FloorTreatment }>;
  pier?: { shape: 'round' | 'square'; sizeIn?: number; depthIn?: number; formTube?: boolean; barsPerPier?: number; barLengthFt?: number };
  footing?: ConcreteRuns;
  gradeBeam?: ConcreteRuns;
  /** walls on the footings that close the space below; only with continuous footings */
  crawlspace?: { enclosed: boolean; wallHeightIn?: number; wallThicknessIn?: number; /** openings for air, and ways in, as designed */ vents?: number; accesses?: number };
  slab?: {
    thicknessIn?: number;
    baseDepthIn?: number;
    vaporRetarder: boolean;
    vaporRollSf?: number;
    reinforcement: 'none' | 'mesh' | 'rebar';
    meshSheetSf?: number;
    rebarSpacingIn?: number;
    stockFt?: number;
    lapIn?: number;
    edgeWidthIn?: number;
    edgeDepthIn?: number;
    /** add covered, conditioned courtyards to the slab */
    includeCourtyards?: boolean;
  };
  pile?: { kind: PileKind; lengthFt?: number };
  anchor?: { platesPerSupport?: number; plateWidthIn?: number; plateLengthIn?: number; plateLbSf?: number; boltsPerPlate?: number; boltDiameterIn?: number; boltLengthIn?: number; connection?: 'weld' | 'clamp' | 'bolt-through' };
  concreteWaste?: number;
  /** the factory floor of every container, unless changed per container */
  floor: {
    treatment: FloorTreatment;
    encapsulantSfGal?: number;
    encapsulantCoats?: number;
    sheetWidthIn?: number;
    sheetLengthIn?: number;
    sheetThicknessIn?: number;
    /** fasteners per floor sheet (the floor maker's or the drawings' pattern into the cross-members) */
    fastenersPerSheet?: number;
    leveling?: { enabled: boolean; thicknessIn?: number; bagYieldCf?: number };
  };
  bridges?: { enabled: boolean; material: BridgeMaterial; widthIn?: number; plateLbSf?: number };
  moisture?: { groundCover: boolean; rollSf?: number };
  pest?: { treatment: PestTreatment };
  /** the foundation is engineered (drawings and calculations for this site) */
  engineered?: EngineeredRecord;
}

/** The design a project starts from: a choice to review; sizes are left out on purpose. */
export function starterFoundation(): FoundationDesign {
  return {
    system: 'piers',
    shareCorners: false,
    intermediatePerSide: 0,
    containers: {},
    pier: { shape: 'round', formTube: true },
    anchor: { platesPerSupport: 1, connection: 'weld' },
    floor: { treatment: 'retain' },
    bridges: { enabled: true, material: 'steel-plate' },
    moisture: { groundCover: false },
    pest: { treatment: 'none' },
    engineered: { documented: false },
  };
}

/* ------------------------------------------------------------------ schema */

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = z.string().check(z.regex(ID, 'letters, digits, _ and -'));
const txt = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const pos = (max: number) => z.number().check(z.gt(0), z.lte(max));
const nonneg = (max: number) => z.number().check(z.gte(0), z.lte(max));
const int = (min: number, max: number) => z.number().check(z.int(), z.gte(min), z.lte(max));

export const FOUNDATION_LIMITS = { containers: 2000 } as const;

const runsSchema = z.object({ widthIn: z.optional(pos(240)), depthIn: z.optional(pos(240)), runs: z.enum(RUNS), bars: z.optional(int(0, 20)), stockFt: z.optional(pos(100)), lapIn: z.optional(nonneg(120)) });
export const foundationDesignSchema = z.object({
  system: z.enum(FOUNDATION_SYSTEMS),
  shareCorners: z.optional(z.boolean()),
  intermediatePerSide: z.optional(int(0, 20)),
  extraSupports: z.optional(int(0, 1000)),
  containers: z.record(id, z.object({ intermediatePerSide: z.optional(int(0, 20)), floor: z.optional(z.enum(FLOOR_TREATMENTS)) })),
  pier: z.optional(z.object({ shape: z.enum(['round', 'square']), sizeIn: z.optional(pos(240)), depthIn: z.optional(pos(1200)), formTube: z.optional(z.boolean()), barsPerPier: z.optional(int(0, 40)), barLengthFt: z.optional(pos(100)) })),
  footing: z.optional(runsSchema),
  gradeBeam: z.optional(runsSchema),
  crawlspace: z.optional(z.object({ enclosed: z.boolean(), wallHeightIn: z.optional(pos(240)), wallThicknessIn: z.optional(pos(48)), vents: z.optional(int(0, 200)), accesses: z.optional(int(0, 20)) })),
  slab: z.optional(
    z.object({
      thicknessIn: z.optional(pos(48)),
      baseDepthIn: z.optional(nonneg(48)),
      vaporRetarder: z.boolean(),
      vaporRollSf: z.optional(pos(100000)),
      reinforcement: z.enum(['none', 'mesh', 'rebar']),
      meshSheetSf: z.optional(pos(10000)),
      rebarSpacingIn: z.optional(pos(120)),
      stockFt: z.optional(pos(100)),
      lapIn: z.optional(nonneg(120)),
      edgeWidthIn: z.optional(pos(120)),
      edgeDepthIn: z.optional(pos(120)),
      includeCourtyards: z.optional(z.boolean()),
    }),
  ),
  pile: z.optional(z.object({ kind: z.enum(PILE_KINDS), lengthFt: z.optional(pos(300)) })),
  anchor: z.optional(
    z.object({
      platesPerSupport: z.optional(int(0, 10)),
      plateWidthIn: z.optional(pos(120)),
      plateLengthIn: z.optional(pos(120)),
      plateLbSf: z.optional(pos(1000)),
      boltsPerPlate: z.optional(int(0, 32)),
      boltDiameterIn: z.optional(pos(4)),
      boltLengthIn: z.optional(pos(120)),
      connection: z.optional(z.enum(['weld', 'clamp', 'bolt-through'])),
    }),
  ),
  concreteWaste: z.optional(nonneg(1)),
  floor: z.object({
    treatment: z.enum(FLOOR_TREATMENTS),
    encapsulantSfGal: z.optional(pos(5000)),
    encapsulantCoats: z.optional(int(1, 6)),
    sheetWidthIn: z.optional(pos(240)),
    sheetLengthIn: z.optional(pos(240)),
    sheetThicknessIn: z.optional(pos(6)),
    fastenersPerSheet: z.optional(int(1, 200)),
    leveling: z.optional(z.object({ enabled: z.boolean(), thicknessIn: z.optional(pos(6)), bagYieldCf: z.optional(pos(10)) })),
  }),
  bridges: z.optional(z.object({ enabled: z.boolean(), material: z.enum(BRIDGE_MATERIALS), widthIn: z.optional(pos(120)), plateLbSf: z.optional(pos(1000)) })),
  moisture: z.optional(z.object({ groundCover: z.boolean(), rollSf: z.optional(pos(100000)) })),
  pest: z.optional(z.object({ treatment: z.enum(PEST_TREATMENTS) })),
  engineered: z.optional(z.object({ documented: z.boolean(), reference: z.optional(txt(300)), fingerprint: z.optional(txt(80)) })),
});

/** A rule the schema cannot state; null when consistent. */
export function foundationProblem(d: FoundationDesign): string | null {
  if (Object.keys(d.containers).length > FOUNDATION_LIMITS.containers) return `at most ${FOUNDATION_LIMITS.containers} container changes`;
  for (const r of [d.footing, d.gradeBeam, d.slab]) if (r?.stockFt !== undefined && r.lapIn !== undefined && r.lapIn / 12 >= r.stockFt) return 'reinforcing: the lap is as long as a bar';
  const s = d.slab;
  if (s?.edgeDepthIn !== undefined && s.thicknessIn !== undefined && s.edgeDepthIn <= s.thicknessIn) return 'slab: the thickened edge is not deeper than the slab';
  return null;
}
