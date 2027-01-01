/**
 * Waterproofing, sealing and corrosion protection in the takeoff (construction estimating
 * directive 2026-12-18 §6, §7; milestone 7; MATERIAL-ESTIMATING.md §23).
 *
 * The weatherproofing design (packages/model/src/v4/weatherproofing.ts) is compiled into
 * assemblies: one per joint kind (slot `seal.joint`, or `opening.seal` for windows and doors),
 * one per penetration group (`seal.penetration`) and one per protected surface
 * (`protection.surface`). The engine makes the subjects: joints per kind and level, measured once
 * (packages/geometry/src/joints.ts), each exterior opening, each penetration group and each
 * protected surface.
 *
 * Every dimension, product volume, roll size, coverage and profile comes from the design; a value
 * not entered is a parameter with no value, so the line needing it is a gap ("missing
 * specification"), never zero. Labour and equipment are priced from the quantities by the rate
 * library (per lf, sf or item), never by a built-in rate.
 */
import { courtyardWater } from './courtyard-water.js';
import { counted,
  COAT_LABELS,
  FLASHING_METAL_LABELS,
  IN3_PER_FL_OZ,
  JOINT_LABELS,
  JOINT_SHORT,
  MEMBRANE_LABELS,
  PENETRATION_LABELS,
  PREP_LABELS,
  PRIMERS,
  PROTECTED_LABELS,
  SEALANT_LABELS,
  coatCoverage,
  containerDims,
  corrugationFactor,
  sealMaterials,
  type Assembly,
  type AssemblyLine,
  type CoatProduct,
  type ContainerEntity,
  type Design,
  type JointKind,
  type JointSeal,
  type OpeningEntity,
  type ParamDef,
  type Penetration,
  type ProtectedSurface,
  type ProtectionSystem,
  type WeatherproofingDesign,
  OPENING_DEFS,
} from '@contain3r/model/v4';
import { containerJoints, containerRect, containersOnLevel, envelope, intersectionArea, openingNeighbour, type ContainerJoints } from '@contain3r/geometry';
import { MISSING_SOURCE, assemblyBuilders } from './takeoff2/assemblies.js';

const { waste, line: L } = assemblyBuilders;

export const WEATHERPROOFING_BASIS = 'weatherproofing design';
const SOURCE = 'weatherproofing design (Quantities → Weatherproofing)';
const CREATED = '2026-12-21T00:00:00.000Z';

/** a parameter from the design, or a missing specification */
const spec = (value: number | undefined, unit: string, label: string, source = SOURCE): ParamDef => (value === undefined ? { value: null, unit, label, source: MISSING_SOURCE } : { value, unit, label, source });
const fmt = (n: number | undefined, unit: string) => (n === undefined ? `? ${unit}` : `${n} ${unit}`);

/* ------------------------------------------------------------------ sealing */

const isOpening = (k: JointKind) => k === 'window' || k === 'door';

interface Expr {
  /** sealant joint length, ft */
  seal: string;
  /** length the joint runs (tape, gasket, membrane, flashing on joints), ft */
  len: string;
  /** separate runs */
  runs: string;
}

function exprFor(kind: JointKind, preserveWeeps: boolean): Expr {
  if (kind === 'window') return { seal: preserveWeeps ? '(w + 2*h)' : '(2*(w + h))', len: '(2*(w + h))', runs: '1' };
  if (kind === 'door') return { seal: '(w + 2*h)', len: '(w + 2*h)', runs: '1' };
  if (kind === 'movement') return { seal: 'len_ft', len: 'len_ft', runs: '1' };
  return { seal: 'len', len: 'len', runs: 'runs' };
}

/** sealant, cartridges and backer rod along `seal` ft (shared by joints and penetrations) */
function sealantLines(s: { sealant?: JointSeal['sealant']; jointWidthIn?: number; jointDepthIn?: number; backerRod?: boolean }, seal: string, what: string, wp: WeatherproofingDesign, params: Record<string, ParamDef>): AssemblyLine[] {
  if (!s.sealant) return [];
  const prod = wp.sealants?.[s.sealant];
  params.jw_in = spec(s.jointWidthIn, 'in', 'Sealant joint width (specification or drawings)');
  params.jd_in = spec(s.jointDepthIn, 'in', 'Sealant joint depth (specification; the sealant maker gives the width-to-depth ratio)');
  params.cart_floz = spec(prod?.cartridgeFlOz, 'fl oz', `${SEALANT_LABELS[s.sealant]}: cartridge or sausage volume (product data sheet)`, prod?.source ? `${prod.source} (weatherproofing design)` : SOURCE);
  const dims = `${fmt(s.jointWidthIn, 'in')} × ${fmt(s.jointDepthIn, 'in')}`;
  const out = [
    L(`sealant.joint-${s.sealant}`, `${SEALANT_LABELS[s.sealant]}: ${what} (joint ${dims})`, 'lf', seal, 'sealing', '07 92 00', { rounding: 'none', confidence: 'derived' }),
    L(`sealant.cartridge-${s.sealant}`, `${SEALANT_LABELS[s.sealant]} cartridges: ${what}`, 'ea', `${seal}*12*jw_in*jd_in/(cart_floz*${IN3_PER_FL_OZ})`, 'sealing', '07 92 00', {
      waste: 'waste_seal',
      confidence: 'derived',
      assumptions: ['Cartridges = joint length × width × depth ÷ the cartridge volume (1 fl oz = 1.8047 in³), plus waste; the product’s own yield table governs when it differs.'],
    }),
  ];
  if (s.backerRod)
    out.push(
      L('sealant.backer-rod', `Backer rod: ${what}`, 'lf', seal, 'sealing', '07 92 00', {
        waste: 'waste_seal',
        confidence: 'derived',
        assumptions: [`Rod diameter per the sealant maker for a ${fmt(s.jointWidthIn, 'in')} joint (the rod is larger than the joint so it stays put).`],
      }),
    );
  return out;
}

/** The assembly a joint kind's specification compiles to. */
export function compileJointSeal(kind: JointKind, s: JointSeal, wp: WeatherproofingDesign): Assembly {
  const weeps = wp.preserveWeeps !== false;
  const e = exprFor(kind, weeps);
  const what = JOINT_SHORT[kind];
  const params: Record<string, ParamDef> = { waste_seal: s.waste !== undefined ? { value: s.waste, unit: 'fraction', label: 'Waste allowance, sealing materials', source: SOURCE } : waste(0.1, 'sealing materials') };
  if (kind === 'movement') params.len_ft = spec(s.lengthFt, 'ft', 'Movement joint length (from the drawings)');
  const lines: AssemblyLine[] = [];
  const measure = isOpening(kind) ? '2*(w + h)' : e.len;
  lines.push(
    L(`seal.${kind}`, `${isOpening(kind) ? 'Opening perimeter to seal' : 'Joint length'}: ${what}`, 'lf', measure, 'sealing', '07 92 00', {
      rounding: 'none',
      ...(kind === 'exterior-corner' ? { assumptions: ['Corner height: corner trim or flashing where the exterior is clad; a bare container corner post needs no seal.'] } : {}),
    }),
  );
  const mats = sealMaterials(s);
  if (s.enabled && mats.length) {
    params.beads = { value: s.beads ?? 1, unit: 'beads', label: 'Sealant beads along the joint', source: s.beads === undefined ? 'one bead (weatherproofing design: set more for an inside and outside bead)' : SOURCE };
    const sl = sealantLines(s, `${e.seal}*beads`, what, wp, params);
    if (kind === 'window' && weeps && sl[0]) sl[0] = { ...sl[0], assumptions: ['Head and jambs only: the sill is left unsealed so water can drain (preserve weeps).'] };
    lines.push(...sl);
    if (s.butylTape) lines.push(L('tape.butyl', `Butyl tape: ${what}`, 'lf', e.len, 'sealing', '07 92 00', { waste: 'waste_seal' }));
    if (s.gasket) lines.push(L('gasket.epdm', `EPDM gasket: ${what}`, 'lf', e.len, 'sealing', '07 92 00', { waste: 'waste_seal' }));
    if (s.flashing) {
      const kindLabel = s.flashing === 'metal' ? `${FLASHING_METAL_LABELS[s.flashingMetal ?? 'galvanized']} flashing` : 'Flexible flashing';
      const item = s.flashing === 'metal' ? `flashing.metal-${s.flashingMetal ?? 'galvanized'}` : 'flashing.flexible';
      const width = s.flashingWidthIn !== undefined ? `, ${s.flashingWidthIn} in wide` : '';
      if (isOpening(kind)) {
        params.ext_in =
          s.flashingExtIn !== undefined
            ? { value: s.flashingExtIn, unit: 'in', label: 'Flashing extension past each corner', source: SOURCE }
            : { value: 9, unit: 'in', label: 'Flashing extension past each corner', source: 'contain3r default — verify (no published source; follow the window or door maker’s installation instructions)' };
        const seq = 'Shingle-lapped: sill first, then jambs, then head (the sequence ASTM E2112 describes); extensions per the maker’s instructions.';
        if (kind === 'window') lines.push(L(`${item}.sill`, `${kindLabel}: window sill${width}`, 'lf', 'w + 2*ext_in/12', 'sealing', '07 65 00', { waste: 'waste_seal', confidence: 'derived', assumptions: [seq] }));
        lines.push(
          L(`${item}.jamb`, `${kindLabel}: jambs${width}`, 'lf', '2*(h + ext_in/12)', 'sealing', '07 65 00', { waste: 'waste_seal', confidence: 'derived', ...(kind === 'door' ? { assumptions: [seq] } : {}) }),
          L(`${item}.head`, `${kindLabel}: head${width}`, 'lf', 'w + 2*ext_in/12', 'sealing', '07 65 00', { waste: 'waste_seal', confidence: 'derived' }),
        );
      } else if (s.flashing === 'metal') {
        params.piece_ft = spec(s.pieceFt, 'ft', 'Metal flashing piece length (the product’s)');
        params.lap_in = spec(s.lapIn, 'in', 'Lap where flashing pieces join');
        params.fastener_in = spec(s.fastenerSpacingIn, 'in', 'Fastener spacing along the flashing (maker or drawings)');
        lines.push(
          L(item, `${kindLabel} pieces: ${what}${width}`, 'ea', `${e.len}/(piece_ft - lap_in/12)`, 'sealing', '07 62 00', {
            waste: 'waste_seal',
            confidence: 'derived',
            assumptions: ['Each piece covers its length less one lap; cut-offs serve short runs.'],
          }),
          L('fastener.flashing', `Flashing fasteners: ${what}`, 'ea', `${e.len}*12/fastener_in + ${e.runs}`, 'sealing', '07 62 00', { waste: 'waste_seal', confidence: 'derived', assumptions: ['One at each spacing plus one at the end of each run.'] }),
        );
      } else {
        params.lap_in = spec(s.lapIn, 'in', 'Lap at each end of a run (returns and overlaps)');
        lines.push(L(item, `${kindLabel}: ${what}${width}`, 'lf', `${e.len} + 2*${e.runs}*lap_in/12`, 'sealing', '07 65 00', { waste: 'waste_seal', confidence: 'derived', assumptions: ['A lap at each end of each run (returns at corners and ends).'] }));
      }
    }
    if (s.membrane) {
      params.mw_in = spec(s.membraneWidthIn, 'in', 'Membrane strip width over the joint');
      lines.push(L(`membrane.${s.membrane}-area`, `${MEMBRANE_LABELS[s.membrane]}: ${what} (area)`, 'sf', `${e.len}*mw_in/12`, 'sealing', '07 13 00', { rounding: 'none', confidence: 'derived' }));
      if (s.membrane === 'self-adhered') {
        params.roll_w_in = spec(s.rollWidthIn, 'in', 'Membrane roll width (product data)');
        params.roll_ft = spec(s.rollLengthFt, 'ft', 'Membrane roll length (product data)');
        if (!('lap_in' in params)) params.lap_in = spec(s.lapIn, 'in', 'End lap where strips join');
        lines.push(
          L('membrane.self-adhered', `${MEMBRANE_LABELS[s.membrane]} rolls: ${what}`, 'ea', `(${e.len} + ${e.runs}*lap_in/12)*ceil(mw_in/roll_w_in)/max(1, floor(roll_w_in/mw_in))/roll_ft`, 'sealing', '07 13 00', {
            waste: 'waste_seal',
            confidence: 'derived',
            assumptions: ['Strips cut along the roll: as many strips per roll width as fit, or several roll widths side by side for a wider strip; an end lap per run.'],
          }),
        );
      } else {
        params.cov_sfgal = spec(s.liquidCoverageSfGal, 'sf/gal', 'Liquid membrane coverage per coat (manufacturer)');
        params.coats = { value: s.liquidCoats ?? 1, unit: 'coats', label: 'Liquid membrane coats', source: s.liquidCoats === undefined ? 'one coat (weatherproofing design: set the maker’s coats)' : SOURCE };
        lines.push(L('membrane.liquid', `${MEMBRANE_LABELS[s.membrane]}: ${what}`, 'gal', `${e.len}*mw_in/12*coats/cov_sfgal`, 'sealing', '07 14 00', { waste: 'waste_seal', confidence: 'derived' }));
      }
    }
    if (s.sillPan && isOpening(kind)) lines.push(L('flashing.sill-pan', kind === 'door' ? 'Door sill pan' : 'Window sill pan', 'lf', 'w', 'sealing', '07 65 00', { rounding: 'none', assumptions: ['With end dams; the sill pan drains to the outside.'] }));
    if (s.airSeal && isOpening(kind)) lines.push(L('sealant.interior-air-seal', 'Interior air seal (low-expansion foam or sealant)', 'lf', '2*(w + h)', 'sealing', '07 92 00'));
  }
  const label = `Weatherproofing: ${JOINT_LABELS[kind].split(' (')[0]}${mats.length && s.enabled ? ` (${mats.join(', ')})` : ' (not sealed)'}`;
  return {
    id: `weatherproofing.${kind}`,
    version: 1,
    slot: isOpening(kind) ? 'opening.seal' : 'seal.joint',
    subject: isOpening(kind) ? 'opening' : 'seal',
    label: label.slice(0, 200),
    params,
    lines,
    custom: { createdAt: CREATED, basedOn: WEATHERPROOFING_BASIS },
  };
}

/** The assembly a penetration group compiles to. */
export function compilePenetration(pen: Penetration, wp: WeatherproofingDesign): Assembly {
  const what = `${PENETRATION_LABELS[pen.kind].split(' (')[0]!.toLowerCase()}${pen.label ? ` (${pen.label})` : ''}`;
  const params: Record<string, ParamDef> = { waste_seal: waste(0.1, 'sealing materials') };
  const lines: AssemblyLine[] = [L(`seal.penetration-${pen.kind}`, `Penetrations: ${what}`, 'ea', 'count', 'sealing', '07 92 00', { rounding: 'none' })];
  if (pen.boot) lines.push(L(`penetration.boot-${pen.kind}`, `Penetration boot or flashing collar: ${what}${pen.diameterIn ? `, ${pen.diameterIn} in` : ''}`, 'ea', 'count', 'sealing', '07 72 00', { rounding: 'none' }));
  if (pen.sealant) {
    params.d_in = spec(pen.diameterIn, 'in', 'Outside diameter through the envelope');
    lines.push(...sealantLines(pen, 'count*3.14159265359*d_in/12', what, wp, params));
  }
  return {
    id: `weatherproofing.penetration.${pen.id.toLowerCase().replace(/_/g, '-')}`.slice(0, 80),
    version: 1,
    slot: 'seal.penetration',
    subject: 'seal',
    label: `Weatherproofing: ${what}`.slice(0, 200),
    params,
    lines,
    custom: { createdAt: CREATED, basedOn: WEATHERPROOFING_BASIS },
  };
}

/* ------------------------------------------------------------------ corrosion protection */

const PREP_ITEM = { cleaning: 'prep.cleaning', mechanical: 'prep.mechanical-rust-removal', 'abrasive-blast': 'prep.abrasive-blast', 'rust-treatment': 'prep.rust-treatment' } as const;

/** The surface factor (developed ÷ flat) for a protected surface: the profile, or the system's own figure. */
export function surfaceFactor(surface: ProtectedSurface, sys: ProtectionSystem, wp: WeatherproofingDesign): { value: number; from: string } | null {
  const prof = surface === 'exterior-walls' ? wp.wallProfile : surface === 'roof' ? wp.roofProfile : undefined;
  if (prof) return { value: corrugationFactor(prof), from: `corrugation profile: pitch ${prof.pitchMm}, depth ${prof.depthMm}, flats ${prof.outerFlatMm} and ${prof.innerFlatMm} mm (${prof.source})` };
  if (sys.areaFactor !== undefined) return { value: sys.areaFactor, from: SOURCE };
  return null;
}

/** The assembly a protected surface's system compiles to. */
export function compileProtection(surface: ProtectedSurface, sys: ProtectionSystem, wp: WeatherproofingDesign): Assembly {
  const params: Record<string, ParamDef> = {};
  const edges = surface === 'cut-edges';
  if (edges) params.band_in = spec(sys.edgeBandIn, 'in', 'Protected band each side of the cut, on each face');
  else {
    const f = surfaceFactor(surface, sys, wp);
    params.factor = f
      ? { value: Math.round(f.value * 1e6) / 1e6, unit: '× flat area', label: 'Surface factor (developed ÷ flat area)', source: f.from }
      : { value: null, unit: '× flat area', label: surface === 'underbody' ? 'Underbody surface factor (cross-members and floor: from the container drawing)' : 'Corrugation surface factor: enter the profile from the container maker’s drawing', source: MISSING_SOURCE };
  }
  params.share =
    sys.scope === 'full'
      ? { value: 1, unit: 'fraction', label: 'Share of the surface treated', source: 'complete recoat (weatherproofing design)' }
      : spec(sys.localizedPct !== undefined ? sys.localizedPct / 100 : undefined, 'fraction', 'Share of the surface repaired (localized repair: from a condition survey)');
  params.waste_coat = sys.waste !== undefined ? { value: sys.waste, unit: 'fraction', label: 'Waste and loss, coatings', source: SOURCE } : waste(0.15, 'coatings (overspray, transfer, mixing)');
  const AREA = edges ? '(edgeLen*2*band_in/12*share)' : '(flat*factor*share)';
  const where = PROTECTED_LABELS[surface].split(' (')[0]!.toLowerCase();
  const lines: AssemblyLine[] = [
    L(`protection.area-${surface}`, `Protected area: ${where}${sys.scope === 'localized' ? ' (localized repair)' : ''}`, 'sf', AREA, 'coatings', '09 96 00', {
      rounding: 'none',
      confidence: 'derived',
      assumptions: [edges ? 'Cut length × a band on each face either side of the cut.' : 'Flat area × the surface factor of the profile × the share treated.'],
    }),
  ];
  for (const step of sys.prep) lines.push(L(PREP_ITEM[step], `${PREP_LABELS[step]}: ${where}`, 'sf', AREA, 'coatings', '09 96 00', { confidence: 'derived' }));
  if (sys.prep.includes('abrasive-blast')) {
    params.media_lbsf = spec(sys.blastMediaLbSf, 'lb/sf', 'Abrasive media per square foot blasted (blaster or supplier)');
    lines.push(L('abrasive.blast-media', `Abrasive blast media: ${where}`, 'lb', `${AREA}*media_lbsf`, 'coatings', '09 96 00', { confidence: 'derived' }));
  }
  // one line per product (two layers of one product add their coats)
  const byProduct = new Map<CoatProduct, { coats: number; layer: (typeof sys.layers)[number] }>();
  for (const l of sys.layers) {
    const b = byProduct.get(l.product);
    if (b) b.coats += l.coats;
    else byProduct.set(l.product, { coats: l.coats, layer: l });
  }
  let i = 0;
  for (const [product, { coats, layer }] of byProduct) {
    const cov = coatCoverage(layer);
    params[`cov_${i}`] = cov ? { value: Math.round(cov.sfGal * 1000) / 1000, unit: 'sf/gal', label: `${COAT_LABELS[product]}: coverage per coat`, source: cov.from } : spec(undefined, 'sf/gal', `${COAT_LABELS[product]}: coverage per coat (manufacturer, or volume solids and film thickness)`);
    params[`coats_${i}`] = { value: coats, unit: 'coats', label: `${COAT_LABELS[product]}: coats`, source: SOURCE };
    lines.push(
      L(`coating.${product}`, `${COAT_LABELS[product]}: ${where} (${coats} coat${coats > 1 ? 's' : ''})`, 'gal', `${AREA}*coats_${i}/cov_${i}`, 'coatings', '09 96 00', {
        waste: 'waste_coat',
        confidence: 'derived',
        assumptions: ['Gallons = area × coats ÷ coverage per coat, plus waste and loss.'],
      }),
    );
    i++;
  }
  return {
    id: `protection.${surface}`,
    version: 1,
    slot: 'protection.surface',
    subject: 'protection',
    label: `Corrosion protection: ${where}`,
    params,
    lines,
    custom: { createdAt: CREATED, basedOn: WEATHERPROOFING_BASIS },
  };
}

/* ------------------------------------------------------------------ compiled, memoised */

const compiled = new WeakMap<WeatherproofingDesign, Map<string, Assembly>>();
function memo(wp: WeatherproofingDesign, key: string, make: () => Assembly): Assembly {
  let m = compiled.get(wp);
  if (!m) compiled.set(wp, (m = new Map()));
  let a = m.get(key);
  if (!a) m.set(key, (a = make()));
  return a;
}
export const jointAssembly = (wp: WeatherproofingDesign, kind: JointKind): Assembly => memo(wp, `j:${kind}`, () => compileJointSeal(kind, wp.joints[kind] ?? { enabled: false }, wp));
export const penetrationAssembly = (wp: WeatherproofingDesign, p: Penetration): Assembly => memo(wp, `p:${p.id}`, () => compilePenetration(p, wp));
export const protectionAssembly = (wp: WeatherproofingDesign, s: ProtectedSurface): Assembly => memo(wp, `s:${s}`, () => compileProtection(s, wp.protection[s]!, wp));

/* ------------------------------------------------------------------ survey */

export interface WeatherproofingSurvey {
  joints: ContainerJoints;
  /** container-hosted openings facing outdoors */
  windows: OpeningEntity[];
  doors: OpeningEntity[];
  courtyards: number;
  /** flat areas, mm² */
  wallsMm2: number;
  roofMm2: number;
  underbodyMm2: number;
  /** openings in container walls and wall removals: cut steel */
  cuts: number;
}

const survey = new WeakMap<Design, WeatherproofingSurvey>();

/** Geometry the sealing and protection need, measured once per design state. */
export function weatherproofingSurvey(doc: Design): WeatherproofingSurvey {
  const hit = survey.get(doc);
  if (hit) return hit;
  const joints = containerJoints(doc);
  const windows: OpeningEntity[] = [];
  const doors: OpeningEntity[] = [];
  let cuts = 0;
  let openMm2 = 0;
  const onLevel = new Map<string, ContainerEntity[]>();
  const level = (id: string) => onLevel.get(id) ?? (onLevel.set(id, containersOnLevel(doc, id)), onLevel.get(id)!);
  for (const e of Object.values(doc.entities)) {
    if (e.kind === 'join') cuts++;
    if (e.kind !== 'opening' || e.hostId === null) continue;
    const host = doc.entities[e.hostId];
    if (host?.kind !== 'container') continue;
    cuts++;
    if (openingNeighbour(e, host, level(host.levelId))) continue;
    if (e.type !== 'cutout') (OPENING_DEFS[e.type].kind === 'door' ? doors : windows).push(e);
    openMm2 += e.widthMm * e.heightMm;
  }
  let walls = 0;
  let courtyards = 0;
  let roof = 0;
  let under = 0;
  doc.levels.forEach((l, i) => {
    const env = envelope(doc, l.id);
    walls += env.exposedWallMm2;
    courtyards += env.courtyards.length;
    const up = i + 1 < doc.levels.length ? level(doc.levels[i + 1]!.id).map(containerRect) : [];
    const down = i > 0 ? level(doc.levels[i - 1]!.id).map(containerRect) : [];
    for (const c of level(l.id)) {
      const r = containerRect(c);
      const d = containerDims(c);
      const foot = d.lengthMm * d.widthMm;
      roof += Math.max(0, foot - up.reduce((s, u) => s + intersectionArea(r, u), 0));
      under += Math.max(0, foot - down.reduce((s, u) => s + intersectionArea(r, u), 0));
    }
  });
  const out: WeatherproofingSurvey = { joints, windows, doors, courtyards, wallsMm2: Math.max(0, walls - openMm2), roofMm2: roof, underbodyMm2: under, cuts };
  survey.set(doc, out);
  return out;
}

/* ------------------------------------------------------------------ warnings */

export type WeatherproofingWarningCode =
  | 'unsealed-joint'
  | 'missing-flashing'
  | 'roof-drainage'
  | 'courtyard-drainage'
  | 'courtyard-details'
  | 'weeps'
  | 'incompatible'
  | 'unprotected-penetration'
  | 'corrosion-exposure'
  | 'cut-edges'
  | 'primer';

export interface WeatherproofingWarning {
  code: WeatherproofingWarningCode;
  severity: 'warning' | 'info';
  message: string;
  kind?: JointKind;
}

const SF = 92903.04;

/** What the design leaves open or gets wrong (shown in the Weatherproofing panel). */
export function weatherproofingWarnings(doc: Design): WeatherproofingWarning[] {
  const wp = doc.weatherproofing;
  if (!wp) return [];
  const s = weatherproofingSurvey(doc);
  const out: WeatherproofingWarning[] = [];
  const w = (code: WeatherproofingWarningCode, severity: WeatherproofingWarning['severity'], message: string, kind?: JointKind) => out.push({ code, severity, message, ...(kind ? { kind } : {}) });
  const present = (k: JointKind): number =>
    k === 'window' ? s.windows.length : k === 'door' ? s.doors.length : k === 'movement' ? (wp.joints.movement?.enabled ? 1 : 0) : s.joints.total[k as keyof ContainerJoints['total']].lengthMm;

  for (const k of Object.keys(JOINT_LABELS) as JointKind[]) {
    if (!present(k) || k === 'exterior-corner') continue;
    const j = wp.joints[k];
    if (!sealMaterials(j).length) w('unsealed-joint', 'warning', `Unsealed exterior joints: ${JOINT_SHORT[k]} have no sealing material.`, k);
  }
  for (const k of ['window', 'door', 'roof-intersection'] as const) {
    const j = wp.joints[k];
    if (!present(k) || !j?.enabled) continue;
    if (!j.flashing && !j.membrane) w('missing-flashing', 'warning', `Missing flashing: ${JOINT_SHORT[k]} have no flashing or membrane.`, k);
    if (k === 'door' && !j.sillPan) w('missing-flashing', 'warning', 'Missing flashing: exterior doors have no sill pan.', k);
  }
  if (s.roofMm2 > 0 && !wp.drainage?.roof && !doc.roofing)
    w('roof-drainage', 'warning', `Potential water accumulation: ${(s.roofMm2 / SF).toFixed(0)} sf of container roof is nearly flat and no roof drainage is recorded (choose the roof under Roofing: the original steel can stay).`);
  if (s.courtyards > 0 && !wp.drainage?.courtyards) w('courtyard-drainage', 'warning', `Missing courtyard drainage: ${counted(s.courtyards, 'courtyard')} enclosed by containers ${s.courtyards === 1 ? 'needs' : 'need'} a drainage provision.`);
  // the mark alone is no design: what is not entered stays open, and what cannot work is said
  if (wp.drainage?.courtyards)
    for (const y of courtyardWater(doc)) {
      for (const f of y.faults) w('courtyard-details', 'warning', `Courtyard drainage: ${f}`);
      if (y.plan.pump === 'mains') w('courtyard-details', 'warning', `Courtyard drainage: ${y.notes[0]}`);
      if (y.missing.length) w('courtyard-details', 'warning', `Courtyard drainage is planned but not designed. Not entered: ${y.missing.join('; ')}. Every inch of rain is about ${Math.round(y.galPerInch)} gallons in it${y.doors.length ? `, and ${y.doors.length} door${y.doors.length === 1 ? ' opens' : 's open'} onto it` : ''}.`);
    }
  if (wp.preserveWeeps === false) w('weeps', 'warning', 'Drainage paths sealed: window sills are sealed all round, which can trap water behind the sealant. Keep weep and drainage paths open.');
  const fi = wp.joints['floor-intersection'];
  const cavity = Object.values(doc.insulation?.systems ?? {}).some((sys) => sys.layers.some((l) => l.kind === 'ventilated-cavity' && l.enabled));
  if (cavity && fi?.enabled && fi.sealant && present('floor-intersection'))
    w('weeps', 'warning', 'Drainage paths: the insulation design has a drained cavity; keep its base open (weep screed or vents) where the floor intersection is sealed.', 'floor-intersection');

  for (const k of Object.keys(wp.joints) as JointKind[]) {
    const j = wp.joints[k]!;
    if (!j.enabled || !present(k)) continue;
    if (j.sealant === 'silicone' && j.paintOver) w('incompatible', 'warning', `Incompatible materials: silicone sealant at ${JOINT_SHORT[k]} is to be painted over; paint does not hold on silicone. Use a paintable sealant or paint first.`, k);
    if (j.flashing === 'metal' && j.flashingMetal === 'copper')
      w('incompatible', 'warning', `Incompatible materials: copper flashing at ${JOINT_SHORT[k]} against container steel corrodes the steel (dissimilar metals). Choose steel or isolate them.`, k);
    if (j.flashing === 'metal' && j.flashingMetal === 'aluminum' && wp.exposure === 'coastal')
      w('incompatible', 'warning', `Incompatible materials: aluminum flashing at ${JOINT_SHORT[k]} touching steel in coastal exposure: isolate the metals (dissimilar metals with salt).`, k);
  }
  for (const [surface, sys] of Object.entries(wp.protection) as [ProtectedSurface, ProtectionSystem][]) {
    const zinc = sys.layers.findIndex((l) => l.product === 'zinc-rich-primer');
    if (zinc >= 0 && sys.layers.slice(zinc + 1).some((l) => l.product === 'alkyd-topcoat'))
      w('incompatible', 'warning', `Incompatible materials: alkyd topcoat over zinc-rich primer (${PROTECTED_LABELS[surface].toLowerCase()}): oil-based paint over zinc can lose adhesion. Use the primer maker’s recommended topcoat.`);
    if (sys.scope === 'full' && sys.layers.length && !PRIMERS.has(sys.layers[0]!.product) && sys.layers[0]!.product !== 'marine-system')
      w('primer', 'info', `${PROTECTED_LABELS[surface]}: a complete recoat starts on prepared bare steel; the first coat is not a primer. Check the system with its maker.`);
  }
  for (const p of Object.values(wp.penetrations)) {
    const name = `${PENETRATION_LABELS[p.kind].split(' (')[0]!}${p.label ? ` (${p.label})` : ''}`;
    if (!p.boot && !p.sealant) w('unprotected-penetration', 'warning', `Unprotected penetrations: ${p.count} × ${name.toLowerCase()} with no boot and no sealant.`);
    else if (p.kind === 'roof' && !p.boot) w('unprotected-penetration', 'warning', `Unprotected penetrations: ${p.count} × ${name.toLowerCase()} sealed with sealant only; a roof penetration needs a boot or flashing collar.`);
  }
  if ((wp.exposure === 'coastal' || wp.exposure === 'high-humidity') && !wp.protection['exterior-walls'])
    w('corrosion-exposure', 'warning', `${wp.exposure === 'coastal' ? 'Coastal' : 'High-humidity'} exposure and no protection system for the exterior walls: choose a coating system for the site’s corrosivity category (ISO 12944-2) with the coating maker.`);
  else if (wp.exposure === 'coastal')
    w('corrosion-exposure', 'info', 'Coastal exposure: the coating maker sets the system, coats and film thickness for the corrosivity category (ISO 12944-2); Contain3r does not choose them.');
  if (s.cuts > 0 && !wp.protection['cut-edges']) w('cut-edges', 'warning', `Cut steel: ${counted(s.cuts, 'place')} where container steel is cut (openings and removed walls) ${s.cuts === 1 ? 'leaves' : 'leave'} bare cut edges with no protection system.`);
  return out;
}

/** label of a seal subject for a joint kind on a level */
export const sealLabel = (kind: JointKind, levelName?: string) => `${JOINT_SHORT[kind]}${levelName ? ` (${levelName})` : ''}`;
