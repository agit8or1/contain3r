/**
 * Foundations and floor connections in the takeoff (construction estimating directive 2026-12-18
 * §11; milestone 8; MATERIAL-ESTIMATING.md §25).
 *
 * The foundation design (packages/model/src/v4/foundation.ts) is compiled into assemblies: the
 * foundation system on one project subject (slot `foundation.system`: support points, piers,
 * footings, slab, grade beams, piles, anchors, moisture and pest protection), each container's
 * factory floor (`container.subfloor`: kept, encapsulated or replaced; leveling) and each wall
 * removal's floor bridge between the two containers (`join.bridge`).
 *
 * Actual quantities when the specification exists; otherwise the lines are gaps and the support
 * points stand as an engineering allowance. Until the foundation is documented as engineered every
 * foundation line is preliminary engineering. Four corner supports are never assumed sufficient
 * after structural modifications: the warnings say which containers need more.
 */
import { counted,
  BRIDGE_LABELS,
  FLOOR_TREATMENT_LABELS,
  FOUNDATION_LABELS,
  LARGE_OPENING_FT,
  RUN_LABELS,
  containerDims,
  type Assembly,
  type AssemblyLine,
  type ContainerEntity,
  type Design,
  type Engineering,
  type FloorTreatment,
  type FoundationDesign,
  type ParamDef, RECORD_NOTES, foundationRecord
} from '@contain3r/model/v4';
import { CASTING_TOL, containerCorners, containersOnLevel, envelope } from '@contain3r/geometry';
import { MISSING_SOURCE, assemblyBuilders } from './takeoff2/assemblies.js';
import { roofingSurvey } from './roofing.js';

const { waste, line: L, gapLine: G } = assemblyBuilders;

export const FOUNDATION_BASIS = 'foundation design';
const SOURCE = 'foundation design (Quantities → Foundation and floors)';
const CREATED = '2026-12-21T00:00:00.000Z';
const MM_FT = 304.8;
const MM2_SF = 92903.04;

const spec = (value: number | undefined, unit: string, label: string): ParamDef => (value === undefined ? { value: null, unit, label, source: MISSING_SOURCE } : { value, unit, label, source: SOURCE });
const ENG: Engineering = { reason: 'Foundation size, depth, reinforcement and anchorage depend on the soil, frost depth, wind, flood and the loads at each support: an engineer designs them for the site.', checklistItem: 'Foundation and anchorage design' };

/* ------------------------------------------------------------------ support points */

export interface FoundationSurvey {
  /** containers on the lowest level */
  ground: ContainerEntity[];
  /** corner supports (castings meeting at one point count once when shared) */
  corners: number;
  intermediate: number;
  extra: number;
  supports: number;
  /** ft: outline (outer and courtyard perimeter), under every wall (outline + shared faces once) */
  outlineFt: number;
  underWallsFt: number;
  /** sf: ground footprint, slab (footprint + covered conditioned courtyards when included) */
  footSf: number;
  slabSf: number;
  /** containers stacked above the lowest level */
  stacked: number;
  /** ground containers with structural modifications, and those of them with only corner supports */
  modified: { id: string; why: string[]; intermediate: number }[];
}

const surveys = new WeakMap<Design, FoundationSurvey>();

export function foundationSurvey(doc: Design): FoundationSurvey | null {
  const fd = doc.foundation;
  if (!fd) return null;
  const hit = surveys.get(doc);
  if (hit) return hit;
  const level = doc.levels[0];
  const ground = level ? containersOnLevel(doc, level.id) : [];
  // corners: each container's four corner castings, or one support where castings meet
  let corners: number;
  if (fd.shareCorners) {
    const pts: { x: number; y: number }[] = [];
    for (const c of ground) for (const p of containerCorners(c)) if (!pts.some((q) => Math.abs(q.x - p.x) <= CASTING_TOL && Math.abs(q.y - p.y) <= CASTING_TOL)) pts.push(p);
    corners = pts.length;
  } else corners = 4 * ground.length;
  const inter = (c: ContainerEntity) => fd.containers[c.id]?.intermediatePerSide ?? fd.intermediatePerSide ?? 0;
  const intermediate = ground.reduce((s, c) => s + 2 * inter(c), 0);
  const extra = fd.extraSupports ?? 0;
  const env = level ? envelope(doc, level.id) : null;
  const outline = env ? env.outerPerimeterMm + env.courtyardPerimeterMm : 0;
  const foot = env ? env.grossMm2 / MM2_SF : 0;
  const yard = fd.slab?.includeCourtyards ? (roofingSurvey(doc)?.conditionedYardSf ?? 0) : 0;
  // structural modifications on ground containers: wall removals, large openings, members or posts from the structure design
  const modified: FoundationSurvey['modified'] = [];
  for (const c of ground) {
    const why: string[] = [];
    const joins = Object.values(doc.entities).filter((e) => e.kind === 'join' && (e.a === c.id || e.b === c.id)).length;
    if (joins) why.push(`${counted(joins, 'wall removal')}`);
    const wide = Object.values(doc.entities).filter((e) => e.kind === 'opening' && e.hostId === c.id && e.widthMm / MM_FT > LARGE_OPENING_FT).length;
    if (wide) why.push(`${counted(wide, 'opening')} wider than ${LARGE_OPENING_FT} ft`);
    if (why.length) modified.push({ id: c.id, why, intermediate: inter(c) });
  }
  let stacked = 0;
  for (const l of doc.levels.slice(1)) stacked += containersOnLevel(doc, l.id).length;
  const out: FoundationSurvey = {
    ground,
    corners,
    intermediate,
    extra,
    supports: corners + intermediate + extra,
    outlineFt: outline / MM_FT,
    underWallsFt: env ? (outline + env.sharedMm) / MM_FT : 0,
    footSf: foot,
    slabSf: foot + yard,
    stacked,
    modified,
  };
  surveys.set(doc, out);
  return out;
}

/* ------------------------------------------------------------------ where the supports are */

export interface SupportPoint {
  /** F1, F2 … from the north-west, row by row */
  mark: string;
  x: number;
  y: number;
  kind: 'corner' | 'intermediate';
  /** ground containers standing on it */
  containers: string[];
}
export interface SupportPlan {
  points: SupportPoint[];
  /** assumed: no foundation is entered; entered: the foundation design's, not engineered; documented: an engineer's document is recorded */
  basis: 'assumed' | 'entered' | 'documented';
  /** null while none is chosen */
  system: FoundationDesign['system'] | null;
  /** extra supports entered as a number only: they have no place yet */
  unplaced: number;
  /** distinct support lines, west to east and north to south */
  gridX: number[];
  gridY: number[];
}
const plans = new WeakMap<Design, SupportPlan>();
/**
 * Where the ground containers bear, from the geometry alone: under every corner casting, and evenly
 * along the long sides where intermediate supports are entered. No size, depth, reinforcement,
 * anchor or soil value is given or implied. Without a foundation design the corners are an
 * assumption (castings that meet share one point), the same one the average costs use.
 */
export function supportPlan(doc: Design): SupportPlan {
  const hit = plans.get(doc);
  if (hit) return hit;
  const fd = doc.foundation;
  const share = fd ? !!fd.shareCorners : true;
  const ground = doc.levels[0] ? containersOnLevel(doc, doc.levels[0].id) : [];
  const raw: Omit<SupportPoint, 'mark'>[] = [];
  const put = (x: number, y: number, kind: SupportPoint['kind'], id: string) => {
    const at = share && kind === 'corner' ? raw.find((q) => q.kind === kind && Math.abs(q.x - x) <= CASTING_TOL && Math.abs(q.y - y) <= CASTING_TOL) : undefined;
    if (at) at.containers.push(id);
    else raw.push({ x, y, kind, containers: [id] });
  };
  for (const c of ground) {
    const [a, b, e, f] = containerCorners(c);
    for (const p of [a, b, e, f]) put(p.x, p.y, 'corner', c.id);
    const n = fd?.containers[c.id]?.intermediatePerSide ?? fd?.intermediatePerSide ?? 0;
    for (let i = 1; i <= n; i++) for (const [p, q] of [[a, b], [f, e]] as const) put(p.x + ((q.x - p.x) * i) / (n + 1), p.y + ((q.y - p.y) * i) / (n + 1), 'intermediate', c.id);
  }
  const lines = (vs: number[]) => vs.sort((p, q) => p - q).filter((v, i, all) => i === 0 || v - all[i - 1]! > CASTING_TOL);
  const gridX = lines(raw.map((p) => p.x));
  const gridY = lines(raw.map((p) => p.y));
  const row = (y: number) => gridY.findLastIndex((g) => g <= y + 0.01);
  raw.sort((p, q) => row(p.y) - row(q.y) || p.x - q.x || p.y - q.y);
  const out: SupportPlan = {
    points: raw.map((p, i) => ({ mark: `F${i + 1}`, ...p })),
    basis: !fd ? 'assumed' : foundationRecord(doc) === 'current' ? 'documented' : 'entered',
    system: fd?.system ?? null,
    unplaced: fd?.extraSupports ?? 0,
    gridX,
    gridY,
  };
  plans.set(doc, out);
  return out;
}

/* ------------------------------------------------------------------ assemblies */

/** concrete runs (footings, grade beams): concrete and continuous bars with laps */
function runLines(prefix: 'footing' | 'grade-beam', r: NonNullable<FoundationDesign['footing']>, params: Record<string, ParamDef>, conf: Partial<AssemblyLine>): AssemblyLine[] {
  const k = prefix === 'footing' ? 'ft' : 'gb';
  const run = r.runs === 'outline' ? 'outline' : 'underWalls';
  const name = prefix === 'footing' ? 'Continuous footing' : 'Grade beam';
  params[`${k}_w_in`] = spec(r.widthIn, 'in', `${name} width (engineer)`);
  params[`${k}_d_in`] = spec(r.depthIn, 'in', `${name} depth (engineer)`);
  const out: AssemblyLine[] = [
    L(`foundation.${prefix}-length`, `${name}: ${RUN_LABELS[r.runs].toLowerCase()} (length)`, 'lf', run, 'foundations', '03 30 00', { rounding: 'none', ...conf }),
    L(`foundation.${prefix}-concrete`, `${name} concrete`, 'cy', `${run}*${k}_w_in*${k}_d_in/144/27`, 'foundations', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', ...conf }),
  ];
  if (r.bars) {
    params[`${k}_bars`] = { value: r.bars, unit: 'bars', label: `${name}: continuous bars`, source: SOURCE };
    params[`${k}_stock_ft`] = spec(r.stockFt, 'ft', 'Bar stock length');
    params[`${k}_lap_in`] = spec(r.lapIn, 'in', 'Lap splice length (engineer: bar size × the lap the code requires)');
    out.push(
      L(`foundation.${prefix}-rebar`, `${name} reinforcing (with laps)`, 'lf', `${k}_bars*${run}*${k}_stock_ft/(${k}_stock_ft - ${k}_lap_in/12)`, 'foundations', '03 21 00', {
        waste: 'waste_rebar',
        confidence: 'derived',
        ...conf,
        assumptions: ['Each bar laps the next by the lap length; corner bars and ties from the engineer’s details are added to this.'],
      }),
    );
  }
  return out;
}

function pierLines(fd: FoundationDesign, params: Record<string, ParamDef>, conf: Partial<AssemblyLine>): AssemblyLine[] {
  const p = fd.pier ?? { shape: 'round' as const };
  params.pier_in = spec(p.sizeIn, 'in', p.shape === 'round' ? 'Pier diameter (engineer)' : 'Pier width (engineer)');
  params.pier_d_in = spec(p.depthIn, 'in', 'Pier depth below grade (engineer: frost depth, soil)');
  const vol = p.shape === 'round' ? 'supports*3.14159265359*(pier_in/2)^2*pier_d_in/46656' : 'supports*pier_in^2*pier_d_in/46656';
  const out: AssemblyLine[] = [L('foundation.pier-concrete', `Pier concrete (${p.shape})`, 'cy', vol, 'foundations', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', ...conf, assumptions: ['One pier at every support point.'] })];
  if (p.formTube && p.shape === 'round') out.push(L('foundation.pier-form', 'Pier form tubes', 'ea', 'supports', 'foundations', '03 11 00', { rounding: 'none', ...conf }));
  if (p.barsPerPier) {
    params.pier_bars = { value: p.barsPerPier, unit: 'bars', label: 'Vertical bars per pier', source: SOURCE };
    params.pier_bar_ft = spec(p.barLengthFt, 'ft', 'Pier bar length (engineer, with the hook)');
    out.push(L('foundation.pier-rebar', 'Pier reinforcing', 'lf', 'supports*pier_bars*pier_bar_ft', 'foundations', '03 21 00', { waste: 'waste_rebar', confidence: 'derived', ...conf }));
  }
  return out;
}

/** The foundation system's assembly; `documented`: an engineer's document is on record for the design as it is. */
export function compileFoundation(fd: FoundationDesign, documented = false): Assembly {
  const conf: Partial<AssemblyLine> = documented ? { confidence: 'engineer-specified' } : { confidence: 'preliminary-engineering', engineering: ENG };
  const params: Record<string, ParamDef> = {
    waste_concrete: fd.concreteWaste !== undefined ? { value: fd.concreteWaste, unit: 'fraction', label: 'Waste allowance, concrete', source: SOURCE } : waste(0.05, 'concrete (spillage, uneven excavation)'),
    waste_rebar: waste(0.05, 'reinforcing (cut-offs)'),
  };
  const lines: AssemblyLine[] = [
    L('foundation.support-point', documented ? 'Support points (engineered)' : 'Support points: engineering allowance until the foundation is designed', 'ea', 'supports', 'foundations', '03 15 19', {
      rounding: 'none',
      ...conf,
      assumptions: ['Corner castings (once where castings meet, when shared), intermediate supports along the long sides, and extra supports entered.'],
    }),
  ];
  const sys = fd.system;
  if (sys === 'piers' || sys === 'grade-beams') lines.push(...pierLines(fd, params, conf));
  if (sys === 'continuous-footing') lines.push(...runLines('footing', fd.footing ?? { runs: 'under-walls' }, params, conf));
  if (sys === 'continuous-footing' && fd.crawlspace?.enclosed) {
    const q = fd.crawlspace;
    params.cw_h_in = spec(q.wallHeightIn, 'in', 'Crawlspace wall height above the footing (engineer: elevations, frost)');
    params.cw_t_in = spec(q.wallThicknessIn, 'in', 'Crawlspace wall thickness (engineer)');
    lines.push(
      L('foundation.crawlspace-wall-area', 'Crawlspace walls along the outline (area of one face)', 'sf', 'outline*cw_h_in/12', 'foundations', '03 30 00', { rounding: 'none', confidence: 'derived', ...conf, assumptions: ['Along the outer outline and courtyards; openings for air and access are not taken off.'] }),
      L('foundation.crawlspace-wall-concrete', 'Crawlspace wall concrete', 'cy', 'outline*cw_h_in*cw_t_in/144/27', 'foundations', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', ...conf, assumptions: ['Solid walls. Block walls are counted in blocks by the mason.'] }),
    );
    if (q.vents) { params.cw_vents = { value: q.vents, unit: 'ea', label: 'Openings for air in the crawlspace walls', source: SOURCE }; lines.push(L('foundation.crawlspace-vent', 'Crawlspace vents', 'ea', 'cw_vents', 'foundations', '08 95 43', { rounding: 'none' })); }
    if (q.accesses) { params.cw_access = { value: q.accesses, unit: 'ea', label: 'Ways into the crawlspace', source: SOURCE }; lines.push(L('foundation.crawlspace-access', 'Crawlspace access doors', 'ea', 'cw_access', 'foundations', '08 31 00', { rounding: 'none' })); }
  }
  if (sys === 'grade-beams') lines.push(...runLines('grade-beam', fd.gradeBeam ?? { runs: 'outline' }, params, conf));
  if (sys === 'slab') {
    const s = fd.slab ?? { vaporRetarder: false, reinforcement: 'none' as const };
    params.slab_t_in = spec(s.thicknessIn, 'in', 'Slab thickness (engineer)');
    lines.push(
      L('foundation.slab-area', 'Slab area', 'sf', 'slabArea', 'foundations', '03 30 00', { rounding: 'none', ...conf, assumptions: [s.includeCourtyards ? 'The containers’ footprint plus covered, conditioned courtyards.' : 'The containers’ footprint (courtyards stay open ground).'] }),
      L('foundation.slab-concrete', 'Slab concrete', 'cy', 'slabArea*slab_t_in/324', 'foundations', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', ...conf }),
    );
    if (s.edgeWidthIn !== undefined || s.edgeDepthIn !== undefined) {
      params.edge_w_in = spec(s.edgeWidthIn, 'in', 'Thickened edge width');
      params.edge_d_in = spec(s.edgeDepthIn, 'in', 'Thickened edge depth (total)');
      lines.push(L('foundation.slab-edge-concrete', 'Thickened slab edge concrete (below the slab)', 'cy', 'outline*edge_w_in*(edge_d_in - slab_t_in)/144/27', 'foundations', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', ...conf }));
    }
    if (s.baseDepthIn) {
      params.base_in = { value: s.baseDepthIn, unit: 'in', label: 'Base course depth', source: SOURCE };
      lines.push(L('foundation.slab-base', 'Slab base course (compacted aggregate)', 'cy', 'slabArea*base_in/324', 'foundations', '31 23 00', { waste: 'waste_concrete', confidence: 'derived' }));
    }
    if (s.vaporRetarder) {
      params.vr_roll_sf = spec(s.vaporRollSf, 'sf', 'Vapor retarder roll net coverage (after laps)');
      lines.push(L('foundation.vapor-retarder', 'Under-slab vapor retarder rolls', 'ea', 'slabArea/vr_roll_sf', 'foundations', '07 26 00', { waste: 'waste_concrete', confidence: 'derived' }));
    }
    if (s.reinforcement === 'mesh') {
      params.mesh_sf = spec(s.meshSheetSf, 'sf', 'Welded wire mesh net coverage per sheet or roll (after laps)');
      lines.push(L('foundation.slab-mesh', 'Welded wire reinforcement', 'ea', 'slabArea/mesh_sf', 'foundations', '03 22 00', { waste: 'waste_rebar', confidence: 'derived', ...conf }));
    } else if (s.reinforcement === 'rebar') {
      params.slab_sp_in = spec(s.rebarSpacingIn, 'in', 'Slab bar spacing each way (engineer)');
      params.slab_stock_ft = spec(s.stockFt, 'ft', 'Bar stock length');
      params.slab_lap_in = spec(s.lapIn, 'in', 'Lap splice length (engineer)');
      lines.push(
        L('foundation.slab-rebar', 'Slab reinforcing, both ways (with laps)', 'lf', '2*slabArea*12/slab_sp_in*slab_stock_ft/(slab_stock_ft - slab_lap_in/12)', 'foundations', '03 21 00', { waste: 'waste_rebar', confidence: 'derived', ...conf }),
      );
    }
  }
  if (sys === 'piles') {
    params.pile_ft = spec(fd.pile?.lengthFt, 'ft', 'Pile length (engineer, from the soil report)');
    lines.push(
      L(`foundation.pile-${fd.pile?.kind ?? 'helical'}`, `Piles (${fd.pile?.kind ?? 'helical'})`, 'ea', 'supports', 'foundations', '31 62 00', { rounding: 'none', ...conf }),
      L('foundation.pile-length', 'Pile length (total)', 'lf', 'supports*pile_ft', 'foundations', '31 62 00', { rounding: 'none', confidence: 'derived', ...conf }),
    );
  }
  // anchorage at each support
  const a = fd.anchor ?? {};
  params.plates_per = { value: a.platesPerSupport ?? 1, unit: 'ea', label: 'Anchor plates per support', source: a.platesPerSupport === undefined ? 'one per support (foundation design)' : SOURCE };
  params.plate_w_in = spec(a.plateWidthIn, 'in', 'Anchor (embed) plate width');
  params.plate_l_in = spec(a.plateLengthIn, 'in', 'Anchor (embed) plate length');
  params.plate_psf = spec(a.plateLbSf, 'lb/sf', 'Anchor plate weight per square foot (thickness × 40.8 lb/sf per inch of steel)');
  params.bolts_per = spec(a.boltsPerPlate, 'ea', 'Anchor bolts per plate (engineer)');
  lines.push(
    L('foundation.anchor-plate', 'Anchor (embed) plates', 'ea', 'supports*plates_per', 'foundations', '05 05 19', { rounding: 'none', ...conf }),
    L('foundation.anchor-plate-steel', 'Anchor plate steel', 'lb', 'supports*plates_per*plate_w_in*plate_l_in/144*plate_psf', 'foundations', '05 05 19', { confidence: 'derived', ...conf }),
    L('foundation.anchor-bolt', `Anchor bolts${a.boltDiameterIn ? `, ${a.boltDiameterIn} in` : ''}${a.boltLengthIn ? ` × ${a.boltLengthIn} in` : ''}`, 'ea', 'supports*plates_per*bolts_per', 'foundations', '05 05 19', { waste: 'waste_rebar', confidence: 'derived', ...conf }),
  );
  if (a.connection === 'clamp') lines.push(L('foundation.casting-clamp', 'Corner casting clamps (twist-lock or clamp to the plate)', 'ea', 'corners*plates_per', 'foundations', '05 05 19', { rounding: 'none', ...conf }));
  else if (a.connection === 'weld')
    lines.push(G('foundation.casting-weld', 'Corner castings welded to the plates', 'ea', 'Weld length comes from the connection detail (Quantities → Structure → connections, category floor transition), never assumed.', 'foundations', '05 05 19'));
  // moisture and pest protection
  if (fd.moisture?.groundCover && sys !== 'slab') {
    params.gc_roll_sf = spec(fd.moisture.rollSf, 'sf', 'Ground cover roll net coverage (after laps)');
    lines.push(
      L('foundation.ground-cover-area', 'Ground vapor cover under the containers (area)', 'sf', 'foot', 'foundations', '07 26 00', { rounding: 'none' }),
      L('foundation.ground-cover', 'Ground vapor cover rolls', 'ea', 'foot/gc_roll_sf', 'foundations', '07 26 00', { waste: 'waste_concrete', confidence: 'derived' }),
    );
  }
  const pest = fd.pest?.treatment ?? 'none';
  if (pest === 'soil')
    lines.push(
      L('foundation.termiticide-area', 'Soil treatment under the footprint (area)', 'sf', 'foot', 'foundations', '31 31 16', { rounding: 'none', assumptions: ['The applicator prices the treatment; the label sets the rate.'] }),
      L('foundation.termiticide-perimeter', 'Soil treatment along the foundation (length)', 'lf', 'outline', 'foundations', '31 31 16', { rounding: 'none' }),
    );
  else if (pest === 'mesh') lines.push(L('foundation.termite-barrier', 'Physical termite barrier (area)', 'sf', 'foot', 'foundations', '31 31 16', { rounding: 'none' }));
  else if (pest === 'bait') lines.push(G('foundation.termite-bait', 'Termite bait stations', 'ea', 'Station count and spacing come from the product label or the pest-control contractor.', 'foundations', '31 31 16'));
  return {
    id: `foundation.${sys}`,
    version: 1,
    slot: 'foundation.system',
    subject: 'foundation',
    label: `Foundation: ${FOUNDATION_LABELS[sys].toLowerCase()}${documented ? ' (engineered)' : ''}`,
    params,
    lines,
    custom: { createdAt: CREATED, basedOn: FOUNDATION_BASIS },
  };
}

/** A container's factory floor: kept, encapsulated or replaced; leveling. */
export function compileSubfloor(fd: FoundationDesign, t: FloorTreatment): Assembly {
  const f = fd.floor;
  const params: Record<string, ParamDef> = { waste_floor: waste(0.1, 'floor materials') };
  const lines: AssemblyLine[] = [L(`subfloor.${t}`, `${FLOOR_TREATMENT_LABELS[t]} (area)`, 'sf', 'floor', 'flooring', '06 16 00', { rounding: 'none' })];
  if (t === 'encapsulate') {
    params.enc_sfgal = spec(f.encapsulantSfGal, 'sf/gal', 'Floor encapsulant coverage per coat (maker)');
    params.enc_coats = { value: f.encapsulantCoats ?? 1, unit: 'coats', label: 'Encapsulant coats', source: f.encapsulantCoats === undefined ? 'one coat (foundation design: set the maker’s coats)' : SOURCE };
    lines.push(L('subfloor.encapsulant', 'Floor encapsulant (sealer over the factory plywood)', 'gal', 'floor*enc_coats/enc_sfgal', 'flooring', '09 67 00', { waste: 'waste_floor', confidence: 'derived' }));
  }
  if (t === 'replace') {
    params.sheet_w_in = spec(f.sheetWidthIn, 'in', 'Floor sheet width');
    params.sheet_l_in = spec(f.sheetLengthIn, 'in', 'Floor sheet length');
    params.sheet_fasteners = spec(f.fastenersPerSheet, 'ea', 'Fasteners per sheet (into the cross-members: maker or drawings)');
    lines.push(
      L('subfloor.removal', 'Remove the factory floor (area)', 'sf', 'floor', 'flooring', '02 41 19', { rounding: 'none', assumptions: ['Disposal of treated plywood follows local rules for treated wood.'] }),
      L('subfloor.sheet', `Replacement floor sheets${f.sheetThicknessIn ? `, ${f.sheetThicknessIn} in` : ''}`, 'ea', 'floor/(sheet_w_in*sheet_l_in/144)', 'flooring', '06 16 00', { waste: 'waste_floor', confidence: 'derived' }),
      L('subfloor.fastener', 'Floor sheet fasteners', 'ea', 'floor/(sheet_w_in*sheet_l_in/144)*sheet_fasteners', 'flooring', '06 16 00', { waste: 'waste_floor', confidence: 'derived' }),
    );
  }
  if (f.leveling?.enabled) {
    params.lev_in = spec(f.leveling.thicknessIn, 'in', 'Leveling compound average thickness');
    params.lev_cf = spec(f.leveling.bagYieldCf, 'cf', 'Leveling compound yield per bag (maker)');
    lines.push(L('subfloor.leveling', 'Floor leveling compound', 'ea', 'floor*lev_in/12/lev_cf', 'flooring', '03 54 00', { waste: 'waste_floor', confidence: 'derived', assumptions: ['Bags = area × average thickness ÷ yield per bag.'] }));
  }
  return { id: `subfloor.${t}${f.leveling?.enabled ? '.level' : ''}`, version: 1, slot: 'container.subfloor', subject: 'container', label: `Floor: ${FLOOR_TREATMENT_LABELS[t].toLowerCase()}`, params, lines, custom: { createdAt: CREATED, basedOn: FOUNDATION_BASIS } };
}

/** The floor bridge across a wall removal between two containers. */
export function compileBridge(fd: FoundationDesign): Assembly {
  const b = fd.bridges!;
  const params: Record<string, ParamDef> = { waste_floor: waste(0.1, 'floor materials') };
  const lines: AssemblyLine[] = [L(`floor.bridge-${b.material}`, `${BRIDGE_LABELS[b.material]} (length)`, 'lf', 'Lr', 'flooring', '05 50 00', { rounding: 'none', assumptions: ['Along the removed length, where the two floors meet over the side rails.'] })];
  if (b.material === 'steel-plate') {
    params.bridge_w_in = spec(b.widthIn, 'in', 'Bridge plate width across the joint');
    params.bridge_psf = spec(b.plateLbSf, 'lb/sf', 'Plate weight per square foot (thickness × 40.8 lb/sf per inch)');
    lines.push(L('floor.bridge-plate-steel', 'Floor bridge plate steel', 'lb', 'Lr*bridge_w_in/12*bridge_psf', 'flooring', '05 50 00', { waste: 'waste_floor', confidence: 'derived' }));
  }
  return { id: `floor.bridge.${b.material}`, version: 1, slot: 'join.bridge', subject: 'join', label: `Floor bridge: ${BRIDGE_LABELS[b.material].toLowerCase()}`, params, lines, custom: { createdAt: CREATED, basedOn: FOUNDATION_BASIS } };
}

const compiled = new WeakMap<FoundationDesign, Map<string, Assembly>>();
function memo(fd: FoundationDesign, key: string, make: () => Assembly): Assembly {
  let m = compiled.get(fd);
  if (!m) compiled.set(fd, (m = new Map()));
  let a = m.get(key);
  if (!a) m.set(key, (a = make()));
  return a;
}
export const foundationAssembly = (fd: FoundationDesign, documented: boolean) => memo(fd, `f${documented}`, () => compileFoundation(fd, documented));
export const subfloorAssembly = (fd: FoundationDesign, t: FloorTreatment) => memo(fd, `s:${t}`, () => compileSubfloor(fd, t));
export const bridgeAssembly = (fd: FoundationDesign) => memo(fd, 'b', () => compileBridge(fd));
export const floorTreatmentOf = (fd: FoundationDesign, containerId: string): FloorTreatment => fd.containers[containerId]?.floor ?? fd.floor.treatment;

/* ------------------------------------------------------------------ warnings */

export type FoundationWarningCode = 'not-engineered' | 'corner-supports' | 'concentrated-load' | 'stacked' | 'floor-treatment' | 'moisture' | 'crawlspace' | 'pest' | 'courtyard-floor';
export interface FoundationWarning {
  code: FoundationWarningCode;
  severity: 'warning' | 'info';
  message: string;
  containerId?: string;
}

/** What the foundation design leaves open (shown in the Foundation panel). */
export function foundationWarnings(doc: Design): FoundationWarning[] {
  const fd = doc.foundation;
  const s = foundationSurvey(doc);
  if (!fd || !s) return [];
  const out: FoundationWarning[] = [];
  const w = (code: FoundationWarningCode, severity: FoundationWarning['severity'], message: string, containerId?: string) => out.push({ code, severity, message, ...(containerId ? { containerId } : {}) });
  const documented = foundationRecord(doc) === 'current';
  const note = RECORD_NOTES[foundationRecord(doc)];
  if (!documented)
    w('not-engineered', 'warning', `The foundation is not engineered yet: ${counted(s.supports, 'support point')} ${s.supports === 1 ? 'is' : 'are'} an engineering allowance; sizes, depths, reinforcement and anchorage come from the engineer’s design for the site (soil, frost, wind, flood).${note ? ` ${note}` : ''}`);
  for (const m of s.modified) {
    if (m.intermediate > 0) continue;
    const c = doc.entities[m.id] as ContainerEntity | undefined;
    w('corner-supports', 'warning', `${c?.label ?? 'A container'} has structural modifications (${m.why.join(', ')}): four corner supports are not assumed sufficient. Add intermediate supports along its long sides or the engineer’s support layout.`, m.id);
  }
  const onGround = (elementId: string | null) => {
    const el = elementId ? doc.entities[elementId] : undefined;
    const ids = el?.kind === 'join' ? [el.a, el.b] : el?.kind === 'opening' && el.hostId ? [el.hostId] : [];
    return ids.some((id) => s.ground.some((c) => c.id === id));
  };
  const posts = Object.values(doc.structure?.members ?? {})
    .filter((mb) => (mb.role === 'column' || mb.role === 'intermediate-support') && onGround(mb.elementId))
    .reduce((t, mb) => t + mb.count, 0);
  if (posts && !fd.extraSupports) w('concentrated-load', 'warning', `${counted(posts, 'column or intermediate support')} in the structure design ${posts === 1 ? 'brings' : 'bring'} concentrated loads to the floor of ground containers: add a support under each (extra supports) per the engineer.`);
  if (s.stacked) w('stacked', 'info', `${counted(s.stacked, 'container')} stacked above: their loads come down through the corner castings to the supports below.`);
  const treatments = new Set(s.ground.map((c) => floorTreatmentOf(fd, c.id)).concat(Object.values(doc.entities).filter((e): e is ContainerEntity => e.kind === 'container').map((c) => floorTreatmentOf(fd, c.id))));
  if (treatments.has('retain'))
    w('floor-treatment', 'info', 'A kept factory floor is often treated with insecticide; check the treatment on the container’s data plate before living on it, or encapsulate or replace it.');
  if ((fd.system === 'piers' || fd.system === 'piles' || fd.system === 'grade-beams') && !fd.moisture?.groundCover) w('moisture', 'info', 'No ground vapor cover under the containers: the crawlspace under a raised floor is usually covered (moisture rising to the underbody).');
  if (fd.system === 'continuous-footing' && fd.crawlspace?.enclosed) {
    if (!fd.crawlspace.accesses) w('crawlspace', 'warning', 'The crawlspace is closed and has no way in: pipes and supports under the floor cannot be reached.');
    if (!fd.crawlspace.vents) w('crawlspace', 'info', 'No openings for air in the crawlspace walls: either it is ventilated, or sealed and kept dry in another way. The number and size come from the design and the code.');
    if (!fd.moisture?.groundCover) w('moisture', 'info', 'No ground vapor cover in the crawlspace: moisture rises from the ground under a closed floor.');
  }
  if ((fd.pest?.treatment ?? 'none') === 'none') w('pest', 'info', 'No pest protection chosen (soil treatment, physical barrier or bait), where the site and the code call for it.');
  const yard = roofingSurvey(doc)?.conditionedYardSf ?? 0;
  if (yard > 0 && !(fd.system === 'slab' && fd.slab?.includeCourtyards))
    w('courtyard-floor', 'warning', `Covered, conditioned courtyard (${yard.toFixed(0)} sf) with no floor in the foundation: include it in the slab or design its floor.`);
  return out;
}

/** heights of ground containers above their supports (for reports): the tallest, ft */
export const groundHeightFt = (doc: Design) => Math.max(0, ...(doc.levels[0] ? containersOnLevel(doc, doc.levels[0].id).map((c) => containerDims(c).heightMm / MM_FT) : []));
