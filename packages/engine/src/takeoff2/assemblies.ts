/**
 * Assembly library, version 1 (MATERIAL-ESTIMATING.md §2, ROADMAP T1).
 *
 * An assembly is a versioned recipe bound to one kind of fact subject (a container, an interior
 * wall, an opening, a join, an outdoor item or a bathroom). Each line is a formula over the
 * subject's measured facts and the assembly's parameters, evaluated by the sandboxed evaluator in
 * expr.ts: the formula shown to the user is the formula that runs.
 *
 * Rules (CLAUDE.md, MATERIAL-ESTIMATING.md §1):
 * - Quantities only. No prices.
 * - No hidden industry constants: every parameter carries a source. The defaults below have no
 *   published source and are tagged "contain3r default — verify"; a design may override them.
 * - Unit conversions between dimensions (square feet → sheets, linear feet → tubes) are left to
 *   the purchase step, which uses the chosen product's sourced coverage (packages/catalog).
 * - Anything a licensed professional must size is `preliminary-engineering`, with the reason and
 *   the checklist item that clears it.
 * - What cannot be known from the design is a gap (quantity null, with the reason), never a guess.
 */
import type { Unit } from '@contain3r/catalog';

export type Confidence = 'measured' | 'derived' | 'preliminary-engineering' | 'engineer-specified' | 'allowance';
export type SubjectKind = 'container' | 'wall' | 'opening' | 'join' | 'outdoor' | 'room';

export interface ParamDef {
  value: number;
  unit: string;
  label: string;
  source: string;
}

export interface Engineering {
  reason: string;
  checklistItem: string;
}

export interface AssemblyLine {
  /** what is needed; becomes QuantityRecord.itemKey */
  item: string;
  label: string;
  unit: Unit;
  /** formula over facts and params; omitted for a gap line */
  formula?: string;
  /** a gap line: the quantity cannot be determined from the design */
  gap?: string;
  /** name of the waste-factor parameter (none: no waste) */
  waste?: string;
  rounding: 'none' | 'ceil';
  confidence: Confidence;
  /** formula; the line is produced only when it evaluates > 0 */
  when?: string;
  engineering?: Engineering;
  assumptions?: string[];
  trade: string;
  /** CSI MasterFormat section (grouping only) */
  csi: string;
}

export interface Assembly {
  id: string;
  version: number;
  label: string;
  subject: SubjectKind;
  params: Record<string, ParamDef>;
  lines: AssemblyLine[];
}

export const DEFAULT_SOURCE = 'contain3r default — verify (no published source; set it from your specification or the manufacturer’s instructions)';
const p = (value: number, unit: string, label: string, source = DEFAULT_SOURCE): ParamDef => ({ value, unit, label, source });

const waste = (v: number, what: string) => p(v, 'fraction', `Waste allowance, ${what}`);

/** Drywall finishing ratios shared by every assembly with gypsum board. */
const DRYWALL_RATIOS = {
  screwsPerSf: p(1, 'ea/sf', 'Drywall screws per square foot of board'),
  tapePerSf: p(0.37, 'lf/sf', 'Joint tape per square foot of board'),
  compoundPerSf: p(0.01, 'gal/sf', 'Joint compound per square foot of board'),
};
const drywallConsumables = (area: string): AssemblyLine[] => [
  { item: 'fastener.drywall-screw', label: 'Drywall screws', unit: 'ea', formula: `${area}*screwsPerSf`, rounding: 'ceil', confidence: 'derived', trade: 'drywall', csi: '09 29 00' },
  { item: 'drywall.joint-tape', label: 'Drywall joint tape', unit: 'lf', formula: `${area}*tapePerSf`, rounding: 'ceil', confidence: 'derived', trade: 'drywall', csi: '09 29 00' },
  { item: 'drywall.joint-compound', label: 'Drywall joint compound', unit: 'gal', formula: `${area}*compoundPerSf`, rounding: 'none', confidence: 'derived', trade: 'drywall', csi: '09 29 00' },
];

const containerBox: Assembly = {
  id: 'container.box',
  version: 1,
  label: 'Shipping container',
  subject: 'container',
  params: {},
  lines: [
    { item: 'container.{spec}', label: '{specLabel}', unit: 'ea', formula: '1', rounding: 'none', confidence: 'measured', trade: 'containers', csi: '13 34 00' },
  ],
};

const containerInteriorFinish: Assembly = {
  id: 'container.interior-finish',
  version: 1,
  label: 'Container interior: furring, spray foam, drywall (walls and ceiling)',
  subject: 'container',
  params: {
    furringSpacing_in: p(24, 'in', 'Furring strip spacing'),
    foamThickness_in: p(2, 'in', 'Spray foam thickness (check the R-value against the code pack)'),
    waste_furring: waste(0.1, 'furring'),
    waste_foam: waste(0.1, 'spray foam'),
    waste_drywall: waste(0.1, 'drywall'),
    ...DRYWALL_RATIOS,
  },
  lines: [
    {
      item: 'framing.furring-strip',
      label: 'Furring strips (walls and ceiling)',
      unit: 'lf',
      formula: '(wallNet + ceiling)/(furringSpacing_in/12)',
      waste: 'waste_furring',
      rounding: 'ceil',
      confidence: 'derived',
      trade: 'framing',
      csi: '06 10 00',
    },
    {
      item: 'insulation.spray-foam',
      label: 'Spray foam insulation (walls and ceiling)',
      unit: 'bf',
      formula: '(wallNet + ceiling)*foamThickness_in',
      waste: 'waste_foam',
      rounding: 'ceil',
      confidence: 'measured',
      assumptions: ['The kit count comes from the product data sheet’s yield at purchase.'],
      trade: 'insulation',
      csi: '07 21 19',
    },
    {
      item: 'drywall.gypsum-board',
      label: 'Gypsum board (walls and ceiling)',
      unit: 'sf',
      formula: 'wallNet + ceiling',
      waste: 'waste_drywall',
      rounding: 'ceil',
      confidence: 'measured',
      trade: 'drywall',
      csi: '09 29 00',
    },
    ...drywallConsumables('(wallNet + ceiling)'),
  ],
};

const containerFloor: Assembly = {
  id: 'container.floor',
  version: 1,
  label: 'Container floor: underlayment and finish flooring',
  subject: 'container',
  params: { waste_underlayment: waste(0.05, 'underlayment'), waste_flooring: waste(0.1, 'flooring') },
  lines: [
    {
      item: 'flooring.underlayment',
      label: 'Floor underlayment',
      unit: 'sf',
      formula: 'floor',
      waste: 'waste_underlayment',
      rounding: 'ceil',
      confidence: 'measured',
      assumptions: ['The factory plywood floor is kept and sealed. Replacing it is a separate decision (MATERIAL-ESTIMATING §4.8).'],
      trade: 'flooring',
      csi: '09 60 00',
    },
    { item: 'flooring.finish', label: 'Finish flooring', unit: 'sf', formula: 'floor', waste: 'waste_flooring', rounding: 'ceil', confidence: 'measured', trade: 'flooring', csi: '09 60 00' },
  ],
};

const containerExterior: Assembly = {
  id: 'container.exterior',
  version: 1,
  label: 'Container exterior skin and roof',
  subject: 'container',
  params: {},
  lines: [
    {
      item: 'container.skin-walls',
      label: 'Exposed exterior wall skin (flat projected area, net of openings)',
      unit: 'sf',
      formula: 'skinWalls',
      rounding: 'none',
      confidence: 'measured',
      assumptions: ['Faces against another container on the same level are not exposed.'],
      trade: 'exterior',
      csi: '09 96 00',
    },
    {
      item: 'container.skin-roof',
      label: 'Exposed container roof (flat projected area)',
      unit: 'sf',
      formula: 'skinRoof',
      when: 'skinRoof',
      rounding: 'none',
      confidence: 'measured',
      assumptions: ['Roof area under a container on the level above is not exposed.'],
      trade: 'roofing',
      csi: '07 50 00',
    },
    {
      item: 'coating.exterior',
      label: 'Exterior coating',
      unit: 'sf',
      gap: 'Needs the corrugation surface factor from the container profile data (not in the container spec).',
      rounding: 'none',
      confidence: 'derived',
      trade: 'exterior',
      csi: '09 96 00',
    },
  ],
};

function studWall(id: string, label: string, spacing: number, framing: { stud: string; studLabel: string; plate: string; plateLabel: string; plates: number }): Assembly {
  return {
    id,
    version: 1,
    label,
    subject: 'wall',
    params: {
      studSpacing_in: p(spacing, 'in', 'Stud spacing'),
      plates: p(framing.plates, 'ea', framing.plates === 3 ? 'Plates (one bottom, two top)' : 'Tracks (top and bottom)'),
      headerBearing_in: p(3, 'in', 'Header length beyond the opening width (both ends)'),
      drywallSides: p(2, 'ea', 'Sides with gypsum board'),
      soundBatts: p(0, 'yes = 1', 'Sound insulation batts in the cavity'),
      defaultHeight_ft: p(8, 'ft', 'Wall height where no container contains the wall'),
      waste_framing: waste(0.1, 'framing'),
      waste_drywall: waste(0.1, 'drywall'),
      waste_batts: waste(0.05, 'batts'),
      ...DRYWALL_RATIOS,
    },
    lines: [
      {
        item: framing.stud,
        label: framing.studLabel,
        unit: 'ea',
        formula: 'ceil(L*12/studSpacing_in) + 1 + 2*nOpenings + 2*nWide',
        waste: 'waste_framing',
        rounding: 'ceil',
        confidence: 'derived',
        assumptions: ['Two extra studs per opening, two more for openings wider than 4 ft.', 'No corner or intersection studs: add them where walls meet.'],
        trade: 'framing',
        csi: framing.stud.includes('steel') ? '09 22 16' : '06 11 00',
      },
      { item: framing.plate, label: framing.plateLabel, unit: 'lf', formula: 'plates*L', waste: 'waste_framing', rounding: 'ceil', confidence: 'derived', trade: 'framing', csi: framing.stud.includes('steel') ? '09 22 16' : '06 11 00' },
      {
        item: 'framing.header',
        label: 'Opening headers (non-load-bearing)',
        unit: 'lf',
        formula: 'openingWidth + nOpenings*headerBearing_in/12',
        when: 'nOpenings',
        rounding: 'none',
        confidence: 'derived',
        assumptions: ['Non-load-bearing partition. A load-bearing wall needs an engineered header.'],
        trade: 'framing',
        csi: '06 11 00',
      },
      { item: 'drywall.gypsum-board', label: 'Gypsum board', unit: 'sf', formula: 'drywallSides*(L*H - openingArea)', waste: 'waste_drywall', rounding: 'ceil', confidence: 'measured', trade: 'drywall', csi: '09 29 00' },
      { item: 'insulation.batt', label: 'Sound insulation batts', unit: 'sf', formula: 'L*H - openingArea', when: 'soundBatts', waste: 'waste_batts', rounding: 'ceil', confidence: 'measured', trade: 'insulation', csi: '07 21 16' },
      ...drywallConsumables('drywallSides*(L*H - openingArea)'),
    ],
  };
}

const FASTENER_GAP = 'Fastener type, size and spacing come from the product approval or the installation instructions of the chosen product.';

const openingCount: Assembly = {
  id: 'opening.unit',
  version: 1,
  label: 'Door or window unit',
  subject: 'opening',
  params: {},
  lines: [{ item: 'opening.{type}', label: '{typeLabel}', unit: 'ea', formula: '1', rounding: 'none', confidence: 'measured', trade: 'openings', csi: '08 00 00' }],
};

const openingCut: Assembly = {
  id: 'opening.container-cut',
  version: 1,
  label: 'Opening cut in a container wall',
  subject: 'opening',
  params: {},
  lines: [
    { item: 'container.panel-removed', label: 'Corrugated panel removed', unit: 'sf', formula: 'w*h', rounding: 'none', confidence: 'measured', trade: 'steel', csi: '05 50 00' },
    { item: 'steel.cut-perimeter', label: 'Cut perimeter (cutting and labour basis)', unit: 'lf', formula: '2*(w + h)', rounding: 'none', confidence: 'measured', trade: 'steel', csi: '05 50 00' },
    {
      item: 'steel.opening-frame',
      label: 'Steel opening frame',
      unit: 'lf',
      formula: '2*(w + h)',
      rounding: 'none',
      confidence: 'preliminary-engineering',
      engineering: { reason: 'The frame section, welds and any lintel are sized by a licensed engineer.', checklistItem: 'Engineer’s opening reinforcement detail' },
      trade: 'steel',
      csi: '05 50 00',
    },
  ],
};

const windowInstall: Assembly = {
  id: 'opening.window.install',
  version: 1,
  label: 'Window installation',
  subject: 'opening',
  params: {
    flashingLap_in: p(9, 'in', 'Flashing tape lap at each corner'),
    waste_trim: waste(0.1, 'trim'),
  },
  lines: [
    {
      item: 'flashing.tape',
      label: 'Flashing tape',
      unit: 'lf',
      formula: '2*(w + h) + 4*flashingLap_in/12',
      rounding: 'ceil',
      confidence: 'derived',
      assumptions: ['Sill, both jambs and head, lapped at four corners.'],
      trade: 'openings',
      csi: '07 65 00',
    },
    { item: 'sealant.exterior', label: 'Exterior sealant joint', unit: 'lf', formula: '2*(w + h)', rounding: 'ceil', confidence: 'measured', trade: 'openings', csi: '07 92 00' },
    { item: 'sealant.interior-air-seal', label: 'Interior air seal (low-expansion foam)', unit: 'lf', formula: '2*(w + h)', rounding: 'ceil', confidence: 'measured', trade: 'openings', csi: '07 92 00' },
    { item: 'trim.casing', label: 'Interior casing', unit: 'lf', formula: '2*(w + h)', waste: 'waste_trim', rounding: 'ceil', confidence: 'measured', trade: 'finish carpentry', csi: '06 20 00' },
    { item: 'fastener.window-install', label: 'Window installation fasteners', unit: 'ea', gap: FASTENER_GAP, rounding: 'none', confidence: 'derived', trade: 'openings', csi: '08 50 00' },
  ],
};

const doorInstall: Assembly = {
  id: 'opening.door.install',
  version: 1,
  label: 'Door installation',
  subject: 'opening',
  params: {
    flashingLap_in: p(9, 'in', 'Flashing tape lap at each head corner'),
    waste_trim: waste(0.1, 'trim'),
  },
  lines: [
    {
      item: 'flashing.tape',
      label: 'Flashing tape (jambs and head)',
      unit: 'lf',
      formula: 'w + 2*h + 2*flashingLap_in/12',
      when: 'exterior',
      rounding: 'ceil',
      confidence: 'derived',
      trade: 'openings',
      csi: '07 65 00',
    },
    { item: 'flashing.sill-pan', label: 'Door sill pan', unit: 'lf', formula: 'w', when: 'exterior', rounding: 'none', confidence: 'measured', trade: 'openings', csi: '07 65 00' },
    { item: 'sealant.exterior', label: 'Exterior sealant joint', unit: 'lf', formula: 'w + 2*h', when: 'exterior', rounding: 'ceil', confidence: 'measured', trade: 'openings', csi: '07 92 00' },
    {
      item: 'trim.casing',
      label: 'Door casing',
      unit: 'lf',
      formula: 'casingSides*(w + 2*h)',
      waste: 'waste_trim',
      rounding: 'ceil',
      confidence: 'measured',
      assumptions: ['Casing on the inside face of a container door, on both faces of an interior-wall door.'],
      trade: 'finish carpentry',
      csi: '06 20 00',
    },
    { item: 'fastener.door-install', label: 'Door installation fasteners', unit: 'ea', gap: FASTENER_GAP, rounding: 'none', confidence: 'derived', trade: 'openings', csi: '08 10 00' },
  ],
};

const EN_REMOVAL: Engineering = {
  reason: 'Removing container wall panels interrupts the structure; beam, posts, connections and welds are sized by a licensed engineer.',
  checklistItem: 'Engineer’s wall-removal reinforcement detail',
};
const wallRemoval: Assembly = {
  id: 'join.wall-removal',
  version: 1,
  label: 'Shared wall removal between combined containers',
  subject: 'join',
  params: { bearing_in: p(6, 'in', 'Beam bearing at each end (placeholder until engineered)') },
  lines: [
    { item: 'container.panel-removed', label: 'Side wall panels removed (both containers)', unit: 'sf', formula: '(La + Lb)*Hc', rounding: 'none', confidence: 'measured', assumptions: ['Corner posts stay: the panel length is the shared length inside each container.'], trade: 'steel', csi: '05 50 00' },
    { item: 'steel.removal-beam', label: 'Beam over the removed wall', unit: 'lf', formula: 'Lr + 2*bearing_in/12', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_REMOVAL, trade: 'steel', csi: '05 12 00' },
    { item: 'steel.removal-post', label: 'Posts at the ends of the removal', unit: 'lf', formula: '2*Hc', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_REMOVAL, trade: 'steel', csi: '05 12 00' },
  ],
};

const deck: Assembly = {
  id: 'outdoor.deck',
  version: 1,
  label: 'Deck',
  subject: 'outdoor',
  params: { screwsPerSf: p(3.5, 'ea/sf', 'Deck screws per square foot of decking'), waste_decking: waste(0.1, 'decking') },
  lines: [
    { item: 'decking.boards', label: 'Decking', unit: 'sf', formula: 'A', waste: 'waste_decking', rounding: 'ceil', confidence: 'measured', trade: 'decks', csi: '06 15 00' },
    { item: 'fastener.deck-screw', label: 'Deck screws', unit: 'ea', formula: 'A*screwsPerSf', rounding: 'ceil', confidence: 'derived', trade: 'decks', csi: '06 15 00' },
    {
      item: 'structure.deck-framing',
      label: 'Deck framing, ledger and footings (area to frame)',
      unit: 'sf',
      formula: 'A',
      rounding: 'none',
      confidence: 'preliminary-engineering',
      engineering: { reason: 'Joist, beam, ledger and footing sizes depend on spans, loads and soil.', checklistItem: 'Deck structural design' },
      trade: 'decks',
      csi: '06 10 00',
    },
  ],
};

const patio: Assembly = {
  id: 'outdoor.patio',
  version: 1,
  label: 'Concrete patio slab',
  subject: 'outdoor',
  params: {
    thickness_in: p(4, 'in', 'Slab thickness (set by the design)'),
    waste_concrete: waste(0.05, 'concrete'),
    waste_vapor: waste(0.1, 'vapour retarder'),
  },
  lines: [
    {
      item: 'concrete.slab',
      label: 'Concrete',
      unit: 'cy',
      formula: 'A*thickness_in/12/27',
      waste: 'waste_concrete',
      rounding: 'none',
      confidence: 'derived',
      assumptions: ['Uniform thickness; no thickened edges. Reinforcement per the design.'],
      trade: 'concrete',
      csi: '03 30 00',
    },
    { item: 'concrete.vapor-retarder', label: 'Vapour retarder', unit: 'sf', formula: 'A', waste: 'waste_vapor', rounding: 'ceil', confidence: 'measured', trade: 'concrete', csi: '07 26 00' },
  ],
};

const stairs: Assembly = {
  id: 'outdoor.stairs',
  version: 1,
  label: 'Exterior stairs',
  subject: 'outdoor',
  params: {},
  lines: [
    {
      item: 'stairs.exterior',
      label: 'Exterior stair flight',
      unit: 'ea',
      formula: '1',
      rounding: 'none',
      confidence: 'preliminary-engineering',
      engineering: { reason: 'Stringers, landings and guards are designed for the actual rise and loads.', checklistItem: 'Stair and guard design' },
      trade: 'stairs',
      csi: '05 51 00',
    },
  ],
};

const EN_ROOF: Engineering = { reason: 'Roof framing, its supports and uplift connections depend on spans and wind loads.', checklistItem: 'Roof structural design (wind uplift)' };
const roofFlat: Assembly = {
  id: 'outdoor.roof-flat',
  version: 1,
  label: 'Low-slope roof',
  subject: 'outdoor',
  params: { pitch_in12: p(0.25, 'in per 12 in', 'Roof slope (check the minimum slope for the covering in the code pack)'), waste_roofing: waste(0.1, 'roofing') },
  lines: [
    { item: 'roofing.area', label: 'Roof area (with slope)', unit: 'sf', formula: 'A*sqrt(1 + (pitch_in12/12)^2)', rounding: 'none', confidence: 'measured', trade: 'roofing', csi: '07 50 00' },
    { item: 'roofing.membrane', label: 'Roof membrane', unit: 'sf', formula: 'A*sqrt(1 + (pitch_in12/12)^2)', waste: 'waste_roofing', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 54 00' },
    { item: 'roofing.edge-trim', label: 'Roof edge trim', unit: 'lf', formula: '2*(long + short)', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 62 00' },
    { item: 'structure.roof-framing', label: 'Roof framing (plan area to frame)', unit: 'sf', formula: 'A', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_ROOF, trade: 'framing', csi: '06 10 00' },
  ],
};
const roofGable: Assembly = {
  id: 'outdoor.roof-gable',
  version: 1,
  label: 'Gable roof (ridge along the longer side)',
  subject: 'outdoor',
  params: { pitch_in12: p(4, 'in per 12 in', 'Roof pitch'), waste_roofing: waste(0.1, 'roofing'), waste_underlayment: waste(0.1, 'underlayment') },
  lines: [
    { item: 'roofing.area', label: 'Roof area (with slope)', unit: 'sf', formula: 'A*sqrt(1 + (pitch_in12/12)^2)', rounding: 'none', confidence: 'measured', trade: 'roofing', csi: '07 30 00' },
    { item: 'roofing.underlayment', label: 'Roof underlayment', unit: 'sf', formula: 'A*sqrt(1 + (pitch_in12/12)^2)', waste: 'waste_underlayment', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 30 00' },
    { item: 'roofing.covering', label: 'Roof covering', unit: 'sf', formula: 'A*sqrt(1 + (pitch_in12/12)^2)', waste: 'waste_roofing', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 30 00' },
    { item: 'roofing.eave-trim', label: 'Eave drip edge', unit: 'lf', formula: '2*long', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 62 00' },
    { item: 'roofing.rake-trim', label: 'Rake trim', unit: 'lf', formula: '2*short*sqrt(1 + (pitch_in12/12)^2)', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 62 00' },
    { item: 'roofing.ridge-cap', label: 'Ridge cap', unit: 'lf', formula: 'long', rounding: 'ceil', confidence: 'measured', trade: 'roofing', csi: '07 30 00' },
    { item: 'structure.roof-framing', label: 'Roof framing (plan area to frame)', unit: 'sf', formula: 'A', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_ROOF, trade: 'framing', csi: '06 10 00' },
  ],
};

const bathroom: Assembly = {
  id: 'room.bathroom',
  version: 1,
  label: 'Bathroom: tile, backer board, waterproofing and fixtures',
  subject: 'room',
  params: {
    wallTileHeight_in: p(48, 'in', 'Wall tile height around the room'),
    waste_tile: waste(0.1, 'tile'),
    waste_backer: waste(0.1, 'backer board'),
    waste_membrane: waste(0.1, 'waterproofing'),
  },
  lines: [
    { item: 'tile.floor', label: 'Floor tile', unit: 'sf', formula: 'A', waste: 'waste_tile', rounding: 'ceil', confidence: 'measured', trade: 'tile', csi: '09 30 00' },
    {
      item: 'tile.wall',
      label: 'Wall tile',
      unit: 'sf',
      formula: 'P*wallTileHeight_in/12',
      waste: 'waste_tile',
      rounding: 'ceil',
      confidence: 'measured',
      assumptions: ['Tiled to the set height all round; door openings are not deducted.'],
      trade: 'tile',
      csi: '09 30 00',
    },
    { item: 'tile.backer-board', label: 'Cement backer board (floor and tiled walls)', unit: 'sf', formula: 'A + P*wallTileHeight_in/12', waste: 'waste_backer', rounding: 'ceil', confidence: 'measured', trade: 'tile', csi: '09 28 13' },
    { item: 'waterproofing.membrane', label: 'Waterproofing membrane (floor and tiled walls)', unit: 'sf', formula: 'A + P*wallTileHeight_in/12', waste: 'waste_membrane', rounding: 'ceil', confidence: 'measured', trade: 'tile', csi: '09 30 00' },
    { item: 'fixture.toilet', label: 'Toilet', unit: 'ea', formula: 'nToilet', when: 'nToilet', rounding: 'none', confidence: 'measured', trade: 'plumbing', csi: '22 40 00' },
    { item: 'fixture.shower', label: 'Shower', unit: 'ea', formula: 'nShower', when: 'nShower', rounding: 'none', confidence: 'measured', trade: 'plumbing', csi: '22 40 00' },
    { item: 'fixture.bathtub', label: 'Bathtub', unit: 'ea', formula: 'nBathtub', when: 'nBathtub', rounding: 'none', confidence: 'measured', trade: 'plumbing', csi: '22 40 00' },
    { item: 'fixture.vanity', label: 'Vanity', unit: 'ea', formula: 'nVanity', when: 'nVanity', rounding: 'none', confidence: 'measured', trade: 'plumbing', csi: '22 40 00' },
  ],
};

export const ASSEMBLIES = {
  containerBox,
  containerInteriorFinish,
  containerFloor,
  containerExterior,
  wallInterior: studWall('wall.interior.wood-2x4-16oc', 'Interior wall: 2×4 wood studs at 16 in, gypsum board both sides', 16, {
    stud: 'framing.stud-2x4',
    studLabel: '2×4 studs',
    plate: 'framing.plate-2x4',
    plateLabel: '2×4 plates',
    plates: 3,
  }),
  wallPartition: studWall('wall.partition.steel-stud-24oc', 'Partition: steel studs at 24 in, gypsum board both sides', 24, {
    stud: 'framing.stud-steel',
    studLabel: 'Steel studs',
    plate: 'framing.track-steel',
    plateLabel: 'Steel track',
    plates: 2,
  }),
  openingCount,
  openingCut,
  windowInstall,
  doorInstall,
  wallRemoval,
  deck,
  patio,
  stairs,
  roofFlat,
  roofGable,
  bathroom,
} satisfies Record<string, Assembly>;

export const ASSEMBLY_LIST: Assembly[] = Object.values(ASSEMBLIES);
export const assemblyById = (id: string): Assembly | undefined => ASSEMBLY_LIST.find((a) => a.id === id);
