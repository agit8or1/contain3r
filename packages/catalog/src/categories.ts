/**
 * Product category tree (both 2026-12-13 directives). Paths are 'top/leaf'. `keys` lists the
 * registered spec keys that matter for search, comparison and requirement checks in that leaf.
 */
import type { SpecKey } from './spec-keys.js';

type Leaf = { label: string; keys?: SpecKey[] };
type Top = { label: string; leaves: Record<string, Leaf> };

const OPENING: SpecKey[] = ['width', 'height', 'rough-opening-width', 'rough-opening-height', 'operation', 'frame-material', 'glazing', 'u-factor', 'shgc', 'design-pressure-pos', 'design-pressure-neg'];
const DOOR: SpecKey[] = ['width', 'height', 'thickness', 'rough-opening-width', 'rough-opening-height', 'material', 'handing', 'operation', 'fire-rating-minutes', 'design-pressure-pos', 'design-pressure-neg', 'u-factor'];

export const CATEGORIES: Record<string, Top> = {
  containers: { label: 'Shipping containers', leaves: { iso: { label: 'ISO containers', keys: ['length', 'width', 'height', 'grade'] }, modified: { label: 'Modified containers' } } },
  doors: {
    label: 'Doors',
    leaves: {
      'interior-prehung': { label: 'Interior prehung doors', keys: DOOR },
      'exterior-entry': { label: 'Exterior entry doors', keys: DOOR },
      'sliding-patio': { label: 'Sliding patio doors', keys: DOOR },
      french: { label: 'French doors', keys: DOOR },
      pocket: { label: 'Pocket doors', keys: DOOR },
      bifold: { label: 'Bifold doors', keys: DOOR },
      barn: { label: 'Barn doors (slab)', keys: DOOR },
      garage: { label: 'Garage doors', keys: DOOR },
      'fire-rated': { label: 'Fire-rated doors', keys: DOOR },
      commercial: { label: 'Commercial doors', keys: DOOR },
      frames: { label: 'Door frames', keys: ['width', 'height', 'depth', 'material'] },
      hardware: { label: 'Hinges, locks and handles', keys: ['material', 'finish'] },
      weatherstripping: { label: 'Weather stripping', keys: ['length', 'material'] },
    },
  },
  windows: {
    label: 'Windows',
    leaves: {
      'single-hung': { label: 'Single-hung', keys: OPENING },
      storm: { label: 'Storm windows', keys: ['operation', 'frame-material', 'glazing', 'emissivity', 'solar-transmittance', 'air-leakage-rating', 'climate-rating'] },
      'double-hung': { label: 'Double-hung', keys: OPENING },
      casement: { label: 'Casement', keys: OPENING },
      awning: { label: 'Awning', keys: OPENING },
      picture: { label: 'Picture / fixed', keys: OPENING },
      sliding: { label: 'Sliding', keys: OPENING },
      'bay-bow': { label: 'Bay and bow', keys: OPENING },
      egress: { label: 'Egress windows', keys: [...OPENING, 'egress-clear-area'] },
      skylight: { label: 'Skylights', keys: OPENING },
      'frames-screens': { label: 'Frames and screens', keys: ['width', 'height', 'material'] },
      'flashing-install': { label: 'Flashing and installation materials', keys: ['width', 'length', 'material'] },
    },
  },
  structural: {
    label: 'Structural steel and reinforcement',
    leaves: {
      tube: { label: 'Steel tubing (HSS)', keys: ['width', 'height', 'thickness', 'length', 'grade'] },
      beams: { label: 'I-beams and H-beams', keys: ['depth', 'width', 'length', 'weight', 'grade'] },
      channel: { label: 'Channels', keys: ['depth', 'width', 'thickness', 'length', 'grade'] },
      angle: { label: 'Angles', keys: ['width', 'thickness', 'length', 'grade'] },
      plate: { label: 'Plate', keys: ['width', 'length', 'thickness', 'grade'] },
      connectors: { label: 'Structural connectors and bolts', keys: ['material', 'finish', 'grade'] },
      welding: { label: 'Welding supplies', keys: ['material'] },
    },
  },
  foundations: {
    label: 'Concrete and foundations',
    leaves: {
      concrete: { label: 'Concrete (bagged and ready-mix)' },
      rebar: { label: 'Reinforcing bar', keys: ['length', 'grade'] },
      block: { label: 'Concrete block', keys: ['width', 'height', 'depth'] },
      anchors: { label: 'Anchors and embeds', keys: ['length', 'material', 'finish'] },
      forms: { label: 'Forms and piers', keys: ['width', 'length', 'height'] },
      'vapor-drainage': { label: 'Vapour barriers, drainage, waterproofing', keys: ['thickness', 'material'] },
    },
  },
  framing: {
    label: 'Lumber and framing',
    leaves: {
      dimensional: { label: 'Dimensional lumber', keys: ['width', 'thickness', 'length', 'grade', 'material'] },
      engineered: { label: 'Engineered lumber (LVL, I-joist)', keys: ['depth', 'width', 'length', 'grade'] },
      sheathing: { label: 'Plywood and OSB', keys: ['width', 'length', 'thickness', 'grade'] },
      'metal-studs': { label: 'Metal studs and track', keys: ['width', 'length', 'gauge'] },
      fasteners: { label: 'Fasteners and connectors', keys: ['length', 'material', 'finish'] },
    },
  },
  envelope: {
    label: 'Insulation and building envelope',
    leaves: {
      'spray-foam': { label: 'Spray foam (open/closed cell)', keys: ['r-value', 'thickness'] },
      rigid: { label: 'Rigid foam', keys: ['width', 'length', 'thickness', 'r-value'] },
      'mineral-wool': { label: 'Mineral wool', keys: ['width', 'length', 'thickness', 'r-value'] },
      fiberglass: { label: 'Fiberglass', keys: ['width', 'length', 'thickness', 'r-value'] },
      membranes: { label: 'Vapour barriers, house wrap, membranes', keys: ['width', 'length', 'thickness'] },
      siding: { label: 'Siding and cladding', keys: ['width', 'length', 'thickness', 'material', 'finish'] },
      drywall: { label: 'Drywall and cement board', keys: ['width', 'length', 'thickness', 'fire-rating-minutes'] },
    },
  },
  roofing: {
    label: 'Roofing',
    leaves: {
      metal: { label: 'Metal and standing seam', keys: ['width', 'length', 'gauge', 'finish'] },
      shingles: { label: 'Shingles' },
      membranes: { label: 'Membranes and underlayment', keys: ['width', 'length', 'thickness'] },
      flashing: { label: 'Flashing', keys: ['length', 'width', 'material'] },
      gutters: { label: 'Gutters and downspouts', keys: ['length', 'width', 'material'] },
    },
  },
  electrical: {
    label: 'Electrical',
    leaves: {
      panels: { label: 'Panels and breakers', keys: ['amperage', 'voltage'] },
      wire: { label: 'Wire and cable', keys: ['length', 'gauge'] },
      conduit: { label: 'Conduit', keys: ['length', 'width', 'material'] },
      devices: { label: 'Outlets, switches, GFCI/AFCI', keys: ['amperage', 'voltage', 'color'] },
      lighting: { label: 'Lighting and fixtures', keys: ['voltage', 'finish'] },
      'ceiling-fans': { label: 'Ceiling fans', keys: ['diameter', 'fan-efficacy-cfm-w', 'rated-location', 'unit-type'] },
      'life-safety': { label: 'Smoke and CO detectors' },
      'grounding-surge': { label: 'Grounding and surge protection' },
    },
  },
  plumbing: {
    label: 'Plumbing',
    leaves: {
      pipe: { label: 'Pipe (PEX, PVC, CPVC, copper)', keys: ['width', 'length', 'material'] },
      'valves-fittings': { label: 'Valves and fittings', keys: ['width', 'material'] },
      'water-heaters': { label: 'Water heaters', keys: ['voltage', 'width', 'height'] },
      'treatment-pumps': { label: 'Filtration and pumps', keys: ['flow-gpm', 'voltage'] },
      fixtures: { label: 'Toilets, sinks, faucets, showers, tubs', keys: ['width', 'depth', 'height', 'flow-gpm', 'flush-gpf', 'finish'] },
      'drain-vent-septic': { label: 'Drainage, venting, septic components', keys: ['width', 'material'] },
    },
  },
  hvac: {
    label: 'HVAC',
    leaves: {
      'mini-split': { label: 'Mini-splits and heat pumps', keys: ['cooling-capacity-btuh', 'heating-capacity-btuh', 'seer2', 'hspf2', 'voltage'] },
      central: { label: 'Central air and air handlers', keys: ['cooling-capacity-btuh', 'seer2', 'voltage'] },
      ducts: { label: 'Ductwork, registers, returns', keys: ['width', 'height', 'length', 'material'] },
      ventilation: { label: 'Ventilation, exhaust fans, ERV/HRV', keys: ['airflow-cfm', 'sound-sones', 'duct-diameter', 'fan-efficacy-cfm-w', 'unit-type'] },
      'room-ac': { label: 'Room and window air conditioners', keys: ['cooling-capacity-btuh', 'ceer', 'voltage', 'width', 'height', 'depth'] },
      controls: { label: 'Thermostats and controls' },
      'line-sets': { label: 'Refrigerant piping', keys: ['length', 'width'] },
    },
  },
  finishes: {
    label: 'Interior finishes',
    leaves: {
      flooring: { label: 'Flooring (tile, vinyl, hardwood, carpet)', keys: ['width', 'length', 'thickness', 'material', 'finish'] },
      cabinets: { label: 'Cabinets', keys: ['width', 'height', 'depth', 'material', 'finish'] },
      countertops: { label: 'Countertops', keys: ['width', 'length', 'thickness', 'material'] },
      paint: { label: 'Paint and coatings', keys: ['color', 'finish'] },
      trim: { label: 'Trim, baseboard, crown', keys: ['width', 'length', 'thickness', 'material'] },
      panels: { label: 'Wall panels', keys: ['width', 'length', 'thickness', 'material'] },
    },
  },
  appliances: { label: 'Appliances', leaves: { kitchen: { label: 'Kitchen appliances', keys: ['width', 'height', 'depth', 'voltage', 'amperage'] }, laundry: { label: 'Laundry', keys: ['width', 'height', 'depth', 'voltage'] }, dehumidifiers: { label: 'Dehumidifiers', keys: ['water-removal-pints-day', 'integrated-energy-factor', 'annual-energy-kwh', 'unit-type'] } } },
  hardware: { label: 'Hardware and fasteners', leaves: { fasteners: { label: 'Screws, nails, anchors', keys: ['length', 'material', 'finish'] }, general: { label: 'General hardware' } } },
  waterproofing: { label: 'Waterproofing and sealants', leaves: { sealants: { label: 'Sealants and caulks' }, membranes: { label: 'Waterproofing membranes', keys: ['width', 'length', 'thickness'] } } },
  site: { label: 'Site preparation and landscaping', leaves: { aggregate: { label: 'Aggregate and fill' }, landscaping: { label: 'Landscaping' }, drainage: { label: 'Site drainage', keys: ['width', 'length', 'material'] }, disposal: { label: 'Waste disposal and scrap recycling' } } },
  tools: { label: 'Tools and equipment', leaves: { rental: { label: 'Equipment rental' }, tools: { label: 'Tools' }, 'cutting-consumables': { label: 'Cutting and grinding consumables (wheels, discs, blades, plasma tips)' } } },
};

export type CategoryPath = `${string}/${string}`;

export function isCategoryPath(p: string): boolean {
  const [top, leaf, ...rest] = p.split('/');
  return rest.length === 0 && !!top && !!leaf && !!CATEGORIES[top]?.leaves[leaf];
}

export const categoryPaths = (): CategoryPath[] => Object.entries(CATEGORIES).flatMap(([t, v]) => Object.keys(v.leaves).map((l) => `${t}/${l}` as CategoryPath));

/** 'windows' matches every 'windows/…'; 'windows/casement' matches only itself. */
export const inCategory = (path: string, filter: string): boolean => path === filter || path.startsWith(`${filter}/`);
