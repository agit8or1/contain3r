/**
 * The one way a home made by the program (a sample, the design wizard, any later template) is finished
 * before anyone sees it: its systems are laid out, it is checked like every other design, what can be
 * corrected is corrected, and it is checked again (directive 2026-12-27, phases 4 and 21). Designs people
 * drew are never put through this: theirs are corrected only when they ask (correct-all.ts).
 */
import { offTheWalls } from './off-walls.js';
import { type Climate, type EnergyChoices, presetDesign, withFloorInsulated, starterFoundation, starterRoofing, factoryRoofing, starterWeatherproofing, type Design, type FoundationSystem, type RoofingDesign } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { correctAll } from './correct-all.js';
import { canCorrect, findings, type Finding } from './findings.js';
import { furnishEmptyRooms } from './furnish.js';
import { follow } from './correct.js';
import { keepingSteel } from './steel.js';
import { largestShowers } from './shower-size.js';
import { withStorageUnits, type StorageWish } from './storage-unit.js';
import { storagePlan } from './storage.js';
import { recovering } from '../space/recover.js';

export interface HomeSystems {
  electrical: boolean;
  hvac: boolean;
  /** a starting preset of the insulation design; its layers decide the finished sizes of the rooms */
  insulation?: 'A' | 'B';
  /** the climate the walls are checked for; asked of the owner, never guessed from the address */
  climate?: Climate;
  /** sealing of joints, windows and doors */
  weatherproofing?: boolean;
  /** a covering for the roof that was built */
  roofing?: boolean;
  /** electric or gas, where the owner said so: circuits, plans and costs follow */
  energy?: EnergyChoices;
  /** only when the owner chose one: it depends on the soil, so the program never picks it */
  foundation?: FoundationSystem;
  /** 'keep': a wide opening in place of each whole removed wall where nothing stops working; missing: as the layout has it */
  steel?: 'keep';
  /** false: the rooms stay as the layout draws them. For a first look at many layouts; what is shown to anyone goes through the engine */
  space?: false;
  /** a pantry, and closets for clothes, coats and linen, where they fit and cause nothing */
  storage?: boolean;
  /** 'large': every shower as large as its room takes without a new problem; missing: as the kind of bathroom has it */
  showers?: 'large';
  /** containers for storage or as a secure room, joined to the home or set apart */
  units?: readonly StorageWish[];
}
/**
 * The construction choices a home starts with. They are the starting points of the Construction panels:
 * a choice for each system, with product data, sizes and engineering left open and listed as missing.
 */
export function withConstruction(d: Design, s: HomeSystems): Design {
  // by the roof that stands there, not the one asked for: a pitched one is not built over every layout
  const has = (type: string) => Object.values(d.entities).some((e) => e.kind === 'outdoor' && e.type === type);
  const roofing = (): RoofingDesign => (!has('roofPitched') && !has('roofFlat') ? factoryRoofing() : { ...starterRoofing(), ...(has('roofPitched') ? { system: 'over-roof', config: 'gable', overRoofCovering: 'standing-seam' } : { system: 'tpo' }) });
  return {
    ...d,
    ...(s.insulation ? { insulation: { ...(s.foundation === 'slab' ? presetDesign(s.insulation) : withFloorInsulated(presetDesign(s.insulation))), ...(s.climate ? { climate: s.climate } : {}) } } : {}),
    ...(s.weatherproofing ? { weatherproofing: starterWeatherproofing() } : {}),
    ...(s.roofing ? { roofing: roofing() } : {}),
    ...(s.energy && Object.keys(s.energy).length ? { energy: { ...d.energy, ...s.energy } } : {}),
    ...(s.foundation ? { foundation: { ...starterFoundation(), system: s.foundation } } : {}),
  };
}
export interface FinishedHome {
  design: Design;
  /** what was corrected on the way, in words */
  corrected: string[];
  /** what still does not work or should be looked at; empty for a home without an avoidable problem */
  left: Finding[];
  /** the search was ended early: what was asked for and not looked at to the end */
  early?: string;
}
const HARD: ReadonlySet<Finding['severity']> = new Set<Finding['severity']>(['critical', 'warning', 'missing']);

/** ways the space engine looks at in a home nobody has seen yet: nearly every home has no better one left before that */
const LOOKS = 160;

/** Says what it is doing. Answer true to end the searches (use of the floor, steel kept) with the best found so far. */
export function* finishing(d: Design, systems: HomeSystems = { electrical: true, hvac: true }): Generator<string, FinishedHome> {
  // before the systems: their lights, outlets and alarms are laid out with those of the home
  const more = systems.units?.length ? yield* withStorageUnits(d, systems.units) : { design: d, changes: [] };
  yield 'the systems and the checks';
  const made = finished(more.design, systems);
  const planned = more.changes.length ? { ...made, corrected: [...more.changes, ...made.corrected] } : made;
  let roomy = systems.space === false ? planned : yield* withRoom(planned);
  if (systems.showers === 'large') {
    const r = yield* largestShowers(roomy.design);
    if (r.changes.length) roomy = { design: r.design, corrected: [...roomy.corrected, ...r.changes], left: findings(r.design).filter((x) => HARD.has(x.severity)) };
  }
  yield 'the last checks';
  const home = systems.storage ? withStorage(roomy) : roomy;
  if (systems.steel !== 'keep') return home;
  // last, on the home as it is lived in: an opening has to leave every way, outlet and duct working
  const steps = keepingSteel(home.design);
  let enough = false;
  let s = steps.next();
  while (!s.done) {
    enough = !!(yield `the steel that can stay, ${s.value}`);
    s = steps.next(...((enough ? [true] : []) as []));
  }
  const early = enough ? { early: 'Not every removed wall was looked at for keeping more steel: the Checks tab has options for each' } : {};
  if (!s.value) return { ...home, ...early };
  const design = s.value.next;
  return { ...early, design, corrected: [...home.corrected, ...s.value.changes], left: findings(design).filter((x) => HARD.has(x.severity)) };
}
/** The better use of the floor the space engine finds (directive 2026-12-28, sections 21 and 23). A building without bedrooms is not judged as a home: the engine finds nothing in it. */
export function* withRoom(home: FinishedHome, looks = LOOKS): Generator<string, FinishedHome> {
  const r = yield* recovering(home.design, { looks });
  if (!r.steps.length) return home;
  return { design: r.next, corrected: [...home.corrected, ...r.steps.map((s) => s.label)], left: findings(r.next).filter((x) => HARD.has(x.severity)) };
}
export function finishHome(d: Design, systems?: HomeSystems): FinishedHome {
  const run = finishing(d, systems);
  for (;;) {
    const s = run.next();
    if (s.done) return s.value;
  }
}
function withStorage(home: FinishedHome): FinishedHome {
  const { places } = storagePlan(home.design);
  if (!places.length) return home;
  const design = follow(home.design, { ...home.design, entities: { ...home.design.entities, ...Object.fromEntries(places.map((p) => [p.item.id, p.item])) } });
  return { design, corrected: [...home.corrected, ...places.map((p) => p.label)], left: findings(design).filter((x) => HARD.has(x.severity)) };
}
function finished(d: Design, systems: HomeSystems): FinishedHome {
  // first what decides the sizes of the rooms, then what is placed in them
  const built = withConstruction(d, systems);
  let design = furnishEmptyRooms(offTheWalls(built)?.next ?? built);
  if (systems.electrical) design = withElectrical(design);
  if (systems.hvac) design = withHvac(design);
  // a system left out on purpose is not put back
  const unwanted = (x: Finding) => (!systems.electrical && (x.category === 'electrical' || x.rule === 'hvac.airless' || x.rule === 'hvac.no-fan')) || (!systems.hvac && (x.category === 'hvac' || x.rule === 'plumbing.no-heater'));
  const found = findings(design).filter((x) => HARD.has(x.severity));
  const want = found.filter((x) => canCorrect(x.rule) && !unwanted(x));
  if (!want.length) return { design, corrected: [], left: found };
  // nobody has chosen anything in this home yet, so another door or a smaller basin takes nothing away;
  // a bed was asked for by its size: a smaller one waits for the owner's yes
  const plan = correctAll(design, { allowAsks: true, sameRooms: true, keepBeds: true, keepShell: true, exclude: new Set(found.filter(unwanted).map((x) => x.id)) });
  design = plan.next;
  return { design, corrected: plan.steps.map((s) => s.proposal.label), left: plan.after.filter((x) => HARD.has(x.severity)) };
}
