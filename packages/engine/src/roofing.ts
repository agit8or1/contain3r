/**
 * Roofing and drainage in the takeoff (construction estimating directive 2026-12-18 §10;
 * milestone 8; MATERIAL-ESTIMATING.md §24).
 *
 * The roofing design (packages/model/src/v4/roofing.ts) is compiled into assemblies: one per roof
 * (each container's roof open to the sky, slot `roof.surface`; a covered courtyard is a roof of its
 * own), one per level for gutters and downspouts (`roof.gutters`) and one for roof drains and
 * overflow (`roof.drains`). The geometry comes from packages/geometry/src/roofs.ts; this module
 * decides, per roof, which edges are eaves, rakes, high edges and walls from the configuration
 * and the low side, and measures them for the facts the formulas read.
 *
 * Every pitch, overhang, size, coverage, spacing and fastening pattern comes from the design; a
 * value not entered is a parameter with no value, so the line needing it is a gap ("missing
 * specification"), never zero. A flat roof with no pitch entered is measured flat, and the warnings
 * say it may pond. Labour and equipment are priced from the quantities by the rate library.
 */
import { slopeFactor, counted,
  MEMBRANE_SYSTEMS,
  ROOF_CONFIG_LABELS,
  ROOF_OPENING_LABELS,
  ROOF_SIDE_LABELS,
  ROOF_SYSTEM_LABELS,
  keepsRoof,
  corrugationFactor,
  type Assembly,
  type AssemblyLine,
  type Design,
  type ParamDef,
  type RoofConfig,
  type RoofLowSide,
  type RoofingDesign,
  type RoofSystem,
  type FactoryRoofSurvey, RECORD_NOTES, upliftRecord
} from '@contain3r/model/v4';
import { OPPOSITE, containerRect, longAxis, openingHost, openingPlacement, roofSurvey, type RoofCourtyard, type RoofEdge, type RoofPart, type RoofSide } from '@contain3r/geometry';
import { MISSING_SOURCE, assemblyBuilders } from './takeoff2/assemblies.js';

const { waste, line: L, gapLine: G } = assemblyBuilders;

export const ROOFING_BASIS = 'roofing design';
const SOURCE = 'roofing design (Quantities → Roofing and drainage)';
const CREATED = '2026-12-21T00:00:00.000Z';
const MM_FT = 304.8;
const MM2_SF = 92903.04;

const spec = (value: number | undefined, unit: string, label: string, source = SOURCE): ParamDef => (value === undefined ? { value: null, unit, label, source: MISSING_SOURCE } : { value, unit, label, source });

/* ------------------------------------------------------------------ plan of each roof */

export interface RoofPlan {
  part: RoofPart;
  /** the original steel roof stays here */
  factory: boolean;
  config: RoofConfig;
  /** flat and shed: the side it drains to (chosen, or `auto`) */
  low?: RoofSide;
  auto: boolean;
  pitchIn12: number | undefined;
  /** sides whose edges are eaves (water leaves the roof there) */
  eaveSides: RoofSide[];
  highSides: RoofSide[];
  rakeSides: RoofSide[];
}

const sideLen = (p: RoofPart, side: RoofSide, against?: RoofEdge['against'][]) => p.edges.filter((e) => e.side === side && (!against || against.includes(e.against))).reduce((s, e) => s + e.lengthMm, 0);

/** the container's long axis (its own footprint, not the exposed part's) */
function axisOf(part: RoofPart, doc: Design): 'x' | 'y' {
  const c = doc.entities[part.containerId];
  return longAxis(c?.kind === 'container' ? containerRect(c) : part.bounds);
}

/** the default low side: across the container's width, the side with the most edge open to outdoors */
export function autoLowSide(part: RoofPart, doc: Design): RoofSide {
  const [a, b]: [RoofSide, RoofSide] = axisOf(part, doc) === 'x' ? ['minY', 'maxY'] : ['minX', 'maxX'];
  const score = (s: RoofSide) => sideLen(part, s, ['outside']) * 4 - sideLen(part, s, ['courtyard']) - sideLen(part, s, ['wall']) * 2;
  return score(b) > score(a) ? b : a;
}

export function roofPlan(part: RoofPart, rf: RoofingDesign, doc: Design): RoofPlan {
  const o = rf.roofs[part.containerId] ?? {};
  const across0: [RoofSide, RoofSide] = axisOf(part, doc) === 'x' ? ['minY', 'maxY'] : ['minX', 'maxX'];
  if (keepsRoof(rf, part.containerId)) {
    // an original roof falls the way a survey found it to; not surveyed, no way is assumed
    const s = rf.surveys?.[part.containerId];
    const w = s?.water;
    const known: RoofSide[] = w === 'sides' ? [...across0] : w && w !== 'stands' && w !== 'blocked' ? [w] : [];
    // gutters asked for are measured along the edge they would likely hang on, so that they are not counted as none
    const eaves = known.length ? known : rf.gutters?.enabled ? [autoLowSide(part, doc)] : [];
    return { part, factory: true, config: 'flat', ...(known.length === 1 ? { low: known[0]! } : {}), auto: !known.length, pitchIn12: s?.slopeIn12, eaveSides: eaves, highSides: [], rakeSides: (['minX', 'maxX', 'minY', 'maxY'] as RoofSide[]).filter((x) => !eaves.includes(x)) };
  }
  const config = o.config ?? rf.config;
  const pitchIn12 = o.pitchIn12 ?? rf.pitchIn12;
  const ax = axisOf(part, doc);
  const across: [RoofSide, RoofSide] = ax === 'x' ? ['minY', 'maxY'] : ['minX', 'maxX'];
  const along: [RoofSide, RoofSide] = ax === 'x' ? ['minX', 'maxX'] : ['minY', 'maxY'];
  if (config === 'gable') return { part, factory: false, config, auto: false, pitchIn12, eaveSides: [...across], highSides: [], rakeSides: [...along] };
  if (config === 'custom') return { part, factory: false, config, auto: false, pitchIn12: 0, eaveSides: [], highSides: [], rakeSides: [] };
  const low = (o.low as RoofSide | undefined) ?? autoLowSide(part, doc);
  const hi = OPPOSITE[low];
  return { part, factory: false, config, low, auto: !o.low, pitchIn12, eaveSides: [low], highSides: [hi], rakeSides: (['minX', 'maxX', 'minY', 'maxY'] as RoofSide[]).filter((s) => s !== low && s !== hi) };
}

/** the measurements of one roof the formulas read */
export interface RoofFacts {
  plan: number;
  openEdge: number;
  cornerNet: number;
  eave: number;
  eaveEnds: number;
  rake: number;
  rakeEnds: number;
  high: number;
  highEnds: number;
  ridge: number;
  ridgeEnds: number;
  wallEdge: number;
  across: number;
  opens: number;
  openArea: number;
  openPerim: number;
  /** eave length draining to an open (uncovered) courtyard, ft */
  toYard: number;
  /** 1 when no edge meets a wall */
  noWalls: number;
}

/** an edge is open (gets trim, overhang, a gutter) when outdoors or an uncovered courtyard is beyond it */
const isOpen = (e: RoofEdge, covered: boolean) => e.against === 'outside' || (e.against === 'courtyard' && !covered);

export function roofFacts(plan: RoofPlan, rf: RoofingDesign): RoofFacts {
  const p = plan.part;
  const covered = !!rf.courtyards?.covered;
  const ft = (mm: number) => mm / MM_FT;
  const open = p.edges.filter((e) => isOpen(e, covered));
  const sum = (sides: RoofSide[], es = open) => es.filter((e) => sides.includes(e.side)).reduce((s, e) => s + e.lengthMm, 0);
  const ends = (sides: RoofSide[]) => sides.reduce((s, x) => s + p.convexEnds[x] - p.concaveEnds[x], 0);
  // corner adjustments only count where the open edges were open: in a covered courtyard they are not, so drop those
  const yardEdges = covered ? p.edges.filter((e) => e.against === 'courtyard').length : 0;
  const openings = Object.values(rf.openings).filter((x) => x.containerId === p.containerId);
  const openArea = openings.reduce((s, x) => s + (x.count * x.widthIn * x.lengthIn) / 144, 0);
  const openPerim = openings.reduce((s, x) => s + (x.count * 2 * (x.widthIn + x.lengthIn)) / 12, 0);
  const b = p.bounds;
  const ext = (sides: RoofSide[]) => sides.reduce((s, x) => s + (x === 'minX' || x === 'maxX' ? b.maxY - b.minY : b.maxX - b.minX), 0);
  if (plan.config === 'custom') {
    const o = rf.roofs[p.containerId] ?? {};
    const eave = o.customEaveFt ?? 0;
    return { plan: o.customAreaSf ?? p.planMm2 / MM2_SF, openEdge: 0, cornerNet: 0, eave, eaveEnds: 0, rake: o.customRakeFt ?? 0, rakeEnds: 0, high: 0, highEnds: 0, ridge: 0, ridgeEnds: 0, wallEdge: ft(sum(['minX', 'maxX', 'minY', 'maxY'], p.edges.filter((e) => e.against === 'wall'))), across: eave, opens: openings.reduce((s, x) => s + x.count, 0), openArea, openPerim, toYard: 0, noWalls: p.edges.some((e) => e.against === 'wall') ? 0 : 1 };
  }
  const ridge = plan.config === 'gable' ? ext(plan.eaveSides.slice(0, 1)) : 0;
  return {
    plan: p.planMm2 / MM2_SF,
    openEdge: ft(open.reduce((s, e) => s + e.lengthMm, 0)),
    cornerNet: yardEdges ? Math.max(0, p.convexCorners) : p.convexCorners - p.concaveCorners,
    eave: ft(sum(plan.eaveSides)),
    eaveEnds: yardEdges ? 0 : ends(plan.eaveSides),
    rake: ft(sum(plan.rakeSides)),
    rakeEnds: yardEdges ? 0 : ends(plan.rakeSides),
    high: ft(sum(plan.highSides)),
    highEnds: yardEdges ? 0 : ends(plan.highSides),
    ridge: ft(ridge),
    ridgeEnds: plan.config === 'gable' ? plan.rakeSides.filter((s) => open.some((e) => e.side === s)).length : 0,
    wallEdge: ft(p.edges.filter((e) => e.against === 'wall').reduce((s, e) => s + e.lengthMm, 0)),
    across: ft(ext(plan.eaveSides)),
    opens: openings.reduce((s, x) => s + x.count, 0),
    openArea,
    openPerim,
    toYard: ft(p.edges.filter((e) => e.against === 'courtyard' && !covered && plan.eaveSides.includes(e.side)).reduce((s, e) => s + e.lengthMm, 0)),
    noWalls: p.edges.some((e) => e.against === 'wall') ? 0 : 1,
  };
}

/** One roof's area in its parts, sf: the same sum as AREA below, so that the estimate, the takeoff and the explanation are one number. */
export interface RoofAreaParts {
  plan: number;
  openings: number;
  overhang: number;
  /** what the slope adds */
  slope: number;
  total: number;
}
export function roofAreaParts(f: RoofFacts, pitchIn12: number | undefined, overhangIn: number | undefined): RoofAreaParts {
  const oh = (overhangIn ?? 0) / 12;
  const overhang = f.openEdge * oh + f.cornerNet * oh * oh;
  const flat = f.plan + overhang - f.openArea;
  const total = flat * slopeFactor(pitchIn12 ?? 0);
  return { plan: f.plan, openings: f.openArea, overhang, slope: total - flat, total };
}
/** feet of gutter at the edge of the overhang: what is ordered, and what is priced */
export const gutterFeet = (g: Pick<GutterLevel, 'gutter' | 'gutterEnds'>, overhangIn: number | undefined) => g.gutter + (g.gutterEnds * (overhangIn ?? 0)) / 12;

/* ------------------------------------------------------------------ assemblies */

const SLOPE = 'sqrt(1 + (pitch_in12/12)^2)';
const OH = '(oh_in/12)';
/** true roof area, net of roof openings, with the overhang */
const AREA = `((plan + openEdge*${OH} + cornerNet*${OH}^2 - openArea)*${SLOPE})`;
const EDGE = `(eave + eaveEnds*${OH} + (rake + rakeEnds*${OH})*${SLOPE} + high + highEnds*${OH})`;

function commonParams(rf: RoofingDesign, pitch: number | undefined, config: RoofConfig): Record<string, ParamDef> {
  return {
    pitch_in12:
      pitch !== undefined
        ? { value: pitch, unit: 'in per 12 in', label: 'Roof pitch', source: SOURCE }
        : config === 'flat' || config === 'custom'
          ? { value: 0, unit: 'in per 12 in', label: 'Roof pitch', source: 'no slope entered: measured flat (see the ponding warning)' }
          : spec(undefined, 'in per 12 in', 'Roof pitch (drawings)'),
    oh_in: rf.overhangIn !== undefined ? { value: rf.overhangIn, unit: 'in', label: 'Overhang past open edges', source: SOURCE } : { value: 0, unit: 'in', label: 'Overhang past open edges', source: 'no overhang entered (the roof ends at the container edge)' },
    waste_roof: rf.waste !== undefined ? { value: rf.waste, unit: 'fraction', label: 'Waste allowance, roofing', source: SOURCE } : waste(0.1, 'roofing'),
  };
}

/** The covering lines of a system (membrane, metal panels, coating) on `area` sf. */
function coveringLines(system: RoofSystem, rf: RoofingDesign, doc: Design, params: Record<string, ParamDef>, config: RoofConfig): AssemblyLine[] {
  const lines: AssemblyLine[] = [];
  const covering: RoofSystem = system === 'over-roof' ? (rf.overRoofCovering === 'membrane' ? 'tpo' : 'standing-seam') : system;
  if (MEMBRANE_SYSTEMS.has(covering)) {
    const m = rf.membrane ?? {};
    const kind = system === 'over-roof' ? 'membrane' : covering;
    const name = system === 'over-roof' ? 'Roof membrane' : ROOF_SYSTEM_LABELS[covering].replace(' roof', '');
    params.wall_fl_in = spec(m.wallFlashingIn, 'in', 'Membrane turned up walls (flashing height, from the detail)');
    params.roll_w_ft = spec(m.rollWidthFt, 'ft', 'Membrane roll width (product data)');
    params.roll_l_ft = spec(m.rollLengthFt, 'ft', 'Membrane roll length (product data)');
    params.side_lap_in = spec(m.sideLapIn, 'in', 'Side lap between sheets (maker’s instructions)');
    params.end_lap_in = spec(m.endLapIn, 'in', 'End lap between sheets (maker’s instructions)');
    // the membrane turned up walls needs the flashing height only where the roof meets a wall
    const ROLL = '((roll_w_ft - side_lap_in/12)*(roll_l_ft - end_lap_in/12))';
    const rollNote = { waste: 'waste_roof', confidence: 'derived' as const, assumptions: ['Each roll covers its width less a side lap by its length less an end lap; cut-offs serve flashing.'] };
    lines.push(
      L(`roof.membrane-${kind}`, `${name}: field (area)`, 'sf', AREA, 'roofing', '07 54 00', { rounding: 'none', confidence: 'derived', assumptions: ['Roof area with slope and overhang, less roof openings.'] }),
      L(`roof.membrane-${kind}`, `${name}: turned up walls (area)`, 'sf', 'wallEdge*wall_fl_in/12', 'roofing', '07 54 00', { rounding: 'none', confidence: 'derived', when: 'wallEdge' }),
      L(`roof.membrane-roll-${kind}`, `${name} rolls`, 'ea', `${AREA}/${ROLL}`, 'roofing', '07 54 00', { ...rollNote, when: 'noWalls' }),
      L(`roof.membrane-roll-${kind}`, `${name} rolls (field and wall flashing)`, 'ea', `(${AREA} + wallEdge*wall_fl_in/12)/${ROLL}`, 'roofing', '07 54 00', { ...rollNote, when: 'wallEdge' }),
    );
    const att = m.attachment ?? 'mechanical';
    if (att === 'mechanical') {
      params.fps = spec(m.fastenersPerSquare, 'per 100 sf', 'Membrane fasteners and plates per square (maker’s pattern for the wind zone)');
      lines.push(
        L('roof.membrane-fastener', `${name}: fasteners`, 'ea', `${AREA}/100*fps`, 'roofing', '07 54 00', { waste: 'waste_roof', confidence: 'derived', assumptions: ['Field rate only; perimeter and corner zones get more per the maker’s and the engineer’s pattern.'] }),
        L('roof.membrane-plate', `${name}: seam plates`, 'ea', `${AREA}/100*fps`, 'roofing', '07 54 00', { waste: 'waste_roof', confidence: 'derived' }),
      );
    } else if (att === 'adhered') {
      params.adh_sfgal = spec(m.adhesiveSfGal, 'sf/gal', 'Bonding adhesive coverage (maker, finished area)');
      lines.push(L('roof.membrane-adhesive', `${name}: bonding adhesive`, 'gal', `${AREA}/adh_sfgal`, 'roofing', '07 54 00', { waste: 'waste_roof', confidence: 'derived' }));
    } else {
      params.ballast_psf = spec(m.ballastPsf, 'lb/sf', 'Ballast weight per square foot (engineer, for wind)');
      lines.push(L('roof.ballast', `${name}: ballast`, 'lb', `${AREA}*ballast_psf`, 'roofing', '07 54 00', { confidence: 'preliminary-engineering', engineering: { reason: 'Ballast weight is set for wind uplift and checked against the roof structure.', checklistItem: 'Roof wind uplift and attachment' } }));
    }
    lines.push(L('roof.termination-bar', `${name}: termination bar at walls`, 'lf', 'wallEdge', 'roofing', '07 54 00', { waste: 'waste_roof', when: 'wallEdge' }));
  } else if (covering === 'standing-seam') {
    const p = rf.panel ?? {};
    params.cov_in = spec(p.coverageWidthIn, 'in', 'Panel coverage width (product data)');
    params.clip_in = spec(p.clipSpacingIn, 'in', 'Clip spacing along each seam (maker, for the wind zone)');
    params.fpc = spec(p.fastenersPerClip, 'ea', 'Fasteners per clip (maker)');
    lines.push(
      L('roof.panel', 'Standing-seam panels (length)', 'lf', `${AREA}/(cov_in/12)`, 'roofing', '07 61 13', { waste: 'waste_roof', confidence: 'derived', assumptions: ['Panel length = roof area ÷ coverage width; panels run from eave to the high edge or ridge, cut to length.'] }),
      L('roof.panel-count', 'Standing-seam panels (pieces)', 'ea', `ceil((across + 2*rakeEnds*${OH})*12/cov_in)`, 'roofing', '07 61 13', { rounding: 'none', confidence: 'derived', assumptions: ['One panel per coverage width along each eave.'] }),
      L('roof.clip', 'Panel clips', 'ea', `${AREA}/(cov_in/12)*12/clip_in + ceil((across + 2*rakeEnds*${OH})*12/cov_in)`, 'roofing', '07 61 13', { waste: 'waste_roof', confidence: 'derived', assumptions: ['One clip per spacing along each panel, plus one at each panel end.'] }),
      L('roof.clip-fastener', 'Clip fasteners', 'ea', `(${AREA}/(cov_in/12)*12/clip_in + ceil((across + 2*rakeEnds*${OH})*12/cov_in))*fpc`, 'roofing', '07 61 13', { waste: 'waste_roof', confidence: 'derived' }),
    );
    if (config === 'gable') lines.push(L('roof.ridge-cap', 'Ridge cap', 'lf', `ridge + ridgeEnds*${OH}`, 'roofing', '07 61 13', { waste: 'waste_roof' }));
  } else {
    // the existing container roof, upgraded with a coating
    const c = rf.coating ?? {};
    const prof = doc.weatherproofing?.roofProfile;
    params.factor = prof
      ? { value: Math.round(corrugationFactor(prof) * 1e6) / 1e6, unit: '× flat area', label: 'Roof corrugation surface factor', source: `corrugation profile (${prof.source}; Quantities → Weatherproofing)` }
      : spec(undefined, '× flat area', 'Roof corrugation surface factor: enter the roof profile (Quantities → Weatherproofing)');
    params.cov_sfgal = spec(c.coverageSfGal, 'sf/gal', 'Roof coating coverage per coat (maker)', c.source ? `${c.source} (roofing design)` : SOURCE);
    params.coats = { value: c.coats ?? 1, unit: 'coats', label: 'Roof coating coats', source: c.coats === undefined ? 'one coat (roofing design: set the maker’s coats)' : SOURCE };
    lines.push(
      L('roof.coated-area', 'Container roof to coat (developed area)', 'sf', '(plan - openArea)*factor', 'roofing', '07 56 00', { rounding: 'none', confidence: 'derived' }),
      L('coating.elastomeric-roof', 'Elastomeric roof coating', 'gal', '(plan - openArea)*factor*coats/cov_sfgal', 'roofing', '07 56 00', { waste: 'waste_roof', confidence: 'derived', assumptions: ['Gallons = developed area × coats ÷ coverage per coat, plus waste.'] }),
    );
  }
  return lines;
}

/** An original steel roof that stays: measured, looked over, and nothing put on it. */
function compileFactory(rf: RoofingDesign): Assembly {
  return {
    id: 'roofing.factory',
    version: 1,
    slot: 'roof.surface',
    subject: 'roof',
    label: `Roof: ${ROOF_SYSTEM_LABELS.factory.toLowerCase()}`,
    params: { waste_roof: rf.waste !== undefined ? { value: rf.waste, unit: 'fraction', label: 'Waste allowance, roofing', source: SOURCE } : waste(0.1, 'roofing') },
    lines: [
      L('roof.area-factory', 'Original steel roof kept (area from above)', 'sf', 'plan', 'roofing', '07 50 00', { rounding: 'none', confidence: 'derived', assumptions: ['Plan area open to the sky. No new covering is counted: none is chosen.'] }),
      L('roof.wall-flashing', 'Wall flashing and counterflashing where the roof meets a wall', 'lf', 'wallEdge', 'roofing', '07 62 00', { waste: 'waste_roof', when: 'wallEdge' }),
      L('roof.opening', 'Roof openings (skylights, hatches, curbs: units chosen with their products)', 'ea', 'opens', 'roofing', '07 72 00', { rounding: 'none', when: 'opens' }),
      L('roof.opening-flashing', 'Curb flashing at roof openings', 'lf', 'openPerim', 'roofing', '07 72 00', { waste: 'waste_roof', when: 'opens' }),
    ],
    custom: { createdAt: CREATED, basedOn: ROOFING_BASIS },
  };
}

/** The assembly a roof compiles to (one per configuration and pitch: the geometry is in the facts). */
export function compileRoof(rf: RoofingDesign, doc: Design, config: RoofConfig, pitch: number | undefined, courtyard = false, kept = rf.system === 'factory'): Assembly {
  if (kept && !courtyard) return compileFactory(rf);
  const params = commonParams(rf, pitch, config);
  const system = rf.system;
  // steel roofs that stay, coated or not, are no covering for a courtyard: its roof is new
  const open = courtyard && (system === 'factory' || system === 'container-upgrade');
  const lines: AssemblyLine[] = [
    L(open ? 'roof.area-courtyard' : `roof.area-${system}`, open ? 'Roof over the courtyard: covering not chosen (area)' : `Roof area: ${ROOF_SYSTEM_LABELS[system].toLowerCase()} (with slope and overhang, less openings)`, 'sf', AREA, 'roofing', '07 50 00', {
      rounding: 'none',
      confidence: 'derived',
      assumptions: ['Plan area open to the sky plus the overhang (each open edge × overhang, a square more at each outward corner and less at each inward one), less roof openings, × the slope factor √(1 + (pitch/12)²).'],
    }),
  ];
  if (system === 'over-roof' || courtyard)
    lines.push(
      L('structure.roof-framing', courtyard ? 'Roof structure over the courtyard (plan area to frame)' : 'Over-roof structure (plan area to frame)', 'sf', `plan + openEdge*${OH} + cornerNet*${OH}^2`, 'framing', '06 10 00', {
        rounding: 'none',
        confidence: 'preliminary-engineering',
        engineering: { reason: 'Framing, supports and their connection to the containers are designed for the span, snow, wind uplift and drainage loads.', checklistItem: 'Roof structure design' },
      }),
    );
  if (system === 'over-roof') lines.push(G('structure.over-roof-supports', 'Over-roof supports and connections to the containers', 'ea', 'Engineering: posts, purlins and their connections to the corner castings come from the engineer’s drawings.', 'framing', '05 12 00'));
  const d = rf.deck;
  if (d?.enabled || (system === 'over-roof' && d?.enabled !== false)) {
    params.deck_w_in = spec(d?.sheetWidthIn, 'in', 'Deck sheet width');
    params.deck_l_in = spec(d?.sheetLengthIn, 'in', 'Deck sheet length');
    lines.push(L('roof.deck-sheet', 'Roof deck sheets', 'ea', `${AREA}/(deck_w_in*deck_l_in/144)`, 'framing', '06 16 00', { waste: 'waste_roof', confidence: 'derived' }));
  }
  const ins = rf.insulation;
  if (ins?.enabled) {
    params.ins_t_in = spec(ins.thicknessIn, 'in', ins.tapered ? 'Insulation average thickness (tapered plan)' : 'Insulation thickness');
    params.ins_w_in = spec(ins.boardWidthIn, 'in', 'Insulation board width (product data)');
    params.ins_l_in = spec(ins.boardLengthIn, 'in', 'Insulation board length (product data)');
    params.ins_layers = { value: ins.layers ?? 1, unit: 'layers', label: 'Insulation layers (staggered joints)', source: ins.layers === undefined ? 'one layer (roofing design)' : SOURCE };
    params.ins_fpb = spec(ins.fastenersPerBoard, 'ea', 'Fasteners per board (maker’s pattern; zero when adhered)');
    lines.push(
      L('roof.insulation-area', `Roof insulation above the deck${ins.tapered ? ' (tapered)' : ''}: ${ins.thicknessIn ?? '?'} in${ins.rValue ? `, R-${ins.rValue}` : ''} (area)`, 'sf', `${AREA}*ins_layers`, 'roofing', '07 22 00', {
        rounding: 'none',
        confidence: 'derived',
        ...(ins.tapered ? { assumptions: ['Tapered boards come from the supplier’s tapered layout; the count here is a budget from the average thickness.'] } : {}),
      }),
      L('roof.insulation-board', 'Roof insulation boards', 'ea', `${AREA}*ins_layers/(ins_w_in*ins_l_in/144)`, 'roofing', '07 22 00', { waste: 'waste_roof', confidence: 'derived' }),
      L('roof.insulation-fastener', 'Roof insulation fasteners and plates', 'ea', `${AREA}*ins_layers/(ins_w_in*ins_l_in/144)*ins_fpb`, 'roofing', '07 22 00', { waste: 'waste_roof', confidence: 'derived', when: 'ins_fpb' }),
    );
  }
  const cb = rf.coverBoard;
  if (cb?.enabled) {
    params.cb_w_in = spec(cb.sheetWidthIn, 'in', 'Cover board width');
    params.cb_l_in = spec(cb.sheetLengthIn, 'in', 'Cover board length');
    params.cb_fpb = spec(cb.fastenersPerBoard, 'ea', 'Fasteners per cover board (maker)');
    lines.push(
      L('roof.cover-board', 'Cover boards', 'ea', `${AREA}/(cb_w_in*cb_l_in/144)`, 'roofing', '07 22 00', { waste: 'waste_roof', confidence: 'derived' }),
      L('roof.cover-board-fastener', 'Cover board fasteners', 'ea', `${AREA}/(cb_w_in*cb_l_in/144)*cb_fpb`, 'roofing', '07 22 00', { waste: 'waste_roof', confidence: 'derived', when: 'cb_fpb' }),
    );
  }
  const u = rf.underlayment;
  if (u?.enabled) {
    params.ul_roll_sf = spec(u.rollSf, 'sf', 'Underlayment roll net coverage (product data, after laps)');
    lines.push(L('roof.underlayment-roll', 'Roof underlayment rolls', 'ea', `${AREA}/ul_roll_sf`, 'roofing', '07 30 00', { waste: 'waste_roof', confidence: 'derived' }));
  }
  lines.push(...coveringLines(system, rf, doc, params, config));
  // edges and walls
  const e = rf.edge ?? {};
  if (system !== 'container-upgrade' || rf.overhangIn) {
    params.edge_piece_ft = spec(e.pieceFt, 'ft', 'Edge metal piece length (product)');
    params.edge_lap_in = spec(e.lapIn, 'in', 'Lap between edge metal pieces');
    params.edge_fastener_in = spec(e.fastenerSpacingIn, 'in', 'Edge metal fastener spacing (maker or the edge securement standard the engineer names)');
    lines.push(
      L('roof.edge-metal', 'Roof edge metal: eaves, rakes and high edges (length)', 'lf', EDGE, 'roofing', '07 62 00', { rounding: 'none', confidence: 'derived', when: EDGE, assumptions: ['Open edges only (outdoors or an open courtyard); rakes along the slope; each edge longer by the overhang at an outward corner.'] }),
      L('roof.edge-metal-piece', 'Roof edge metal pieces', 'ea', `${EDGE}/(edge_piece_ft - edge_lap_in/12)`, 'roofing', '07 62 00', { waste: 'waste_roof', confidence: 'derived', when: EDGE }),
      L('roof.edge-fastener', 'Roof edge metal fasteners', 'ea', `${EDGE}*12/edge_fastener_in`, 'roofing', '07 62 00', { waste: 'waste_roof', confidence: 'derived', when: EDGE }),
    );
  }
  lines.push(L('roof.wall-flashing', 'Wall flashing and counterflashing where the roof meets a wall', 'lf', 'wallEdge', 'roofing', '07 62 00', { waste: 'waste_roof', when: 'wallEdge', assumptions: ['Where a container above or a taller container rises from this roof (or the courtyard roof meets the containers).'] }));
  lines.push(
    L('roof.opening', 'Roof openings (skylights, hatches, curbs: units chosen with their products)', 'ea', 'opens', 'roofing', '07 72 00', { rounding: 'none', when: 'opens' }),
    L('roof.opening-flashing', 'Curb flashing at roof openings', 'lf', 'openPerim', 'roofing', '07 72 00', { waste: 'waste_roof', when: 'opens' }),
  );
  // installation labour from the roofer's production rate (none ships: a gap until entered, MATERIAL-ESTIMATING §4.17, §20)
  params.roof_sfph = spec(rf.labor?.sfPerCrewHour, 'sf per crew-hour', 'Roofing production rate (contractor or own records)', rf.labor?.source ? `${SOURCE}; ${rf.labor.source}` : SOURCE);
  params.roof_crew = spec(rf.labor?.crewSize, 'people', 'Roofing crew size');
  lines.push(
    L('crew.roofing', 'Roofing installation (crew-hours)', 'hr', `${AREA}/roof_sfph`, 'roofing', '07 50 00', { rounding: 'none', confidence: 'derived', assumptions: ['Roof area with slope and overhang, less roof openings, at the production rate entered for the whole roof system (layers, covering, edges and flashing).'] }),
    L('labor.roofing', 'Roofing installation (labor-hours)', 'hr', `${AREA}/roof_sfph*roof_crew`, 'roofing', '07 50 00', { rounding: 'none', confidence: 'derived' }),
  );
  if (upliftRecord(doc) !== 'current')
    lines.push(
      L('roof.uplift-design', 'Wind-uplift attachment design (fastening pattern, edge securement)', 'ea', '1', 'roofing', '07 50 00', {
        rounding: 'none',
        confidence: 'preliminary-engineering',
        engineering: { reason: 'Fastening patterns, perimeter and corner zones and edge securement are set for the site’s design wind speed and the covering’s approval.', checklistItem: 'Roof wind uplift and attachment' },
      }),
    );
  const label = courtyard ? `Roof over the courtyard: ${open ? 'covering not chosen' : ROOF_SYSTEM_LABELS[system].toLowerCase()}` : `Roof: ${ROOF_SYSTEM_LABELS[system].toLowerCase()}, ${ROOF_CONFIG_LABELS[config].toLowerCase()}${pitch !== undefined ? `, ${pitch} in 12` : ''}`;
  return {
    id: `roofing.${courtyard ? 'courtyard' : config}.${pitch === undefined ? 'np' : `p${String(pitch).replace('.', '-')}`}`.slice(0, 80),
    version: 1,
    slot: 'roof.surface',
    subject: 'roof',
    label: label.slice(0, 200),
    params,
    lines,
    custom: { createdAt: CREATED, basedOn: ROOFING_BASIS },
  };
}

/** Gutters and downspouts of one level's roofs. */
export function compileGutters(rf: RoofingDesign): Assembly {
  const g = rf.gutters;
  const params: Record<string, ParamDef> = {
    oh_in: rf.overhangIn !== undefined ? { value: rf.overhangIn, unit: 'in', label: 'Overhang past open edges', source: SOURCE } : { value: 0, unit: 'in', label: 'Overhang past open edges', source: 'no overhang entered' },
    waste_roof: rf.waste !== undefined ? { value: rf.waste, unit: 'fraction', label: 'Waste allowance, roofing', source: SOURCE } : waste(0.1, 'roofing'),
    g_piece_ft: spec(g?.pieceFt, 'ft', 'Gutter piece length (product)'),
    g_hanger_in: spec(g?.hangerSpacingIn, 'in', 'Gutter hanger spacing (maker, for the snow and wind of the site)'),
    ds_ft: spec(g?.maxRunPerDownspoutFt, 'ft', 'Longest gutter run one downspout serves (gutter sizing for the rainfall intensity: maker or SMACNA tables)', g?.source ? `${g.source} (roofing design)` : SOURCE),
  };
  const GUT = `(gutter + gutterEnds*(oh_in/12))`;
  const lines: AssemblyLine[] = g?.enabled
    ? [
        L('roof.gutter', 'Gutters (length)', 'lf', GUT, 'roofing', '07 71 23', { rounding: 'none', confidence: 'derived', assumptions: ['Along every eave open to outdoors or an open courtyard; collinear eaves of neighbouring containers are one run.'] }),
        L('roof.gutter-piece', 'Gutter pieces', 'ea', `${GUT}/g_piece_ft`, 'roofing', '07 71 23', { waste: 'waste_roof', confidence: 'derived' }),
        L('roof.gutter-hanger', 'Gutter hangers', 'ea', `${GUT}*12/g_hanger_in + runs`, 'roofing', '07 71 23', { waste: 'waste_roof', confidence: 'derived', assumptions: ['One per spacing plus one at the end of each run.'] }),
        L('roof.gutter-end', 'Gutter end caps', 'ea', '2*runs', 'roofing', '07 71 23', { rounding: 'none' }),
        L('roof.downspout', 'Downspouts', 'ea', 'downspouts + 0*ds_ft', 'roofing', '07 71 23', { rounding: 'none', confidence: 'derived', assumptions: ['Each run: its length ÷ the longest run one downspout serves, rounded up.'] }),
        L('roof.downspout-length', 'Downspout pipe (eave to grade)', 'lf', 'downspoutLen + 0*ds_ft', 'roofing', '07 71 23', { waste: 'waste_roof', confidence: 'derived', assumptions: ['From the top of each roof to the lowest floor; add the floor height above grade and the elbows and leaders to the drainage outlet.'] }),
      ]
    : [L('roof.gutter-none', 'No gutters: water sheds off the eaves', 'lf', GUT, 'roofing', '07 71 23', { rounding: 'none' })];
  return { id: `roofing.gutters${g?.enabled ? '' : '.none'}`, version: 1, slot: 'roof.gutters', subject: 'roof', label: g?.enabled ? 'Gutters and downspouts' : 'No gutters', params, lines, custom: { createdAt: CREATED, basedOn: ROOFING_BASIS } };
}

/** Roof drains and overflow (entered counts). */
export function compileDrains(rf: RoofingDesign): Assembly {
  const lines: AssemblyLine[] = [L('roof.drain', 'Roof drains', 'ea', 'drains', 'roofing', '22 14 26', { rounding: 'none', when: 'drains' })];
  if (rf.drainage?.overflow === 'scuppers') lines.push(L('roof.overflow-scupper', 'Overflow scuppers', 'ea', 'overflows', 'roofing', '07 71 00', { rounding: 'none', when: 'overflows' }));
  if (rf.drainage?.overflow === 'secondary-drains') lines.push(L('roof.overflow-drain', 'Secondary (overflow) roof drains', 'ea', 'overflows', 'roofing', '22 14 26', { rounding: 'none', when: 'overflows' }));
  return { id: 'roofing.drains', version: 1, slot: 'roof.drains', subject: 'roof', label: 'Roof drains and overflow', params: {}, lines, custom: { createdAt: CREATED, basedOn: ROOFING_BASIS } };
}

const compiled = new WeakMap<RoofingDesign, Map<string, Assembly>>();
function memo(rf: RoofingDesign, key: string, make: () => Assembly): Assembly {
  let m = compiled.get(rf);
  if (!m) compiled.set(rf, (m = new Map()));
  let a = m.get(key);
  if (!a) m.set(key, (a = make()));
  return a;
}
/** the weatherproofing roof profile feeds the coating factor: part of the key */
const profKey = (doc: Design) => (doc.weatherproofing?.roofProfile ? JSON.stringify(doc.weatherproofing.roofProfile) : '');
export const roofAssembly = (rf: RoofingDesign, doc: Design, config: RoofConfig, pitch: number | undefined, courtyard = false, kept = rf.system === 'factory'): Assembly => memo(rf, `r:${upliftRecord(doc)}:${config}:${pitch}:${courtyard}:${kept}:${profKey(doc)}`, () => compileRoof(rf, doc, config, pitch, courtyard, kept));
export const guttersAssembly = (rf: RoofingDesign): Assembly => memo(rf, 'g', () => compileGutters(rf));
export const drainsAssembly = (rf: RoofingDesign): Assembly => memo(rf, 'd', () => compileDrains(rf));

/* ------------------------------------------------------------------ survey */

export interface GutterLevel {
  levelId: string;
  /** eave length with gutters, ft (no overhang), net ends for the overhang, runs, downspouts, downspout pipe */
  gutter: number;
  gutterEnds: number;
  runs: number;
  downspouts: number;
  downspoutLen: number;
  containerIds: string[];
  /** each run on the plan, mm, and how many downspouts it needs */
  lines: { side: RoofSide; at: number; from: number; to: number; downspouts: number }[];
}

export interface RoofingSurvey {
  plans: RoofPlan[];
  facts: Map<string, RoofFacts>;
  courtyards: RoofCourtyard[];
  gutters: GutterLevel[];
  /** sf: exposed container roofs (plan), covered courtyards, conditioned courtyards */
  planSf: number;
  coveredYardSf: number;
  conditionedYardSf: number;
}

const surveys = new WeakMap<Design, RoofingSurvey>();

/** Every roof's plan and measurements, gutters by level, courtyards; once per design state. */
export function roofingSurvey(doc: Design): RoofingSurvey | null {
  const rf = doc.roofing;
  if (!rf) return null;
  const hit = surveys.get(doc);
  if (hit) return hit;
  const rs = roofSurvey(doc);
  const plans = rs.parts.map((p) => roofPlan(p, rf, doc));
  const facts = new Map(plans.map((pl) => [pl.part.containerId, roofFacts(pl, rf)]));
  const covered = !!rf.courtyards?.covered;
  // gutters: eave edges open to outdoors (or an open courtyard), merged into runs per level
  const oh = (rf.overhangIn ?? 0) / 12;
  const maxRun = rf.gutters?.maxRunPerDownspoutFt;
  const byLevel = new Map<string, { side: RoofSide; at: number; from: number; to: number; topMm: number; id: string }[]>();
  for (const pl of plans) {
    if (pl.config === 'custom') continue;
    for (const e of pl.part.edges) if (pl.eaveSides.includes(e.side) && isOpen(e, covered)) (byLevel.get(pl.part.levelId) ?? byLevel.set(pl.part.levelId, []).get(pl.part.levelId)!).push({ side: e.side, at: e.at, from: e.from, to: e.to, topMm: pl.part.topMm, id: pl.part.containerId });
  }
  const gutters: GutterLevel[] = [];
  for (const [levelId, es] of byLevel) {
    es.sort((a, b) => a.side.localeCompare(b.side) || a.at - b.at || a.from - b.from);
    const runs: { len: number; top: number; ids: Set<string>; side: RoofSide; at: number; from: number; to: number; n: number }[] = [];
    let last: (typeof es)[number] | null = null;
    for (const e of es) {
      if (last && last.side === e.side && Math.abs(last.at - e.at) <= 2 && Math.abs(last.to - e.from) <= 2) {
        const r = runs[runs.length - 1]!;
        r.len += e.to - e.from;
        r.top = Math.max(r.top, e.topMm);
        r.ids.add(e.id);
        r.to = e.to;
      } else runs.push({ len: e.to - e.from, top: e.topMm, ids: new Set([e.id]), side: e.side, at: e.at, from: e.from, to: e.to, n: 0 });
      last = e;
    }
    const ids = [...new Set(es.map((e) => e.id))].sort();
    const ends = ids.reduce((s, id) => {
      const pl = plans.find((p) => p.part.containerId === id)!;
      return s + pl.eaveSides.reduce((t, x) => t + pl.part.convexEnds[x] - pl.part.concaveEnds[x], 0);
    }, 0);
    let downspouts = 0;
    let downspoutLen = 0;
    if (maxRun)
      for (const r of runs) {
        const n = Math.ceil((r.len / MM_FT + 2 * oh) / maxRun - 1e-9);
        r.n = n;
        downspouts += n;
        downspoutLen += n * (r.top / MM_FT);
      }
    gutters.push({ levelId, gutter: runs.reduce((s, r) => s + r.len, 0) / MM_FT, gutterEnds: covered ? 0 : ends, runs: runs.length, downspouts, downspoutLen: Math.round(downspoutLen * 1e6) / 1e6, containerIds: ids, lines: runs.map((r) => ({ side: r.side, at: r.at, from: r.from, to: r.to, downspouts: r.n })) });
  }
  const open = rs.courtyards.filter((y) => y.areaMm2 - y.coveredAboveMm2 > 1);
  const coveredYardSf = covered ? open.reduce((s, y) => s + (y.areaMm2 - y.coveredAboveMm2) / MM2_SF, 0) : 0;
  const out: RoofingSurvey = {
    plans,
    facts,
    courtyards: rs.courtyards,
    gutters,
    planSf: rs.planMm2 / MM2_SF,
    coveredYardSf,
    conditionedYardSf: covered && rf.courtyards?.conditioned ? coveredYardSf : 0,
  };
  surveys.set(doc, out);
  return out;
}

/** Drainage arrows for the plan and the 3D view: from the middle of each roof toward each eave. */
export interface Downspout {
  levelId: string;
  x: number;
  y: number;
  side: RoofSide;
  /** the length of gutter that runs to it, mm */
  servesMm: number;
  /** a door or window is under it and the run has no free place */
  over: boolean;
}
/** from the end of a gutter to its downspout, and clear of a door or window beside it, mm */
const SPOUT_END_MM = 150;
const SPOUT_CLEAR_MM = 100;
/**
 * Where the downspouts of the roofing design can stand (directive 2026-12-27, section 25): one at an end, two at
 * both ends, more in equal stretches, moved aside where a door or window is below. Places for planning: the
 * roofer sets them with the slope of the gutter and where the water goes on the ground.
 */
export function downspoutPlaces(doc: Design): Downspout[] {
  if (!doc.roofing?.gutters?.enabled) return [];
  const level = new Map(doc.levels.map((l, i) => [l.id, i]));
  const holes = Object.values(doc.entities).flatMap((o) => {
    if (o.kind !== 'opening' || o.hostId === null || doc.entities[o.hostId]?.kind !== 'container') return [];
    const p = openingPlacement(o, openingHost(doc, o));
    return p ? [{ p, n: level.get(o.levelId) ?? 0 }] : [];
  });
  return (roofingSurvey(doc)?.gutters ?? []).flatMap((g) =>
    g.lines.flatMap((r): Downspout[] => {
      const n = r.downspouts;
      if (!n) return [];
      const alongX = r.side === 'minY' || r.side === 'maxY';
      const out = r.side === 'minX' || r.side === 'minY' ? -1 : 1;
      const below = holes.filter(({ p, n: k }) => k <= (level.get(g.levelId) ?? 0) && Math.sign(alongX ? p.normal.y : p.normal.x) === out && Math.abs((alongX ? p.a.y : p.a.x) - r.at) < 400).map(({ p }) => {
        const [a, b] = alongX ? [p.a.x, p.b.x] : [p.a.y, p.b.y];
        return [Math.min(a, b) - SPOUT_CLEAR_MM, Math.max(a, b) + SPOUT_CLEAR_MM] as const;
      });
      const [lo, hi] = [r.from + SPOUT_END_MM, r.to - SPOUT_END_MM];
      const free = (v: number) => v >= lo - 0.5 && v <= hi + 0.5 && !below.some(([a, b]) => v > a + 0.5 && v < b - 0.5);
      const at = Array.from({ length: n }, (_, i) => {
        const want = n === 1 ? lo : n === 2 ? [lo, hi][i]! : r.from + ((r.to - r.from) * (i + 0.5)) / n;
        const v = [want, ...below.flat()].filter(free).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
        return { v: v ?? want, over: v === undefined };
      }).sort((a, b) => a.v - b.v);
      return at.map((q, i) => {
        const from = i ? (at[i - 1]!.v + q.v) / 2 : r.from;
        const to = i < n - 1 ? (q.v + at[i + 1]!.v) / 2 : r.to;
        return { levelId: g.levelId, x: alongX ? q.v : r.at, y: alongX ? r.at : q.v, side: r.side, servesMm: to - from, over: q.over };
      });
    }),
  );
}

export interface DrainageArrow {
  containerId: string;
  levelId: string;
  x: number;
  y: number;
  /** height of the roof above the lowest floor, mm */
  topMm: number;
  side: RoofSide;
  /** the arrow points at a courtyard, a wall or a neighbouring roof (drawn as a warning) */
  bad: boolean;
}
export function drainageArrows(doc: Design): DrainageArrow[] {
  const s = roofingSurvey(doc);
  if (!s) return [];
  const covered = !!doc.roofing?.courtyards?.covered;
  const out: DrainageArrow[] = [];
  for (const pl of s.plans) {
    const b = pl.part.bounds;
    // an original roof nobody has surveyed gets no arrow: which way it drains is not known
    if (pl.factory && pl.auto) continue;
    for (const side of pl.eaveSides) {
      const es = pl.part.edges.filter((e) => e.side === side);
      const bad = es.some((e) => e.against === 'wall' || (e.against === 'courtyard' && !covered)) || (es.length > 0 && es.every((e) => e.against === 'roof') && valleyAt(pl, side, s));
      out.push({ containerId: pl.part.containerId, levelId: pl.part.levelId, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, topMm: pl.part.topMm, side, bad });
    }
  }
  return out;
}

/** both roofs slope down to the seam on `side`: a valley */
function valleyAt(pl: RoofPlan, side: RoofSide, s: RoofingSurvey): boolean {
  for (const e of pl.part.edges) {
    if (e.side !== side || e.against !== 'roof' || !e.neighbourId) continue;
    const n = s.plans.find((p) => p.part.containerId === e.neighbourId);
    if (n?.eaveSides.includes(OPPOSITE[side])) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ warnings */

export type RoofingWarningCode = 'mixed' | 'factory-layers' | 'ponding' | 'courtyard-drainage' | 'valley' | 'wall-drainage' | 'overflow' | 'uplift' | 'min-slope' | 'gable-shape' | 'courtyard-roof' | 'no-gutters' | 'double-insulation' | 'double-coating' | 'custom' | 'factory-unknown' | 'factory-water' | 'factory-condition';

export interface RoofingWarning {
  code: RoofingWarningCode;
  severity: 'warning' | 'info';
  message: string;
  containerId?: string;
}

const labelOf = (doc: Design, id: string) => {
  const e = doc.entities[id];
  return e?.kind === 'container' ? (e.label ?? `container ${id.slice(0, 6)}`) : id;
};

/** What the roofing design leaves open or gets wrong (shown in the Roofing panel). */
export function roofingWarnings(doc: Design): RoofingWarning[] {
  const rf = doc.roofing;
  const s = roofingSurvey(doc);
  if (!rf || !s) return [];
  const out: RoofingWarning[] = [];
  const w = (code: RoofingWarningCode, severity: RoofingWarning['severity'], message: string, containerId?: string) => out.push({ code, severity, message, ...(containerId ? { containerId } : {}) });
  const covered = !!rf.courtyards?.covered;
  const yardDrained = !!doc.weatherproofing?.drainage?.courtyards;
  const seenValley = new Set<string>();
  const old = s.plans.filter((pl) => pl.factory);
  const mixed = old.length > 0 && old.length < s.plans.length;
  if (mixed) {
    const kept = new Set(old.map((pl) => pl.part.containerId));
    const step = s.plans.reduce((n, pl) => n + (pl.factory ? 0 : pl.part.edges.reduce((m, e) => m + (e.neighbourId && kept.has(e.neighbourId) && e.against === 'roof' ? e.lengthMm : 0), 0)), 0);
    w('mixed', step ? 'warning' : 'info', `${old.length} of ${s.plans.length} roofs stay as they are: ${old.map((pl) => labelOf(doc, pl.part.containerId)).join(', ')}.${step ? ` Along ${(step / MM_FT).toFixed(0)} ft the new roof ends at an original one. That edge needs a raised end and a flashing of its own, so that rain from the one does not run under the other; no detail for it is in this design.` : ''}`);
  }
  if (old.length) {
    const of = (test: (v: FactoryRoofSurvey | undefined) => boolean) => old.filter((pl) => test(rf.surveys?.[pl.part.containerId])).map((pl) => labelOf(doc, pl.part.containerId));
    const names = (l: readonly string[]) => (l.length === s.plans.length && l.length > 1 ? `all ${l.length} roofs` : l.join(', '));
    const dry = of((v) => !v?.water);
    if (dry.length) w('factory-unknown', 'info', `The original steel roofs stay. How rain leaves them is not known yet for ${names(dry)}: look at each after rain or measure its fall, and enter what was found. Running off freely over an open edge is a way to drain; a gutter or a second roof is not required for it.`);
    const look = of((v) => !v?.condition);
    if (look.length) w('factory-unknown', 'info', `The condition of the original steel is not entered for ${names(look)}: dents, rust, patches and seams decide whether it can stay without repair.`);
    for (const pl of old) {
      const id = pl.part.containerId;
      const v = rf.surveys?.[id];
      if (!v) continue;
      const low = v.lowSpotIn ? `, ${v.lowSpotIn} in deep at the lowest spot` : '';
      if (v.water === 'stands') w('factory-water', 'warning', `Water stands on the original roof of ${labelOf(doc, id)}${low} (${v.source}). Straighten the dent, fill it with a system made for it, or lead the water off.`, id);
      else if (v.water === 'blocked') w('factory-water', 'warning', `Water cannot leave the original roof of ${labelOf(doc, id)} (${v.source}). Clear or open its way off.`, id);
      else if (v.lowSpotIn) w('factory-water', 'warning', `The original roof of ${labelOf(doc, id)} has a low spot ${v.lowSpotIn} in deep (${v.source}): see after rain whether water stays in it.`, id);
      if (v.condition && v.condition !== 'sound') w('factory-condition', 'warning', v.condition === 'repair' ? `The original roof of ${labelOf(doc, id)} needs repair before it can stay (${v.source}).` : `The original roof of ${labelOf(doc, id)} is past repair (${v.source}): it needs new steel or another roof over it.`, id);
    }
  }
  if (old.length && (rf.insulation?.enabled || rf.coverBoard?.enabled)) w('factory-layers', 'warning', `Boards on top of the original steel need a covering over them that keeps rain out. On ${old.length === s.plans.length ? 'these roofs' : old.map((pl) => labelOf(doc, pl.part.containerId)).join(', ')} none is chosen, so no boards are counted there: choose a covering for them, or insulate from inside.`);
  const membrane = MEMBRANE_SYSTEMS.has(rf.system) || (rf.system === 'over-roof' && rf.overRoofCovering === 'membrane');
  const metal = rf.system === 'standing-seam' || (rf.system === 'over-roof' && rf.overRoofCovering !== 'membrane');
  for (const pl of s.plans) {
    const id = pl.part.containerId;
    const name = labelOf(doc, id);
    if (pl.config === 'custom') {
      if (rf.roofs[id]?.customAreaSf === undefined) w('custom', 'warning', `${name}: custom roof with no area entered; the plan area is used. Enter the area and edges from the drawings.`, id);
      continue;
    }
    const pitch = pl.pitchIn12;
    if (pl.factory) {
      // said above from its survey; a direction nobody found is no direction
      if (pl.auto) continue;
    } else if (pl.config === 'flat' && (pitch === undefined || pitch === 0))
      w('ponding', 'warning', `Potential ponding: ${name} is flat with no slope entered${rf.system === 'container-upgrade' ? ' (a container roof is nearly flat and dished between the rails)' : ''}. Give it a slope (tapered insulation, framing) or drains.`, id);
    else if (pitch !== undefined && pitch < 0.25 && (membrane || metal || rf.system === 'container-upgrade'))
      w('min-slope', 'warning', `${name}: ${pitch} in 12 is below ¼ in per foot, the least slope most membrane and standing-seam coverings allow (IBC 2021 §1507; check the covering’s approval).`, id);
    for (const side of pl.eaveSides) {
      const es = pl.part.edges.filter((e) => e.side === side);
      const yard = es.filter((e) => e.against === 'courtyard');
      if (yard.length && !covered)
        w(
          'courtyard-drainage',
          'warning',
          `Drainage directed into an enclosed courtyard: ${name} drains ${(yard.reduce((t, e) => t + e.lengthMm, 0) / MM_FT).toFixed(1)} ft of eave into the courtyard${yardDrained ? ' (courtyard drainage is recorded in Weatherproofing: size it for this roof water)' : ', which has no drainage recorded'}. Slope it outward or drain the courtyard.`,
          id,
        );
      if (yard.length && covered) w('valley', 'warning', `${name} drains toward the covered courtyard: a valley against the courtyard roof needs drains or a cricket.`, id);
      if (es.some((e) => e.against === 'wall')) w('wall-drainage', 'warning', `Potential ponding: ${name} drains toward a wall (a container above or a taller container). Water against a wall needs a cricket, a scupper through the wall or drains.`, id);
      for (const e of es) {
        if (e.against !== 'roof' || !e.neighbourId) continue;
        const n = s.plans.find((p) => p.part.containerId === e.neighbourId);
        if (!n?.eaveSides.includes(OPPOSITE[side])) continue;
        const key = [id, e.neighbourId].sort().join('|');
        if (seenValley.has(key)) continue;
        seenValley.add(key);
        w('valley', 'warning', `Potential ponding: ${name} and ${labelOf(doc, e.neighbourId)} both slope down to the seam between them (a valley). It needs drains, scuppers at its ends, or one of them sloped the other way.`, id);
      }
    }
    if (pl.config === 'gable' && !pl.part.rectangular) w('gable-shape', 'warning', `${name}: the exposed roof is not a rectangle (a container above covers part of it); a gable there has hips or valleys: take their lengths from the drawings.`, id);
  }
  if (!rf.gutters?.enabled && s.plans.some((pl) => !(pl.factory && pl.auto) && pl.eaveSides.some((sd) => pl.part.edges.some((e) => e.side === sd && e.against === 'outside'))))
    w('no-gutters', 'info', 'No gutters: roof water sheds off the eaves onto the ground beside the walls and foundation. Grade away from the building or add gutters.');
  const drains = rf.drainage?.drains ?? 0;
  if (drains > 0 && (rf.drainage?.overflow ?? 'none') === 'none') w('overflow', 'warning', `Missing overflow route: ${counted(drains, 'roof drain')} with no scuppers or secondary drains. A blocked drain must not pond the roof (IBC 2021 §1502.2, IPC §1108).`);
  if (out.some((x) => x.code === 'wall-drainage' || x.code === 'valley') && drains === 0 && (rf.drainage?.overflow ?? 'none') === 'none') w('overflow', 'warning', 'Missing overflow route: water collects against a wall or in a valley and the design has no drains, scuppers or overflow.');
  const noted = RECORD_NOTES[upliftRecord(doc)];
  // an original roof is welded to its rails: there is no covering to fasten
  if (old.length < s.plans.length && upliftRecord(doc) !== 'current') w('uplift', 'warning', 'Missing wind-uplift engineering details: fastening patterns, perimeter and corner zones and edge securement are not documented. The fastener counts here use the field rate only.' + (noted && ` ${noted}`));
  if (covered && s.coveredYardSf > 0) {
    w('courtyard-roof', 'info', `Covered courtyard: ${s.coveredYardSf.toFixed(0)} sf of roof over the courtyard, with framing to engineer${rf.courtyards?.conditioned ? ', counted as conditioned floor' : ''}.`);
    if (drains === 0) w('courtyard-roof', 'warning', 'Covered courtyard with no roof drains: a roof enclosed by the containers has nowhere to shed water. Add drains and an overflow.');
  }
  if (rf.insulation?.enabled && doc.insulation && Object.values(doc.insulation.systems ?? {}).some((sys) => sys.layers.some((l) => l.enabled)))
    w('double-insulation', 'info', 'Roof insulation is in both the roofing design (above the deck) and the insulation design (inside): check that the roof is not insulated twice, and where the vapour control goes.');
  if (rf.system === 'container-upgrade' && doc.weatherproofing?.protection.roof) w('double-coating', 'warning', 'The container roofs are coated by both the roofing design and the weatherproofing protection system: remove one.');
  return out;
}

export const sideLabel = (s: RoofLowSide) => ROOF_SIDE_LABELS[s];
export const roofOpeningLabel = (k: keyof typeof ROOF_OPENING_LABELS) => ROOF_OPENING_LABELS[k];
