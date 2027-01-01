/**
 * Waterproofing, sealing and corrosion protection (construction estimating directive 2026-12-18
 * §6 and §7, milestone 7).
 *
 * SEALING: a joint SPECIFICATION per joint kind (container joints, roof and floor intersections,
 * exterior corners, window and door openings, movement joints) and a list of utility
 * PENETRATIONS. The joint geometry is measured from the design (packages/geometry/src/joints.ts:
 * each physical joint once, never once per container); the takeoff turns the specification into
 * sealant, cartridges, backer rod, tape, gaskets, flashing, membranes, sill pans, boots and
 * fasteners (packages/engine/src/weatherproofing.ts compiles the assemblies).
 *
 * CORROSION PROTECTION: a protection SYSTEM per surface (exterior walls, roof, underbody, cut
 * edges): surface preparation, then coats of chosen products; full recoat or localized repair;
 * an exposure (standard, high humidity, coastal).
 *
 * Rules (CLAUDE.md, MATERIAL-ESTIMATING.md §1):
 * - Nothing is invented. Joint width and depth come from the specification or the drawings,
 *   cartridge volume, roll size and coating coverage from the manufacturer's data, the
 *   corrugation profile from the container maker's drawing. Anything not entered is a MISSING
 *   SPECIFICATION: the quantities that need it are gaps, never zero.
 * - The material choices a new design starts with are a starting point to review, not advice.
 * - Theoretical coating coverage from volume solids and dry film thickness uses the exact unit
 *   conversion (1 US gal = 231 in³ spread 1 mil thick covers 1,604 sf), never a typical value.
 */
import * as z from 'zod/mini';

/* ------------------------------------------------------------------ sealing */

export const JOINT_KINDS = [
  'container-vertical',
  'container-roof-seam',
  'container-stack',
  'roof-intersection',
  'floor-intersection',
  'exterior-corner',
  'window',
  'door',
  'movement',
] as const;
export type JointKind = (typeof JOINT_KINDS)[number];
export const JOINT_LABELS: Readonly<Record<JointKind, string>> = {
  'container-vertical': 'Vertical container joints (where side-by-side containers meet an exterior face)',
  'container-roof-seam': 'Horizontal container joints: roof seams between side-by-side containers',
  'container-stack': 'Horizontal container joints: between stacked containers',
  'roof-intersection': 'Roof intersections (an upper container’s wall standing on a roof below)',
  'floor-intersection': 'Floor intersections (the base of the ground-level containers)',
  'exterior-corner': 'Exterior corners',
  window: 'Window openings',
  door: 'Exterior door openings',
  movement: 'Expansion and movement joints',
};
export const JOINT_SHORT: Readonly<Record<JointKind, string>> = {
  'container-vertical': 'vertical container joints',
  'container-roof-seam': 'roof seams',
  'container-stack': 'stacked container joints',
  'roof-intersection': 'roof intersections',
  'floor-intersection': 'floor intersections',
  'exterior-corner': 'exterior corners',
  window: 'windows',
  door: 'exterior doors',
  movement: 'movement joints',
};
/** joint kinds whose length the design measures (the rest: openings per opening, movement entered) */
export const MEASURED_JOINTS: ReadonlySet<JointKind> = new Set(['container-vertical', 'container-roof-seam', 'container-stack', 'roof-intersection', 'floor-intersection', 'exterior-corner']);

export const SEALANTS = ['polyurethane', 'hybrid', 'silicone'] as const;
export type Sealant = (typeof SEALANTS)[number];
export const SEALANT_LABELS: Readonly<Record<Sealant, string>> = {
  polyurethane: 'Polyurethane sealant',
  hybrid: 'Hybrid construction sealant (silyl-terminated polymer)',
  silicone: 'Silicone sealant (exterior grade)',
};

export const FLASHING_KINDS = ['metal', 'flexible'] as const;
export type FlashingKind = (typeof FLASHING_KINDS)[number];
export const FLASHING_METALS = ['galvanized', 'painted-steel', 'aluminum', 'stainless', 'copper'] as const;
export type FlashingMetal = (typeof FLASHING_METALS)[number];
export const FLASHING_METAL_LABELS: Readonly<Record<FlashingMetal, string>> = {
  galvanized: 'Galvanized steel',
  'painted-steel': 'Pre-painted steel',
  aluminum: 'Aluminum',
  stainless: 'Stainless steel',
  copper: 'Copper',
};
export const MEMBRANES = ['self-adhered', 'liquid'] as const;
export type Membrane = (typeof MEMBRANES)[number];
export const MEMBRANE_LABELS: Readonly<Record<Membrane, string>> = {
  'self-adhered': 'Self-adhered membrane strip',
  liquid: 'Liquid-applied membrane',
};

/** How one kind of joint is sealed. Dimensions in inches, lengths in feet. */
export interface JointSeal {
  /** false: deliberately left unsealed (an exterior joint left so is warned about) */
  enabled: boolean;
  sealant?: Sealant;
  /** the joint's specified width and depth (sealant cross-section), in */
  jointWidthIn?: number;
  jointDepthIn?: number;
  /** beads along the joint (for example 2: outside and inside face) */
  beads?: number;
  backerRod?: boolean;
  /** the sealant will be painted over (silicone is then flagged) */
  paintOver?: boolean;
  butylTape?: boolean;
  gasket?: boolean;
  flashing?: FlashingKind;
  flashingMetal?: FlashingMetal;
  /** flashing width (girth of metal, width of tape), in: shown with the item, buying is by product */
  flashingWidthIn?: number;
  /** metal flashing piece length, ft (the product's) */
  pieceFt?: number;
  /** lap where flashing pieces or strips join, in */
  lapIn?: number;
  /** fastener spacing along metal flashing, in */
  fastenerSpacingIn?: number;
  membrane?: Membrane;
  /** membrane strip width over the joint, in */
  membraneWidthIn?: number;
  /** self-adhered roll width (in) and length (ft), from the product data */
  rollWidthIn?: number;
  rollLengthFt?: number;
  /** liquid membrane coverage per coat, sf/gal (manufacturer), and coats */
  liquidCoverageSfGal?: number;
  liquidCoats?: number;
  /** openings: sill pan, interior air seal, flashing extension past each corner (in) */
  sillPan?: boolean;
  airSeal?: boolean;
  flashingExtIn?: number;
  /** movement joints: total length from the drawings, ft */
  lengthFt?: number;
  /** waste allowance on sealing materials (fraction) */
  waste?: number;
  note?: string;
}

/** a sealant product's cartridge or sausage volume (from its data sheet) */
export interface SealantProduct {
  cartridgeFlOz?: number;
  source?: string;
}

export const PENETRATION_KINDS = ['plumbing', 'electrical', 'hvac', 'roof'] as const;
export type PenetrationKind = (typeof PENETRATION_KINDS)[number];
export const PENETRATION_LABELS: Readonly<Record<PenetrationKind, string>> = {
  plumbing: 'Plumbing penetration',
  electrical: 'Electrical penetration',
  hvac: 'HVAC penetration (line set, condensate, vent)',
  roof: 'Roof penetration (vent, flue, conduit)',
};

/** A group of identical penetrations through the envelope, entered by the user. */
export interface Penetration {
  id: string;
  kind: PenetrationKind;
  count: number;
  /** outside diameter of the pipe, cable or duct, in (sealant length = circumference) */
  diameterIn?: number;
  label?: string;
  containerId?: string;
  /** a manufactured penetration boot or flashing collar */
  boot: boolean;
  sealant?: Sealant;
  jointWidthIn?: number;
  jointDepthIn?: number;
  /** why the steel has to be pierced here */
  reason?: string;
  /** how the cut edge is kept from rusting */
  corrosion?: string;
  /** who reviewed it, as entered: a note, not an approval */
  reviewedBy?: string;
}

/* ------------------------------------------------------------------ corrosion protection */

export const EXPOSURES = ['standard', 'high-humidity', 'coastal'] as const;
export type Exposure = (typeof EXPOSURES)[number];
export const EXPOSURE_LABELS: Readonly<Record<Exposure, string>> = {
  standard: 'Standard exposure',
  'high-humidity': 'High humidity',
  coastal: 'Coastal (salt air)',
};

export const PROTECTED_SURFACES = ['exterior-walls', 'roof', 'underbody', 'cut-edges'] as const;
export type ProtectedSurface = (typeof PROTECTED_SURFACES)[number];
export const PROTECTED_LABELS: Readonly<Record<ProtectedSurface, string>> = {
  'exterior-walls': 'Exterior walls (corrugated)',
  roof: 'Container roofs',
  underbody: 'Underbody (exposed undersides)',
  'cut-edges': 'Cut edges (openings and wall removals)',
};

export const PREP_STEPS = ['cleaning', 'mechanical', 'abrasive-blast', 'rust-treatment'] as const;
export type PrepStep = (typeof PREP_STEPS)[number];
export const PREP_LABELS: Readonly<Record<PrepStep, string>> = {
  cleaning: 'Cleaning (wash, degrease)',
  mechanical: 'Mechanical rust removal (hand and power tools)',
  'abrasive-blast': 'Abrasive blasting',
  'rust-treatment': 'Rust treatment (converter or inhibitor)',
};

export const COAT_PRODUCTS = [
  'zinc-rich-primer',
  'epoxy-primer',
  'rust-inhibitive-primer',
  'epoxy-intermediate',
  'polyurethane-topcoat',
  'acrylic-topcoat',
  'alkyd-topcoat',
  'marine-system',
  'exterior-paint',
  'elastomeric-roof',
  'underbody-coating',
] as const;
export type CoatProduct = (typeof COAT_PRODUCTS)[number];
export const COAT_LABELS: Readonly<Record<CoatProduct, string>> = {
  'zinc-rich-primer': 'Zinc-rich primer',
  'epoxy-primer': 'Epoxy primer',
  'rust-inhibitive-primer': 'Rust-inhibitive primer',
  'epoxy-intermediate': 'Epoxy intermediate coat',
  'polyurethane-topcoat': 'Polyurethane topcoat',
  'acrylic-topcoat': 'Acrylic topcoat (direct-to-metal)',
  'alkyd-topcoat': 'Alkyd (oil-based) topcoat',
  'marine-system': 'Marine coating system',
  'exterior-paint': 'Exterior paint system',
  'elastomeric-roof': 'Elastomeric roof coating',
  'underbody-coating': 'Underbody coating',
};
export const PRIMERS: ReadonlySet<CoatProduct> = new Set(['zinc-rich-primer', 'epoxy-primer', 'rust-inhibitive-primer']);

export interface CoatLayer {
  product: CoatProduct;
  coats: number;
  /** manufacturer's coverage per coat at the specified film, sf/gal */
  coverageSfGal?: number;
  /** or the data sheet's volume solids (%) and the specified dry film thickness (mils) */
  volumeSolidsPct?: number;
  dftMils?: number;
  /** product name or data sheet */
  source?: string;
}

export interface ProtectionSystem {
  prep: PrepStep[];
  layers: CoatLayer[];
  /** complete recoating, or localized repair of a share of the surface */
  scope: 'full' | 'localized';
  /** localized: percentage of the surface repaired (from a condition survey) */
  localizedPct?: number;
  /** surface factor (developed ÷ flat area) when no corrugation profile applies, for example the underbody's cross-members */
  areaFactor?: number;
  /** cut edges: band protected on each face either side of the cut, in */
  edgeBandIn?: number;
  /** abrasive media, lb per sf blasted (supplier or blaster) */
  blastMediaLbSf?: number;
  /** waste and loss allowance on coatings (fraction: overspray, transfer, mixing) */
  waste?: number;
}

/** a trapezoidal corrugation profile, as the container maker's drawing gives it (mm) */
export interface CorrugationProfile {
  pitchMm: number;
  depthMm: number;
  outerFlatMm: number;
  innerFlatMm: number;
  source: string;
}

export const YARD_SURFACES = ['concrete', 'pavers', 'gravel', 'planting', 'deck', 'pool'] as const;
export type YardSurface = (typeof YARD_SURFACES)[number];
export const YARD_SURFACE_LABELS: Readonly<Record<YardSurface, string>> = { concrete: 'Concrete', pavers: 'Pavers', gravel: 'Gravel', planting: 'Planting', deck: 'Open deck over a drained base', pool: 'Pool' };
export const YARD_PUMPS = ['mains', 'backup'] as const;
export type YardPump = (typeof YARD_PUMPS)[number];
export const YARD_PUMP_LABELS: Readonly<Record<YardPump, string>> = { mains: 'Pump on house power only', backup: 'Pump with its own backup power' };
/** rain as the record of the place has it: so much in so many minutes */
export interface YardRain {
  inches: number;
  minutes: number;
  source: string;
}
export const YARD_OVERFLOWS = ['none', 'second-drain', 'under-container', 'opening'] as const;
export type YardOverflow = (typeof YARD_OVERFLOWS)[number];
export const YARD_OVERFLOW_LABELS: Readonly<Record<YardOverflow, string>> = { none: 'None', 'second-drain': 'A second drain with its own pipe', 'under-container': 'Under a container, over the ground', opening: 'Through an opening between containers' };
/** How a closed courtyard is drained, as a person entered it. */
export interface YardDrainage {
  /** the surface of all that `mixed` leaves */
  surface?: YardSurface;
  mixed?: { surface: YardSurface; sf: number }[];
  /** surface at the doors, below their sills */
  stepMm?: number;
  fallPct?: number;
  drains?: number;
  overflow?: YardOverflow;
  cleanout?: boolean;
  /** where the pipe lets go, below the surface at the drain; negative when it lies higher */
  dropMm?: number;
  /** length of pipe to there */
  runMm?: number;
  pump?: YardPump;
  rain?: YardRain;
  /** who sized drains and pipes, and for which rainfall */
  designedBy?: string;
}

/** The drainage of one courtyard. It is known by the containers round it: a place on the plan would be lost when they move. */
export interface YardRecord {
  around: string[];
  plan: YardDrainage;
}
/** What was entered for the courtyard between these containers: its own entry, or the one for all of them. */
export function yardPlanOf(wp: WeatherproofingDesign | undefined, around: readonly string[]): YardDrainage {
  return yardRecordOf(wp, around)?.plan ?? wp?.drainage?.yard ?? {};
}
/** the entry that shares most containers with it, and more than half of all that either has */
export function yardRecordOf(wp: WeatherproofingDesign | undefined, around: readonly string[]): YardRecord | undefined {
  const share = (r: YardRecord) => {
    const both = r.around.filter((c) => around.includes(c)).length;
    return both / (r.around.length + around.length - both || 1);
  };
  return (wp?.drainage?.yards ?? []).map((r) => ({ r, s: share(r) })).filter((x) => x.s > 0.5).sort((a, b) => b.s - a.s)[0]?.r;
}

export interface WeatherproofingDesign {
  joints: Partial<Record<JointKind, JointSeal>>;
  sealants?: Partial<Record<Sealant, SealantProduct>>;
  penetrations: Record<string, Penetration>;
  /** drainage provisions designed (roof slope and drains; courtyard drainage) */
  drainage?: { roof?: boolean; courtyards?: boolean; /** for all courtyards without an entry of their own */ yard?: YardDrainage; yards?: YardRecord[] };
  /** keep weep and drainage paths open: window sills and the base of drained cavities stay unsealed (default true) */
  preserveWeeps?: boolean;
  exposure?: Exposure;
  protection: Partial<Record<ProtectedSurface, ProtectionSystem>>;
  /** wall and roof corrugation profiles (surface factor for coatings) */
  wallProfile?: CorrugationProfile;
  roofProfile?: CorrugationProfile;
}

/* ------------------------------------------------------------------ pure helpers */

/** 1 US fluid ounce in cubic inches (231 in³ per gallon ÷ 128) */
export const IN3_PER_FL_OZ = 231 / 128;
/** sf covered by 1 US gal spread 1 mil (0.001 in) thick: 231 in³ ÷ 0.001 in ÷ 144 in²/sf */
export const SF_PER_GAL_MIL = 231 / 0.001 / 144;

/** developed surface ÷ flat projected area of a trapezoidal corrugation (exact geometry) */
export function corrugationFactor(p: Pick<CorrugationProfile, 'pitchMm' | 'depthMm' | 'outerFlatMm' | 'innerFlatMm'>): number {
  const run = (p.pitchMm - p.outerFlatMm - p.innerFlatMm) / 2;
  const web = Math.hypot(run, p.depthMm);
  return (p.outerFlatMm + p.innerFlatMm + 2 * web) / p.pitchMm;
}

/** average depth of the valleys seen from inside, mm: what foam sprayed level with the innermost face takes more than its thickness */
export const corrugationFillMm = (p: Pick<CorrugationProfile, 'pitchMm' | 'depthMm' | 'outerFlatMm' | 'innerFlatMm'>): number => (p.depthMm * (p.pitchMm + p.outerFlatMm - p.innerFlatMm)) / (2 * p.pitchMm);

/** coverage per coat, sf/gal: the manufacturer's figure, else theoretical from volume solids and DFT, else null */
export function coatCoverage(l: CoatLayer): { sfGal: number; from: string } | null {
  if (l.coverageSfGal) return { sfGal: l.coverageSfGal, from: `manufacturer coverage ${l.coverageSfGal} sf/gal${l.source ? ` (${l.source})` : ''}` };
  if (l.volumeSolidsPct && l.dftMils)
    return {
      sfGal: (SF_PER_GAL_MIL * l.volumeSolidsPct) / 100 / l.dftMils,
      from: `theoretical: 1,604 sf/gal·mil × ${l.volumeSolidsPct}% solids ÷ ${l.dftMils} mils${l.source ? ` (${l.source})` : ''}`,
    };
  return null;
}

/** the sealing materials a specification uses (none = the joint is not sealed) */
export function sealMaterials(s: JointSeal | undefined): string[] {
  if (!s?.enabled) return [];
  const out: string[] = [];
  if (s.sealant) out.push(SEALANT_LABELS[s.sealant]);
  if (s.backerRod) out.push('backer rod');
  if (s.butylTape) out.push('butyl tape');
  if (s.gasket) out.push('EPDM gasket');
  if (s.flashing) out.push(s.flashing === 'metal' ? `${FLASHING_METAL_LABELS[s.flashingMetal ?? 'galvanized'].toLowerCase()} flashing` : 'flexible flashing');
  if (s.membrane) out.push(MEMBRANE_LABELS[s.membrane].toLowerCase());
  if (s.sillPan) out.push('sill pan');
  return out;
}

/* ------------------------------------------------------------------ starting point */

/**
 * The design a project starts from: one choice per joint kind to review. Dimensions, products,
 * coverage and roll sizes are left out on purpose (missing specifications until entered).
 */
export function starterWeatherproofing(): WeatherproofingDesign {
  return {
    joints: {
      'container-vertical': { enabled: true, sealant: 'polyurethane', backerRod: true, beads: 1 },
      'container-roof-seam': { enabled: true, membrane: 'self-adhered' },
      'container-stack': { enabled: true, sealant: 'polyurethane', backerRod: true, beads: 1 },
      'roof-intersection': { enabled: true, flashing: 'metal', flashingMetal: 'galvanized', sealant: 'polyurethane' },
      'floor-intersection': { enabled: true, sealant: 'hybrid' },
      'exterior-corner': { enabled: false },
      window: { enabled: true, flashing: 'flexible', sealant: 'hybrid', backerRod: true, airSeal: true },
      door: { enabled: true, flashing: 'flexible', sealant: 'hybrid', backerRod: true, sillPan: true, airSeal: true },
      movement: { enabled: false },
    },
    penetrations: {},
    protection: {},
    preserveWeeps: true,
  };
}

export const PROTECTION_TEMPLATES = {
  localized: { label: 'Localized repair: spot prime and topcoat', system: (): ProtectionSystem => ({ prep: ['cleaning', 'mechanical'], layers: [{ product: 'rust-inhibitive-primer', coats: 1 }, { product: 'acrylic-topcoat', coats: 2 }], scope: 'localized' }) },
  full: { label: 'Complete recoat: primer and topcoats', system: (): ProtectionSystem => ({ prep: ['cleaning', 'mechanical'], layers: [{ product: 'epoxy-primer', coats: 1 }, { product: 'polyurethane-topcoat', coats: 2 }], scope: 'full' }) },
  coastal: {
    label: 'Coastal: blast, zinc-rich primer, epoxy, polyurethane',
    system: (): ProtectionSystem => ({ prep: ['cleaning', 'abrasive-blast'], layers: [{ product: 'zinc-rich-primer', coats: 1 }, { product: 'epoxy-intermediate', coats: 1 }, { product: 'polyurethane-topcoat', coats: 1 }], scope: 'full' }),
  },
} as const;
export type ProtectionTemplate = keyof typeof PROTECTION_TEMPLATES;

/* ------------------------------------------------------------------ schema */

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = z.string().check(z.regex(ID, 'letters, digits, _ and -'));
const txt = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const pos = (max: number) => z.number().check(z.gt(0), z.lte(max));
const nonneg = (max: number) => z.number().check(z.gte(0), z.lte(max));
const int = (min: number, max: number) => z.number().check(z.int(), z.gte(min), z.lte(max));

export const WEATHERPROOFING_LIMITS = { penetrations: 500, layers: 8 } as const;

export const jointSealSchema = z.object({
  enabled: z.boolean(),
  sealant: z.optional(z.enum(SEALANTS)),
  jointWidthIn: z.optional(pos(12)),
  jointDepthIn: z.optional(pos(12)),
  beads: z.optional(int(1, 4)),
  backerRod: z.optional(z.boolean()),
  paintOver: z.optional(z.boolean()),
  butylTape: z.optional(z.boolean()),
  gasket: z.optional(z.boolean()),
  flashing: z.optional(z.enum(FLASHING_KINDS)),
  flashingMetal: z.optional(z.enum(FLASHING_METALS)),
  flashingWidthIn: z.optional(pos(120)),
  pieceFt: z.optional(pos(100)),
  lapIn: z.optional(nonneg(48)),
  fastenerSpacingIn: z.optional(pos(120)),
  membrane: z.optional(z.enum(MEMBRANES)),
  membraneWidthIn: z.optional(pos(120)),
  rollWidthIn: z.optional(pos(240)),
  rollLengthFt: z.optional(pos(1000)),
  liquidCoverageSfGal: z.optional(pos(2000)),
  liquidCoats: z.optional(int(1, 6)),
  sillPan: z.optional(z.boolean()),
  airSeal: z.optional(z.boolean()),
  flashingExtIn: z.optional(nonneg(48)),
  lengthFt: z.optional(pos(100000)),
  waste: z.optional(nonneg(1)),
  note: z.optional(txt(300)),
});
const sealantProductSchema = z.object({ cartridgeFlOz: z.optional(pos(1000)), source: z.optional(txt(300)) });
export const penetrationSchema = z.object({
  id,
  kind: z.enum(PENETRATION_KINDS),
  count: int(1, 1000),
  diameterIn: z.optional(pos(120)),
  label: z.optional(txt(120)),
  containerId: z.optional(id),
  boot: z.boolean(),
  sealant: z.optional(z.enum(SEALANTS)),
  jointWidthIn: z.optional(pos(12)),
  jointDepthIn: z.optional(pos(12)),
  reason: z.optional(txt(300)),
  corrosion: z.optional(txt(300)),
  reviewedBy: z.optional(txt(120)),
});
export const coatLayerSchema = z.object({
  product: z.enum(COAT_PRODUCTS),
  coats: int(1, 6),
  coverageSfGal: z.optional(pos(5000)),
  volumeSolidsPct: z.optional(z.number().check(z.gt(0), z.lte(100))),
  dftMils: z.optional(pos(200)),
  source: z.optional(txt(300)),
});
export const protectionSystemSchema = z.object({
  prep: z.array(z.enum(PREP_STEPS)).check(z.maxLength(PREP_STEPS.length)),
  layers: z.array(coatLayerSchema).check(z.maxLength(WEATHERPROOFING_LIMITS.layers)),
  scope: z.enum(['full', 'localized']),
  localizedPct: z.optional(z.number().check(z.gt(0), z.lte(100))),
  areaFactor: z.optional(z.number().check(z.gte(1), z.lte(10))),
  edgeBandIn: z.optional(pos(24)),
  blastMediaLbSf: z.optional(pos(100)),
  waste: z.optional(nonneg(1)),
});
const profileSchema = z.object({ pitchMm: pos(2000), depthMm: pos(500), outerFlatMm: nonneg(2000), innerFlatMm: nonneg(2000), source: txt(300) });
const yardSchema = z.object({
  surface: z.optional(z.enum(YARD_SURFACES)),
  mixed: z.optional(z.array(z.object({ surface: z.enum(YARD_SURFACES), sf: pos(1e6) })).check(z.maxLength(12))),
  stepMm: z.optional(nonneg(2000)),
  fallPct: z.optional(nonneg(50)),
  drains: z.optional(z.number().check(z.gte(0), z.lte(50))),
  overflow: z.optional(z.enum(YARD_OVERFLOWS)),
  cleanout: z.optional(z.boolean()),
  dropMm: z.optional(z.number().check(z.gte(-10000), z.lte(10000))),
  runMm: z.optional(pos(1e6)),
  pump: z.optional(z.enum(YARD_PUMPS)),
  rain: z.optional(z.object({ inches: pos(60), minutes: pos(14400), source: txt(300) })),
  designedBy: z.optional(txt(300)),
});
export const weatherproofingDesignSchema = z.object({
  joints: z.partialRecord(z.enum(JOINT_KINDS), jointSealSchema),
  sealants: z.optional(z.partialRecord(z.enum(SEALANTS), sealantProductSchema)),
  penetrations: z.record(id, penetrationSchema),
  drainage: z.optional(z.object({ roof: z.optional(z.boolean()), courtyards: z.optional(z.boolean()), yard: z.optional(yardSchema), yards: z.optional(z.array(z.object({ around: z.array(id).check(z.minLength(1), z.maxLength(200)), plan: yardSchema })).check(z.maxLength(50))) })),
  preserveWeeps: z.optional(z.boolean()),
  exposure: z.optional(z.enum(EXPOSURES)),
  protection: z.partialRecord(z.enum(PROTECTED_SURFACES), protectionSystemSchema),
  wallProfile: z.optional(profileSchema),
  roofProfile: z.optional(profileSchema),
});

/** A rule the schema cannot state; null when consistent. */
export function weatherproofingProblem(d: WeatherproofingDesign): string | null {
  if (Object.keys(d.penetrations).length > WEATHERPROOFING_LIMITS.penetrations) return `at most ${WEATHERPROOFING_LIMITS.penetrations} penetrations`;
  for (const [k, v] of Object.entries(d.penetrations)) if (v.id !== k) return `${k}: id does not match its key`;
  for (const p of [d.wallProfile, d.roofProfile]) if (p && p.outerFlatMm + p.innerFlatMm > p.pitchMm) return 'corrugation profile: the flats are wider than the pitch';
  return null;
}
