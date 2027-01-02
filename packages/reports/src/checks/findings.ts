/**
 * Findings (directive 2026-12-27, phase 1): every check of a design as one list, each with a name that
 * stays the same while the problem does, what was measured against what, where the limit comes from,
 * and what can be done about it. The checks themselves are in plan.ts, structure.ts, conflicts.ts and
 * code.ts; the corrections are in correct.ts. Pure: the same design always gives the same list.
 */
import { intentGaps } from './intent.js';
import { inText, CONDITIONS, FIRST_CONDITIONS, FURNITURE_DEFS, conditionProblems, containerLabel, formatLength, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { loadEstimate, WAIT_GAL, hotWaits, propertyCheck, steelLimitBreaks, designSnapshot, equipment, plumbingPlan, type TakeoffV2 } from '@contain3r/engine';
import { READ_LABELS, editionFor, reviewOf, type CodeRule, type RulePack, type RuleReviews } from './code.js';
import { conflicts, type RunPath } from './conflicts.js';
import { rootCauses } from './rule-facts.js';
import { drainSpace } from './drain-space.js';
import { STAND_MM, clearAround, designFacts, mostlyHall, standing, type Facts, type RoomFacts } from './facts.js';
import { LARGE_ROOM_MM2, ROOM_USES } from '@contain3r/render3d';
import { outdoorsOnly, planCheck } from './plan.js';
import { structureCheck } from './structure.js';
import { livabilityRemarks } from './livability.js';
import { accessRemarks } from './accessible.js';
import { bodyRemarks } from './body.js';
import { wallRemarks } from './service-space.js';
import { relationRemarks } from './relations.js';
import { envelopeRemarks, lightRemarks, serviceRemarks } from './surroundings.js';
import { geometryRemarks, wayRemarks } from './measured.js';
import type { CheckItem } from './types.js';

export const FINDING_SEVERITY = {
  critical: 'Will not work as drawn',
  warning: 'Worth a look',
  missing: 'Missing information',
  professional: 'Needs a professional',
  info: 'For information',
} as const;
export type FindingSeverity = keyof typeof FINDING_SEVERITY;

/** what can be done about a finding (directive phase 1) */
export const CORRECTION_CLASSES = {
  auto: 'Can be corrected automatically',
  choose: 'Can be corrected after you choose how',
  information: 'Needs information only you have',
  redesign: 'Needs a change to the layout',
  engineer: 'Needs professional engineering',
  note: 'For information only',
} as const;
export type CorrectionClass = keyof typeof CORRECTION_CLASSES;

export const FINDING_CATEGORIES = {
  layout: 'Containers and walls',
  openings: 'Doors and windows',
  access: 'Getting around',
  furniture: 'Furniture',
  fixtures: 'Fixture clearances',
  rooms: 'Rooms',
  living: 'Living in it (advice)',
  electrical: 'Electrical',
  plumbing: 'Water and drains',
  hvac: 'Heating, cooling and air',
  service: 'Room to service equipment',
  envelope: 'Insulation, roof and weather',
  light: 'Light and air',
  trades: 'Conflicts between trades',
  structure: 'Structure',
  foundation: 'Foundation',
} as const;
export type FindingCategory = keyof typeof FINDING_CATEGORIES;

/** a working next step for what the program cannot correct itself: where to enter or choose it */
export interface FindingAction {
  label: string;
  /** section of the Quantities tab, a dialog, the layout wizard, the opening itself, or the list for the engineer */
  open: 'foundation' | 'structure' | 'site' | 'insulation' | 'roofing' | 'weatherproofing' | 'code' | 'wizard' | 'product' | 'opening' | 'engineer';
}

export interface Measurement {
  /** what was measured: “Middle of the toilet to the nearest side” */
  what: string;
  mm: number;
  /** the limit, and how far the measurement falls short of it */
  requiredMm: number;
  shortMm: number;
  method: string;
}
export interface FindingSource {
  /** “Florida Building Code, Residential, 8th Edition (2023), R307.1”, or this program’s planning rule */
  title: string;
  url?: string;
  /** of the code it is from, such as “8th Edition (2023)” */
  edition?: string;
  /** whether a person has compared the rule with its source */
  verified: boolean;
  status: string;
}

export interface Finding {
  /** the same for the same problem of the same parts, on every run and after unrelated edits: F-1A2B3C */
  id: string;
  rule: string;
  ruleVersion: number;
  category: FindingCategory;
  severity: FindingSeverity;
  /** what was looked at, as the checks name it */
  area: string;
  text: string;
  ids: string[];
  containerIds: string[];
  /** room keys and their names */
  rooms: { key: string; name: string }[];
  levelId: string | null;
  /** floor, rooms and containers with their marks on the plans: “Ground, 104 Bathroom 1, C3 Hall” */
  where: string;
  at: Pt | null;
  measured: Measurement | null;
  source: FindingSource;
  /** why it matters */
  why: string;
  correction: CorrectionClass;
  /** a professional has to decide it, whatever is changed here */
  professional: boolean;
  action: FindingAction | null;
  /** pipes and ducts it is about, to draw */
  paths?: RunPath[];
  /** the finding this one only follows from: with that corrected it goes too */
  follows?: string;
  /** beds of the people it is about: behind a new wall it is still the same problem of the same people */
  beds?: string[];
}
/** what is wrong for whoever sleeps in a room, wherever its walls are */
const OF_SLEEPERS: ReadonlySet<string> = new Set(['rooms.no-toilet-without-going-outdoors']);

interface RuleInfo {
  category: FindingCategory;
  correction: CorrectionClass;
  why: string;
  action?: FindingAction;
  version?: number;
}
const FOUNDATION: FindingAction = { label: 'Choose foundation', open: 'foundation' };
const STRUCTURE: FindingAction = { label: 'Review structural options', open: 'structure' };
const SITE: FindingAction = { label: 'Enter missing information', open: 'site' };
const ENERGY: FindingAction = { label: 'Choose electric or gas', open: 'site' };
const INSULATION: FindingAction = { label: 'Choose insulation', open: 'insulation' };
/** the panel about sound is part of the one about the walls */
const SOUND: FindingAction = { label: 'Look at the sound between rooms', open: 'insulation' };
const PRODUCT: FindingAction = { label: 'Select product', open: 'product' };
const OPENING: FindingAction = { label: 'Redesign opening', open: 'opening' };
/** for what only a professional decides and nothing in the program can be entered for */
const ENGINEER: FindingAction = { label: 'Questions for the engineer', open: 'engineer' };
const ROOFING: FindingAction = { label: 'Choose the roof', open: 'roofing' };
const WEATHER: FindingAction = { label: 'Plan weatherproofing', open: 'weatherproofing' };
const WIZARD: FindingAction = { label: 'Try another layout', open: 'wizard' };

/** every rule a check may name; the tests fail when a check names one that is not here */
export const FINDING_RULES: Readonly<Record<string, RuleInfo>> = {
  'layout.overlap': { category: 'layout', correction: 'auto', why: 'Two containers cannot stand in the same place.' },
  'layout.join-broken': { category: 'layout', correction: 'redesign', why: 'A wall can only be removed between containers that touch.' },
  'layout.opening-in-removal': { category: 'openings', correction: 'auto', why: 'There is no wall left there to hold the door or window.' },
  'layout.removal-overlap': { category: 'layout', correction: 'redesign', why: 'The same steel would be cut twice.' },
  'layout.opening-blocked': { category: 'openings', correction: 'auto', why: 'It opens against the wall of another container.' },
  'layout.cutout-outdoors': { category: 'openings', correction: 'redesign', action: OPENING, why: 'Rain and people come in through an open hole.' },
  'layout.product-fit': { category: 'openings', correction: 'information', action: PRODUCT, why: 'The chosen product does not match the opening drawn.' },
  'layout.product-orphaned': { category: 'openings', correction: 'information', why: 'A product was chosen for an opening that is gone.' },
  'walls.outside': { category: 'layout', correction: 'redesign', why: 'A wall needs a floor to stand on.' },
  'openings.loose': { category: 'openings', correction: 'redesign', why: 'A door or window needs a wall.' },
  'openings.wall-end': { category: 'openings', correction: 'auto', why: 'The corner posts carry the container and cannot be cut.' },
  'openings.too-high': { category: 'openings', correction: 'auto', why: 'It would go through the ceiling.' },
  'openings.overlap': { category: 'openings', correction: 'auto', why: 'Two openings cannot use the same piece of wall.' },
  'openings.twice': { category: 'openings', correction: 'auto', why: 'An opening in a shared wall is cut through both containers at once. Drawn twice, it stands twice in the steel schedule, each with a frame of its own.' },
  'openings.covered': { category: 'openings', correction: 'redesign', why: 'A window behind a wall gives neither light nor air, and is no way out in a fire.' },
  'openings.divided': { category: 'openings', correction: 'auto', why: 'A door or window cannot serve two rooms, and a wall cannot end on its glass or leaf.' },
  'access.stair-wall': { category: 'access', correction: 'redesign', why: 'People have to step onto the stairs and off them.' },
  'access.no-floor': { category: 'access', correction: 'redesign', why: 'Above the ground a thing needs a floor or a deck to stand on.' },
  'access.no-exit': { category: 'access', correction: 'auto', why: 'People have to get in, and out in a fire.' },
  'access.container': { category: 'access', correction: 'auto', why: 'A room nobody can enter is no use.' },
  'access.item': { category: 'access', correction: 'auto', why: 'An item nobody can reach is no use.' },
  'access.room': { category: 'access', correction: 'auto', why: 'A room nobody can enter is no use, and nobody gets out of it in a fire. Doors are taken as open; a way narrower than about 550 mm (1′-10″) counts as closed.' },
  'access.split': { category: 'access', correction: 'auto', why: 'People would go through rain and dark from one part of a room to the other. Doors are taken as open; a way narrower than about 550 mm (1′-10″) counts as closed.' },
  'access.stair-door': { category: 'access', correction: 'auto', why: 'A door that opens may push someone on the stairs, and whoever comes through it stands on the first step at once. The free floor of 3 ft is a planning value of this program.' },
  'access.outdoors': { category: 'access', correction: 'redesign', why: 'People would go through rain and dark to reach it. A door or a corridor indoors, or moving the room, solves it; a new opening in steel is designed by an engineer.' },
  'access.outdoors-meant': { category: 'access', correction: 'note', why: 'The design says that some rooms are reached outdoors. Take that back if they should connect indoors.' },
  'access.no-door': { category: 'access', correction: 'redesign', why: 'A room nobody can enter is no use.' },
  'access.step': { category: 'access', correction: 'redesign', action: OPENING, why: 'People step out with full hands, in the dark and in the rain.' },
  'access.drop': { category: 'access', correction: 'redesign', action: OPENING, why: 'Someone would step out into the air.' },
  'items.through': { category: 'furniture', correction: 'auto', why: 'Two things cannot stand in the same place.' },
  'items.outside': { category: 'furniture', correction: 'auto', why: 'It is furniture or a fixture for indoors, and stands in no room, on no deck and on no patio. It is counted in the cost, and the room it belongs to lacks it.' },
  'items.no-room': { category: 'furniture', correction: 'auto', why: 'A closet, bed, appliance or basin nobody can stand at cannot be used. The free floor is a planning value of this program; a door that opens further is in the data sheet of the product.' },
  'items.bed-foot': { category: 'furniture', correction: 'note', why: 'There is too little floor beside it to stand. A smaller bed, or one turned, may suit better.' },
  'items.before-opening': { category: 'furniture', correction: 'auto', why: 'A window or doorway behind furniture cannot be used, also in a fire.' },
  'fixture.toilet-side': { category: 'fixtures', correction: 'auto', why: 'A toilet needs elbow room on both sides.' },
  'fixture.toilet-front': { category: 'fixtures', correction: 'auto', why: 'A toilet needs knee room in front.' },
  'rooms.bed-standing-in-the-open': { category: 'rooms', correction: 'auto', why: 'Who sleeps there has no door to close: no quiet, and nothing between them and the smoke of a fire in the kitchen. A small home of one room is a studio and is not named.' },
  'rooms.bedroom-open': { category: 'rooms', correction: 'redesign', why: 'A bedroom without a door gives no privacy, and nothing holds back noise or smoke.' },
  'rooms.large-landing': { category: 'rooms', correction: 'note', why: 'It is only for getting from the stairs to the rooms. Rooms beside it may take some of its floor.' },
  'rooms.no-storage': { category: 'rooms', correction: 'note', why: 'There is no closet or dresser in it. Add one from Furniture where there is room, or plan storage elsewhere.' },
  'rooms.through-closet': { category: 'rooms', correction: 'note', why: 'Everyone who enters passes between the clothes, and whoever gets dressed there stands in the way. Some want it so in a suite; a short hall of its own costs floor.' },
  'rooms.no-window': { category: 'rooms', correction: 'redesign', why: 'A bedroom needs daylight and a second way out in a fire.' },
  'rooms.no-daylight': { category: 'rooms', correction: 'redesign', why: 'A bedroom needs daylight and a second way out in a fire.' },
  'relations.required': { category: 'rooms', correction: 'redesign', why: 'You entered it as a requirement for this home. How near counts as near is a planning value of this program.' },
  'relations.preferred': { category: 'rooms', correction: 'note', why: 'You entered it as a preference for this home. It is no fault of the plan.' },
  intent: { category: 'rooms', correction: 'redesign', why: 'It is written down with this project as something you asked for. No correction gives it up.' },
  'rooms.toilet-without-a-basin': { category: 'rooms', correction: 'auto', why: 'Hands are washed where the toilet is. A kitchen or laundry sink does not stand in for it.' },
  rooms: { category: 'rooms', correction: 'redesign', action: WIZARD, why: 'The home would be awkward to live in.' },
  'electrical.none': { category: 'electrical', correction: 'auto', why: 'Without outlets, lights and alarms there is nothing to price or to show an electrician.' },
  'electrical.no-panel': { category: 'electrical', correction: 'auto', why: 'Every circuit starts at a panel.' },
  'electrical.no-outlet': { category: 'electrical', correction: 'auto', why: 'People run extension cords where outlets are missing.' },
  'electrical.no-light': { category: 'electrical', correction: 'auto', why: 'The room would be dark at night.' },
  'electrical.no-switch': { category: 'electrical', correction: 'auto', why: 'A light needs a switch by the door.' },
  'electrical.no-smoke-alarm': { category: 'electrical', correction: 'auto', why: 'People asleep do not smell smoke.' },
  'electrical.appliance': { category: 'electrical', correction: 'auto', why: 'The appliance could not be plugged in or connected.' },
  'electrical.no-circuit': { category: 'electrical', correction: 'information', action: ENERGY, why: 'Equipment without its supply does not work, and its circuit can decide the size of the panel and the service.' },
  'electrical.energy': { category: 'electrical', correction: 'auto', action: ENERGY, why: 'The panel would be made larger than it has to be. Lay out electrical again, or change the choice.' },
  'electrical.undecided': { category: 'electrical', correction: 'note', action: ENERGY, why: 'The plans draw the 240 V outlet an electric one needs. A gas one needs a gas pipe instead.' },
  'plumbing.outdoors': { category: 'plumbing', correction: 'engineer', why: 'A pipe in the open freezes or is damaged, and one in the ground cannot be seen or reached.' },
  'plumbing.fall': { category: 'plumbing', correction: 'note', why: 'A drain works by its fall. The longer it is, the deeper it leaves the home.' },
  'electrical.service': { category: 'electrical', correction: 'engineer', why: 'A service that is too small trips or overheats when much runs at once.' },
  'plumbing.hot-wait': { category: 'plumbing', correction: 'note', why: 'Water that runs off while one waits is paid for twice, as water and as heat.' },
  'plumbing.room': { category: 'plumbing', correction: 'redesign', why: 'A drain that hangs lower than the space under the home lies in the ground, where it is dug in, protected and hard to reach. A home set higher, or bathrooms and a kitchen closer to where the drain leaves, need less room.' },
  'plumbing.sewer-fall': { category: 'plumbing', correction: 'engineer', why: 'Waste runs by its fall alone. Without enough of it the home has to stand higher, the way has to be shorter, or a pump lifts the waste; larger pipe may lie flatter where the code allows.' },
  'plumbing.unstacked': { category: 'plumbing', correction: 'redesign', why: 'Bathrooms, laundries and kitchens above each other share one short stack in one wall. Elsewhere the drain crosses a ceiling and comes down through a room, where it takes space and is heard.' },
  'plumbing.vents': { category: 'plumbing', correction: 'engineer', why: 'Without air behind it a trap is sucked empty and lets sewer gas into the home. Vents go up through walls and the roof, so they need a place early.' },
  'plumbing.gas': { category: 'plumbing', correction: 'engineer', why: 'Gas can burn, explode and poison. The pipe, the vent and the air for burning are designed and tested by licensed trades.' },
  'electrical.adrift': { category: 'electrical', correction: 'auto', why: 'A wall device needs a wall.' },
  'electrical.in-opening': { category: 'electrical', correction: 'auto', why: 'A box needs solid wall around it.' },
  'electrical.hidden': { category: 'electrical', correction: 'auto', why: 'An outlet or switch nobody can reach is no use, and its connections have to stay accessible.' },
  'electrical.off-surface': { category: 'electrical', correction: 'auto', why: 'A box needs a wall or ceiling to be fixed to.' },
  'plumbing.none': { category: 'plumbing', correction: 'redesign', why: 'A home needs a kitchen and a bathroom.' },
  'plumbing.no-heater': { category: 'plumbing', correction: 'auto', why: 'Showers and sinks would run cold.' },
  'plumbing.design': { category: 'plumbing', correction: 'engineer', why: 'The runs drawn are schematic.' },
  'hvac.none': { category: 'hvac', correction: 'auto', why: 'A steel box gets very hot and very cold.' },
  'hvac.unserved': { category: 'hvac', correction: 'auto', why: 'The room would be left hot, cold and damp.' },
  'hvac.no-outdoor': { category: 'hvac', correction: 'auto', why: 'Indoor units do nothing without their outdoor unit.' },
  'hvac.airless': { category: 'hvac', correction: 'auto', why: 'Damp air condenses on steel and feeds mould and rust.' },
  'hvac.no-fan': { category: 'hvac', correction: 'auto', why: 'Damp air condenses on steel and feeds mould and rust.' },
  'hvac.no-hood': { category: 'hvac', correction: 'auto', why: 'Grease and moisture from cooking stay indoors.' },
  'hvac.intake': { category: 'hvac', correction: 'redesign', why: 'Fresh air taken in beside an exhaust brings back the damp air and smells that were just blown out.' },
  'hvac.design': { category: 'hvac', correction: 'engineer', why: 'A unit too large or too small does not dry the air.' },
  'body.door-head': { category: 'access', correction: 'redesign', why: 'Who has to stoop every day hits their head one day. This is a planning value of this program, not a rule of a building code.' },
  'body.ceiling': { category: 'access', correction: 'redesign', why: 'One cannot stand upright there. This is a planning value of this program, not a rule of a building code.' },
  'body.stair-head': { category: 'access', correction: 'redesign', why: 'Going down, one looks at the steps and not at the ceiling. This is a planning value of this program, not a rule of a building code.' },
  'body.bed-length': { category: 'access', correction: 'note', why: 'Feet over the edge make a poor night. This is a planning value of this program, not a rule of a building code.' },
  'body.door': { category: 'access', correction: 'auto', why: 'One passes with arms at the sides, often carrying something. This is a planning value of this program, not a rule of a building code.' },
  'body.hall': { category: 'access', correction: 'redesign', why: 'One passes with arms at the sides, often carrying something. This is a planning value of this program, not a rule of a building code.' },
  'body.bed-sides': { category: 'access', correction: 'redesign', why: 'Two people get up at different times. This is a planning value of this program, not a rule of a building code.' },
  'accessible.door': { category: 'access', correction: 'auto', why: 'A wheelchair or walker has to pass, with hands at its sides.' },
  'accessible.hall': { category: 'access', correction: 'redesign', why: 'A wheelchair or walker has to pass, with hands at its sides.' },
  'accessible.turn': { category: 'access', correction: 'redesign', why: 'Who cannot turn has to leave the room backwards.' },
  'accessible.toilet': { category: 'access', correction: 'redesign', why: 'One moves from the chair onto the toilet from beside or in front of it.' },
  'accessible.aisle': { category: 'access', correction: 'redesign', why: 'Cooking needs room to pass and to turn towards the counter.' },
  'accessible.bed': { category: 'access', correction: 'redesign', why: 'One gets into bed from a chair or walker standing beside it.' },
  'accessible.shower': { category: 'access', correction: 'redesign', why: 'The rim of a tub is hard to climb over.' },
  'accessible.one-floor': { category: 'access', correction: 'redesign', why: 'Stairs shut out who cannot climb them, now or after an accident.' },
  'accessible.reach-low': { category: 'access', correction: 'auto', why: 'It has to be used sitting, or without bending down.' },
  'accessible.reach-high': { category: 'access', correction: 'auto', why: 'It has to be used sitting.' },
  'accessible.entry': { category: 'access', correction: 'auto', action: SITE, why: 'One step at the door is enough to shut someone out.' },
  'accessible.outdoor': { category: 'access', correction: 'redesign', why: 'A deck or courtyard is part of the home for everyone who lives there.' },
  'accessible.ramp-length': { category: 'access', correction: 'auto', why: 'On a steeper ramp a wheelchair tips or runs away.' },
  'accessible.ramp-width': { category: 'access', correction: 'redesign', why: 'A wheelchair has to pass between the handrails.' },
  'accessible.ramp-landing': { category: 'access', correction: 'redesign', why: 'Nobody can open a door while holding a wheelchair on a slope.' },
  'accessible.ramp-foot': { category: 'access', correction: 'redesign', why: 'Who comes down needs level ground to stop and turn.' },
  'accessible.ramp-place': { category: 'access', correction: 'redesign', why: 'A ramp helps only where it leads to a door.' },
  'accessible.ramp-rise': { category: 'access', correction: 'redesign', why: 'A long climb needs places to rest.' },
  'accessible.ramp': { category: 'access', correction: 'engineer', why: 'A ramp is a structure people hold on to in rain and frost.' },
  'accessible.grab-bars': { category: 'access', correction: 'note', why: 'Backing costs little while the walls are open.' },
  'livable.bath-door': { category: 'living', correction: 'note', why: 'Smells, sounds and looks go both ways. This is advice of this program, not a rule of a building code.' },
  'livable.toilet-view': { category: 'living', correction: 'note', why: 'People forget to close the door. This is advice of this program, not a rule of a building code.' },
  'livable.bedroom-door': { category: 'living', correction: 'note', why: 'A bedroom should be a quiet place while others are up. This is advice of this program, not a rule of a building code.' },
  'measured.chain': { category: 'layout', correction: 'note', why: 'Dimensions that do not add up cannot be built from. It is a fault of the program or of the file, not of the design: please report it.' },
  'measured.number': { category: 'layout', correction: 'note', why: 'A figure that cannot be measured is missing from every total. It is a fault of the program or of the file, not of the design: please report it.' },
  'measured.area': { category: 'layout', correction: 'redesign', why: 'Areas that are counted twice make the quantities and the cost wrong.' },
  'measured.finish': { category: 'layout', correction: 'redesign', action: INSULATION, why: 'A room without floor between its finished walls cannot be used.' },
  'measured.overlap': { category: 'layout', correction: 'redesign', why: 'Two containers cannot stand in the same place.' },
  'measured.gap': { category: 'layout', correction: 'redesign', why: 'Water and dirt collect in a gap this small, and it can be neither sealed nor reached.' },
  'measured.broken-join': { category: 'layout', correction: 'redesign', why: 'A wall can only be removed between containers that touch.' },
  'measured.corner-post': { category: 'openings', correction: 'redesign', action: OPENING, why: 'The corner posts carry the container and cannot be cut.' },
  'measured.opening-head': { category: 'openings', correction: 'redesign', action: OPENING, why: 'The top rail carries the roof and what stands on it.' },
  'measured.low-ceiling': { category: 'rooms', correction: 'redesign', action: INSULATION, why: 'A room to live in needs height. The build-up of floor and ceiling decides it; the building code has its own least height.' },
  'measured.narrow': { category: 'rooms', correction: 'redesign', why: 'Furniture leaves no way past it in a room this narrow. This is a planning value of this program, not a rule of a building code.' },
  'livable.narrow-way': { category: 'living', correction: 'note', why: 'It is walked every day, also in the dark and with something in the hands. This is a planning value of this program, not a rule of a building code.' },
  'livable.door-swing': { category: 'living', correction: 'note', why: 'The door does not open all the way, or hits what stands there. This is advice of this program, not a rule of a building code.' },
  'livable.halls': { category: 'living', correction: 'note', why: 'Hall costs as much to build as a room. This is advice of this program, not a rule of a building code.' },
  'livable.dead-end': { category: 'living', correction: 'note', why: 'It is built, heated and cleaned, and used for nothing. This is advice of this program, not a rule of a building code.' },
  'livable.stair-landing': { category: 'living', correction: 'note', why: 'People stop and turn there, often carrying something. This is advice of this program, not a rule of a building code.' },
  'livable.corners': { category: 'living', correction: 'note', why: 'It is built, heated and cleaned, and used for nothing. This is advice of this program, not a rule of a building code.' },
  'livable.toilet-far': { category: 'living', correction: 'auto', why: 'It is walked in the dark. This is advice of this program, not a rule of a building code.' },
  'livable.dining-far': { category: 'living', correction: 'note', why: 'Things are carried there several times a day. This is advice of this program, not a rule of a building code.' },
  'livable.backs': { category: 'living', correction: 'auto', why: 'A headboard, a chest of drawers and the pipes of a basin need something behind them. This is advice of this program, not a rule of a building code.' },
  'livable.tall-free': { category: 'living', correction: 'note', why: 'A tall cabinet can fall on somebody when it is pulled or climbed on. This is advice of this program, not a rule of a building code.' },
  'livable.glare': { category: 'living', correction: 'note', why: 'A bright window in the screen hides the picture. This is advice of this program, not a rule of a building code.' },
  'livable.cabinet-doors': { category: 'living', correction: 'note', why: 'What is at the back of a cabinet that opens halfway is not used. This is advice of this program, not a rule of a building code.' },
  'livable.window-reach': { category: 'living', correction: 'note', why: 'A window nobody gets to stays shut, also when smoke has to go out. This is advice of this program, not a rule of a building code.' },
  'livable.window-way': { category: 'living', correction: 'note', why: 'Who has to leave by the window finds the way in the dark. This is advice of this program, not a rule of a building code; whether the window is large enough is another question.' },
  'livable.storage': { category: 'living', correction: 'note', why: 'What has no place stands in the way. This is advice of this program, not a rule of a building code.' },
  'livable.worktop': { category: 'living', correction: 'auto', why: 'Food is prepared beside the stove and the sink, not in them. This is advice of this program, not a rule of a building code.' },
  'livable.kitchen-aisle': { category: 'living', correction: 'note', why: 'Who opens a drawer or the oven there cannot stand before it. This is advice of this program, not a rule of a building code.' },
  'livable.kitchen-traffic': { category: 'living', correction: 'note', why: 'People walk past hot pans and through the work of the cook. This is advice of this program, not a rule of a building code.' },
  'livable.one-cook': { category: 'living', correction: 'note', why: 'Who helps stands in the way. This is advice of this program, not a rule of a building code.' },
  'livable.towels': { category: 'living', correction: 'note', why: 'Who comes out wet should reach a towel without a walk. This is advice of this program, not a rule of a building code.' },
  'livable.cleaning': { category: 'living', correction: 'note', why: 'Water and dirt collect where no brush reaches. This is advice of this program, not a rule of a building code.' },
  'livable.fridge-counter': { category: 'living', correction: 'note', why: 'Bags are unpacked and dishes set down beside it. This is advice of this program, not a rule of a building code.' },
  'livable.kitchen-way': { category: 'living', correction: 'note', why: 'It is walked many times a day. This is advice of this program, not a rule of a building code.' },
  'livable.appliance-doors': { category: 'living', correction: 'note', why: 'Only one of them can be open at a time. This is advice of this program, not a rule of a building code.' },
  'livable.door-appliance': { category: 'living', correction: 'note', why: 'Who comes in hits the open oven or machine, or the one who stands there. This is advice of this program, not a rule of a building code.' },
  'livable.chairs': { category: 'living', correction: 'note', why: 'People have to get in and out while others sit. This is advice of this program, not a rule of a building code.' },
  'livable.seat-rows': { category: 'living', correction: 'note', why: 'People pass those who sit, and seats lie back. This is advice of this program, not a rule.' },
  'livable.bins-door': { category: 'living', correction: 'note', why: 'What smells and leaks is better not the first thing at the door. This is advice of this program, not a rule.' },
  'livable.noise': { category: 'living', correction: 'note', why: 'Machines hum and shake the steel floor. This is advice of this program, not a rule of a building code.' },
  'livable.through-laundry': { category: 'living', correction: 'note', why: 'People pass running machines and baskets on their way to bed. This is advice of this program, not a rule of a building code.' },
  'livable.split-floor': { category: 'living', correction: 'auto', why: 'At night, with children or with laundry the way over the floor below is long. This is advice of this program, not a rule of a building code.' },
  'livable.entry': { category: 'living', correction: 'note', why: 'A home needs a place to arrive. This is advice of this program, not a rule of a building code.' },
  'service.room': { category: 'service', correction: 'redesign', why: 'Equipment is serviced and one day replaced. The free floor is a planning value of this program; the manual of the product says what it really needs.' },
  'service.wall-hung': { category: 'service', correction: 'note', why: 'No wall of a room with water has free floor in front of it here. Another place, or a unit made for outdoors, may suit better.' },
  'envelope.insulation-none': { category: 'envelope', correction: 'information', action: INSULATION, why: 'The build-up decides the inside sizes, the comfort and whether water condenses on the steel.' },
  shell: { category: 'envelope', correction: 'information', action: INSULATION, why: 'Each screw through the container steel is a place for water and rust, and one that hits a rib or rail holds nothing. Glue on painted steel holds only as well as the paint.' },
  'sound.defeated': { category: 'rooms', correction: 'information', action: SOUND, why: 'Sound takes the easiest way: a good wall does little beside a door or a pair of open boxes. This is no sound rating.' },
  'sound.bridge': { category: 'rooms', correction: 'information', action: SOUND, why: 'Sound takes the easiest way, so such places are worth settling before a wall is built up against noise. This is no sound rating.' },
  'services.drain-too-deep': { category: 'plumbing', correction: 'information', action: INSULATION, why: 'A drain squeezed into a wall that is too shallow ends up in front of it, or the insulation behind it is cut away and the steel sweats there.' },
  'services.drain-open': { category: 'plumbing', correction: 'information', action: INSULATION, why: 'The pipe is only part of what a drain needs: elbows are wider than it is, it falls, and it has a vent.' },
  'services.box-too-deep': { category: 'electrical', correction: 'information', action: INSULATION, why: 'A box pressed against the steel leaves no room for its cable, and the insulation behind it is gone.' },
  'services.box-open': { category: 'electrical', correction: 'information', action: INSULATION, why: 'Boxes differ in depth, and the cable needs room behind and beside them. Enter the depth in the insulation panel.' },
  envelope: { category: 'envelope', correction: 'information', action: INSULATION, why: 'Heat, damp and rust find the weak place of a build-up. The designer of the envelope decides it for the climate.' },
  'roof.uplift': { category: 'envelope', correction: 'engineer', action: ROOFING, why: 'Wind lifts roofs at their edges and corners first.' },
  'roof.factory-unknown': { category: 'envelope', correction: 'information', action: { label: 'Review the original roofs', open: 'roofing' }, why: 'Keeping the original steel is a choice made. Whether it keeps the rain out depends on its shape and its condition, and those are seen on the containers, not in a drawing.' },
  'roof.factory-condition': { category: 'envelope', correction: 'information', action: { label: 'Review the original roofs', open: 'roofing' }, why: 'Rust and dents go on under a ceiling where nobody sees them.' },
  roof: { category: 'envelope', correction: 'information', action: ROOFING, why: 'Water that stands on a roof finds a way in, and its weight is not planned for.' },
  'weather.outfall': { category: 'envelope', correction: 'information', action: SITE, why: 'A drain needs a place to lead to.' },
  'weather.courtyard-details': { category: 'envelope', correction: 'information', action: WEATHER, why: 'Containers close the courtyard on every side: when its drain is too small or blocked, the water rises to the doors.' },
  'weather.deck-on-roof': { category: 'envelope', correction: 'engineer', action: WEATHER, why: 'Water under a deck is not seen, and the roof below it is the ceiling of a room.' },
  'weather.deck-at-wall': { category: 'envelope', correction: 'note', why: 'Water that stays between a deck and a steel wall rusts it where nobody looks.' },
  weather: { category: 'envelope', correction: 'information', action: WEATHER, why: 'Cut steel rusts, and every joint and opening lets water in until it is flashed and sealed.' },
  'light.facing': { category: 'light', correction: 'information', action: SITE, why: 'Sun, shade and the size of the air conditioning depend on it.' },
  light: { category: 'light', correction: 'note', why: 'Daylight and moving air make a steel box pleasant to live in.' },
  trades: { category: 'trades', correction: 'redesign', why: 'Two trades would meet at the same place on site.' },
  'trades.wiring-and-steel-walls': { category: 'trades', correction: 'engineer', why: 'A corner post carries what is above it, and steel edges cut the sheath of a cable.' },
  'trades.wiring-and-corner-post': { category: 'trades', correction: 'redesign', why: 'A corner post carries what is above it, and steel edges cut the sheath of a cable.' },
  'trades.drain-vent-and-room-above': { category: 'trades', correction: 'redesign', why: 'Without a vent a drain gurgles and sucks its traps empty; found late, the pipe stands in the middle of a room.' },
  'trades.drain-vent-and-deck-above': { category: 'trades', correction: 'redesign', why: 'The end of a drain vent smells, and it may not be near where people sit.' },
  'trades.pipes-and-stair-opening': { category: 'trades', correction: 'auto', why: 'No pipe can hang in the hole of a stair, and people walk there.' },
  'trades.duct-and-beam-line': { category: 'trades', correction: 'auto', why: 'A beam there may not be pierced, and a duct cannot go through it.' },
  'trades.duct-and-ceiling-height': { category: 'trades', correction: 'redesign', why: 'People bump their heads, and a room can get too low to count as one to live in.' },
  'trades.drain-and-ceiling-height': { category: 'trades', correction: 'redesign', why: 'People bump their heads, and a room can get too low to count as one to live in.' },
  'trades.beam-and-ceiling-height': { category: 'trades', correction: 'engineer', why: 'People bump their heads, and a room can get too low to count as one to live in.' },
  'trades.duct-and-stair-opening': { category: 'trades', correction: 'auto', why: 'Nothing can hang where there is no ceiling, and people walk there.' },
  'trades.air-conditioning-and-corner-post': { category: 'trades', correction: 'auto', why: 'The corner posts carry the container and cannot be cut.' },
  'trades.ceiling-fixture-and-beam-line': { category: 'trades', correction: 'auto', why: 'The box of a lamp needs a ceiling to sit in, not a beam.' },
  'trades.pocket-door-and-crossing-wall': { category: 'trades', correction: 'redesign', why: 'A screw that reaches the leaf scratches it or stops the door.' },
  'trades.panel-and-furniture': { category: 'trades', correction: 'auto', why: 'An electrician has to be able to stand at the panel.' },
  'site.open': { category: 'foundation', correction: 'information', action: SITE, why: 'The foundation, the tie-downs and the connections for water, drains and power are designed from these. Until they are known, everything drawn for them is an assumption.' },
  'site.lot': { category: 'foundation', correction: 'redesign', action: SITE, why: 'A home that stands outside its limits gets no permit there, and moving it later costs the foundation.' },
  'site.heights': { category: 'foundation', correction: 'information', action: SITE, why: 'A floor below the ground or below flood water gets wet, and drains may not leave by their own fall.' },
  'structure.foundation.none': { category: 'foundation', correction: 'information', action: FOUNDATION, why: 'The foundation decides heights, tie-downs and a large part of the cost.' },
  'structure.foundation.warning': { category: 'foundation', correction: 'information', action: FOUNDATION, why: 'The foundation entered does not fit the containers.' },
  'structure.loads': { category: 'structure', correction: 'information', action: SITE, why: 'An engineer needs the loads of the site.' },
  'structure.solar-roof': { category: 'structure', correction: 'redesign', action: STRUCTURE, why: 'The steel roof of a container is made to keep rain out and to be walked on, not to carry panels, snow beside them and wind that lifts them.' },
  'structure.limits': { category: 'structure', correction: 'redesign', action: STRUCTURE, why: 'The limit was entered from a document of the engineer or the maker of the containers. Keeping to it is no proof of strength.' },
  structure: { category: 'structure', correction: 'engineer', action: STRUCTURE, why: 'A container’s walls brace it. Every cut and every point of support changes that.' },
};
/** rules, or beginnings of rules, that correct.ts has a way to try for */
export const CORRECTABLE = ['trades.wiring-and-corner-post', 'items.outside', 'access.no-exit', 'access.container', 'rooms.toilet-without-a-room-of-its-own', 'rooms.reached-only-through-another-bedroom-or-a-bathroom', 'rooms.tv-without-a-seat-in-front-of-it', 'rooms.kitchen-without-stove', 'rooms.kitchen-without-fridge', 'rooms.kitchen-without-sink', 'intent.bathrooms', 'intent.bedrooms', 'openings.divided', 'trades.pocket-door-and-device', 'access.outdoors', 'access.no-door', 'rooms.no-toilet-without-going-outdoors', 'rooms.toilet-without-a-basin', 'livable.toilet-far', 'livable.backs', 'livable.worktop', 'livable.split-floor', 'rooms.bed-standing-in-the-open', 'access.room', 'access.split', 'access.stair-door', 'layout.overlap', 'layout.opening-blocked', 'layout.opening-in-removal', 'openings.wall-end', 'openings.overlap', 'openings.twice', 'openings.too-high', 'items.through', 'items.no-room', 'items.before-opening', 'access.item', 'fixture', 'trades.panel-and-furniture', 'trades.pocket-door-and-plumbing', 'trades.pocket-door-and-crossing-wall', 'trades.pipes-and-stair-opening', 'trades.duct-and-beam-line', 'trades.duct-and-stair-opening', 'trades.air-conditioning-and-corner-post', 'trades.ceiling-fixture-and-beam-line', 'electrical.in-opening', 'electrical.hidden', 'electrical.off-surface', 'electrical', 'hvac', 'hvac.airless', 'hvac.no-fan', 'plumbing.no-heater', 'accessible.door', 'body.door', 'accessible.entry', 'accessible.ramp-length', 'accessible.reach-low', 'accessible.reach-high'] as const;
/** the wall of a container with steel cut away: other openings can be tried for it, though an engineer decides */
export const CUT_WALL = 'structure.cuts.wall';
/** never what only the owner can say: electric or gas is chosen, not corrected */
export const canCorrect = (rule: string) => ruleInfo(rule)?.correction !== 'information' && CORRECTABLE.some((r) => rule === r || rule.startsWith(`${r}.`));
/** the longest name in the table that a rule starts with */
export function ruleInfo(rule: string): RuleInfo | null {
  for (let r = rule; r; r = r.includes('.') ? r.slice(0, r.lastIndexOf('.')) : '') if (FINDING_RULES[r]) return FINDING_RULES[r]!;
  return null;
}

export const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return ((h ^ (h >>> 24)) & 0xffffff).toString(16).toUpperCase().padStart(6, '0');
};
const SEVERITY: Readonly<Record<CheckItem['status'], FindingSeverity>> = { fix: 'critical', professional: 'professional', look: 'warning', unknown: 'missing', clear: 'info' };
const ORDER = Object.keys(FINDING_SEVERITY) as FindingSeverity[];
/** the program's own rules: geometry, or a planning habit; never a code */
const OWN: FindingSource = { title: 'Contain3r planning rule', verified: false, status: 'A rule of this program about the drawing, not a building code' };

export interface FindingOptions {
  /** for the structural findings, which count the steel in the takeoff */
  takeoff?: Pick<TakeoffV2, 'records'>;
  /** date of the permit application, for the code edition; the newest edition without one */
  permitDate?: string;
  reviews?: RuleReviews;
  facts?: Facts;
  /** without walking through the home: a first look that leaves out findings, and adds none */
  still?: boolean;
  /** a design only tried, to see what gets worse: without the advice on its ways, which decides nothing and takes a search of its own */
  trial?: boolean;
}

/** Every problem found in a design, worst first; what was looked at and found in order is not in the list. */
export function findings(d: Design, o: FindingOptions = {}): Finding[] {
  const f = o.facts ?? designFacts(d);
  const out = new Map<string, Finding>();
  const snap = designSnapshot(d);
  const roomMarks = new Map(snap.rooms.map((r) => [r.key, r.mark]));
  const levelNames = new Map(d.levels.map((l) => [l.id, l.name]));
  const roomNames = new Map(f.rooms.map((r) => [r.room.key, r]));
  const roomOfItem = new Map(f.rooms.flatMap((r) => [...r.furniture, ...r.devices].map((e) => [e.id, r] as const)));
  const add = (x: { rule: string; severity: FindingSeverity; area: string; text: string; ids?: readonly string[]; rooms?: readonly string[]; levelId?: string | undefined; at?: Pt; measured?: Measurement; source?: FindingSource; key?: string; paths?: RunPath[] }) => {
    const info = ruleInfo(x.rule) ?? { category: 'layout' as const, correction: 'note' as const, why: '' };
    const ids = [...new Set(x.ids ?? [])].filter((id) => d.entities[id]);
    const keys = new Set(x.rooms ?? []);
    for (const id of ids) {
      const r = roomOfItem.get(id);
      if (r) keys.add(r.room.key);
    }
    const subject = `${x.rule}|${x.key ?? [...ids].sort().join(',')}|${x.key || ids.length ? '' : [...keys].sort().join(',')}`;
    let id = `F-${hash(subject)}`;
    for (let n = 2; out.has(id); n++) id = `F-${hash(`${subject}#${n}`)}`;
    const rooms = [...keys].flatMap((k) => (roomNames.has(k) ? [{ key: k, name: roomNames.get(k)!.name }] : []));
    const boxes = new Set<string>(rooms.flatMap((r) => (roomNames.get(r.key)!.room.containerIds.length === 1 ? roomNames.get(r.key)!.room.containerIds : [])));
    for (const i of ids) {
      const e = d.entities[i]!;
      if (e.kind === 'container') boxes.add(i);
      else if (e.kind === 'opening' && e.hostId && d.entities[e.hostId]?.kind === 'container') boxes.add(e.hostId);
      else if (e.kind === 'join') [e.a, e.b].forEach((b) => boxes.add(b));
    }
    const at = x.at ?? middle(ids.flatMap((i) => entityRect(d, d.entities[i]!) ?? [])) ?? (rooms[0] ? roomNames.get(rooms[0].key)!.room.labelAt : null);
    const levelId = x.levelId ?? (ids[0] ? d.entities[ids[0]]!.levelId : rooms[0] ? roomNames.get(rooms[0].key)!.room.levelId : null);
    const few = (xs: string[]) => (xs.length > 4 ? [...xs.slice(0, 4), `${xs.length - 4} more`] : xs);
    const where = [
      ...(levelId ? [levelNames.get(levelId) ?? ''] : []),
      ...few(rooms.map((r) => `${roomMarks.get(r.key) ?? ''} ${r.name}`.trim())),
      ...few([...boxes].flatMap((b) => { const c = d.entities[b]; return c?.kind === 'container' ? [`${snap.marks.containers.get(b) ?? ''} ${containerLabel(c)}`.trim()] : []; })),
    ].filter(Boolean).join(', ');
    out.set(id, {
      id,
      rule: x.rule,
      ruleVersion: info.version ?? 1,
      category: info.category,
      severity: x.severity,
      area: x.area,
      text: x.text,
      ids,
      containerIds: [...boxes],
      rooms,
      levelId,
      where,
      at,
      measured: x.measured ?? null,
      source: x.source ?? OWN,
      why: info.why,
      correction: x.severity === 'professional' ? 'engineer' : info.correction,
      professional: x.severity === 'professional' || info.correction === 'engineer',
      action: info.action ?? (x.severity === 'professional' || info.correction === 'engineer' ? ENGINEER : null),
      ...(x.paths ? { paths: x.paths } : {}),
      ...(OF_SLEEPERS.has(x.rule) ? { beds: rooms.flatMap((r) => roomNames.get(r.key)!.furniture.filter((e) => /^bed/.test(e.type)).map((e) => e.id)) } : {}),
    });
  };
  const items = (list: readonly CheckItem[]) => {
    for (const i of list) if (i.status !== 'clear') add({ rule: i.rule ?? 'unnamed', severity: SEVERITY[i.status], area: i.area, text: i.text, ...(i.ids ? { ids: i.ids } : {}), ...(i.rooms ? { rooms: i.rooms } : {}), levelId: i.levelId });
  };
  items(planCheck(d, f, o.still));
  for (const t of toiletClearances(d, f, o)) add(t);
  const CLOTHES = /^(closet|dresser|wardrobe)/i;
  // a bedroom whose only way in from the home leads between the clothes
  const stores = f.rooms.filter((r) => r.furniture.length > 0 && r.furniture.every((e) => CLOTHES.test(e.type)));
  for (const r of f.rooms) {
    if (r.kind !== 'bedroom' || r.openings.some((o) => o.passage && o.outside)) continue;
    const next = f.rooms.filter((q) => q !== r && q.kind !== 'bathroom' && q.openings.some((o) => o.passage && r.openings.some((p) => p.passage && p.o.id === o.o.id)));
    if (next.length && next.every((q) => stores.includes(q))) add({ rule: 'rooms.through-closet', severity: 'info', area: 'Rooms', text: `${r.name} is reached only through ${next[0]!.name}, where the clothes are.`, rooms: [r.room.key, next[0]!.room.key], levelId: r.room.levelId });
  }
  const bare = f.rooms.filter((r) => r.kind === 'bedroom' && !r.furniture.some((e) => CLOTHES.test(e.type)));
  // a landing as large as a room, with nothing people do there
  for (const r of f.rooms) if (r.room.areaMm2 > LARGE_ROOM_MM2 && mostlyHall(r) && !r.furniture.some((e) => ROOM_USES.some((u) => u.test(e.type)))) add({ rule: 'rooms.large-landing', severity: 'info', area: 'Rooms', text: `${r.name} is large for a place people only pass through: ${d.units === 'metric' ? `${(r.areaMm2 / 1e6).toFixed(1)} m²` : `${Math.round(r.areaMm2 / 92903.04)} sq ft`}.`, levelId: r.room.levelId, rooms: [r.room.key] });
  if (bare.length) add({ rule: 'rooms.no-storage', severity: 'info', area: 'Rooms', text: `Nowhere to keep clothes: ${bare.map((r) => r.name).join(', ')}.`, levelId: bare[0]!.room.levelId, rooms: bare.map((r) => r.room.key) });
  const water = plumbingPlan(d);
  const drain = water.drain;
  if (drain) add({ rule: 'plumbing.fall', severity: 'info', area: 'Water and drains', text: `The longest drain is about ${formatLength(drain.longestMm, d.units)}: at the usual 1/4 in per foot it falls ${formatLength(drain.fallMm, d.units)} before it leaves the home. ${drainSpace(d, water)?.text ?? 'The room under the floor and the depth of the sewer have to allow for that.'}` });
  const load = loadEstimate(d);
  if (load?.enough === false) add({ rule: 'electrical.service', severity: 'warning', area: 'Electrical', text: `By the ratings entered the home takes ${load.missing.length ? 'at least ' : 'about '}${Math.ceil(load.amps)} A, more than the service of ${load.serviceAmps} A.` });
  const slow = hotWaits(water)[0];
  if (slow && slow.gallons > WAIT_GAL) add({ rule: 'plumbing.hot-wait', severity: 'info', area: 'Water and drains', text: `Hot water for ${inText(slow.fixture.label)} ${slow.fixture.mark} comes through ${formatLength(slow.lengthMm, d.units)} of pipe: ${slow.gallons.toFixed(1)} gallons run off cold first, at least ${Math.round(slow.seconds)} seconds. A heater nearer to it, a second small one or a pump on request shortens that.`, ids: [slow.fixture.id] });
  const under = drainSpace(d, water);
  if (under && under.spaceMm !== null && under.spaceMm < under.deepestMm) add({ rule: 'plumbing.room', severity: 'warning', area: 'Water and drains', text: under.spaceMm < 0 ? 'By the elevations entered, the steel frame is below the ground: there is no room for the drains under the home.' : `The main drain reaches ${formatLength(under.deepestMm, d.units)} below the steel frame, and by the elevations entered there is only ${formatLength(under.spaceMm, d.units)} above the ground.`, levelId: d.levels[0]!.id });
  if (under?.outside && under.outside.fallMm < under.outside.needMm) add({ rule: 'plumbing.sewer-fall', severity: 'warning', area: 'Water and drains', text: under.outside.fallMm < 0 ? `By the elevations entered, the sewer or septic inlet is ${formatLength(-under.outside.fallMm, d.units)} higher than the drain where it leaves the home.` : `By the elevations entered, the drain can fall ${formatLength(under.outside.fallMm, d.units)} on its way to the sewer or septic inlet; at the usual 1/4 in per foot it needs ${formatLength(under.outside.needMm, d.units)}.`, levelId: d.levels[0]!.id });
  // wet rooms upstairs, against what is right below them
  const drained = new Set(water.fixtures.filter((x) => x.drainIn > 0).map((x) => x.id));
  const wet = f.rooms.filter((r) => r.furniture.some((e) => drained.has(e.id)));
  const storey = new Map(d.levels.map((l, i) => [l.id, i]));
  for (const r of wet) {
    const n = storey.get(r.room.levelId) ?? 0;
    if (!n) continue;
    const fixtures = r.furniture.filter((e) => drained.has(e.id));
    const on = (q: (typeof f.rooms)[number]) => fixtures.filter((e) => q.room.rects.some((p) => e.cx > p.minX && e.cx < p.maxX && e.cy > p.minY && e.cy < p.maxY)).length;
    const under = f.rooms.filter((q) => storey.get(q.room.levelId) === n - 1);
    if (!under.length || under.some((q) => wet.includes(q) && on(q))) continue;
    const dry = under.filter((q) => on(q)).sort((a, b) => on(b) - on(a))[0];
    if (dry) add({ rule: 'plumbing.unstacked', severity: 'info', area: 'Water and drains', text: `${r.name} stands over ${dry.name}, which has no drain: its own has to cross the ceiling there and come down in a wall or a box.`, ids: fixtures.map((e) => e.id), rooms: [r.room.key], levelId: r.room.levelId });
  }
  const traps = water.fixtures.filter((x) => x.drainIn > 0);
  if (traps.length) {
    const at = [...new Set(traps.map((x) => f.rooms.find((r) => r.furniture.some((e) => e.id === x.id))?.name).filter((n) => n !== undefined))];
    add({ rule: 'plumbing.vents', severity: 'professional', area: 'Water and drains', text: `No vent is drawn for the ${traps.length} ${traps.length === 1 ? 'fixture' : 'fixtures'} with a drain${at.length ? ` (${at.join(', ')})` : ''}: which of them share one, its size and its way up through the walls and the roof are for a licensed plumber.`, ids: traps.map((x) => x.id), levelId: traps[0]!.levelId });
  }
  const gear = equipment(d);
  const either = gear.filter((q) => q.energy === 'undecided' && q.supply?.volts === 240 && ['Range', 'Dryer'].includes(q.supply.circuit.replace(/ \d+$/, '')));
  if (either.length) add({ rule: 'electrical.undecided', severity: 'info', area: 'Electrical', text: `Electric or gas is not chosen for ${[...new Set(either.map((q) => inText(q.label)))].join(' and ')}: drawn as electric, with a 240 V outlet.`, ids: either.map((q) => q.id), levelId: either[0]!.levelId });
  const burns = gear.filter((q) => q.energy === 'gas');
  if (burns.length) add({ rule: 'plumbing.gas', severity: 'professional', area: 'Water and drains', text: `Gas is chosen for ${burns.map((q) => `${inText(q.label)} (${q.place})`).join(', ')}: the gas pipe, vents and air for burning are not drawn, sized or priced.`, ids: burns.map((q) => q.id), levelId: burns[0]!.levelId });
  // meant so by the owner: still said, no longer a problem
  if (d.outdoorRoutes) for (const p of outdoorsOnly(f).apart) add({ rule: 'access.outdoors-meant', severity: 'info', area: 'Getting around', text: `Reached by going outdoors, as chosen for this design: ${p.map((r) => r.name).join(', ')}.`, levelId: p[0]!.room.levelId, rooms: p.map((r) => r.room.key) });
  for (const r of f.rooms) for (const e of standing(f, r).foot) add({ rule: 'items.bed-foot', severity: 'info', area: 'Furniture and fixtures', text: `The ${inText(FURNITURE_DEFS[e.type].label)} in ${r.name} can be got into from its foot only: less than ${formatLength(STAND_MM, d.units)} is free on both sides.`, ids: [e.id], levelId: e.levelId, at: { x: e.cx, y: e.cy } });
  for (const g of intentGaps(f)) add({ rule: `intent.${g.key}`, severity: g.must ? 'warning' : 'info', area: 'What you asked for', text: g.text, key: g.key });
  // furniture through furniture and in front of openings is the plan check's already
  for (const c of conflicts(d)) {
    if (['Furniture and door', 'Items through each other', 'Cabinet or furniture and window', 'Furniture and doorway'].includes(c.kind)) continue;
    add({ rule: `trades.${c.kind.toLowerCase().replace(/\W+/g, '-')}`, severity: c.severity === 'error' ? 'critical' : c.severity === 'warning' ? 'warning' : 'info', area: c.kind, text: `${c.text} ${c.fix}`, ids: c.ids, levelId: c.levelId, at: c.at, ...(c.paths ? { paths: c.paths } : {}) });
  }
  for (const x of serviceRemarks(d, f)) add(x);
  for (const x of accessRemarks(d, f)) add(x);
  for (const x of bodyRemarks(d, f)) add(x);
  for (const x of relationRemarks(f)) add(x);
  if (d.power?.mount === 'roof') add({ rule: 'structure.solar-roof', severity: 'professional', area: 'Solar panels', text: 'Solar panels are planned on the container roofs. Nothing here says that the roofs carry them: a structural engineer has to, with the rails, the fastenings through the steel, snow and wind.' });
  for (const x of steelLimitBreaks(d)) add({ rule: 'structure.limits', severity: 'warning', area: 'Steel cut away', text: `${x.text} The limit is from: ${d.steelLimits!.source}.`, ids: [x.containerId, ...x.ids], key: `${x.limit}-${x.text}` });
  // what the measuring itself finds, after the checks that may have named it already
  for (const x of geometryRemarks(snap, out.values())) add(x);
  for (const [n, text] of (propertyCheck(d)?.problems ?? []).entries()) add({ rule: 'site.lot', severity: 'warning', area: 'Building site', text, key: `${n}` });
  if (o.takeoff && f.rooms.length) {
    const open = FIRST_CONDITIONS.filter((id) => id !== 'facingDeg' && !d.conditions?.[id]);
    if (open.length) add({ rule: 'site.open', severity: 'missing', area: 'Building site', text: `Not entered for the building site: ${open.map((id) => inText(CONDITIONS[id].label)).join(', ')}.` });
    for (const [n, text] of conditionProblems(d.conditions ?? {}).entries()) add({ rule: 'site.heights', severity: 'warning', area: 'Building site', text, key: `${n}` });
  }
  if (o.takeoff) {
    items(structureCheck(d, o.takeoff));
    // what is not designed is missing, never in order
    for (const x of [...envelopeRemarks(d), ...wallRemarks(d), ...lightRemarks(d, f), ...livabilityRemarks(d, f), ...(o.trial ? [] : wayRemarks(d, f))]) add(x);
  }
  const roots = rootCauses([...out.values()]);
  for (const [id, root] of roots) out.set(id, { ...out.get(id)!, follows: root });
  // the cause before what follows from it
  return [...out.values()].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || Number(!!a.follows) - Number(!!b.follows) || a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
}

function middle(rs: readonly Rect[]): Pt | null {
  if (!rs.length) return null;
  return { x: (Math.min(...rs.map((r) => r.minX)) + Math.max(...rs.map((r) => r.maxX))) / 2, y: (Math.min(...rs.map((r) => r.minY)) + Math.max(...rs.map((r) => r.maxY))) / 2 };
}

/* ------------------------------------------------------------------ fixtures */

const IN = 25.4;
export interface FixtureLimits {
  sideMm: number;
  frontMm: number;
  side: FindingSource;
  front: FindingSource;
}
/**
 * The room a toilet is planned with, from the rule pack of the permit date. The pack's text was copied by a
 * computer: until a person has compared it, the limit is a planning value and the finding says so.
 */
export function fixtureLimits(o: Pick<FindingOptions, 'permitDate' | 'reviews'> = {}): FixtureLimits {
  const pack = editionFor(o.permitDate ?? '9999-12-31');
  const rule = (id: string) => pack.rules.find((r) => r.id === id)!;
  const [s, f] = [rule('toilet-side'), rule('toilet-front')];
  return { sideMm: s.params.minIn! * IN, frontMm: f.params.minIn! * IN, side: sourceOf(pack, s, o.reviews), front: sourceOf(pack, f, o.reviews) };
}
function sourceOf(p: RulePack, r: CodeRule, reviews: RuleReviews = {}): FindingSource {
  const by = reviewOf(p, r, reviews);
  return { title: `${p.code}, ${p.edition}, ${r.section}`, url: r.sourceUrl, edition: p.edition, verified: !!by, status: by ? `Compared with the source by ${by.by}, ${by.at}` : `${READ_LABELS[r.read]}. Not compared by a person: used as a planning value, not as a code result` };
}

export const toiletsIn = (r: RoomFacts): FurnitureEntity[] => r.furniture.filter((e) => e.type === 'toilet');

function toiletClearances(d: Design, f: Facts, o: FindingOptions) {
  const lim = fixtureLimits(o);
  const len = (mm: number) => formatLength(mm, d.units);
  // half a millimetre: coordinates are whole or half millimetres; a short clearance is never rounded up to a pass
  const TOL = 0.5;
  const what = FURNITURE_DEFS.toilet.label;
  return f.rooms.flatMap((r) =>
    toiletsIn(r).flatMap((e) => {
      const c = clearAround(f, r, e);
      const one = (rule: string, mm: number, need: number, source: FindingSource, name: string, method: string) =>
        mm + TOL >= need ? [] : [{ rule, severity: 'warning' as const, area: 'Fixture clearances', text: `${r.name}: ${len(mm) === len(need) ? `${len(mm)} less ${(need - mm).toFixed(1)} mm` : len(mm)} ${name}, where ${len(need)} is planned for.`, ids: [e.id], levelId: e.levelId, at: { x: e.cx, y: e.cy }, source, measured: { what: `${what}: ${name}`, mm, requiredMm: need, shortMm: need - mm, method } }];
      return [
        ...one('fixture.toilet-side', c.sideMm, lim.sideMm, lim.side, 'from the middle of the toilet to the nearest side', 'From the middle of the toilet, square to its sides, to the nearest finished wall, partition or other item over the depth of the toilet'),
        ...one('fixture.toilet-front', c.frontMm, lim.frontMm, lim.front, 'free in front of the toilet', 'From the front edge of the toilet, over its width, to the nearest finished wall, partition or other item'),
      ];
    }),
  );
}
