/**
 * The roofs side by side for this home (directive of 2027-01-01, section 17). Each is tried on a copy and priced by the
 * same average prices as the plans; the design is not changed. The original steel roofs are one of them, with no new
 * roof charged. What is said of a kind is general; whether it is possible here is for the engineer and the roofer.
 */
import { roofJoints } from '@contain3r/engine';
import { factoryRoofing, formatLength, systemFor, starterRoofing, type Design, type RoofConfig, type RoofSystem, type RoofingDesign } from '@contain3r/model/v4';
import { roofSurvey } from '@contain3r/geometry';
import { planCost } from '../costs.js';

export const ROOF_OPTIONS_NOTICE = 'A comparison to talk over with an engineer and a roofer, not a design and not a recommendation. Every kind but the first brings weight or fastenings that the engineer has to agree to.';

/** the roof insulation lies on the container steel, so something has to cover it */
export function insulatedAbove(d: Design): boolean {
  const ins = d.insulation;
  return !!ins && Object.values(d.entities).some((e) => {
    if (e.kind !== 'container') return false;
    const layers = systemFor(ins, e.id, 'roof')?.layers.filter((l) => l.enabled) ?? [];
    const steel = layers.findIndex((l) => l.kind === 'container-steel');
    return steel > 0 && layers.slice(0, steel).some((l) => l.kind === 'rigid-board' || /foam|batt|wool/.test(l.kind));
  });
}

interface Kind {
  label: string;
  system: RoofSystem;
  config: RoofConfig;
  adds: string;
  upkeep: string;
  damp: string;
  solar: string;
  energy: string;
}
const NEW_LAYER = 'Rain is kept off the steel and its seams; moist air from inside can still reach cold steel from below, so insulation and the air barrier under it stay as important.';
const OVER = 'Rain is kept off the steel roofs; the space between has to be open to the air so that it dries.';
const INSIDE = 'Only what is put inside or on top of it insulates; the steel itself does not.';
export const ROOF_KINDS = {
  factory: { label: 'Keep the original steel roofs', system: 'factory', config: 'flat', adds: 'Nothing new; repair where a look at each roof asks for it, and a way to close every joint.', upkeep: 'Look at joints, dents, rust and coating every year, and after storms; clear leaves from the low spots.', damp: 'The steel gets cold and hot with the weather: water condenses under it where warm air from inside reaches it.', solar: 'Rails are not fixed to an original roof before the structural engineer has looked at it.', energy: INSIDE },
  coating: { label: 'Original steel roofs with a protective coating', system: 'container-upgrade', config: 'flat', adds: 'Cleaning, primer and a coating; the joints still need a detail of their own.', upkeep: 'The coating is renewed after the years its maker says.', damp: 'As the original roof: a coating keeps rain out, not condensation.', solar: 'As for the original roof; every fastener breaks the coating and has to be sealed.', energy: 'A light coating takes in less sun; how much less is on its data sheet.' },
  membrane: { label: 'Membrane over the containers', system: 'tpo', config: 'flat', adds: 'Insulation boards, membrane, edge metal and flashing at walls; drains or gutters.', upkeep: 'Look at seams, edges and drains twice a year; no sharp feet or tools on it.', damp: NEW_LAYER, solar: 'Ballasted or fixed frames are possible on many; weight and holes are for the engineer and the membrane maker.', energy: 'Boards above the steel insulate all of it, ribs and rails included.' },
  'metal-shed': { label: 'Metal roof, one slope', system: 'standing-seam', config: 'shed', adds: 'A frame or tapered base for the slope, panels, trim, gutters on the low side.', upkeep: 'Look at screws, trim and gutters every year.', damp: NEW_LAYER, solar: 'Clamps on the standing seams need no holes; the slope faces one way.', energy: 'Insulation fits between the steel and the panels, if it is planned.' },
  'metal-gable': { label: 'Metal roof with a ridge', system: 'standing-seam', config: 'gable', adds: 'A frame for the two slopes, panels, ridge and gable trim, gutters on both sides.', upkeep: 'Look at screws, ridge and gutters every year.', damp: NEW_LAYER, solar: 'Clamps on the standing seams need no holes; one slope gets more sun than the other.', energy: 'Insulation fits between the steel and the panels, if it is planned.' },
  'over-shed': { label: 'Separate roof over the home, one slope', system: 'over-roof', config: 'shed', adds: 'Posts or frames, purlins, covering, bracing against wind from below, and footings or corner fittings that carry it.', upkeep: 'Look at the frame, bolts and covering every year; the steel roofs below stay within reach.', damp: OVER, solar: 'Can be designed to carry panels from the start.', energy: 'Shades the containers; insulation is still needed in or on them.' },
  'over-gable': { label: 'Separate roof over the home, with a ridge', system: 'over-roof', config: 'gable', adds: 'Trusses or frames, purlins, covering, bracing against wind from below, and footings or corner fittings that carry it.', upkeep: 'Look at the frame, bolts and covering every year; the steel roofs below stay within reach.', damp: OVER, solar: 'Can be designed to carry panels from the start.', energy: 'Shades the containers; insulation is still needed in or on them.' },
} as const satisfies Record<string, Kind>;
export type RoofKindId = keyof typeof ROOF_KINDS;
export const ROOF_KIND_IDS = Object.keys(ROOF_KINDS) as RoofKindId[];
export const ROOF_NOT_HERE = 'Hip roofs, planted roofs, roof decks, canopies over a part and a roof over the courtyard alone are not among them: this program cannot measure those shapes here, and an engineer designs them.';

/** the roofing design with this kind in it; what was entered besides stays */
export function withRoofKind(d: Design, id: RoofKindId): RoofingDesign {
  const k: Kind = ROOF_KINDS[id];
  const base = d.roofing ?? (k.system === 'factory' ? factoryRoofing() : starterRoofing());
  // one container's own shape was for the roof it had, and a kind chosen here is for all of them
  const roofs = Object.fromEntries(Object.entries(base.roofs).map(([c, { config: _c, keep: _k, ...o }]) => { void _c; void _k; return [c, o] as const; }).filter(([, o]) => Object.keys(o).length));
  const gutters = base.gutters ?? (k.system === 'factory' || k.system === 'container-upgrade' ? undefined : { enabled: true });
  return { ...base, system: k.system, config: k.config, roofs, ...(gutters ? { gutters } : {}) };
}

export interface RoofOption {
  id: RoofKindId;
  chosen: boolean;
  /** more than keeping the original roofs, by average prices; null: nothing of it has a price */
  more: { cents: number; lowCents: number; highCents: number } | null;
  /** work of this roof without a price */
  open: string[];
  /** how much higher the home gets */
  height: string;
  kind: Kind;
}
export interface RoofOptions {
  options: RoofOption[];
  joints: number;
  /** a sum of the owner for the outside has the roof in it: no roof is priced beside it */
  ownSum: boolean;
  /** not entered yet, and every kind depends on it */
  missing: string[];
}

const FRAME = 'Frame of the separate roof';
export function roofOptions(d: Design): RoofOptions | null {
  const { parts } = roofSurvey(d);
  if (!parts.length) return null;
  const tried = (id: RoofKindId): Design => ({ ...d, roofing: withRoofKind(d, id) });
  const base = planCost({ ...d, roofing: factoryRoofing() });
  const wide = Math.max(...parts.map((p) => Math.min(p.bounds.maxX - p.bounds.minX, p.bounds.maxY - p.bounds.minY)));
  const pitch = d.roofing?.pitchIn12;
  const rise = (share: number) => (pitch ? `About ${formatLength((wide * share * pitch) / 12, d.units)} at the ${pitch} in 12 entered` : `About ${formatLength((wide * share) / 12, d.units)} for each 1 in 12 of slope: no slope is entered`);
  const site = d.conditions ?? {};
  const joints = roofJoints(d).joints.length;
  return {
    joints,
    ownSum: !!d.allowances['plan.sumOutside'],
    missing: [
      ...(site.snowPsf ? [] : ['the snow load']), ...(site.windMph ? [] : ['the wind speed']),
      ...(parts.every((p) => d.roofing?.surveys?.[p.containerId]?.condition) ? [] : ['the condition of the original roofs']),
    ],
    options: ROOF_KIND_IDS.map((id): RoofOption => {
      const kind: Kind = ROOF_KINDS[id];
      const c = planCost(tried(id));
      const more = { cents: c.totalCents - base.totalCents, lowCents: c.lowCents - base.lowCents, highCents: c.highCents - base.highCents };
      return {
        id,
        chosen: !!d.roofing && d.roofing.system === kind.system && (kind.config === 'flat' || d.roofing.config === kind.config) && (kind.system === 'factory' || !Object.values(d.roofing.roofs).some((r) => r.keep)),
        more: id === 'factory' || more.cents ? more : null,
        // what the averages on record leave out by their own words; paint and cladding have their own line in the estimate
        open: [...c.excluded.filter((x) => x.label === FRAME).map((x) => x.label), ...(kind.system === 'factory' && insulatedAbove(d) ? ['the roof insulation lies on the steel now: without a covering it has to go inside, which is not in this figure'] : []), ...(kind.system === 'factory' || kind.system === 'container-upgrade' ? ['repair of the original roofs'] : []), ...(joints && (kind.system === 'factory' || kind.system === 'container-upgrade') ? ['covers over the joints between them'] : []), ...(id === 'membrane' ? ['the insulation boards'] : kind.system === 'standing-seam' ? ['the frame or deck under the panels'] : [])],
        height: kind.config === 'flat' ? (id === 'membrane' ? 'The thickness of the boards and the membrane' : 'Nothing') : `${rise(kind.config === 'gable' ? 0.5 : 1)}${kind.system === 'over-roof' ? ', over one container’s width; a frame over several is higher, by its drawings' : ''}`,
        kind,
      };
    }),
  };
}
