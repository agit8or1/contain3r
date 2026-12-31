/**
 * Assembly library, version 2 (MATERIAL-ESTIMATING.md §2 and §9, ROADMAP T1).
 *
 * An assembly is a versioned recipe bound to one kind of fact subject and filling one SLOT
 * (for example 'wall.interior'). A design chooses an assembly per slot, project-wide or per item,
 * may override any parameter, and may bring its own custom assemblies (TakeoffSettings in the
 * design file). Each line is a formula over the subject's measured facts and the assembly's
 * parameters, evaluated by the sandboxed evaluator in expr.ts.
 *
 * Rules (CLAUDE.md, MATERIAL-ESTIMATING.md §1):
 * - Quantities only. No prices.
 * - No hidden industry constants: every parameter carries a source. Defaults without a published
 *   source are tagged "contain3r default — verify".
 * - A parameter whose default is null is a MISSING SPECIFICATION: the lines that need it are gaps
 *   until the project supplies a value (e.g. the corrugation factor of the container profile).
 * - Conversions between dimensions (square feet → sheets or gallons, linear feet → tubes or
 *   pieces) are left to the purchase step, which uses the chosen product's sourced coverage.
 *   Paint is therefore taken off as coverage area (sf × coats), grout and thin-set as tiled area.
 * - Anything a licensed professional must size is `preliminary-engineering`, with the reason and
 *   the checklist item that clears it. Nothing engineering-dependent is given a size here.
 */
import { FACE_SIDES } from '@contain3r/model/v4';
import type { Assembly, AssemblyLine, Engineering, ParamDef, SubjectKind } from '@contain3r/model/v4';

export type { Assembly, AssemblyLine, Confidence, Engineering, ParamDef, SubjectKind } from '@contain3r/model/v4';

export const DEFAULT_SOURCE = 'contain3r default — verify (no published source; set it from your specification or the manufacturer’s instructions)';
export const MISSING_SOURCE = 'missing specification — enter it from the product data or the drawings';
const p = (value: number | null, unit: string, label: string, source = value === null ? MISSING_SOURCE : DEFAULT_SOURCE): ParamDef => ({ value, unit, label, source });
const waste = (v: number, what: string) => p(v, 'fraction', `Waste allowance, ${what}`);

type Line = AssemblyLine;
const L = (item: string, label: string, unit: Line['unit'], formula: string, trade: string, csi: string, more: Partial<Line> = {}): Line => ({
  item,
  label,
  unit,
  formula,
  rounding: unit === 'ea' || unit === 'sf' || unit === 'lf' || unit === 'bf' ? 'ceil' : 'none',
  confidence: 'measured',
  trade,
  csi,
  ...more,
});
const G = (item: string, label: string, unit: Line['unit'], gap: string, trade: string, csi: string, more: Partial<Line> = {}): Line => ({
  item,
  label,
  unit,
  gap,
  rounding: 'none',
  confidence: 'derived',
  trade,
  csi,
  ...more,
});
const A = (id: string, slot: string, subject: SubjectKind, label: string, params: Record<string, ParamDef>, lines: Line[]): Assembly => ({ id, version: 2, slot, subject, label, params, lines });

/* ------------------------------------------------------------------ shared pieces */

export const DRYWALL_RATIOS = {
  screwsPerSf: p(1, 'ea/sf', 'Drywall screws per square foot of board'),
  tapePerSf: p(0.37, 'lf/sf', 'Joint tape per square foot of board'),
  compoundPerSf: p(0.01, 'gal/sf', 'Joint compound per square foot of board'),
};
export const PAINT = { primerCoats: p(1, 'coats', 'Primer coats'), paintCoats: p(2, 'coats', 'Finish paint coats') };
export const finishLines = (area: string): Line[] => [
  L('fastener.drywall-screw', 'Drywall screws', 'ea', `${area}*screwsPerSf`, 'drywall', '09 29 00', { confidence: 'derived' }),
  L('drywall.joint-tape', 'Drywall joint tape', 'lf', `${area}*tapePerSf`, 'drywall', '09 29 00', { confidence: 'derived' }),
  L('drywall.joint-compound', 'Drywall joint compound', 'gal', `${area}*compoundPerSf`, 'drywall', '09 29 00', { confidence: 'derived' }),
  L('paint.primer-interior', 'Interior primer (coverage area: sf × coats)', 'sf', `${area}*primerCoats`, 'painting', '09 91 23', {
    assumptions: ['Gallons come from the chosen primer’s spread rate at purchase.'],
  }),
  L('paint.interior', 'Interior paint (coverage area: sf × coats)', 'sf', `${area}*paintCoats`, 'painting', '09 91 23', {
    assumptions: ['Gallons come from the chosen paint’s spread rate at purchase.'],
  }),
];
export const trimLines = (run: string): Line[] => [
  L('trim.baseboard', 'Baseboard', 'lf', run, 'finish carpentry', '06 22 00', { waste: 'waste_trim', when: 'baseboard' }),
  L('trim.crown', 'Crown moulding', 'lf', run, 'finish carpentry', '06 22 00', { waste: 'waste_trim', when: 'crown' }),
  L('sealant.caulk-interior', 'Paintable caulk at trim', 'lf', `${run}*(baseboard + crown)`, 'painting', '07 92 00', { when: 'baseboard + crown', confidence: 'derived' }),
];
export const TRIM = { baseboard: p(1, 'yes = 1', 'Baseboard'), crown: p(0, 'yes = 1', 'Crown moulding'), waste_trim: waste(0.1, 'trim') };

const tileLines = (area: string, where: string): Line[] => [
  L('tile.grout', `Grout (tiled area${where})`, 'sf', area, 'tile', '09 30 00', { assumptions: ['Pounds come from the grout chart for the chosen tile size and joint width at purchase.'] }),
  L('tile.thinset', `Thin-set mortar (tiled area${where})`, 'sf', area, 'tile', '09 30 00', { assumptions: ['Bags come from the mortar’s coverage for the chosen trowel notch at purchase.'] }),
];

const EN_ROOF: Engineering = { reason: 'Roof framing, its supports and uplift connections depend on spans and wind loads.', checklistItem: 'Roof structural design (wind uplift)' };
const EN_DECK: Engineering = { reason: 'Joist, beam, ledger, post and footing sizes depend on spans, loads and soil.', checklistItem: 'Deck or porch structural design' };
const EN_REMOVAL: Engineering = {
  reason: 'Removing container wall panels interrupts the structure; beam, posts, connections and welds are sized by a licensed engineer.',
  checklistItem: 'Engineer’s wall-removal reinforcement detail',
};
export const FASTENER_GAP = 'Missing specification: fastener type, size and spacing come from the product approval or installation instructions of the chosen product.';

/* ------------------------------------------------------------------ containers */

const containerBox = A('container.box', 'container.box', 'container', 'Shipping container', {}, [L('container.{spec}', '{specLabel}', 'ea', '1', 'containers', '13 34 00', { rounding: 'none' })]);

function interiorFinish(id: string, label: string, insulation: Line, extra: Record<string, ParamDef>): Assembly {
  return A(
    id,
    'container.interior',
    'container',
    label,
    {
      furringSpacing_in: p(24, 'in', 'Furring strip spacing'),
      furringFastenerSpacing_in: p(16, 'in', 'Fastener spacing along each furring strip'),
      ...extra,
      waste_furring: waste(0.1, 'furring'),
      waste_drywall: waste(0.1, 'drywall'),
      ...DRYWALL_RATIOS,
      ...PAINT,
      ...TRIM,
    },
    [
      L('framing.furring-strip', 'Furring strips (walls and ceiling)', 'lf', '(wallNet + ceiling)/(furringSpacing_in/12)', 'framing', '06 10 00', { waste: 'waste_furring', confidence: 'derived' }),
      L('fastener.furring-screw', 'Self-drilling screws, furring to container', 'ea', '(wallNet + ceiling)/(furringSpacing_in/12)*12/furringFastenerSpacing_in', 'framing', '06 05 23', { confidence: 'derived' }),
      L('adhesive.construction', 'Construction adhesive bead (furring strips)', 'lf', '(wallNet + ceiling)/(furringSpacing_in/12)', 'framing', '06 05 23', {
        confidence: 'derived',
        assumptions: ['One bead under each strip. Tubes come from the adhesive’s bead yield at purchase.'],
      }),
      insulation,
      L('drywall.gypsum-board', 'Gypsum board (walls and ceiling)', 'sf', 'wallNet + ceiling', 'drywall', '09 29 00', { waste: 'waste_drywall' }),
      ...finishLines('(wallNet + ceiling)'),
      ...trimLines('(perimeterNet - doorWidth)'),
    ],
  );
}
const containerInteriorFoam = interiorFinish(
  'container.interior-finish',
  'Container interior: furring, closed-cell spray foam, drywall, paint, trim',
  L('insulation.spray-foam', 'Spray foam insulation (walls and ceiling)', 'bf', '(wallNet + ceiling)*foamThickness_in', 'insulation', '07 21 19', {
    waste: 'waste_foam',
    confidence: 'allowance',
    assumptions: ['No insulation design is entered: spray foam at this thickness is a starting assumption, not a choice of yours or a measured layer.', 'Kits come from the product data sheet’s yield at purchase. Check the R-value against the code pack.'],
  }),
  { foamThickness_in: p(2, 'in', 'Spray foam thickness (check the R-value against the code pack)'), waste_foam: waste(0.1, 'spray foam') },
);
const containerInteriorBoard = interiorFinish(
  'container.interior-rigid-board',
  'Container interior: furring, rigid foam board, drywall, paint, trim',
  L('insulation.rigid-board', 'Rigid foam board insulation (walls and ceiling)', 'sf', '(wallNet + ceiling)*layers', 'insulation', '07 21 13', {
    waste: 'waste_board',
    confidence: 'allowance',
    assumptions: ['No insulation design is entered: the number of layers is a starting assumption.', 'Board thickness and R-value come from the chosen product; check them against the code pack.'],
  }),
  { layers: p(1, 'layers', 'Layers of board'), waste_board: waste(0.1, 'foam board') },
);

const containerFloor = A(
  'container.floor',
  'container.floor',
  'container',
  'Container floor: underlayment and finish flooring',
  { waste_underlayment: waste(0.05, 'underlayment'), waste_flooring: waste(0.1, 'flooring'), adhesive: p(0, 'yes = 1', 'Glue-down flooring') },
  [
    L('flooring.underlayment', 'Floor underlayment', 'sf', 'floor', 'flooring', '09 60 00', {
      waste: 'waste_underlayment',
      assumptions: ['The factory plywood floor is kept and sealed. Replacing it is a separate decision (MATERIAL-ESTIMATING §4.8).'],
    }),
    L('flooring.finish', 'Finish flooring', 'sf', 'floor', 'flooring', '09 60 00', { waste: 'waste_flooring', assumptions: ['Cartons come from the chosen flooring’s coverage per carton at purchase.'] }),
    L('adhesive.flooring', 'Flooring adhesive (glued area)', 'sf', 'floor', 'flooring', '09 60 00', { when: 'adhesive' }),
    L('flooring.transition', 'Floor transition strips at doors', 'lf', 'doorWidth', 'flooring', '09 60 00', { when: 'doorWidth' }),
  ],
);

/**
 * Floor systems by floor finish (the finish chosen for a container's floor or a room's floor).
 * Each system has its own item keys, so each floor type gets its own product and price. Areas
 * and lengths only: cartons, rolls and bags come from the chosen product's coverage at purchase.
 * Waste allowances are contain3r defaults — set them from the product and the layout.
 */
export interface FloorSystem {
  id: string;
  label: string;
}
export const FLOOR_SYSTEMS: readonly FloorSystem[] = [
  { id: 'vinyl-plank', label: 'Vinyl plank' },
  { id: 'laminate', label: 'Laminate' },
  { id: 'hardwood', label: 'Hardwood' },
  { id: 'tile-ceramic', label: 'Ceramic tile' },
  { id: 'tile-porcelain', label: 'Porcelain tile' },
  { id: 'carpet', label: 'Carpet' },
  { id: 'rubber', label: 'Rubber' },
  { id: 'concrete-floor', label: 'Concrete topping' },
  { id: 'sealed-plywood', label: 'Sealed plywood (factory floor)' },
];
/** Floor finish id (finish catalog) → floor system; finishes not listed use the generic floor. */
export const FLOOR_SYSTEM_OF: Readonly<Record<string, string>> = {
  'vinyl-plank': 'vinyl-plank',
  laminate: 'laminate',
  hardwood: 'hardwood',
  'tile-ceramic': 'tile-ceramic',
  'tile-porcelain': 'tile-porcelain',
  'tile-square': 'tile-ceramic',
  carpet: 'carpet',
  rubber: 'rubber',
  'concrete-floor': 'concrete-floor',
  concrete: 'concrete-floor',
  plywood: 'sealed-plywood',
  osb: 'sealed-plywood',
};

const transition = (doors: string): Line =>
  L('flooring.transition', 'Floor transition strips at doors', 'lf', doors, 'flooring', '09 60 00', { when: doors });

/** The lines of one floor system over an area, a perimeter and a door width (fact names). */
function floorSystemLines(sys: string, area: string, perim: string, doors: string): { params: Record<string, ParamDef>; lines: Line[] } {
  const under = (label: string, assumption: string): Line =>
    L('flooring.underlayment', label, 'sf', area, 'flooring', '09 60 00', { waste: 'waste_underlayment', when: 'underlayment', assumptions: [assumption] });
  const uParams = (on: number) => ({ underlayment: p(on, 'yes = 1', 'Separate underlayment'), waste_underlayment: waste(0.05, 'underlayment') });
  switch (sys) {
    case 'vinyl-plank':
      return {
        params: { waste_flooring: waste(0.1, 'vinyl plank'), ...uParams(0) },
        lines: [
          L('flooring.vinyl-plank', 'Vinyl plank flooring', 'sf', area, 'flooring', '09 65 00', { waste: 'waste_flooring', assumptions: ['Floating click plank over the factory plywood; cartons from the chosen plank’s coverage at purchase.'] }),
          under('Underlayment under vinyl plank', 'Off by default: many planks have an attached pad. Turn it on when the product requires one.'),
          transition(doors),
        ],
      };
    case 'laminate':
      return {
        params: { waste_flooring: waste(0.1, 'laminate'), ...uParams(1) },
        lines: [
          L('flooring.laminate', 'Laminate flooring', 'sf', area, 'flooring', '09 62 00', { waste: 'waste_flooring', assumptions: ['Floating floor; leave the expansion gap the manufacturer states at walls.'] }),
          under('Foam underlayment under laminate', 'Foam or combination underlayment as the laminate maker specifies.'),
          transition(doors),
        ],
      };
    case 'hardwood':
      return {
        params: { waste_flooring: waste(0.1, 'hardwood'), ...uParams(1) },
        lines: [
          L('flooring.hardwood', 'Hardwood flooring', 'sf', area, 'flooring', '09 64 00', { waste: 'waste_flooring', assumptions: ['Acclimatise the wood before installation; waste depends on board lengths and the pattern.'] }),
          under('Underlayment under hardwood (felt or paper)', 'Moisture-retarder underlayment as the flooring maker specifies.'),
          G('fastener.flooring', 'Flooring cleats, staples or adhesive', 'ea', FASTENER_GAP, 'flooring', '09 64 00'),
          transition(doors),
        ],
      };
    case 'tile-ceramic':
    case 'tile-porcelain': {
      const porcelain = sys === 'tile-porcelain';
      return {
        params: { waste_tile: waste(0.1, 'tile'), backer: p(1, 'yes = 1', 'Cement backer board or uncoupling membrane over the plywood'), waste_backer: waste(0.1, 'backer board') },
        lines: [
          L(porcelain ? 'tile.floor-porcelain' : 'tile.floor', porcelain ? 'Porcelain floor tile' : 'Ceramic floor tile', 'sf', area, 'tile', '09 30 00', { waste: 'waste_tile', assumptions: ['Boxes from the chosen tile’s coverage at purchase; large formats and diagonal layouts need more waste.'] }),
          ...tileLines(area, ', floor'),
          L('tile.backer-board', 'Cement backer board (tiled floor)', 'sf', area, 'tile', '09 28 13', { waste: 'waste_backer', when: 'backer', assumptions: ['Tile over a container’s plywood floor needs a backer or uncoupling layer; check the tile maker’s requirements and floor deflection.'] }),
          transition(doors),
        ],
      };
    }
    case 'carpet':
      return {
        params: { waste_flooring: waste(0.1, 'carpet'), waste_pad: waste(0.05, 'carpet pad') },
        lines: [
          L('flooring.carpet', 'Carpet', 'sf', area, 'flooring', '09 68 00', { waste: 'waste_flooring', assumptions: ['Roll width and seam placement decide the real waste: check with a seam plan.'] }),
          L('flooring.carpet-pad', 'Carpet pad', 'sf', area, 'flooring', '09 68 00', { waste: 'waste_pad' }),
          L('flooring.tack-strip', 'Carpet tack strip (room perimeter)', 'lf', perim, 'flooring', '09 68 00', { assumptions: ['Along the walls; not across doorways (those take transitions).'] }),
          transition(doors),
        ],
      };
    case 'rubber':
      return {
        params: { waste_flooring: waste(0.1, 'rubber flooring') },
        lines: [
          L('flooring.rubber', 'Rubber flooring', 'sf', area, 'flooring', '09 65 00', { waste: 'waste_flooring' }),
          L('adhesive.flooring', 'Flooring adhesive (glued area)', 'sf', area, 'flooring', '09 65 00'),
          transition(doors),
        ],
      };
    case 'concrete-floor':
      return {
        params: { waste_flooring: waste(0.05, 'topping') },
        lines: [
          L('flooring.concrete-topping', 'Cementitious floor topping (area)', 'sf', area, 'flooring', '03 54 00', {
            waste: 'waste_flooring',
            assumptions: ['A thin cementitious topping or overlay; bags from its coverage at the chosen thickness at purchase.', 'Adds weight to the container floor: check the floor and cross members can carry it.'],
          }),
          L('coating.floor-sealer', 'Concrete floor sealer (coverage area)', 'sf', `${area}*coats`, 'flooring', '09 67 00', { assumptions: ['Gallons from the sealer’s coverage at purchase.'] }),
        ],
      };
    case 'sealed-plywood':
      return {
        params: {},
        lines: [L('coating.floor-sealer', 'Floor sealer on the plywood (coverage area)', 'sf', `${area}*coats`, 'flooring', '09 67 00', { assumptions: ['The factory floor is kept; its treatment must be sealed or covered (MATERIAL-ESTIMATING §4.8). Gallons from the sealer’s coverage at purchase.'] })],
      };
    default:
      throw new Error(`unknown floor system ${sys}`);
  }
}

const floorAssembly = (subject: 'container' | 'room', sys: FloorSystem): Assembly => {
  const [slot, area, perim, doors] = subject === 'container' ? ['container.floor', 'floor', 'perimeterNet', 'doorWidth'] : ['room.floor', 'A', 'P', 'doorWidth'];
  const { params, lines } = floorSystemLines(sys.id, area, perim, doors);
  const coats: Record<string, ParamDef> = lines.some((l) => l.formula?.includes('coats')) ? { coats: p(2, 'coats', 'Coats of sealer') } : {};
  return A(`${slot}.${sys.id}`, slot, subject, `${subject === 'container' ? 'Container' : 'Room'} floor: ${sys.label.toLowerCase()}`, { ...params, ...coats }, lines);
};
const FLOOR_ASSEMBLIES: Assembly[] = FLOOR_SYSTEMS.flatMap((sys) => [floorAssembly('container', sys), floorAssembly('room', sys)]);

/** The floor assembly for a finish (null: the slot's default, the generic floor). */
export function floorAssemblyFor(subject: 'container' | 'room', finishId: string | undefined): string | null {
  const sys = finishId ? FLOOR_SYSTEM_OF[finishId] : undefined;
  return sys ? `${subject === 'container' ? 'container.floor' : 'room.floor'}.${sys}` : null;
}

const roomFloor = A(
  'room.floor',
  'room.floor',
  'room',
  'Room floor: underlayment and finish flooring',
  { waste_underlayment: waste(0.05, 'underlayment'), waste_flooring: waste(0.1, 'flooring') },
  [
    L('flooring.underlayment', 'Floor underlayment', 'sf', 'A', 'flooring', '09 60 00', { waste: 'waste_underlayment' }),
    L('flooring.finish', 'Finish flooring', 'sf', 'A', 'flooring', '09 60 00', { waste: 'waste_flooring' }),
    transition('doorWidth'),
  ],
);

const containerExterior = A(
  'container.exterior',
  'container.exterior',
  'container',
  'Container exterior: skin, coatings, roof seams and drainage',
  {
    corrugationFactor: p(null, '× flat area', 'Wall corrugation surface factor (from the container profile drawing)'),
    roofFactor: p(null, '× flat area', 'Roof surface factor (from the container profile drawing)'),
    coats: p(2, 'coats', 'Exterior topcoats'),
  },
  [
    L('container.skin-walls', 'Exposed exterior wall skin (flat projected area, net of openings)', 'sf', 'skinWalls', 'exterior', '09 96 00', {
      rounding: 'none',
      assumptions: ['Faces against another container on the same level are not exposed.'],
    }),
    L('container.skin-roof', 'Exposed container roof (flat projected area)', 'sf', 'skinRoof', 'roofing', '07 50 00', { rounding: 'none', when: 'skinRoof', assumptions: ['Roof area under a container on the level above is not exposed.'] }),
    L('coating.exterior-primer', 'Exterior primer, walls (coverage area)', 'sf', 'skinWalls*corrugationFactor', 'exterior', '09 96 00', { when: 'coatWalls' }),
    L('coating.exterior', 'Exterior coating, walls (coverage area: sf × coats)', 'sf', 'skinWalls*corrugationFactor*coats', 'exterior', '09 96 00', { when: 'coatWalls' }),
    L('coating.roof', 'Roof coating (coverage area)', 'sf', 'skinRoof*roofFactor', 'roofing', '07 56 00', { when: 'skinRoof*coatRoof' }),
    L('sealant.roof-seam', 'Roof seam sealing between adjacent containers', 'lf', 'roofSeam', 'roofing', '07 92 00', { when: 'roofSeam', assumptions: ['Half of each shared roof edge is counted on each container.'] }),
    G('roofing.container-drainage', 'Container roof slope and drainage', 'ea', 'Missing design: container roofs are nearly flat; slope, drainage and any covering need a design and code screening (Quantities → Roofing and drainage).', 'roofing', '07 71 00', {
      when: 'skinRoof*(1 - roofDesign)',
    }),
  ],
);

const containerAnchors = A('container.anchors', 'container.anchors', 'container', 'Container foundation anchors', {}, [
  L('structure.container-anchor', 'Foundation anchor points (corner castings bearing on the foundation)', 'ea', '4*onGround', 'foundations', '03 15 19', {
    when: 'onGround*(1 - foundationDesign)',
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: { reason: 'The anchor type, embedment and the foundation itself depend on soil, wind and flood loads.', checklistItem: 'Foundation and anchorage design' },
  }),
]);

/* ------------------------------------------------------------------ interior walls */

function studWall(id: string, slot: string, label: string, spacing: number, f: { stud: string; studLabel: string; plate: string; plateLabel: string; plates: number; csi: string }): Assembly {
  return A(
    id,
    slot,
    'wall',
    label,
    {
      studSpacing_in: p(spacing, 'in', 'Stud spacing'),
      plates: p(f.plates, 'ea', f.plates === 3 ? 'Plates (one bottom, two top)' : 'Tracks (top and bottom)'),
      headerBearing_in: p(3, 'in', 'Header length beyond the opening width (both ends)'),
      anchorSpacing_in: p(24, 'in', 'Bottom plate/track fastener spacing'),
      drywallSides: p(2, 'ea', 'Sides with gypsum board'),
      soundBatts: p(0, 'yes = 1', 'Sound insulation batts in the cavity'),
      defaultHeight_ft: p(8, 'ft', 'Wall height where no container contains the wall'),
      waste_framing: waste(0.1, 'framing'),
      waste_drywall: waste(0.1, 'drywall'),
      waste_batts: waste(0.05, 'batts'),
      ...DRYWALL_RATIOS,
      ...PAINT,
      ...TRIM,
    },
    [
      L(f.stud, f.studLabel, 'ea', 'studs', 'framing', f.csi, {
        waste: 'waste_framing',
        confidence: 'derived',
        assumptions: ['Counted on the framing drawn for the wall: two studs beside each side of an opening, none in the pocket of a pocket door.', 'No corner or intersection studs: add them where walls meet.'],
      }),
      L(f.plate, f.plateLabel, 'lf', 'plates*L', 'framing', f.csi, { waste: 'waste_framing', confidence: 'derived' }),
      L('fastener.plate-anchor', 'Bottom plate/track fasteners', 'ea', 'ceil(L*12/anchorSpacing_in) + 1', 'framing', '06 05 23', { confidence: 'derived' }),
      L('framing.header', 'Opening headers (non-load-bearing)', 'lf', 'openingWidth + pocketWidth + nOpenings*headerBearing_in/12', 'framing', '06 11 00', {
        when: 'nOpenings',
        rounding: 'none',
        confidence: 'derived',
        assumptions: ['Non-load-bearing partition. A load-bearing wall needs an engineered header.'],
      }),
      L('drywall.gypsum-board', 'Gypsum board', 'sf', 'drywallSides*(L*H - openingArea)', 'drywall', '09 29 00', { waste: 'waste_drywall' }),
      L('insulation.batt', 'Sound insulation batts', 'sf', 'L*H - openingArea', 'insulation', '07 21 16', { when: 'soundBatts', waste: 'waste_batts' }),
      ...finishLines('drywallSides*(L*H - openingArea)'),
      ...trimLines('drywallSides*(L - doorWidth)'),
    ],
  );
}
const wallInterior = studWall('wall.interior.wood-2x4-16oc', 'wall.interior', 'Interior wall: 2×4 wood studs at 16 in, gypsum board both sides', 16, {
  stud: 'framing.stud-2x4',
  studLabel: '2×4 studs',
  plate: 'framing.plate-2x4',
  plateLabel: '2×4 plates',
  plates: 3,
  csi: '06 11 00',
});
const wallInteriorSteel = studWall('wall.interior.steel-stud-16oc', 'wall.interior', 'Interior wall: steel studs at 16 in, gypsum board both sides', 16, {
  stud: 'framing.stud-steel',
  studLabel: 'Steel studs',
  plate: 'framing.track-steel',
  plateLabel: 'Steel track',
  plates: 2,
  csi: '09 22 16',
});
const wallPartition = studWall('wall.partition.steel-stud-24oc', 'wall.partition', 'Partition: steel studs at 24 in, gypsum board both sides', 24, {
  stud: 'framing.stud-steel',
  studLabel: 'Steel studs',
  plate: 'framing.track-steel',
  plateLabel: 'Steel track',
  plates: 2,
  csi: '09 22 16',
});

/* ------------------------------------------------------------------ openings */

const openingUnit = A('opening.unit', 'opening.unit', 'opening', 'Door or window unit', {}, [L('opening.{unit}', '{unitLabel}', 'ea', '1', 'openings', '08 00 00', { rounding: 'none' })]);

const openingCut = A('opening.container-cut', 'opening.cut', 'opening', 'Opening cut in a container wall', {}, [
  L('container.panel-removed', 'Corrugated panel removed', 'sf', 'cutArea', 'steel', '05 50 00', {
    rounding: 'none',
    assumptions: ['In a wall shared with a touching container both steel walls are cut (panels = 2).', 'Steel a wall removal or an earlier overlapping opening already removed is not counted again.'],
  }),
  L('steel.cut-perimeter', 'Cut perimeter (cutting and labour basis)', 'lf', 'cutLen', 'steel', '05 50 00', {
    rounding: 'none',
    assumptions: ['All four edges of each panel are cut, less any edge an overlapping cut already made. Cut length is not weld length: welds come from the connection details.'],
  }),
  L('steel.opening-frame', 'Steel opening frame', 'lf', '2*(w + h)*panels', 'steel', '05 50 00', {
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: { reason: 'The frame section, welds and any lintel are sized by a licensed engineer.', checklistItem: 'Engineer’s opening reinforcement detail' },
  }),
]);

const OPENING_TRIM = { flashingLap_in: p(9, 'in', 'Flashing tape lap at each corner'), exteriorTrim: p(1, 'yes = 1', 'Exterior trim around the opening'), waste_trim: waste(0.1, 'trim') };

const windowInstall = A('opening.window.install', 'opening.window', 'opening', 'Window installation', OPENING_TRIM, [
  L('flashing.tape', 'Flashing tape', 'lf', '2*(w + h) + 4*flashingLap_in/12', 'openings', '07 65 00', { confidence: 'derived', when: '1 - sealDesign', assumptions: ['Sill, both jambs and head, lapped at four corners.'] }),
  L('sealant.exterior', 'Exterior sealant joint', 'lf', '2*(w + h)', 'openings', '07 92 00', { when: '1 - sealDesign' }),
  L('sealant.interior-air-seal', 'Interior air seal (low-expansion foam)', 'lf', '2*(w + h)', 'openings', '07 92 00', { when: '1 - sealDesign' }),
  L('trim.casing', 'Interior casing', 'lf', '2*(w + h)', 'finish carpentry', '06 20 00', { waste: 'waste_trim' }),
  L('trim.exterior', 'Exterior trim', 'lf', '2*(w + h)', 'exterior', '06 20 00', { waste: 'waste_trim', when: 'exteriorTrim*exterior' }),
  G('fastener.window-install', 'Window installation fasteners', 'ea', FASTENER_GAP, 'openings', '08 50 00'),
]);

const doorInstall = A('opening.door.install', 'opening.door', 'opening', 'Door installation', OPENING_TRIM, [
  L('flashing.tape', 'Flashing tape (jambs and head)', 'lf', 'w + 2*h + 2*flashingLap_in/12', 'openings', '07 65 00', { when: 'exterior*(1 - sealDesign)', confidence: 'derived' }),
  L('flashing.sill-pan', 'Door sill pan', 'lf', 'w', 'openings', '07 65 00', { when: 'exterior*(1 - sealDesign)', rounding: 'none' }),
  L('sealant.exterior', 'Exterior sealant joint', 'lf', 'w + 2*h', 'openings', '07 92 00', { when: 'exterior*(1 - sealDesign)' }),
  L('trim.casing', 'Door casing', 'lf', 'casingSides*(w + 2*h)', 'finish carpentry', '06 20 00', {
    waste: 'waste_trim',
    assumptions: ['Casing on the inside face of a container door, on both faces of an interior-wall door.'],
  }),
  L('trim.exterior', 'Exterior trim', 'lf', 'w + 2*h', 'exterior', '06 20 00', { waste: 'waste_trim', when: 'exteriorTrim*exterior' }),
  G('fastener.door-install', 'Door installation fasteners', 'ea', FASTENER_GAP, 'openings', '08 10 00'),
]);

/** a section of wall cut out and left open: its edges are finished, nothing is hung in it */
const cutoutFinish = A('opening.cutout.finish', 'opening.cutout', 'opening', 'Cut-out edges', OPENING_TRIM, [
  L('trim.casing', 'Casing round a cut-out', 'lf', 'casingSides*(w + 2*h)', 'finish carpentry', '06 20 00', { waste: 'waste_trim' }),
  L('trim.exterior', 'Exterior trim', 'lf', 'w + 2*h', 'exterior', '06 20 00', { waste: 'waste_trim', when: 'exteriorTrim*exterior' }),
]);

const doorHardware = A(
  'opening.door.hardware',
  'opening.hardware',
  'opening',
  'Door hardware',
  {
    hingesPerLeaf: p(3, 'ea', 'Hinges per door leaf'),
    weatherstrip: p(1, 'yes = 1', 'Weatherstripping and threshold on exterior doors'),
  },
  [
    L('hardware.hinge', 'Door hinges', 'ea', 'leaves*hingesPerLeaf', 'openings', '08 71 00', { when: 'leaves', confidence: 'derived', assumptions: ['Not needed when the door is supplied pre-hung with hinges.'] }),
    L('hardware.lockset', 'Lockset or passage set', 'ea', '1', 'openings', '08 71 00', { when: 'leaves', rounding: 'none' }),
    L('hardware.flush-bolt', 'Flush bolts (inactive leaf)', 'ea', 'leaves - 1', 'openings', '08 71 00', { when: 'leaves - 1', rounding: 'none' }),
    L('hardware.door-stop', 'Door stop', 'ea', 'leaves', 'openings', '08 71 00', { when: 'leaves', rounding: 'none' }),
    // pocket doors (door options, 2026-12-18)
    L('hardware.pocket-frame', 'Pocket door frame kit (split studs, header track, hangers)', 'ea', '1', 'openings', '08 71 00', {
      when: 'pocket',
      rounding: 'none',
      assumptions: ['The pocket needs a wall at least twice the door width with no services in it: check the wall.'],
    }),
    L('hardware.pocket-pull', 'Pocket door edge pull and flush pulls (set)', 'ea', '1', 'openings', '08 71 00', { when: 'pocket', rounding: 'none' }),
    // barn doors
    L('hardware.barn-track', 'Barn door track (over the opening and the slide-off side)', 'lf', '2*leafW', 'openings', '08 71 00', {
      when: 'barn',
      confidence: 'derived',
      assumptions: ['Track length twice the leaf width (leaf = opening width plus 2 in past each jamb), so the leaf clears the opening.', 'The wall above and beside the opening needs blocking for the track fixings.'],
    }),
    L('hardware.barn-hangers', 'Barn door hangers, stops and floor guide (set)', 'ea', '1', 'openings', '08 71 00', { when: 'barn', rounding: 'none' }),
    L('hardware.barn-pull', 'Barn door pull and flush pull (set)', 'ea', '1', 'openings', '08 71 00', { when: 'barn', rounding: 'none' }),
    // bifold doors: hardware per pair of panels
    L('hardware.bifold-track', 'Bifold track, pivots and guides (per pair of panels)', 'ea', 'bifoldPairs', 'openings', '08 71 00', { when: 'bifoldPairs', rounding: 'none' }),
    L('hardware.bifold-knob', 'Bifold knob (per pair of panels)', 'ea', 'bifoldPairs', 'openings', '08 71 00', { when: 'bifoldPairs', rounding: 'none' }),
    // exterior doors
    L('hardware.weatherstrip', 'Door weatherstripping (jambs and head)', 'lf', 'w + 2*h', 'openings', '08 71 00', {
      when: 'weatherstrip*exterior',
      confidence: 'derived',
      assumptions: ['Not needed when the unit comes with integral weatherstripping (most prehung exterior and patio units).'],
    }),
    L('hardware.threshold', 'Exterior door threshold', 'lf', 'w', 'openings', '08 71 00', {
      when: 'weatherstrip*exterior',
      rounding: 'none',
      assumptions: ['Not needed when the unit comes with its own sill and threshold.'],
    }),
  ],
);

const doorFinish = A(
  'opening.door.finish',
  'opening.door-finish',
  'opening',
  'Door leaf finishing on site',
  { ...PAINT, stainCoats: p(1, 'coats', 'Stain coats'), clearCoats: p(2, 'coats', 'Clear coats over stain') },
  [
    L('paint.primer-door', 'Door primer (coverage area: sf × coats)', 'sf', 'leafArea*primerCoats', 'painting', '09 91 23', {
      when: 'painted',
      assumptions: ['Both faces of every leaf, glass not deducted (on the side of buying enough).', 'Gallons come from the chosen primer’s spread rate at purchase.'],
    }),
    L('paint.door', 'Door paint (coverage area: sf × coats)', 'sf', 'leafArea*paintCoats', 'painting', '09 91 23', {
      when: 'painted',
      assumptions: ['Both faces of every leaf, glass not deducted.'],
    }),
    L('stain.wood', 'Wood stain (coverage area: sf × coats)', 'sf', 'leafArea*stainCoats', 'painting', '09 93 00', {
      when: 'stained',
      assumptions: ['Both faces of every leaf, glass not deducted.'],
    }),
    L('finish.clear-coat', 'Clear coat over stain (coverage area: sf × coats)', 'sf', 'leafArea*clearCoats', 'painting', '09 93 00', { when: 'stained' }),
  ],
);

/* ------------------------------------------------------------------ joins */

const wallRemoval = A('join.wall-removal', 'join.removal', 'join', 'Shared wall removal between combined containers', { bearing_in: p(6, 'in', 'Beam bearing at each end (placeholder until engineered)') }, [
  L('container.panel-removed', 'Side wall panels removed (both containers)', 'sf', '(La + Lb)*Hr', 'steel', '05 50 00', {
    rounding: 'none',
    assumptions: ['Corner posts stay: the panel length is the removed length inside each container.', 'A partial removal cuts the same opening through both walls.'],
  }),
  L('steel.cut-perimeter', 'Cut perimeter, both walls (cutting and labour basis)', 'lf', '2*(La + Hr) + 2*(Lb + Hr)', 'steel', '05 50 00', {
    rounding: 'none',
    assumptions: ['All four edges of each wall’s cut-out are cut. Cut length is not weld length: welds come from the connection details.'],
  }),
  L('steel.removal-beam', 'Beam over the removed wall', 'lf', 'Lr + 2*bearing_in/12', 'steel', '05 12 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_REMOVAL }),
  L('steel.removal-post', 'Posts at the ends of the removal', 'lf', '2*Hr', 'steel', '05 12 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_REMOVAL }),
]);

/* ------------------------------------------------------------------ cutting and fabrication (directive 2026-12-18 §3) */

/*
 * One assembly per cutting method, filling the 'cut.method' slot of every steel cut (an opening
 * in a container wall or a wall removal). Facts are net of overlaps (packages/geometry
 * steel-cuts.ts), so steel cut once is never charged twice. Production rates, consumable lives
 * and panel weight have NO default: no published source covers them for container steel, so they
 * are missing specifications (gaps) until the project enters them from the crew's, the
 * fabricator's or the manufacturer's figures. Hours are crew-hours of cutting (equipment runs
 * while the crew cuts) and labour-hours (crew-hours × crew size). Costs come from the rate entered
 * for each item at pricing: nothing here has a price.
 */
const EN_SHORING: Engineering = {
  reason: 'Temporary support while a container wall is cut depends on the opening, the loads above and the sequence of cutting.',
  checklistItem: 'Engineer’s temporary support and cutting sequence',
};
const CUT_COMMON = {
  crewSize: p(1, 'people', 'Crew size cutting (labour-hours = crew-hours × crew size)'),
  handling_hr: p(null, 'hr/panel', 'Labour-hours to handle and remove each cut-out panel'),
  panelWeight_psf: p(null, 'lb/sf', 'Weight of the corrugated wall panel per square foot of wall (from the container maker’s drawing, or weigh an offcut)'),
  scrapRecovery: p(0, 'yes = 1', 'Take the removed steel to a scrap recycler for credit (1) instead of disposal (0)'),
};
const GRIND = {
  grindEdges: p(1, 'yes = 1', 'Grind and prepare the cut edges (deburr, clean to bright metal for framing and coating)'),
  grind_lfph: p(null, 'lf/hr', 'Edge grinding and preparation rate, linear feet per crew-hour'),
  discLife_lf: p(null, 'lf/disc', 'Linear feet of edge prepared per grinding or flap disc'),
};
const cutCommonLines = (disposalWhen = '1'): Line[] => [
  L('fabrication.panel-handling', 'Cut-out panels to handle and remove', 'ea', 'panels', 'fabrication', '05 05 00', { rounding: 'none' }),
  L('labor.panel-handling', 'Panel handling (labour-hours)', 'hr', 'panels*handling_hr', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived' }),
  L('fabrication.temporary-support', 'Temporary support while cutting (one set per opening)', 'ea', 'openings', 'fabrication', '05 05 00', {
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: EN_SHORING,
    assumptions: ['One temporary support set per opening, as a count to price: its type and size come from the engineer.'],
  }),
  L('disposal.steel-scrap', 'Removed steel to dispose of', 'lb', 'area*panelWeight_psf', 'fabrication', '02 41 19', {
    rounding: 'none',
    confidence: 'derived',
    when: `(1 - scrapRecovery)*${disposalWhen}`,
    assumptions: ['Net steel removed (overlapping cuts counted once) × the panel weight per square foot of wall.'],
  }),
  L('credit.steel-scrap', 'Removed steel taken for scrap credit (a credit when priced)', 'lb', 'area*panelWeight_psf', 'fabrication', '02 41 19', {
    rounding: 'none',
    confidence: 'derived',
    when: `scrapRecovery*${disposalWhen}`,
    assumptions: ['Optional scrap recovery: the quantity is the weight; the credit comes from the recycler’s rate, entered at pricing.'],
  }),
];
const grindLines: Line[] = [
  L('crew.edge-grinding', 'Edge grinding and preparation (crew-hours)', 'hr', 'cutLen*grindEdges/grind_lfph', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived', when: 'grindEdges' }),
  L('labor.edge-grinding', 'Edge grinding and preparation (labour-hours)', 'hr', 'cutLen*grindEdges/grind_lfph*crewSize', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived', when: 'grindEdges' }),
  L('consumable.grinding-disc', 'Grinding or flap discs', 'ea', 'cutLen*grindEdges/discLife_lf', 'fabrication', '05 05 00', { confidence: 'derived', when: 'grindEdges' }),
];
const cutHours = (equipment: string, equipmentLabel: string, consumable: string, consumableLabel: string, lifeParam: string): Line[] => [
  L('crew.steel-cutting', 'Steel cutting (crew-hours)', 'hr', 'cutLen/cut_lfph', 'fabrication', '05 05 00', {
    rounding: 'none',
    confidence: 'derived',
    assumptions: ['Actual cut length (edges already cut by an overlapping cut are not cut again) ÷ the production rate.'],
  }),
  L('labor.steel-cutting', 'Steel cutting (labour-hours)', 'hr', 'cutLen/cut_lfph*crewSize', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived' }),
  L(equipment, equipmentLabel, 'hr', 'cutLen/cut_lfph', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived', assumptions: ['Equipment time = cutting crew-hours. Daily or weekly hire is chosen at pricing.'] }),
  L(consumable, consumableLabel, 'ea', `cutLen/${lifeParam}`, 'fabrication', '05 05 00', { confidence: 'derived' }),
];
const cutRate = (what: string) => p(null, 'lf/hr', `${what} production rate, linear feet of cut per crew-hour`);

const cutNotChosen = A('cut.not-chosen', 'cut.method', 'cut', 'Cutting method not chosen', { ...CUT_COMMON }, [
  G('fabrication.cutting-method', 'Cutting and fabrication labour, equipment and consumables', 'lf', 'Choose the cutting method (plasma, mechanical, abrasive, contractor or custom) in Takeoff settings → Steel cuts, or for this cut in its properties.', 'fabrication', '05 05 00'),
  ...cutCommonLines(),
]);
const cutPlasma = A('cut.plasma', 'cut.method', 'cut', 'Plasma cutting', { cut_lfph: cutRate('Plasma cutting'), tipLife_lf: p(null, 'lf/set', 'Linear feet cut per set of plasma consumables (electrode and nozzle)'), ...GRIND, ...CUT_COMMON }, [
  ...cutHours('equipment.plasma-cutter', 'Plasma cutter and air compressor (equipment hours)', 'consumable.plasma-tips', 'Plasma electrode and nozzle sets', 'tipLife_lf'),
  ...grindLines,
  ...cutCommonLines(),
]);
const cutMechanical = A('cut.mechanical', 'cut.method', 'cut', 'Mechanical metal cutting (nibbler, shear or metal-cutting saw)', { cut_lfph: cutRate('Mechanical cutting'), bladeLife_lf: p(null, 'lf/blade', 'Linear feet cut per blade or punch set') , ...GRIND, ...CUT_COMMON }, [
  ...cutHours('equipment.metal-cutter', 'Nibbler, shear or metal-cutting saw (equipment hours)', 'consumable.cutting-blade', 'Saw blades or nibbler punch and die sets', 'bladeLife_lf'),
  ...grindLines,
  ...cutCommonLines(),
]);
const cutAbrasive = A('cut.abrasive', 'cut.method', 'cut', 'Abrasive cutting (cut-off wheel)', { cut_lfph: cutRate('Abrasive cutting'), wheelLife_lf: p(null, 'lf/wheel', 'Linear feet cut per cut-off wheel'), ...GRIND, ...CUT_COMMON }, [
  ...cutHours('equipment.angle-grinder', 'Angle grinder or cut-off saw (equipment hours)', 'consumable.cutoff-wheel', 'Abrasive cut-off wheels', 'wheelLife_lf'),
  ...grindLines,
  ...cutCommonLines(),
]);
const cutContractor = A(
  'cut.contractor',
  'cut.method',
  'cut',
  'Contractor fabrication (cut by a fabricator, priced from their quote)',
  { quoteIncludesDisposal: p(1, 'yes = 1', 'The fabricator’s quote includes handling and disposal of the removed steel'), ...CUT_COMMON },
  [
    L('subcontract.steel-cutting', 'Openings cut by the fabricator (priced from the quote)', 'ea', 'openings', 'fabrication', '05 05 00', {
      rounding: 'none',
      assumptions: ['The quote covers cutting labour, equipment, consumables and edge preparation: those are not taken off separately, so nothing is charged twice.', 'Cut length and steel removed are listed in the opening and wall-removal lines for comparing quotes.'],
    }),
    L('fabrication.temporary-support', 'Temporary support while cutting (one set per opening)', 'ea', 'openings', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_SHORING }),
    ...cutCommonLines('(1 - quoteIncludesDisposal)').filter((l) => l.item.startsWith('disposal.') || l.item.startsWith('credit.')),
  ],
);
const cutCustom = A(
  'cut.custom',
  'cut.method',
  'cut',
  'Custom fabrication method (enter its rates)',
  {
    cut_lfph: cutRate('Cutting'),
    consumable_per_lf: p(null, 'ea/lf', 'Consumable units per linear foot of cut'),
    ...GRIND,
    ...CUT_COMMON,
  },
  [
    L('crew.steel-cutting', 'Steel cutting (crew-hours)', 'hr', 'cutLen/cut_lfph', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived' }),
    L('labor.steel-cutting', 'Steel cutting (labour-hours)', 'hr', 'cutLen/cut_lfph*crewSize', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived' }),
    L('equipment.cutting-custom', 'Cutting equipment, custom method (equipment hours)', 'hr', 'cutLen/cut_lfph', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'derived' }),
    L('consumable.cutting-custom', 'Cutting consumables, custom method', 'ea', 'cutLen*consumable_per_lf', 'fabrication', '05 05 00', { confidence: 'derived' }),
    ...grindLines,
    ...cutCommonLines(),
  ],
);

/* ------------------------------------------------------------------ outdoor and floor areas */

const RAIL = { openSides: p(3, 'sides', 'Open sides needing a guard or railing (long + two short = 3)') };
const railLine = L('railing.guard', 'Guard / railing (if required by the height above grade)', 'lf', 'max(0, min(openSides, 2))*short + max(0, openSides - 2)*long', 'decks', '06 15 00', {
  confidence: 'derived',
  assumptions: ['Open sides counted as two short sides first, then the long side.', 'Whether a guard is required depends on the height above grade (code screening).'],
});

const deck = A('outdoor.deck', 'outdoor.deck', 'outdoor', 'Deck', { screwsPerSf: p(3.5, 'ea/sf', 'Deck screws per square foot of decking'), waste_decking: waste(0.1, 'decking'), ...RAIL }, [
  L('decking.boards', 'Decking', 'sf', 'A', 'decks', '06 15 00', { waste: 'waste_decking' }),
  L('fastener.deck-screw', 'Deck screws', 'ea', 'A*screwsPerSf', 'decks', '06 15 00', { confidence: 'derived' }),
  railLine,
  L('structure.deck-framing', 'Deck framing, ledger and footings (area to frame)', 'sf', 'A', 'decks', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_DECK }),
]);

const patio = A(
  'outdoor.patio',
  'outdoor.patio',
  'outdoor',
  'Concrete patio slab',
  { thickness_in: p(4, 'in', 'Slab thickness (set by the design)'), waste_concrete: waste(0.05, 'concrete'), waste_vapor: waste(0.1, 'vapour retarder'), waste_form: waste(0.1, 'form boards') },
  [
    L('concrete.slab', 'Concrete', 'cy', 'A*thickness_in/12/27', 'concrete', '03 30 00', { waste: 'waste_concrete', confidence: 'derived', assumptions: ['Uniform thickness; no thickened edges.'] }),
    L('concrete.vapor-retarder', 'Vapour retarder', 'sf', 'A', 'concrete', '07 26 00', { waste: 'waste_vapor' }),
    L('concrete.edge-form', 'Edge forms', 'lf', '2*(long + short)', 'concrete', '03 11 00', { waste: 'waste_form' }),
    L('concrete.control-joint', 'Control joints (saw cut or tooled)', 'lf', 'max(0, ceil(long/jointSpacing_ft) - 1)*short + max(0, ceil(short/jointSpacing_ft) - 1)*long', 'concrete', '03 15 00', { confidence: 'derived' }),
    G('concrete.reinforcement', 'Slab reinforcement', 'sf', 'Missing specification: reinforcement (mesh, fibre or bars) per the design.', 'concrete', '03 20 00'),
  ],
);
patio.params.jointSpacing_ft = p(10, 'ft', 'Control joint spacing');

const porch = A(
  'outdoor.porch',
  'outdoor.porch',
  'outdoor',
  'Covered porch: floor, ceiling and railing (roof is a separate item)',
  { screwsPerSf: p(3.5, 'ea/sf', 'Deck screws per square foot of floor'), waste_decking: waste(0.1, 'floor boards'), waste_ceiling: waste(0.1, 'ceiling boards'), ...RAIL },
  [
    L('decking.boards', 'Porch floor boards', 'sf', 'A', 'decks', '06 15 00', { waste: 'waste_decking' }),
    L('fastener.deck-screw', 'Deck screws', 'ea', 'A*screwsPerSf', 'decks', '06 15 00', { confidence: 'derived' }),
    L('ceiling.porch', 'Porch ceiling boards (soffit)', 'sf', 'A', 'exterior', '06 20 00', { waste: 'waste_ceiling' }),
    L('paint.exterior-trim', 'Exterior paint, porch ceiling (coverage area: sf × coats)', 'sf', 'A*2', 'painting', '09 91 13', { confidence: 'derived', assumptions: ['Two coats.'] }),
    railLine,
    L('structure.porch-framing', 'Porch floor framing, posts and footings (area to frame)', 'sf', 'A', 'decks', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_DECK }),
  ],
);

const framedFloor = A(
  'outdoor.framed-floor',
  'outdoor.framed-floor',
  'outdoor',
  'Framed room outside containers: floor and ceiling (walls are drawn as interior walls)',
  {
    ceilingInsulation: p(1, 'yes = 1', 'Insulated ceiling'),
    waste_sheathing: waste(0.1, 'subfloor'),
    waste_flooring: waste(0.1, 'flooring'),
    waste_drywall: waste(0.1, 'drywall'),
    waste_insulation: waste(0.05, 'insulation'),
    ...DRYWALL_RATIOS,
    ...PAINT,
    ...TRIM,
  },
  [
    L('sheathing.subfloor', 'Subfloor sheathing', 'sf', 'A', 'framing', '06 16 00', { waste: 'waste_sheathing' }),
    L('flooring.underlayment', 'Floor underlayment', 'sf', 'A', 'flooring', '09 60 00', { waste: 'waste_flooring' }),
    L('flooring.finish', 'Finish flooring', 'sf', 'A', 'flooring', '09 60 00', { waste: 'waste_flooring' }),
    L('drywall.gypsum-board', 'Gypsum board (ceiling)', 'sf', 'A', 'drywall', '09 29 00', { waste: 'waste_drywall' }),
    L('insulation.batt', 'Ceiling insulation', 'sf', 'A', 'insulation', '07 21 16', { when: 'ceilingInsulation', waste: 'waste_insulation' }),
    ...finishLines('A'),
    ...trimLines('2*(long + short)'),
    L('structure.floor-framing', 'Floor framing and foundation (area to frame)', 'sf', 'A', 'framing', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: { reason: 'Joists, beams and the foundation depend on spans, loads and soil.', checklistItem: 'Structural design of the addition' } }),
    L('structure.ceiling-framing', 'Ceiling and roof framing (area to frame)', 'sf', 'A', 'framing', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_ROOF }),
  ],
);

const stairs = A('outdoor.stairs', 'outdoor.stairs', 'outdoor', 'Exterior stairs', {}, [
  L('stairs.exterior', 'Exterior stair flight', 'ea', '1', 'stairs', '05 51 00', {
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: { reason: 'Stringers, landings and guards are designed for the actual rise and loads.', checklistItem: 'Stair and guard design' },
  }),
]);

const stairsInterior = A('outdoor.stairs-interior', 'outdoor.stairs-interior', 'outdoor', 'Interior stairs', {}, [
  L('stairs.interior', 'Interior stair flight with floor opening', 'ea', '1', 'stairs', '06 43 00', {
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: { reason: 'Stringers, the trimmed floor opening, headroom, handrails and guards are designed for the actual rise, loads and code.', checklistItem: 'Stair and guard design' },
  }),
]);

const SLOPE = 'sqrt(1 + (pitch_in12/12)^2)';
const DRAIN = { downspoutSpacing_ft: p(35, 'ft', 'Maximum gutter length per downspout') };
const roofFlat = A(
  'outdoor.roof-flat',
  'outdoor.roof-flat',
  'outdoor',
  'Low-slope roof with gutter on the low long side',
  { pitch_in12: p(0.25, 'in per 12 in', 'Roof slope (check the minimum slope for the covering in the code pack)'), waste_roofing: waste(0.1, 'roofing'), ...DRAIN },
  [
    L('roofing.area', 'Roof area (with slope)', 'sf', `A*${SLOPE}`, 'roofing', '07 50 00', { rounding: 'none' }),
    L('roofing.membrane', 'Roof membrane', 'sf', `A*${SLOPE}`, 'roofing', '07 54 00', { waste: 'waste_roofing' }),
    L('roofing.edge-trim', 'Roof edge trim', 'lf', '2*(long + short)', 'roofing', '07 62 00'),
    L('drainage.gutter', 'Gutter', 'lf', 'long', 'roofing', '07 71 23'),
    L('drainage.downspout', 'Downspouts', 'ea', 'ceil(long/downspoutSpacing_ft)', 'roofing', '07 71 23', { confidence: 'derived', assumptions: ['Downspout length depends on the eave height: add it per downspout.'] }),
    G('fastener.roofing', 'Roof covering fasteners and adhesives', 'ea', 'Missing specification: from the roof covering’s installation instructions and its product approval (wind zone).', 'roofing', '07 50 00'),
    L('structure.roof-framing', 'Roof framing (plan area to frame)', 'sf', 'A', 'framing', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_ROOF }),
  ],
);
const roofGable = A(
  'outdoor.roof-gable',
  'outdoor.roof-gable',
  'outdoor',
  'Gable roof (ridge along the longer side) with gutters on both eaves',
  { pitch_in12: p(4, 'in per 12 in', 'Roof pitch'), waste_roofing: waste(0.1, 'roofing'), waste_underlayment: waste(0.1, 'underlayment'), ...DRAIN },
  [
    L('roofing.area', 'Roof area (with slope)', 'sf', `A*${SLOPE}`, 'roofing', '07 30 00', { rounding: 'none' }),
    L('roofing.underlayment', 'Roof underlayment', 'sf', `A*${SLOPE}`, 'roofing', '07 30 00', { waste: 'waste_underlayment' }),
    L('roofing.covering', 'Roof covering', 'sf', `A*${SLOPE}`, 'roofing', '07 30 00', { waste: 'waste_roofing', assumptions: ['Panels, bundles or squares come from the chosen covering’s coverage at purchase.'] }),
    L('roofing.eave-trim', 'Eave drip edge', 'lf', '2*long', 'roofing', '07 62 00'),
    L('roofing.rake-trim', 'Rake trim', 'lf', `2*short*${SLOPE}`, 'roofing', '07 62 00'),
    L('roofing.ridge-cap', 'Ridge cap', 'lf', 'long', 'roofing', '07 30 00'),
    L('drainage.gutter', 'Gutter', 'lf', '2*long', 'roofing', '07 71 23'),
    L('drainage.downspout', 'Downspouts', 'ea', '2*ceil(long/downspoutSpacing_ft)', 'roofing', '07 71 23', { confidence: 'derived', assumptions: ['Downspout length depends on the eave height: add it per downspout.'] }),
    G('fastener.roofing', 'Roof covering fasteners', 'ea', 'Missing specification: from the roof covering’s installation instructions and its product approval (wind zone).', 'roofing', '07 30 00'),
    L('structure.roof-framing', 'Roof framing (plan area to frame)', 'sf', 'A', 'framing', '06 10 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_ROOF }),
  ],
);

/* ------------------------------------------------------------------ rooms */

const bathroom = A(
  'room.bathroom',
  'room.bathroom',
  'room',
  'Bathroom: tile, grout, thin-set, backer board, waterproofing',
  {
    wallTileHeight_in: p(48, 'in', 'Wall tile height around the room'),
    waste_tile: waste(0.1, 'tile'),
    waste_backer: waste(0.1, 'backer board'),
    waste_membrane: waste(0.1, 'waterproofing'),
  },
  [
    L('tile.floor', 'Floor tile', 'sf', 'A', 'tile', '09 30 00', { waste: 'waste_tile', when: 'tileFloor', assumptions: ['Not when the bathroom has its own floor finish chosen (then that floor is taken off instead).'] }),
    L('tile.wall', 'Wall tile', 'sf', 'P*wallTileHeight_in/12', 'tile', '09 30 00', { waste: 'waste_tile', assumptions: ['Tiled to the set height all round; door openings are not deducted.'] }),
    ...tileLines('A*tileFloor + P*wallTileHeight_in/12', ', floor and walls'),
    L('tile.backer-board', 'Cement backer board (floor and tiled walls)', 'sf', 'A*tileFloor + P*wallTileHeight_in/12', 'tile', '09 28 13', { waste: 'waste_backer' }),
    L('waterproofing.membrane', 'Waterproofing membrane (floor and tiled walls)', 'sf', 'A + P*wallTileHeight_in/12', 'tile', '09 30 00', { waste: 'waste_membrane' }),
    L('sealant.silicone', 'Silicone at tile-to-fixture and change-of-plane joints', 'lf', 'P', 'tile', '07 92 00', { confidence: 'derived', assumptions: ['One bead along the floor-to-wall joint all round.'] }),
  ],
);

/* ------------------------------------------------------------------ kitchen and bath fixtures (furniture items) */

const counter = A(
  'furniture.counter',
  'furniture.counter',
  'furniture',
  'Kitchen counter run: base and wall cabinets, countertop, backsplash',
  {
    overhang_in: p(1.5, 'in', 'Countertop front overhang'),
    wallCabinets: p(1, 'yes = 1', 'Wall cabinets above the run'),
    backsplash_in: p(18, 'in', 'Backsplash tile height'),
    waste_tile: waste(0.1, 'tile'),
  },
  [
    L('cabinet.base', 'Base cabinets (run length)', 'lf', 'long', 'casework', '12 32 00', { rounding: 'none' }),
    L('cabinet.wall', 'Wall cabinets (run length)', 'lf', 'long', 'casework', '12 32 00', { rounding: 'none', when: 'wallCabinets' }),
    L('countertop.area', 'Countertop', 'sf', 'long*(short + overhang_in/12)', 'casework', '12 36 00', { rounding: 'none' }),
    L('countertop.edge', 'Countertop finished front edge', 'lf', 'long', 'casework', '12 36 00', { rounding: 'none' }),
    L('tile.backsplash', 'Backsplash tile', 'sf', 'long*backsplash_in/12', 'tile', '09 30 00', { waste: 'waste_tile', when: 'backsplash_in' }),
    ...tileLines('long*backsplash_in/12', ', backsplash').map((l) => ({ ...l, when: 'backsplash_in' })),
    G('cabinet.layout', 'Cabinet boxes, fillers and hardware', 'ea', 'Missing specification: box sizes come from the kitchen layout and the chosen cabinet line.', 'casework', '12 32 00'),
  ],
);
const island = A(
  'furniture.island',
  'furniture.island',
  'furniture',
  'Kitchen island: base cabinets and countertop',
  { overhang_in: p(1.5, 'in', 'Countertop overhang on the work sides'), seating_in: p(12, 'in', 'Seating overhang on one long side') },
  [
    L('cabinet.base', 'Base cabinets (run length)', 'lf', 'long', 'casework', '12 32 00', { rounding: 'none' }),
    L('countertop.area', 'Countertop', 'sf', '(long + 2*overhang_in/12)*(short + (overhang_in + seating_in)/12)', 'casework', '12 36 00', { rounding: 'none' }),
    L('countertop.edge', 'Countertop finished edge', 'lf', '2*(long + short)', 'casework', '12 36 00', { rounding: 'none' }),
    G('cabinet.layout', 'Cabinet boxes, fillers and hardware', 'ea', 'Missing specification: box sizes come from the kitchen layout and the chosen cabinet line.', 'casework', '12 32 00'),
  ],
);
const fixture = (id: string, label: string, params: Record<string, ParamDef>, lines: Line[]) => A(`furniture.${id}`, `furniture.${id}`, 'furniture', label, params, lines);
const one = (item: string, label: string, trade: string, csi: string, more: Partial<Line> = {}) => L(item, label, 'ea', '1', trade, csi, { rounding: 'none', ...more });
const kitchenSink = fixture('sink', 'Kitchen sink installation', { disposal: p(0, 'yes = 1', 'Food waste disposer') }, [
  one('fixture.kitchen-sink', 'Kitchen sink', 'plumbing', '22 41 00'),
  one('fixture.faucet-kitchen', 'Kitchen faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Sink drain kit (strainer, tailpiece, trap)', 'plumbing', '22 13 00'),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  one('appliance.disposer', 'Food waste disposer', 'plumbing', '11 31 00', { when: 'disposal' }),
  L('sealant.silicone', 'Silicone at sink rim', 'lf', '2*(long + short)', 'plumbing', '07 92 00', { confidence: 'derived', assumptions: ['Sink footprint perimeter.'] }),
]);
const dishwasher = fixture('dishwasher', 'Dishwasher installation', {}, [
  one('appliance.dishwasher', 'Dishwasher', 'appliances', '11 31 00'),
  one('plumbing.dishwasher-kit', 'Dishwasher installation kit (supply line, elbow, drain connection)', 'plumbing', '22 11 00', { confidence: 'derived' }),
  one('plumbing.supply-stop', 'Supply shut-off valve', 'plumbing', '22 11 00', { confidence: 'derived' }),
]);
const range = fixture('stove', 'Range installation', {}, [
  one('appliance.range', 'Range', 'appliances', '11 31 00'),
  G('appliance.range-connection', 'Range power or gas connection', 'ea', 'Missing specification: electric cord and receptacle or gas connector per the selected range (T2 systems).', 'appliances', '11 31 00'),
]);
const fridge = fixture('fridge', 'Refrigerator installation', { iceMaker: p(1, 'yes = 1', 'Water line for ice maker / dispenser') }, [
  one('appliance.refrigerator', 'Refrigerator', 'appliances', '11 31 00'),
  one('plumbing.ice-maker-kit', 'Ice maker water line kit', 'plumbing', '22 11 00', { when: 'iceMaker', confidence: 'derived' }),
  one('plumbing.supply-stop', 'Supply shut-off valve', 'plumbing', '22 11 00', { when: 'iceMaker', confidence: 'derived' }),
]);
const washer = fixture('washer', 'Washer installation', {}, [
  one('appliance.washer', 'Washer', 'appliances', '11 31 00'),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.washer-hose', 'Washer hoses', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
]);
const waterHeater = fixture('waterHeater', 'Water heater installation', {}, [
  one('appliance.water-heater', 'Water heater', 'plumbing', '22 33 00'),
  one('plumbing.main-valve', 'Shut-off valve at the water heater', 'plumbing', '22 11 00', { confidence: 'derived' }),
  G('appliance.water-heater-connection', 'Water heater power or gas, vent, relief discharge and drain pan', 'ea', 'Missing specification: they follow from the water heater chosen.', 'plumbing', '22 33 00'),
]);
const toilet = fixture('toilet', 'Toilet installation', {}, [
  one('fixture.toilet', 'Toilet', 'plumbing', '22 42 00'),
  one('plumbing.wax-ring', 'Toilet wax ring or seal', 'plumbing', '22 42 00', { confidence: 'derived' }),
  one('plumbing.closet-bolts', 'Closet bolt set', 'plumbing', '22 42 00', { confidence: 'derived' }),
  one('plumbing.supply-stop', 'Supply shut-off valve', 'plumbing', '22 11 00', { confidence: 'derived' }),
  one('plumbing.supply-line', 'Toilet supply line', 'plumbing', '22 11 00', { confidence: 'derived' }),
]);
const vanity = fixture('vanity', 'Vanity installation', {}, [
  one('fixture.vanity', 'Vanity', 'plumbing', '12 35 00'),
  one('fixture.faucet-lavatory', 'Lavatory faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Lavatory drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('sealant.silicone', 'Silicone at vanity top and backsplash', 'lf', 'long', 'plumbing', '07 92 00', { confidence: 'derived' }),
]);
const panShower = (id: string, label: string) => fixture(id, label, {}, [
  one('fixture.shower', 'Shower base or pan', 'plumbing', '22 41 00'),
  G('fixture.shower-valve', 'Shower valve and trim', 'ea', 'Missing specification: valve type and trim per the selected shower system.', 'plumbing', '22 41 00'),
  one('plumbing.shower-drain', 'Shower drain', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('sealant.silicone', 'Silicone at shower base', 'lf', 'long + 2*short', 'plumbing', '07 92 00', { confidence: 'derived', assumptions: ['Alcove: the back and both ends against walls.'] }),
]);
const shower = panShower('shower', 'Shower installation');
const showerMedium = panShower('showerMedium', 'Shower installation, 4 × 3 ft');
const bathtub = fixture('bathtub', 'Bathtub installation', {}, [
  one('fixture.bathtub', 'Bathtub', 'plumbing', '22 41 00'),
  one('plumbing.tub-drain', 'Tub drain and overflow', 'plumbing', '22 13 00', { confidence: 'derived' }),
  G('fixture.tub-valve', 'Tub valve and trim', 'ea', 'Missing specification: valve type and trim per the selected fixture.', 'plumbing', '22 41 00'),
  L('sealant.silicone', 'Silicone at tub', 'lf', 'long + 2*short', 'plumbing', '07 92 00', { confidence: 'derived', assumptions: ['Alcove: the long side and both ends against walls.'] }),
]);

const vanitySmall = fixture('vanitySmall', 'Small vanity installation', {}, [
  one('fixture.vanity-small', 'Small vanity', 'plumbing', '12 35 00'),
  one('fixture.faucet-lavatory', 'Lavatory faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Lavatory drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('sealant.silicone', 'Silicone at vanity top and backsplash', 'lf', 'long', 'plumbing', '07 92 00', { confidence: 'derived' }),
]);
const vanityWall = fixture('vanityWall', 'Wall-hung basin installation', {}, [
  one('fixture.basin-wall', 'Wall-hung basin with bracket', 'plumbing', '22 41 00'),
  one('fixture.faucet-lavatory', 'Lavatory faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Lavatory drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('sealant.silicone', 'Silicone at the wall', 'lf', 'long', 'plumbing', '07 92 00', { confidence: 'derived' }),
]);
const bathtubShower = fixture('bathtubShower', 'Tub with shower installation', {}, [
  one('fixture.bathtub-shower', 'Tub and wall surround', 'plumbing', '22 41 00'),
  one('plumbing.tub-drain', 'Tub drain and overflow', 'plumbing', '22 13 00', { confidence: 'derived' }),
  G('fixture.tub-valve', 'Tub and shower valve and trim', 'ea', 'Missing specification: valve type and trim per the selected fixture.', 'plumbing', '22 41 00'),
  L('sealant.silicone', 'Silicone at tub and surround', 'lf', 'long + 2*short', 'plumbing', '07 92 00', { confidence: 'derived', assumptions: ['Alcove: the long side and both ends against walls.'] }),
]);
const sinkLaundry = fixture('sinkLaundry', 'Laundry sink installation', {}, [
  one('fixture.sink-laundry', 'Laundry sink', 'plumbing', '22 41 00'),
  one('fixture.faucet-utility', 'Faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
]);
const sinkUtility = fixture('sinkUtility', 'Utility sink installation', {}, [
  one('fixture.sink-utility', 'Utility sink', 'plumbing', '22 41 00'),
  one('fixture.faucet-utility', 'Faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
]);
const sinkBar = fixture('sinkBar', 'Bar sink installation', {}, [
  one('fixture.sink-bar', 'Bar sink', 'plumbing', '22 41 00'),
  one('fixture.faucet-utility', 'Faucet', 'plumbing', '22 41 00'),
  one('plumbing.sink-drain-kit', 'Drain and trap', 'plumbing', '22 13 00', { confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '2', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
]);
const vanityDouble = fixture('vanityDouble', 'Double vanity installation', {}, [
  one('fixture.vanity-double', 'Double vanity', 'plumbing', '12 35 00'),
  L('fixture.faucet-lavatory', 'Lavatory faucet', 'ea', '2', 'plumbing', '22 41 00', { rounding: 'none' }),
  L('plumbing.sink-drain-kit', 'Lavatory drain and trap', 'ea', '2', 'plumbing', '22 13 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-stop', 'Supply shut-off valves', 'ea', '4', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('plumbing.supply-line', 'Faucet supply lines', 'ea', '4', 'plumbing', '22 11 00', { rounding: 'none', confidence: 'derived' }),
  L('sealant.silicone', 'Silicone at vanity top and backsplash', 'lf', 'long', 'plumbing', '07 92 00', { confidence: 'derived' }),
]);
/** a tiled walk-in shower: its waterproofed floor and walls instead of a pan */
const walkIn = (id: string, label: string) =>
  fixture(id, label, { wallTile_ft: p(7, 'ft', 'Height of the wall tile'), waste_tile: waste(0.1, 'tile') }, [
    L('fixture.shower-tile-kit', 'Tiled shower floor kit (sloped base and drain body)', 'ea', '1', 'plumbing', '22 41 00', { rounding: 'none' }),
    G('fixture.shower-valve', 'Shower valve and trim', 'ea', 'Missing specification: valve type and trim per the selected shower system.', 'plumbing', '22 41 00'),
    one('plumbing.shower-drain', 'Shower drain', 'plumbing', '22 13 00', { confidence: 'derived' }),
    one('fixture.shower-glass', 'Shower glass panel', 'plumbing', '10 28 00'),
    L('shower.waterproofing', 'Shower waterproofing membrane (floor and three walls)', 'sf', 'A + (long + 2*short)*wallTile_ft', 'tile', '07 14 00', { confidence: 'derived', assumptions: ['The back and both ends are walls.'] }),
    L('tile.shower', 'Shower tile (floor and three walls)', 'sf', 'A + (long + 2*short)*wallTile_ft', 'tile', '09 30 00', { waste: 'waste_tile', confidence: 'derived', assumptions: ['The back and both ends are walls.'] }),
    L('sealant.silicone', 'Silicone at shower corners', 'lf', 'long + 2*short + 2*wallTile_ft', 'plumbing', '07 92 00', { confidence: 'derived' }),
  ]);
const showerWalkIn = walkIn('showerWalkIn', 'Walk-in shower installation');
const showerLarge = walkIn('showerLarge', 'Large walk-in shower installation');
const showerExtraLarge = walkIn('showerExtraLarge', 'Extra-large walk-in shower installation');
const tubFreestanding = fixture('tubFreestanding', 'Freestanding tub installation', {}, [
  one('fixture.tub-freestanding', 'Freestanding bathtub', 'plumbing', '22 41 00'),
  one('plumbing.tub-drain', 'Tub drain and overflow', 'plumbing', '22 13 00', { confidence: 'derived' }),
  G('fixture.tub-valve', 'Tub valve and trim', 'ea', 'Missing specification: floor- or wall-mounted filler per the selected tub.', 'plumbing', '22 41 00'),
]);
const sauna = fixture('sauna', 'Sauna installation', {}, [
  one('appliance.sauna', 'Sauna cabin with heater', 'appliances', '13 24 00'),
  G('appliance.sauna-connection', 'Sauna heater connection', 'ea', 'Missing specification: circuit and controls per the heater chosen.', 'electrical', '26 27 00'),
]);
const pantry = fixture('pantry', 'Pantry cabinet installation', {}, [one('cabinet.tall', 'Tall pantry cabinet', 'casework', '12 32 00')]);

/* ------------------------------------------------------------------ structural members and connections (directive 2026-12-18 §4, §5) */

/*
 * Members and connections are entered by the user from the engineer's design (Design.structure,
 * packages/model/src/v4/structure.ts); their facts come from packages/engine/src/structure.ts.
 * Every line is preliminary engineering until an approved, current engineering document covers
 * the element: the engine then marks the records engineer-specified. Weld quantities come only
 * from the connection detail or an estimating allowance; consumption and production rates have no
 * default (no published source covers every weld size, position and process): missing
 * specifications until entered from the welding procedure or the manufacturer's data.
 */
const EN_MEMBER: Engineering = {
  reason: 'Reinforcement members, their sizes, bearing and connections are designed by a licensed engineer.',
  checklistItem: 'Engineer’s reinforcement design (members and connections)',
};
const EN_WELD: Engineering = {
  reason: 'Weld type, size, length and inspection come from the engineer’s connection detail.',
  checklistItem: 'Engineer’s connection details and weld inspection',
};
const memberSteel = A('member.steel', 'member.steel', 'member', 'Structural member (from the engineer’s design)', {}, [
  L('steel.member.{section}', '{sectionLabel} (structural steel, no splices)', 'lf', 'n*L', 'steel', '05 12 00', {
    when: 'bar',
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: EN_MEMBER,
    assumptions: ['Bought by the stock lengths entered for the section; a member longer than the stock is never spliced from shorter pieces.'],
  }),
  L('steel.plate.{section}', '{sectionLabel} (steel plate)', 'sf', 'n*plateSf', 'steel', '05 12 00', { when: 'plate', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_MEMBER }),
  L('steel.structural-weight', 'Structural steel weight', 'lb', 'n*L*plf', 'steel', '05 12 00', { when: 'bar', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_MEMBER }),
  L('steel.structural-weight', 'Structural steel weight', 'lb', 'n*plateSf*psf', 'steel', '05 12 00', { when: 'plate', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_MEMBER }),
  L('fabrication.member-{loc}', 'Members to fabricate ({locLabel})', 'ea', 'n', 'fabrication', '05 05 00', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_MEMBER }),
]);

const WELD_COMMON = {
  weld_lfph: p(null, 'lf/hr', 'Weld deposited per crew-hour, linear feet (from the crew or the fabricator, for this weld size and position)'),
  crewSize: p(1, 'people', 'Welding crew size (labour-hours = crew-hours × crew size)'),
  prep_hr: p(null, 'hr/joint', 'Preparation labour per joint (fit-up, cleaning to bright metal), labour-hours'),
  discLife_lf: p(null, 'lf/disc', 'Linear feet of weld prepared and finished per grinding disc'),
  repair_sf: p(null, 'sf/joint', 'Coating repair area per joint (both faces of the heat-affected zone)'),
  inspect: p(1, 'yes = 1', 'Weld inspection (count of joints to inspect)'),
  tempSupport: p(0, 'yes = 1', 'Temporary support while connecting (one set per connection)'),
};
const weldCore = (): Line[] => [
  L('weld.{category}.{loc}', '{categoryLabel}, {locLabel} (weld length)', 'lf', 'weldLf', 'welding', '05 05 23', {
    when: 'welded',
    rounding: 'none',
    confidence: 'preliminary-engineering',
    engineering: EN_WELD,
    assumptions: ['From the connection detail (joints × segments × segment length) or an explicit allowance: never the cut length.'],
  }),
  L('weld.joints', 'Weld joints', 'ea', 'joints', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  L('weld.segments', 'Weld segments', 'ea', 'segments', 'welding', '05 05 23', { when: 'welded*(1 - allowance)', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  L('consumable.grinding-disc', 'Grinding discs (weld preparation and finishing)', 'ea', 'weldLf/discLife_lf', 'welding', '05 05 23', { when: 'welded', confidence: 'derived' }),
  L('crew.welding', 'Welding (crew-hours)', 'hr', 'weldLf/weld_lfph', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived' }),
  L('labor.welding', 'Welding (labour-hours)', 'hr', 'weldLf/weld_lfph*crewSize', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived' }),
  L('equipment.welder', 'Welding machine (equipment hours, while welding)', 'hr', 'weldLf/weld_lfph', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived' }),
  L('labor.weld-prep', 'Weld preparation and fit-up (labour-hours)', 'hr', 'joints*prep_hr', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived' }),
  L('inspection.weld', 'Weld joints to inspect', 'ea', 'joints*inspect', 'welding', '01 45 00', { when: 'welded*inspect', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD, assumptions: ['Priced per joint or per visit in the rate library; the extent of inspection comes from the engineer.'] }),
  L('coating.weld-repair', 'Protective coating repair at welds', 'sf', 'joints*repair_sf', 'welding', '09 96 00', { when: 'welded', rounding: 'none', confidence: 'derived' }),
  L('fabrication.temporary-support', 'Temporary support while connecting (one set per connection)', 'ea', '1', 'fabrication', '05 05 00', { when: 'tempSupport', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_SHORING }),
];
const boltLines = (): Line[] => [
  L('fastener.structural-bolt', 'Structural bolts (as the connection detail specifies)', 'ea', 'bolts', 'steel', '05 05 23', { when: 'bolted', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  L('labor.bolting', 'Bolting (labour-hours)', 'hr', 'joints*bolt_hr', 'steel', '05 05 23', { when: 'bolted', rounding: 'none', confidence: 'derived' }),
];
const BOLT = { bolt_hr: p(null, 'hr/joint', 'Labour-hours per bolted joint (drilling, fit-up, tightening)') };
const filler = (item: string, label: string, paramLabel: string) => L(item, label, 'lb', 'weldLf*filler_lb', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived', assumptions: [`${paramLabel}: from the weld size and the filler maker’s deposition data.`] });
const gasLine = L('welding.shielding-gas', 'Shielding gas', 'cf', 'weldLf*gas_cf', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'derived' });
const connGmaw = A('connection.gmaw', 'connection.method', 'connection', 'MIG welding (GMAW)', { filler_lb: p(null, 'lb/lf', 'Welding wire per linear foot of weld'), gas_cf: p(null, 'cf/lf', 'Shielding gas per linear foot of weld'), ...WELD_COMMON }, [
  ...weldCore(),
  filler('welding.wire', 'MIG welding wire', 'Wire per foot'),
  gasLine,
]);
const connFcaw = A('connection.fcaw', 'connection.method', 'connection', 'Flux-core welding (FCAW)', { filler_lb: p(null, 'lb/lf', 'Flux-cored wire per linear foot of weld'), gas_cf: p(null, 'cf/lf', 'Shielding gas per linear foot of weld (0 for self-shielded wire)'), ...WELD_COMMON }, [
  ...weldCore(),
  filler('welding.wire-flux-core', 'Flux-cored welding wire', 'Wire per foot'),
  gasLine,
]);
const connSmaw = A('connection.smaw', 'connection.method', 'connection', 'Stick welding (SMAW)', { filler_lb: p(null, 'lb/lf', 'Electrodes per linear foot of weld (stub loss included)'), ...WELD_COMMON }, [
  ...weldCore(),
  filler('welding.electrode', 'Welding electrodes', 'Electrodes per foot'),
]);
const connPlate = A('connection.welded-plate', 'connection.method', 'connection', 'Welded connection plate', { filler_lb: p(null, 'lb/lf', 'Welding wire or electrodes per linear foot of weld'), ...WELD_COMMON }, [
  ...weldCore(),
  filler('welding.filler', 'Welding filler metal', 'Filler per foot'),
  G('steel.connection-plate', 'Connection plates', 'ea', 'Enter the plates as members of the element (role: reinforcement plate or gusset) from the engineer’s detail.', 'steel', '05 12 00', { confidence: 'preliminary-engineering', engineering: EN_WELD }),
]);
const connBolted = A('connection.bolted', 'connection.method', 'connection', 'Bolted connection', { ...BOLT, tempSupport: WELD_COMMON.tempSupport }, [
  ...boltLines(),
  L('fabrication.temporary-support', 'Temporary support while connecting (one set per connection)', 'ea', '1', 'fabrication', '05 05 00', { when: 'tempSupport', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_SHORING }),
]);
const connMixed = A('connection.mixed', 'connection.method', 'connection', 'Mixed: welded and bolted', { filler_lb: p(null, 'lb/lf', 'Welding wire or electrodes per linear foot of weld'), ...WELD_COMMON, ...BOLT }, [
  ...weldCore(),
  filler('welding.filler', 'Welding filler metal', 'Filler per foot'),
  ...boltLines(),
]);
const connMechanical = A('connection.mechanical', 'connection.method', 'connection', 'Mechanical container connector', { install_hr: p(null, 'hr/ea', 'Labour-hours to install each connector') }, [
  L('connector.container', 'Container connectors (as the detail specifies)', 'ea', 'joints', 'steel', '05 05 23', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  L('labor.connector', 'Connector installation (labour-hours)', 'hr', 'joints*install_hr', 'steel', '05 05 23', { rounding: 'none', confidence: 'derived' }),
]);
const connCustom = A('connection.custom', 'connection.method', 'connection', 'Custom engineered connection', {}, [
  L('weld.{category}.{loc}', '{categoryLabel}, {locLabel} (weld length)', 'lf', 'weldLf', 'welding', '05 05 23', { when: 'welded', rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  L('weld.joints', 'Weld joints', 'ea', 'joints', 'welding', '05 05 23', { rounding: 'none', confidence: 'preliminary-engineering', engineering: EN_WELD }),
  G('connection.custom-materials', 'Connection materials, labour and consumables', 'ea', 'Custom connection: its materials, consumables and labour come from the engineer’s detail; add them as takeoff items or price the connection as a quote.', 'steel', '05 05 23', { confidence: 'preliminary-engineering', engineering: EN_WELD }),
]);
/** the connection assembly a method starts with */
export const CONNECTION_ASSEMBLY: Readonly<Record<string, string>> = {
  gmaw: 'connection.gmaw',
  fcaw: 'connection.fcaw',
  smaw: 'connection.smaw',
  'welded-plate': 'connection.welded-plate',
  bolted: 'connection.bolted',
  mixed: 'connection.mixed',
  mechanical: 'connection.mechanical',
  custom: 'connection.custom',
};

export const ASSEMBLIES = {
  containerBox,
  containerInteriorFoam,
  containerInteriorBoard,
  containerFloor,
  roomFloor,
  containerExterior,
  containerAnchors,
  wallInterior,
  wallInteriorSteel,
  wallPartition,
  openingUnit,
  openingCut,
  windowInstall,
  doorInstall,
  cutoutFinish,
  doorHardware,
  doorFinish,
  wallRemoval,
  cutNotChosen,
  cutPlasma,
  cutMechanical,
  cutAbrasive,
  cutContractor,
  cutCustom,
  memberSteel,
  connGmaw,
  connFcaw,
  connSmaw,
  connPlate,
  connBolted,
  connMixed,
  connMechanical,
  connCustom,
  deck,
  patio,
  porch,
  framedFloor,
  stairs,
  stairsInterior,
  roofFlat,
  roofGable,
  bathroom,
  counter,
  island,
  kitchenSink,
  dishwasher,
  range,
  fridge,
  washer,
  waterHeater,
  toilet,
  vanity,
  shower,
  bathtub,
  vanityDouble,
  vanitySmall,
  vanityWall,
  bathtubShower,
  sinkLaundry,
  sinkUtility,
  sinkBar,
  showerMedium,
  showerWalkIn,
  showerLarge,
  showerExtraLarge,
  tubFreestanding,
  sauna,
  pantry,
} satisfies Record<string, Assembly>;

/* ------------------------------------------------------------------ weatherproofing (milestone 7): compiled from the design */

const NOT_DESIGNED = 'No weatherproofing design: start one in Quantities → Weatherproofing.';
export const WEATHERPROOFING_DEFAULTS: Assembly[] = [
  A('seal.not-designed', 'seal.joint', 'seal', 'Joint sealing: not designed', {}, [G('seal.not-designed', 'Joint sealing', 'ea', NOT_DESIGNED, 'sealing', '07 92 00')]),
  A('seal.penetration.not-designed', 'seal.penetration', 'seal', 'Penetration sealing: not designed', {}, [G('seal.not-designed', 'Penetration sealing', 'ea', NOT_DESIGNED, 'sealing', '07 92 00')]),
  A('opening.seal.not-designed', 'opening.seal', 'opening', 'Opening flashing and sealing: not designed', {}, [G('seal.not-designed', 'Opening flashing and sealing', 'ea', NOT_DESIGNED, 'sealing', '07 65 00')]),
  A('protection.not-designed', 'protection.surface', 'protection', 'Corrosion protection: not designed', {}, [G('seal.not-designed', 'Corrosion protection', 'ea', NOT_DESIGNED, 'coatings', '09 96 00')]),
];

/* ------------------------------------------------------------------ roofing and foundation (milestone 8): compiled from the design */
const NO_ROOFING = 'No roofing design: start one in Quantities → Roofing and drainage.';
const NO_FOUNDATION = 'No foundation design: start one in Quantities → Foundation and floors.';
export const DESIGN8_DEFAULTS: Assembly[] = [
  A('roof.not-designed', 'roof.surface', 'roof', 'Roof: not designed', {}, [G('roof.not-designed', 'Roof covering', 'ea', NO_ROOFING, 'roofing', '07 50 00')]),
  A('roof.gutters.not-designed', 'roof.gutters', 'roof', 'Gutters: not designed', {}, [G('roof.not-designed', 'Gutters and downspouts', 'ea', NO_ROOFING, 'roofing', '07 71 23')]),
  A('roof.drains.not-designed', 'roof.drains', 'roof', 'Roof drains: not designed', {}, [G('roof.not-designed', 'Roof drains', 'ea', NO_ROOFING, 'roofing', '22 14 26')]),
  A('foundation.not-designed', 'foundation.system', 'foundation', 'Foundation: not designed', {}, [G('foundation.not-designed', 'Foundation', 'ea', NO_FOUNDATION, 'foundations', '03 30 00')]),
  // no design: nothing (the container floor assembly keeps the factory floor; no bridge is taken off)
  A('subfloor.not-designed', 'container.subfloor', 'container', 'Factory floor: kept (no foundation design)', {}, []),
  A('bridge.not-designed', 'join.bridge', 'join', 'Floor bridge: none (no foundation design)', {}, []),
];

export const ASSEMBLY_LIST: Assembly[] = [...Object.values(ASSEMBLIES), ...FLOOR_ASSEMBLIES, ...WEATHERPROOFING_DEFAULTS, ...DESIGN8_DEFAULTS];
export const assemblyById = (id: string): Assembly | undefined => ASSEMBLY_LIST.find((a) => a.id === id);

/** Slots: where an assembly applies, and the built-in default for it. */
export interface SlotDef {
  slot: string;
  label: string;
  subject: SubjectKind;
  default: string;
}
export const SLOTS: SlotDef[] = [
  { slot: 'container.box', label: 'Containers', subject: 'container', default: 'container.box' },
  { slot: 'container.interior', label: 'Container interior finish', subject: 'container', default: 'container.interior-finish' },
  { slot: 'container.floor', label: 'Container floor', subject: 'container', default: 'container.floor' },
  { slot: 'container.exterior', label: 'Container exterior', subject: 'container', default: 'container.exterior' },
  { slot: 'container.anchors', label: 'Container anchorage', subject: 'container', default: 'container.anchors' },
  { slot: 'container.subfloor', label: 'Container factory floor (foundation design)', subject: 'container', default: 'subfloor.not-designed' },
  { slot: 'wall.interior', label: 'Interior walls (4 in)', subject: 'wall', default: 'wall.interior.wood-2x4-16oc' },
  { slot: 'wall.partition', label: 'Partitions (2 in)', subject: 'wall', default: 'wall.partition.steel-stud-24oc' },
  { slot: 'opening.unit', label: 'Door and window units', subject: 'opening', default: 'opening.unit' },
  { slot: 'opening.cut', label: 'Openings cut in containers', subject: 'opening', default: 'opening.container-cut' },
  { slot: 'opening.window', label: 'Window installation', subject: 'opening', default: 'opening.window.install' },
  { slot: 'opening.door', label: 'Door installation', subject: 'opening', default: 'opening.door.install' },
  { slot: 'opening.cutout', label: 'Edges of cut-outs', subject: 'opening', default: 'opening.cutout.finish' },
  { slot: 'opening.hardware', label: 'Door hardware', subject: 'opening', default: 'opening.door.hardware' },
  { slot: 'opening.door-finish', label: 'Door finishing on site', subject: 'opening', default: 'opening.door.finish' },
  { slot: 'join.removal', label: 'Wall removals', subject: 'join', default: 'join.wall-removal' },
  { slot: 'join.bridge', label: 'Floor bridges across wall removals (foundation design)', subject: 'join', default: 'bridge.not-designed' },
  { slot: 'cut.method', label: 'Steel cuts: cutting and fabrication method', subject: 'cut', default: 'cut.not-chosen' },
  { slot: 'member.steel', label: 'Structural members', subject: 'member', default: 'member.steel' },
  { slot: 'connection.method', label: 'Structural connections and welding', subject: 'connection', default: 'connection.custom' },
  { slot: 'opening.seal', label: 'Exterior opening flashing and sealing (weatherproofing design)', subject: 'opening', default: 'opening.seal.not-designed' },
  { slot: 'seal.joint', label: 'Joint sealing (weatherproofing design)', subject: 'seal', default: 'seal.not-designed' },
  { slot: 'seal.penetration', label: 'Penetration sealing (weatherproofing design)', subject: 'seal', default: 'seal.penetration.not-designed' },
  { slot: 'protection.surface', label: 'Corrosion protection (weatherproofing design)', subject: 'protection', default: 'protection.not-designed' },
  { slot: 'roof.surface', label: 'Roofs (roofing design)', subject: 'roof', default: 'roof.not-designed' },
  { slot: 'roof.gutters', label: 'Gutters and downspouts (roofing design)', subject: 'roof', default: 'roof.gutters.not-designed' },
  { slot: 'roof.drains', label: 'Roof drains and overflow (roofing design)', subject: 'roof', default: 'roof.drains.not-designed' },
  { slot: 'foundation.system', label: 'Foundation (foundation design)', subject: 'foundation', default: 'foundation.not-designed' },
  { slot: 'outdoor.deck', label: 'Decks', subject: 'outdoor', default: 'outdoor.deck' },
  { slot: 'outdoor.patio', label: 'Patios', subject: 'outdoor', default: 'outdoor.patio' },
  { slot: 'outdoor.porch', label: 'Covered porches', subject: 'outdoor', default: 'outdoor.porch' },
  { slot: 'outdoor.framed-floor', label: 'Framed rooms outside containers', subject: 'outdoor', default: 'outdoor.framed-floor' },
  { slot: 'outdoor.stairs', label: 'Exterior stairs', subject: 'outdoor', default: 'outdoor.stairs' },
  { slot: 'outdoor.stairs-interior', label: 'Interior stairs', subject: 'outdoor', default: 'outdoor.stairs-interior' },
  { slot: 'outdoor.roof-flat', label: 'Low-slope roofs', subject: 'outdoor', default: 'outdoor.roof-flat' },
  { slot: 'outdoor.roof-gable', label: 'Pitched roofs', subject: 'outdoor', default: 'outdoor.roof-gable' },
  { slot: 'room.bathroom', label: 'Bathrooms', subject: 'room', default: 'room.bathroom' },
  { slot: 'room.floor', label: 'Room floors (rooms with their own floor)', subject: 'room', default: 'room.floor' },
  { slot: 'furniture.counter', label: 'Kitchen counters', subject: 'furniture', default: 'furniture.counter' },
  { slot: 'furniture.island', label: 'Kitchen islands', subject: 'furniture', default: 'furniture.island' },
  { slot: 'furniture.sink', label: 'Kitchen sinks', subject: 'furniture', default: 'furniture.sink' },
  { slot: 'furniture.dishwasher', label: 'Dishwashers', subject: 'furniture', default: 'furniture.dishwasher' },
  { slot: 'furniture.stove', label: 'Ranges', subject: 'furniture', default: 'furniture.stove' },
  { slot: 'furniture.fridge', label: 'Refrigerators', subject: 'furniture', default: 'furniture.fridge' },
  { slot: 'furniture.toilet', label: 'Toilets', subject: 'furniture', default: 'furniture.toilet' },
  { slot: 'furniture.vanity', label: 'Vanities', subject: 'furniture', default: 'furniture.vanity' },
  { slot: 'furniture.shower', label: 'Showers', subject: 'furniture', default: 'furniture.shower' },
  { slot: 'furniture.bathtub', label: 'Bathtubs', subject: 'furniture', default: 'furniture.bathtub' },
  { slot: 'furniture.vanitySmall', label: 'Small vanities', subject: 'furniture', default: 'furniture.vanitySmall' },
  { slot: 'furniture.vanityWall', label: 'Wall-hung basins', subject: 'furniture', default: 'furniture.vanityWall' },
  { slot: 'furniture.bathtubShower', label: 'Tubs with shower', subject: 'furniture', default: 'furniture.bathtubShower' },
  { slot: 'furniture.sinkLaundry', label: 'Laundry sinks', subject: 'furniture', default: 'furniture.sinkLaundry' },
  { slot: 'furniture.sinkUtility', label: 'Utility sinks', subject: 'furniture', default: 'furniture.sinkUtility' },
  { slot: 'furniture.sinkBar', label: 'Bar sinks', subject: 'furniture', default: 'furniture.sinkBar' },
  { slot: 'furniture.vanityDouble', label: 'Double vanities', subject: 'furniture', default: 'furniture.vanityDouble' },
  { slot: 'furniture.showerMedium', label: 'Showers, 4 × 3 ft', subject: 'furniture', default: 'furniture.showerMedium' },
  { slot: 'furniture.showerWalkIn', label: 'Walk-in showers', subject: 'furniture', default: 'furniture.showerWalkIn' },
  { slot: 'furniture.showerLarge', label: 'Large walk-in showers', subject: 'furniture', default: 'furniture.showerLarge' },
  { slot: 'furniture.showerExtraLarge', label: 'Extra-large walk-in showers', subject: 'furniture', default: 'furniture.showerExtraLarge' },
  { slot: 'furniture.tubFreestanding', label: 'Freestanding tubs', subject: 'furniture', default: 'furniture.tubFreestanding' },
  { slot: 'furniture.sauna', label: 'Saunas', subject: 'furniture', default: 'furniture.sauna' },
  { slot: 'furniture.washer', label: 'Washers', subject: 'furniture', default: 'furniture.washer' },
  { slot: 'furniture.waterHeater', label: 'Water heaters', subject: 'furniture', default: 'furniture.waterHeater' },
  { slot: 'furniture.pantry', label: 'Pantry cabinets', subject: 'furniture', default: 'furniture.pantry' },
];
export const slotDef = (slot: string) => SLOTS.find((s) => s.slot === slot);

/** Facts each subject kind provides to formulas (validated for custom assemblies). */
export const SUBJECT_FACTS: Record<SubjectKind, Record<string, string>> = {
  container: {
    L: 'interior length, ft',
    W: 'interior width, ft',
    H: 'interior height, ft',
    wallGross: 'interior wall area before deductions, sf',
    openingArea: 'openings in the container walls, sf',
    removedArea: 'wall removed by joins, sf',
    wallNet: 'interior wall area net of openings and removals, sf',
    ceiling: 'ceiling area, sf',
    floor: 'floor area, sf',
    perimeterNet: 'interior perimeter less removed walls, ft',
    doorWidth: 'total width of doors in the container walls, ft',
    skinWalls: 'exposed exterior wall skin (flat), sf',
    skinRoof: 'exposed roof (flat), sf',
    roofSeam: 'half the roof edges shared with neighbours, ft (0 with a weatherproofing design: its joint sealing measures each seam once)',
    coatWalls: '1 unless the weatherproofing design protects the exterior walls',
    coatRoof: '1 unless the weatherproofing design protects the roofs or a roofing design covers them',
    roofDesign: '1 with a roofing design (it takes off the roof, slope and drainage)',
    foundationDesign: '1 with a foundation design (it takes off supports and anchorage)',
    onGround: '1 on the lowest level, else 0',
    extOut: 'exterior walls not facing a courtyard, outside face (external size) less openings, sf',
    extIn: 'exterior walls not facing a courtyard, inside face (interior size) less openings, sf',
    extLen: 'length of exterior walls not facing a courtyard, ft',
    yardOut: 'walls facing a courtyard, outside face less openings, sf',
    yardIn: 'walls facing a courtyard, inside face less openings, sf',
    yardLen: 'length of walls facing a courtyard, ft',
    sharedIn: 'walls against a conditioned container, inside face less passages and removals, sf',
    unconIn: 'walls against an unconditioned container, inside face less passages and removals, sf',
    ...Object.fromEntries(FACE_SIDES.flatMap((s) => [[`extIn${s}`, `exterior walls on side ${s} of the container, inside face, sf`], [`yardIn${s}`, `walls facing a courtyard on side ${s}, inside face, sf`], [`sharedIn${s}`, `walls against a conditioned container on side ${s}, inside face, sf`], [`unconIn${s}`, `walls against an unconditioned container on side ${s}, inside face, sf`]])),
    roofOut: 'exposed roof (not under a container above), external footprint, sf',
    roofIn: 'ceiling below the exposed roof, interior, sf',
    ceilShIn: 'ceiling under a container above, interior, sf',
    floorOut: 'floor with its underside open (not on a container below), external footprint, sf',
    floorIn: 'floor with its underside open, interior, sf',
    floorShIn: 'floor resting on a container below, interior, sf',
  },
  wall: {
    L: 'length, ft',
    H: 'height, ft',
    nOpenings: 'openings in the wall',
    nWide: 'openings wider than 4 ft',
    openingWidth: 'total opening width, ft',
    openingArea: 'total opening area, sf',
    doorWidth: 'total door width, ft',
    studs: 'studs of wall height to buy, from the framing drawn for the wall',
    pocketWidth: 'total width of the pockets doors slide into, ft',
  },
  opening: {
    w: 'width (rough opening when a product gives one), ft',
    h: 'height, ft',
    exterior: '1 in a container wall facing outdoors; 0 in an interior wall or a wall shared with a touching container',
    panels: 'steel walls cut: 2 in a wall shared with a touching container, else 1',
    cutArea: 'steel removed, every wall cut (w × h × panels), less steel a wall removal or an earlier overlapping opening already removed, sf',
    cutLen: 'cut length, every wall cut (2 × (w + h) × panels), less edges an overlapping cut already made, ft',
    casingSides: 'faces with casing',
    leaves: 'hinged door leaves (0 for windows, sliding, pocket, barn and bifold doors)',
    pocket: '1 for a pocket door',
    barn: '1 for a barn door',
    bifoldPairs: 'pairs of bifold panels (0 when not bifold)',
    leafW: 'door leaf width, ft (barn: the opening width plus 2 in past each jamb)',
    leafArea: 'door leaf area, both faces, sf (barn: the leaf past the jambs and the head)',
    painted: '1 when the door is painted on site',
    stained: '1 when the door is stained on site',
    sealDesign: '1 when the weatherproofing design flashes and seals this exterior opening',
  },
  cut: {
    area: 'steel removed by this cut, every wall it goes through, net of earlier overlapping cuts, sf',
    cutLen: 'length of cut, every wall, edges already cut by an overlapping cut left out, ft',
    openings: '1 for an opening or wall removal that removes steel, 0 when an earlier cut already removed all of it',
    panels: 'steel walls (panels) this cut removes steel from: 2 through a shared wall, else 1',
  },
  member: {
    n: 'pieces: the count entered (× steel walls when one set goes in each wall)',
    L: 'length of each bar, ft: by its length rule from the element (span, span + entered bearing, height) or entered',
    plf: 'weight per foot of the section, lb/ft (entered)',
    plateSf: 'area of each plate, sf (entered width × length)',
    psf: 'weight per square foot of the plate, lb/sf (entered)',
    bar: '1 for a bar (tube, channel, beam, angle)',
    plate: '1 for a plate',
  },
  connection: {
    weldLf: 'weld length, ft: joints × segments × segment length from the detail, or the entered allowance',
    joints: 'joints (from the detail)',
    segments: 'weld segments (joints × segments per joint)',
    bolts: 'bolts (joints × bolts per joint)',
    welded: '1 for a welded connection',
    bolted: '1 for a bolted connection',
    allowance: '1 when the weld length is an estimating allowance',
  },
  join: { Lr: 'removed length along the shared wall (external length for a whole wall), ft', La: 'removed length inside the first container, ft', Lb: 'removed length inside the second container, ft', Hc: 'lower interior height, ft', Hr: 'removal height (Hc for a whole wall), ft' },
  outdoor: { A: 'plan area, sf', long: 'longer side, ft', short: 'shorter side, ft' },
  room: { A: 'net floor area, sf', P: 'perimeter, ft', doorWidth: 'total width of doors in the room’s walls, ft', tileFloor: '1 when a bathroom floor is tiled (no other floor chosen), else 0' },
  furniture: { long: 'longer side of the footprint, ft', short: 'shorter side, ft', A: 'footprint area, sf' },
  seal: {
    len: 'joint length, ft: each joint once (corners: the corner height)',
    runs: 'separate runs (seams, corners)',
    count: 'penetrations in the group',
  },
  protection: {
    flat: 'flat (projected) area of the surface, sf',
    edgeLen: 'cut length of openings and wall removals (net of overlaps), ft',
  },
  roof: {
    plan: 'roof plan area open to the sky, sf',
    openEdge: 'edges open to outdoors or an open courtyard, ft',
    cornerNet: 'outward less inward corners between open edges',
    eave: 'eave edges, ft',
    eaveEnds: 'eave ends at outward less inward corners',
    rake: 'rake edges (plan length), ft',
    rakeEnds: 'rake ends at outward less inward corners',
    high: 'high edges of a flat or shed roof, ft',
    highEnds: 'high-edge ends at outward less inward corners',
    ridge: 'ridge of a gable, ft',
    ridgeEnds: 'ridge ends over an open rake',
    wallEdge: 'edges against a wall, ft',
    across: 'length along the eaves, ft',
    opens: 'roof openings',
    openArea: 'roof openings, sf',
    openPerim: 'roof openings, perimeter, ft',
    toYard: 'eave draining into an open courtyard, ft',
    noWalls: '1 when no edge of the roof meets a wall',
    gutter: 'gutter length (eaves, collinear eaves joined), ft',
    gutterEnds: 'gutter ends at outward less inward corners',
    runs: 'gutter runs',
    downspouts: 'downspouts (each run ÷ the longest run per downspout, rounded up)',
    downspoutLen: 'downspout pipe, roof to the lowest floor, ft',
    drains: 'roof drains (entered)',
    overflows: 'overflow scuppers or drains (entered)',
  },
  foundation: {
    supports: 'support points (corners, intermediate, extra)',
    corners: 'corner supports',
    outline: 'outer and courtyard perimeter of the ground level, ft',
    underWalls: 'outline plus shared faces once, ft',
    foot: 'footprint of the ground containers, sf',
    slabArea: 'slab area (footprint, plus covered conditioned courtyards when included), sf',
  },
};

/** Line and parameter builders, for assemblies compiled elsewhere (the insulation design). */
export const assemblyBuilders = { param: p, waste, line: L, gapLine: G } as const;
