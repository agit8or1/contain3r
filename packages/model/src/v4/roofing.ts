/**
 * Roofing and drainage (construction estimating directive 2026-12-18 §10, milestone 8).
 *
 * One roof SYSTEM for the project (the original factory roofs kept, or kept and coated, a TPO, EPDM or PVC
 * membrane, a standing-seam metal roof, or a separate engineered over-roof), a CONFIGURATION
 * (flat, shed, gable or custom) for every exposed container roof with per-roof changes (the low
 * side the roof drains to, pitch, ridge), the layers' product data, gutters and downspouts, roof
 * drains and overflow, roof openings, whether open courtyards are covered, and whether the
 * wind-uplift attachment is engineered.
 *
 * The geometry comes from the design (packages/geometry/src/roofs.ts: each container's roof open to
 * the sky, every edge classified); packages/engine/src/roofing.ts compiles the takeoff.
 *
 * Rules (CLAUDE.md, MATERIAL-ESTIMATING.md §1): nothing is invented. Pitch, overhang, board and
 * roll sizes, panel coverage, clip spacing, fastening patterns, coverage and downspout capacity
 * come from the drawings and the product data; anything not entered is a MISSING SPECIFICATION and
 * the quantity needing it is a gap, never zero. A flat roof with no pitch entered is measured flat
 * (and warned about: ponding).
 */
import * as z from 'zod/mini';
import type { EngineeredRecord } from './approvals.js';

export const ROOF_SYSTEMS = ['factory', 'container-upgrade', 'tpo', 'epdm', 'pvc', 'standing-seam', 'over-roof'] as const;
export type RoofSystem = (typeof ROOF_SYSTEMS)[number];
export const ROOF_SYSTEM_LABELS: Readonly<Record<RoofSystem, string>> = {
  factory: 'Original factory steel roofs, kept',
  'container-upgrade': 'Original factory steel roofs with a protective coating',
  tpo: 'TPO membrane roof',
  epdm: 'EPDM membrane roof',
  pvc: 'PVC membrane roof',
  'standing-seam': 'Standing-seam metal roof',
  'over-roof': 'Separate engineered over-roof',
};
export const MEMBRANE_SYSTEMS: ReadonlySet<RoofSystem> = new Set(['tpo', 'epdm', 'pvc']);

export const ROOF_CONFIGS = ['flat', 'shed', 'gable', 'custom'] as const;
export type RoofConfig = (typeof ROOF_CONFIGS)[number];
export const ROOF_CONFIG_LABELS: Readonly<Record<RoofConfig, string>> = {
  flat: 'Flat (low slope)',
  shed: 'Shed (one slope)',
  gable: 'Gable (ridge along the container)',
  custom: 'Custom (area and edges from the drawings)',
};

/** a side of a roof in plan (minX = west, minY = north, as on every drawing): the low side a flat or shed roof drains to */
export const ROOF_LOW_SIDES = ['minX', 'maxX', 'minY', 'maxY'] as const;
export type RoofLowSide = (typeof ROOF_LOW_SIDES)[number];
export const ROOF_SIDE_LABELS: Readonly<Record<RoofLowSide, string>> = { minX: 'west', maxX: 'east', minY: 'north', maxY: 'south' };

/** How rain was seen to leave an original roof, or where it was measured to fall to: off one side, off both long sides, or not. */
export const FACTORY_WATERS = ['minX', 'maxX', 'minY', 'maxY', 'sides', 'stands', 'blocked'] as const;
export type FactoryWater = (typeof FACTORY_WATERS)[number];
export const FACTORY_WATER_LABELS: Readonly<Record<FactoryWater, string>> = {
  minX: 'runs off to the west',
  maxX: 'runs off to the east',
  minY: 'runs off to the north',
  maxY: 'runs off to the south',
  sides: 'runs off both long sides',
  stands: 'stands in places',
  blocked: 'its way off is blocked',
};
export const FACTORY_CONDITIONS = ['sound', 'repair', 'replace'] as const;
export type FactoryCondition = (typeof FACTORY_CONDITIONS)[number];
export const FACTORY_CONDITION_LABELS: Readonly<Record<FactoryCondition, string>> = { sound: 'no damage found', repair: 'needs repair', replace: 'past repair' };
/** What was seen and measured on one original roof. A field left out is not known; nothing is assumed for it. */
export interface FactoryRoofSurvey {
  water?: FactoryWater;
  /** measured fall, inches in 12 */
  slopeIn12?: number;
  /** deepest dent or low spot, in */
  lowSpotIn?: number;
  condition?: FactoryCondition;
  /** who looked or measured, and when */
  source: string;
  note?: string;
}

export const MEMBRANE_ATTACHMENTS = ['mechanical', 'adhered', 'ballasted'] as const;
export type MembraneAttachment = (typeof MEMBRANE_ATTACHMENTS)[number];

export const ROOF_OPENING_KINDS = ['skylight', 'hatch', 'curb'] as const;
export type RoofOpeningKind = (typeof ROOF_OPENING_KINDS)[number];
export const ROOF_OPENING_LABELS: Readonly<Record<RoofOpeningKind, string>> = { skylight: 'Skylight', hatch: 'Roof hatch', curb: 'Equipment curb' };

export const OVERFLOWS = ['none', 'scuppers', 'secondary-drains'] as const;
export type Overflow = (typeof OVERFLOWS)[number];

/** Changes for one container's roof (keyed by container id). */
export interface RoofOverride {
  /** this container keeps its original steel roof although the home gets another: nothing new is counted on it */
  keep?: true;
  config?: RoofConfig;
  /** flat or shed: the side it drains to (default: chosen from the edges, see roofing.ts in the engine) */
  low?: RoofLowSide;
  pitchIn12?: number;
  /** custom: roof area and open edge lengths from the drawings */
  customAreaSf?: number;
  customEaveFt?: number;
  customRakeFt?: number;
}

/** Whether a container keeps its original steel roof: the whole home does, or this one is left out of the new roof. */
export const keepsRoof = (rf: Pick<RoofingDesign, 'system' | 'roofs'>, containerId: string): boolean => rf.system === 'factory' || rf.roofs[containerId]?.keep === true;

export interface RoofOpening {
  id: string;
  containerId: string;
  kind: RoofOpeningKind;
  count: number;
  widthIn: number;
  lengthIn: number;
  label?: string;
}

export interface RoofingDesign {
  system: RoofSystem;
  /** the covering of a separate over-roof */
  overRoofCovering?: 'membrane' | 'standing-seam';
  /** every exposed container roof, unless changed in `roofs` */
  config: RoofConfig;
  pitchIn12?: number;
  /** overhang past open edges (outdoors and courtyards), in */
  overhangIn?: number;
  roofs: Record<string, RoofOverride>;
  /** original roofs kept: what was seen and measured on each, by container id */
  surveys?: Record<string, FactoryRoofSurvey>;
  /** rigid insulation above the deck (tapered or flat) */
  insulation?: { enabled: boolean; thicknessIn?: number; boardWidthIn?: number; boardLengthIn?: number; layers?: number; tapered?: boolean; fastenersPerBoard?: number; rValue?: number; source?: string };
  coverBoard?: { enabled: boolean; sheetWidthIn?: number; sheetLengthIn?: number; fastenersPerBoard?: number };
  /** structural deck sheets (an over-roof) */
  deck?: { enabled: boolean; sheetWidthIn?: number; sheetLengthIn?: number };
  underlayment?: { enabled: boolean; rollSf?: number };
  membrane?: { rollWidthFt?: number; rollLengthFt?: number; sideLapIn?: number; endLapIn?: number; attachment?: MembraneAttachment; fastenersPerSquare?: number; adhesiveSfGal?: number; ballastPsf?: number; wallFlashingIn?: number };
  panel?: { coverageWidthIn?: number; clipSpacingIn?: number; fastenersPerClip?: number };
  coating?: { coverageSfGal?: number; coats?: number; source?: string };
  edge?: { pieceFt?: number; lapIn?: number; fastenerSpacingIn?: number };
  gutters?: { enabled: boolean; pieceFt?: number; hangerSpacingIn?: number; maxRunPerDownspoutFt?: number; source?: string };
  drainage?: { drains: number; overflow: Overflow; overflowCount?: number };
  openings: Record<string, RoofOpening>;
  /** open courtyards: covered by a roof (and then counted), and conditioned (in the conditioned floor) */
  courtyards?: { covered: boolean; conditioned?: boolean };
  /** the wind-uplift attachment is engineered (fastening pattern, edge securement) */
  uplift?: EngineeredRecord;
  /** installation labour: the roofer's production rate (roof sf per crew-hour) and crew size, from the contractor or the user's own records */
  labor?: { sfPerCrewHour?: number; crewSize?: number; source?: string };
  waste?: number;
}

/* ------------------------------------------------------------------ starting point */

/** The design a project starts from: a choice to review; sizes and product data are left out on purpose. */
export function starterRoofing(): RoofingDesign {
  return {
    system: 'tpo',
    config: 'flat',
    roofs: {},
    membrane: { attachment: 'mechanical' },
    edge: {},
    gutters: { enabled: true },
    drainage: { drains: 0, overflow: 'none' },
    openings: {},
    courtyards: { covered: false },
    uplift: { documented: false },
  };
}

/** The original roofs kept as they are: a choice made, with no new covering, edge metal or gutters. What a survey finds is entered roof by roof. */
export function factoryRoofing(): RoofingDesign {
  return { system: 'factory', config: 'flat', roofs: {}, openings: {}, courtyards: { covered: false } };
}

/** slope factor: true area ÷ plan area for a pitch in inches per foot */
export const slopeFactor = (pitchIn12: number) => Math.sqrt(1 + (pitchIn12 / 12) ** 2);

/* ------------------------------------------------------------------ schema */

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = z.string().check(z.regex(ID, 'letters, digits, _ and -'));
const txt = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const pos = (max: number) => z.number().check(z.gt(0), z.lte(max));
const nonneg = (max: number) => z.number().check(z.gte(0), z.lte(max));
const int = (min: number, max: number) => z.number().check(z.int(), z.gte(min), z.lte(max));

export const ROOFING_LIMITS = { openings: 200, roofs: 2000 } as const;

const overrideSchema = z.object({
  keep: z.optional(z.literal(true)),
  config: z.optional(z.enum(ROOF_CONFIGS)),
  low: z.optional(z.enum(ROOF_LOW_SIDES)),
  pitchIn12: z.optional(nonneg(24)),
  customAreaSf: z.optional(pos(1e6)),
  customEaveFt: z.optional(nonneg(1e5)),
  customRakeFt: z.optional(nonneg(1e5)),
});
const surveySchema = z.object({
  water: z.optional(z.enum(FACTORY_WATERS)),
  slopeIn12: z.optional(nonneg(3)),
  lowSpotIn: z.optional(nonneg(12)),
  condition: z.optional(z.enum(FACTORY_CONDITIONS)),
  source: txt(300),
  note: z.optional(txt(300)),
});
const openingSchema = z.object({ id, containerId: id, kind: z.enum(ROOF_OPENING_KINDS), count: int(1, 500), widthIn: pos(600), lengthIn: pos(600), label: z.optional(txt(120)) });
export const roofingDesignSchema = z.object({
  system: z.enum(ROOF_SYSTEMS),
  overRoofCovering: z.optional(z.enum(['membrane', 'standing-seam'])),
  config: z.enum(ROOF_CONFIGS),
  pitchIn12: z.optional(nonneg(24)),
  overhangIn: z.optional(nonneg(120)),
  roofs: z.record(id, overrideSchema),
  surveys: z.optional(z.record(id, surveySchema)),
  insulation: z.optional(
    z.object({
      enabled: z.boolean(),
      thicknessIn: z.optional(pos(24)),
      boardWidthIn: z.optional(pos(240)),
      boardLengthIn: z.optional(pos(240)),
      layers: z.optional(int(1, 6)),
      tapered: z.optional(z.boolean()),
      fastenersPerBoard: z.optional(int(0, 100)),
      rValue: z.optional(pos(200)),
      source: z.optional(txt(300)),
    }),
  ),
  coverBoard: z.optional(z.object({ enabled: z.boolean(), sheetWidthIn: z.optional(pos(240)), sheetLengthIn: z.optional(pos(240)), fastenersPerBoard: z.optional(int(0, 100)) })),
  deck: z.optional(z.object({ enabled: z.boolean(), sheetWidthIn: z.optional(pos(240)), sheetLengthIn: z.optional(pos(240)) })),
  underlayment: z.optional(z.object({ enabled: z.boolean(), rollSf: z.optional(pos(10000)) })),
  membrane: z.optional(
    z.object({
      rollWidthFt: z.optional(pos(50)),
      rollLengthFt: z.optional(pos(500)),
      sideLapIn: z.optional(nonneg(24)),
      endLapIn: z.optional(nonneg(24)),
      attachment: z.optional(z.enum(MEMBRANE_ATTACHMENTS)),
      fastenersPerSquare: z.optional(pos(200)),
      adhesiveSfGal: z.optional(pos(2000)),
      ballastPsf: z.optional(pos(100)),
      wallFlashingIn: z.optional(pos(120)),
    }),
  ),
  panel: z.optional(z.object({ coverageWidthIn: z.optional(pos(48)), clipSpacingIn: z.optional(pos(120)), fastenersPerClip: z.optional(int(1, 10)) })),
  coating: z.optional(z.object({ coverageSfGal: z.optional(pos(2000)), coats: z.optional(int(1, 6)), source: z.optional(txt(300)) })),
  edge: z.optional(z.object({ pieceFt: z.optional(pos(100)), lapIn: z.optional(nonneg(24)), fastenerSpacingIn: z.optional(pos(120)) })),
  gutters: z.optional(z.object({ enabled: z.boolean(), pieceFt: z.optional(pos(100)), hangerSpacingIn: z.optional(pos(120)), maxRunPerDownspoutFt: z.optional(pos(500)), source: z.optional(txt(300)) })),
  drainage: z.optional(z.object({ drains: int(0, 200), overflow: z.enum(OVERFLOWS), overflowCount: z.optional(int(0, 200)) })),
  openings: z.record(id, openingSchema),
  courtyards: z.optional(z.object({ covered: z.boolean(), conditioned: z.optional(z.boolean()) })),
  uplift: z.optional(z.object({ documented: z.boolean(), reference: z.optional(txt(300)), fingerprint: z.optional(txt(80)) })),
  labor: z.optional(z.object({ sfPerCrewHour: z.optional(pos(100000)), crewSize: z.optional(int(1, 50)), source: z.optional(txt(300)) })),
  waste: z.optional(nonneg(1)),
});

/** A rule the schema cannot state; null when consistent. */
export function roofingProblem(d: RoofingDesign): string | null {
  if (Object.keys(d.openings).length > ROOFING_LIMITS.openings) return `at most ${ROOFING_LIMITS.openings} roof openings`;
  if (Object.keys(d.roofs).length > ROOFING_LIMITS.roofs) return `at most ${ROOFING_LIMITS.roofs} roof changes`;
  if (Object.keys(d.surveys ?? {}).length > ROOFING_LIMITS.roofs) return `at most ${ROOFING_LIMITS.roofs} roof surveys`;
  for (const [k, v] of Object.entries(d.openings)) if (v.id !== k) return `${k}: id does not match its key`;
  const m = d.membrane;
  if (m?.rollWidthFt !== undefined && m.sideLapIn !== undefined && m.sideLapIn / 12 >= m.rollWidthFt) return 'membrane: the side lap is as wide as the roll';
  if (m?.rollLengthFt !== undefined && m.endLapIn !== undefined && m.endLapIn / 12 >= m.rollLengthFt) return 'membrane: the end lap is as long as the roll';
  if (d.edge?.pieceFt !== undefined && d.edge.lapIn !== undefined && d.edge.lapIn / 12 >= d.edge.pieceFt) return 'edge trim: the lap is as long as a piece';
  return null;
}
