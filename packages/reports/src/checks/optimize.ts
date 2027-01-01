/**
 * Optimize Design (directive R2 2026-12-27, section 19): other plans for the same wishes, measured beside the
 * design and never put in its place. Auto-Correct mends what is drawn; this looks for another arrangement:
 * the design's own plan with changes, and new plans made from what the owner asked for. Every plan is
 * furnished, laid out, corrected and checked like any other home before it is shown, and is left out, with the
 * reason, when it gives up something asked for or has a problem more than the design. No score is shown: what
 * gets better and what gets worse is said in the measures themselves.
 */
import {
  CONTAINER_SPECS,
  WIZARD_LAYOUTS,
  normaliseWizardOptions,
  WIZARD_LIMITS,
  WIZARD_LENGTHS,
  accessLimits,
  bedsIn,
  deviceDef,
  isHouseWiring,
  wizardContainerCounts,
  wizardDesign,
  type BedroomType,
  type ContainerEntity,
  type Design,
  type SpecId,
  type WizardLayout,
  type WizardLength,
  type WizardOptions,
} from '@contain3r/model/v4';
import { envelope, furnitureRect, type Rect } from '@contain3r/geometry';
import { circuits, crossingHoles, passageRegister, plumbingPlan } from '@contain3r/engine';
import { walkingRoutes } from '@contain3r/render3d';
import { accessRemarks } from './accessible.js';
import { correctAll } from './correct-all.js';
import type { CorrectionPreference } from './correct.js';
import { homeCounts, stateOf } from './counts.js';
import { designFacts, glassMm2, type Facts } from './facts.js';
import { findings, type Finding } from './findings.js';
import { finishing, withRoom } from './generate.js';
import type { Section } from '../doc.js';
import { comparisonSections } from '../comparison.js';
import { planCost } from '../costs.js';
import { GOALS, GOAL_IDS, MOST_GOALS, OTHER_LAYOUT, apart, floorPattern, variants, type FloorPattern, type GoalId } from './goals.js';
import { healthArea } from './health.js';
import { relationGivenUp } from './relations.js';
import { intentGaps } from './intent.js';
import { saving } from './savings.js';
import { sharingPipes } from './shared-pipes.js';
import { keepingSteel } from './steel.js';
import { homeTraits, type HomeTraits } from './traits.js';
import { roomComfort, spaceReport } from '../space/score.js';

export const OPTIMIZE_PRIORITIES = {
  balanced: 'Balanced',
  cost: 'Lowest estimated construction cost',
  space: 'Maximum usable floor space',
  structure: 'Minimum structural modifications',
  privacy: 'Best privacy',
  circulation: 'Best indoor circulation',
  plumbing: 'Most efficient plumbing',
  light: 'Best natural lighting',
  access: 'Accessibility and aging in place',
  changes: 'Minimal changes to the existing design',
  storage: 'Maximum storage',
  energy: 'Energy efficiency',
  hall: 'Least hallway',
  furniture: 'Best furniture usability',
  electrical: 'Shortest electrical runs',
  whole: 'Fewest whole walls taken out',
  together: 'Open floor plan',
  simple: 'Simplest construction',
  bedrooms: 'Comfortable bedrooms',
  score: 'Best use of the floor',
  crossings: 'Fewest holes for pipes, cables and ducts',
} as const;
export type OptimizePriority = keyof typeof OPTIMIZE_PRIORITIES;
export type MeasureId = Exclude<OptimizePriority, 'balanced'>;
/** how much each priority counts, 0 to MOST_WEIGHT; one that is missing does not count */
export type PriorityWeights = Partial<Record<OptimizePriority, number>>;
export const MOST_WEIGHT = 5;
export const MAX_PLANS = 3;

/** what is measured for each priority: a stand-in that can be read off a drawing, and says so */
export const MEASURES: Readonly<Record<MeasureId, { label: string; less: boolean; about: string }>> = {
  cost: { label: 'Estimated cost', less: true, about: 'The estimate of the build plans, at published averages or your rates.' },
  space: { label: 'Usable floor', less: false, about: 'Finished floor of all rooms.' },
  structure: { label: 'Steel wall cut away', less: true, about: 'Area taken out of container walls. An engineer designs every opening.' },
  privacy: { label: 'Privacy remarks', less: true, about: 'Points the design check finds about privacy, such as a bedroom reached through another.' },
  circulation: { label: 'Average walk', less: true, about: 'Mean way from the bedrooms to a toilet, the kitchen, the laundry and out.' },
  plumbing: { label: 'Water and drain pipe', less: true, about: 'Length of all planned pipes.' },
  light: { label: 'Glass for each 100 of floor', less: false, about: 'Windows and glass doors of the rooms people live and sleep in, against their floor. Not a daylight calculation.' },
  access: { label: 'Points against easy access', less: true, about: 'Doors, halls, turning room and reach, by your own access goal, or for a wheelchair without one.' },
  changes: { label: 'Parts changed', less: true, about: 'Parts of your drawing that are moved, changed or gone, and parts that are new.' },
  storage: { label: 'Storage floor', less: false, about: 'Floor under closets, pantries, dressers and shelves.' },
  energy: { label: 'Outside surface for each floor area', less: true, about: 'Outside walls, roof and floor against the usable floor: a compact home loses less heat. Not an energy calculation.' },
  hall: { label: 'Hall, share of the floor', less: true, about: 'Floor that has to stay clear for people to pass, also in open rooms.' },
  furniture: { label: 'Remarks about furniture', less: true, about: 'Points the design check finds about furniture and fixtures: too little room around them, in front of doors or windows, out of reach.' },
  electrical: { label: 'Electrical cable', less: true, about: 'Length of all planned circuits, by their schematic routes.' },
  whole: { label: 'Walls taken out whole', less: true, about: 'Shared container walls removed over their whole length. They need the largest beams.' },
  together: { label: 'Largest open room', less: false, about: 'Finished floor of the largest room.' },
  simple: { label: 'Pieces of work', less: true, about: 'Containers, floors above the first, walls taken out, openings cut in steel, inner walls and inner doors, counted one by one. Not a measure of time or cost.' },
  bedrooms: { label: 'Comfort of the bedrooms', less: false, about: 'Out of 100: size and width of each bedroom against what is comfortable for the people in it. A planning value of this program.' },
  crossings: { label: 'Places where pipes, cables and ducts pass the steel', less: true, about: 'Through the floor or an outside wall, with refrigerant lines and the condensate drain of a unit counted as one where they can share a hole.' },
  score: { label: 'Use of the floor', less: false, about: 'The score of Checks, Use of the floor, out of 100. It says nothing about safety, a code or the structure.' },
};
export const MEASURE_IDS = Object.keys(MEASURES) as MeasureId[];

export const OPTIMIZE_NOTICE = 'Plans to compare, made and measured by this program. None is engineered or checked by a professional. Your design is not changed.';

export type Measures = Record<MeasureId, number | null>;
export interface PlanProblems {
  critical: number;
  warning: number;
  /** a professional or the owner has to answer it */
  open: number;
  /** the critical ones and warnings, in words */
  texts: string[];
}
export interface MeasuredPlan {
  measures: Measures;
  traits: HomeTraits;
  problems: PlanProblems;
}
export interface OptimizedPlan extends MeasuredPlan {
  name: string;
  /** own: your plan with changes. new: made from your wishes, nothing of the drawing kept */
  kind: 'own' | 'new';
  next: Design;
  /** what was done, in words */
  changes: string[];
  /** the goals it is the best plan for, when one was looked for each */
  goals?: GoalId[];
  /** in a set of five: another plan is best at this goal and shown too; this is the next best that is really different */
  nextBest?: GoalId;
  better: string[];
  worse: string[];
}
export interface OptimizeResult {
  base: MeasuredPlan;
  /** the owner's budget for the whole project, when it was a limit */
  budgetCents: number | null;
  plans: OptimizedPlan[];
  /** how many were made and measured */
  tried: number;
  /** plans that cannot be offered, with why */
  leftOut: { name: string; why: string }[];
  /** why there are no new plans, when none could be made */
  noNew: string | null;
  /** goals no plan serves better than the design, when one was looked for each */
  goalsKept?: GoalId[];
  /** why there are fewer plans than goals asked for; null when there are as many */
  fewer?: string | null;
  /** with `counts`: how many containers are recommended, and why */
  advice?: string;
  /** every figure of the design and the plans side by side, when one was looked for each */
  figures?: Section[];
}

const STORAGE = /^(closet|wardrobe|pantry|dresser|bookshelf|linen|shelf|shelv|storage)/i;
const LIVED = new Set(['bedroom', 'living', 'kitchen', 'theater']);
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
const rectMm2 = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);

/** parts of the drawing that are different; what the layouts drew follows from the rest and is not counted */
function partsChanged(a: Design, b: Design): number {
  const own = (d: Design) => Object.values(d.entities).filter((e) => !(e.kind === 'device' && e.auto));
  let n = own(a).filter((e) => !b.entities[e.id]).length;
  for (const e of own(b)) {
    const was = a.entities[e.id];
    if (was !== e && JSON.stringify(was) !== JSON.stringify(e)) n++;
  }
  return n;
}
function accessPoints(d: Design, f: Facts): number {
  // the same yardstick for every plan, whether or not the owner set a goal
  const asked: Design = d.access ? d : { ...d, access: { level: 'wheelchair' } };
  const lim = accessLimits(asked.access!);
  return lim ? accessRemarks(asked, asked === d ? f : designFacts(asked)).filter((r) => r.severity !== 'info').reduce((n, r) => n + Math.max(1, r.ids?.length ?? 1), 0) : 0;
}
function envelopeRatio(d: Design, floorMm2: number): number | null {
  if (!(floorMm2 > 0)) return null;
  const levels = d.levels.map((l) => envelope(d, l.id)).filter((e) => e.grossMm2 > 0);
  // the roof and the lowest floor: what the largest floor covers
  return levels.length ? (sum(levels.map((e) => e.exposedWallMm2)) + 2 * Math.max(...levels.map((e) => e.grossMm2))) / floorMm2 : null;
}

function measured(d: Design, base: Design, list: readonly Finding[]): MeasuredPlan {
  const f = designFacts(d);
  const traits = homeTraits(d);
  const lived = f.rooms.filter((r) => LIVED.has(r.kind));
  const livedMm2 = sum(lived.map((r) => r.areaMm2));
  const glass = sum(f.openings.filter((o) => o.outside && lived.some((r) => r.room === o.a || r.room === o.b)).map((o) => glassMm2(o.o)));
  const walks = walkingRoutes(d);
  const pipe = sum(plumbingPlan(d).pipe.map((p) => p.lengthMm));
  const es = Object.values(d.entities);
  const cable = sum(circuits(d).map((c) => c.cableMm));
  const crossed = passageRegister(d);
  const space = spaceReport(d, { facts: f, findings: list });
  const beds = space.floor.rooms.filter((r) => r.room.kind === 'bedroom' && r.target);
  const of = (s: Finding['severity']) => list.filter((x) => x.severity === s);
  return {
    traits,
    measures: {
      cost: traits.cost.cents > 0 ? traits.cost.cents : null,
      space: traits.floorMm2,
      structure: traits.steel.removedMm2,
      privacy: list.filter((x) => healthArea(x, d) === 'privacy').length,
      // one way that cannot be walked would make the average of the others look good
      circulation: walks.length && walks.every((r) => r.points) ? sum(walks.map((r) => r.lengthMm)) / walks.length : null,
      plumbing: pipe > 0 ? pipe : null,
      light: livedMm2 > 0 ? (100 * glass) / livedMm2 : null,
      access: accessPoints(d, f),
      changes: d === base ? 0 : partsChanged(base, d),
      storage: sum(Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && STORAGE.test(e.type) ? [rectMm2(furnitureRect(e))] : []))),
      energy: envelopeRatio(d, traits.floorMm2),
      hall: traits.floorMm2 > 0 ? (100 * sum(f.rooms.flatMap((r) => r.halls.map((h) => h.areaMm2)))) / traits.floorMm2 : null,
      furniture: list.filter((x) => x.category === 'furniture' || x.category === 'fixtures' || x.rule === 'access.item').length,
      electrical: cable > 0 ? cable : null,
      whole: es.filter((e) => e.kind === 'join' && !e.removal).length,
      together: f.rooms.length ? Math.max(...f.rooms.map((r) => r.areaMm2)) : null,
      simple: es.filter((e) => e.kind === 'container' || e.kind === 'join' || e.kind === 'wall' || (e.kind === 'opening' && e.hostId !== null)).length + d.levels.slice(1).filter((l) => es.some((e) => e.kind === 'container' && e.levelId === l.id)).length,
      bedrooms: beds.length ? (100 * sum(beds.map((r) => roomComfort(r, d.units).met))) / beds.length : null,
      score: space.score.value,
      crossings: crossed.length ? crossingHoles(crossed)!.least : null,
    },
    problems: {
      critical: of('critical').length,
      warning: of('warning').length,
      open: of('professional').length + of('missing').length,
      texts: [...of('critical'), ...of('warning')].map((x) => x.text),
    },
  };
}

/** −1 to 1: how much better a plan is in one measure; 0 where one of the two cannot be measured */
function gain(id: MeasureId, a: Measures, b: Measures, parts: number): number {
  const [was, is] = [a[id], b[id]];
  if (was === null || is === null) return 0;
  if (id === 'changes') return -Math.min(1, is / Math.max(1, parts));
  const most = Math.max(Math.abs(was), Math.abs(is));
  return most ? ((MEASURES[id].less ? was - is : is - was) / most) : 0;
}
/** each measure's share; Balanced spreads its weight over all of them */
function shares(w: PriorityWeights): Record<MeasureId, number> {
  const clean = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(MOST_WEIGHT, Math.max(0, x)) : 0);
  const all = clean(w.balanced);
  const raw = MEASURE_IDS.map((id) => clean(w[id]) + (all * 2) / MEASURE_IDS.length);
  const total = sum(raw);
  // nothing chosen is the same as balanced
  return Object.fromEntries(MEASURE_IDS.map((id, i) => [id, total ? raw[i]! / total : 1 / MEASURE_IDS.length])) as Record<MeasureId, number>;
}

export function measureText(id: MeasureId, v: number | null, units: Design['units']): string {
  if (v === null) return id === 'circulation' ? 'no clear way for every walk' : 'not known';
  const area = (mm2: number) => (units === 'metric' ? `${(mm2 / 1e6).toFixed(1)} m²` : `${Math.round(mm2 / 92903.04).toLocaleString('en-US')} ft²`);
  switch (id) {
    case 'cost': return `$${Math.round(v / 100).toLocaleString('en-US')}`;
    case 'space': case 'structure': case 'storage': case 'together': return area(v);
    case 'hall': return `${v.toFixed(1)} %`;
    case 'circulation': case 'plumbing': case 'electrical': return units === 'metric' ? `${(v / 1000).toFixed(1)} m` : `${Math.round(v / 304.8).toLocaleString('en-US')} ft`;
    case 'light': case 'bedrooms': case 'score': return v.toFixed(1);
    case 'energy': return v.toFixed(2);
    default: return String(v);
  }
}
/** differences too small to be told from rounding are not named */
const WORTH = 0.02;
function compared(a: MeasuredPlan, b: MeasuredPlan, parts: number, units: Design['units']): { better: string[]; worse: string[] } {
  const out = { better: [] as string[], worse: [] as string[] };
  for (const id of MEASURE_IDS) {
    if (id === 'changes') continue;
    const g = gain(id, a.measures, b.measures, parts);
    if (Math.abs(g) >= WORTH) (g > 0 ? out.better : out.worse).push(`${MEASURES[id].label}: ${measureText(id, b.measures[id], units)} instead of ${measureText(id, a.measures[id], units)}`);
  }
  const say = (label: string, was: number, is: number) => was !== is && (is < was ? out.better : out.worse).push(`${label}: ${is} instead of ${was}`);
  say('Critical problems', a.problems.critical, b.problems.critical);
  say('Warnings', a.problems.warning, b.problems.warning);
  const [m, n] = [a.traits.counts, b.traits.counts];
  if (n.bedrooms > m.bedrooms) out.better.push(`Bedrooms: ${n.bedrooms} instead of ${m.bedrooms}`);
  if (n.bathrooms > m.bathrooms) out.better.push(`Bathrooms: ${n.bathrooms} instead of ${m.bathrooms}`);
  if (n.beds < m.beds) out.worse.push(`Beds: ${n.beds} instead of ${m.beds}`);
  say('Containers', m.containers, n.containers);
  // first, because it changes what kind of home it is
  if (a.traits.courtyard && !b.traits.courtyard) out.worse.unshift('No courtyard: your design has one');
  if (!a.traits.courtyard && b.traits.courtyard) out.better.push('A courtyard: your design has none');
  return out;
}

/** another size of house is another wish: this many times the containers at most, and at least this part of the floor */
const LARGER = 1.5;
const SMALLER = 0.6;
/** feet of containers, which is what the size of a home is measured by here: two of 20 feet are one of 40 */
const boxFeet = (d: Design) => sum(Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [Math.round(CONTAINER_SPECS[e.spec as SpecId].external.lengthMm / 304.8)] : [])));
const boxes = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container').length;
/** more short ones for the same floor are more to lift, seal and join */
const mostBoxes = (was: number) => Math.max(was + 2, 2 * was);
const mostFeet = (was: number) => Math.max(was + 40, was * LARGER);
const tooLarge = (d: Design, next: Design): string | null => {
  const [was, is] = [boxFeet(d), boxFeet(next)];
  if (is > mostFeet(was)) return `It is a much larger home: ${is} ft of containers instead of ${was} ft.`;
  const [had, has] = [boxes(d), boxes(next)];
  return has > mostBoxes(had) ? `It takes ${has} containers instead of ${had}: more than twice as many to buy, lift and join.` : null;
};
/** The same wishes in containers of another length, when those of the usual one would make a much larger home. */
function inLength(o: Partial<WizardOptions>, d: Design): { options: Partial<WizardOptions>; note: string } {
  const fits = (length: WizardLength) => {
    const n = wizardContainerCounts({ ...o, length })[0] ?? Infinity;
    return n * length <= mostFeet(boxFeet(d)) && n <= mostBoxes(boxes(d));
  };
  const usual = (o.length ?? 40) as WizardLength;
  if (o.containers || fits(usual)) return { options: o, note: '' };
  // long ones first: fewer containers to buy, lift and join
  const other = ([40, 45, 20] as WizardLength[]).find(fits);
  return other ? { options: { ...o, length: other }, note: `, ${other}′ containers` } : { options: o, note: '' };
}
/** two plans that differ by less than this in every measure are the same choice */
const alike = (a: Measures, b: Measures) => MEASURE_IDS.every((id) => id === 'changes' || Math.abs(gain(id, a, b, 1)) < 0.05);

/** Why a plan cannot be offered in place of the design; null when it can. */
function unfit(d: Design, base: MeasuredPlan, plan: MeasuredPlan, rooms: RoomsAsked = {}): string | null {
  const [was, n] = [base.traits.counts, plan.traits.counts];
  const fewer = (rooms.bedrooms ?? 0) < 0;
  // a bed goes with its bedroom, when a bedroom less is what was asked for
  const m = { ...was, bedrooms: was.bedrooms + (rooms.bedrooms ?? 0), bathrooms: was.bathrooms + (rooms.bathrooms ?? 0), beds: fewer ? 1 : was.beds };
  for (const [k, label] of [['bedrooms', 'bedrooms'], ['bathrooms', 'bathrooms'], ['floors', 'floors']] as const) if (n[k] < m[k]) return `It has fewer ${label}: ${n[k]} instead of ${m[k]}.`;
  if (n.beds < m.beds) return `It has fewer beds: ${n.beds} instead of ${m.beds}.`;
  if (plan.traits.floorMm2 < base.traits.floorMm2 * SMALLER) return 'It is a much smaller home, with less than three fifths of the floor.';
  const worse = plan.problems.critical > base.problems.critical || plan.problems.critical + plan.problems.warning > base.problems.critical + base.problems.warning;
  return worse ? `It has more problems than ${d.name || 'the design'}, for example: ${plan.problems.texts.find((t) => !base.problems.texts.includes(t)) ?? plan.problems.texts[0]}` : null;
}
/** what was asked for and is there now, and would not be */
const givenUp = (d: Design, next: Design): string | null => {
  const had = new Set(intentGaps(designFacts(d)).map((g) => g.key));
  return intentGaps(designFacts({ ...next, ...(d.intent ? { intent: d.intent } : {}) })).find((g) => g.must && !had.has(g.key) && g.key !== 'conflict')?.text ?? (d.roomRelations?.some((r) => r.must) ? relationGivenUp(designFacts(d), designFacts(next), d) : null);
};

/**
 * A bedroom for every bed that is drawn, the largest bed first: one standing in an open room gets a room of its own,
 * two single beds may share one. A home without any bedroom is a studio on purpose.
 */
export function bedroomsFor(f: Facts): BedroomType[] {
  const kind = (t: string): BedroomType => (t === 'bedKing' ? 'king' : t === 'bedBunk' ? 'twoTwins' : /^bed(Queen|Full)$/.test(t) ? 'queen' : 'twin');
  if (!f.rooms.some((r) => r.kind === 'bedroom')) return [];
  const rooms = f.rooms.flatMap((r): BedroomType[] => {
    const desk = r.kind === 'bedroom' && r.furniture.some((e) => e.type === 'desk');
    const beds = r.furniture.filter((e) => bedsIn(e.type) > 0).map((e) => kind(e.type)).map((t) => (desk && t === 'queen' ? 'queenDesk' : t));
    const singles = beds.filter((t) => t === 'twin').length;
    const own = r.kind === 'bedroom' ? Math.floor(singles / 2) : 0;
    return [...beds.filter((t) => t !== 'twin'), ...Array<BedroomType>(own).fill('twoTwins'), ...Array<BedroomType>(singles - 2 * own).fill('twin')];
  });
  const size: BedroomType[] = ['king', 'queen', 'queenDesk', 'twoTwins', 'twin'];
  return rooms.sort((a, b) => size.indexOf(a) - size.indexOf(b));
}

/** the main suite is left out of some layouts: said with the plan, not found out later */
const suiteLost = (o: Partial<WizardOptions>): string[] => (o.suite && !normaliseWizardOptions(o).suite ? ['The main suite you asked for, a king bedroom two containers wide with its own bathroom, is not in this layout.'] : []);

/** The wizard's answers for this home: those that were given, brought up to what is drawn or asked for now. */
function wishes(d: Design, f: Facts, rooms: RoomsAsked = {}): { options: Partial<WizardOptions> } | { why: string } {
  const c = homeCounts(f);
  const needs = d.intent?.needs ?? {};
  const given = (d.intent?.wizard ?? {}) as Partial<WizardOptions>;
  const type = given.type ?? 'home';
  if (type === 'tiny') return { why: 'A tiny home is one container: there is no other arrangement of it to make.' };
  const homes = type === 'duplex' ? 2 : 1;
  const has0 = bedroomsFor(f);
  const more = rooms.bedrooms ?? 0;
  // the smallest bedroom goes first; one more is for a double bed
  const drawn: BedroomType[] = more < 0 ? has0.slice(0, Math.max(1, has0.length + more)) : has0.length ? [...has0, ...Array<BedroomType>(more).fill('queen')] : has0;
  const bedrooms = Math.ceil((more ? Math.max(1, c.bedrooms + more, more > 0 ? drawn.length : 0) : Math.max(needs.bedrooms?.want ?? 0, c.bedrooms, drawn.length)) / homes);
  const bathrooms = Math.ceil((rooms.bathrooms ? Math.max(1, c.bathrooms + rooms.bathrooms) : Math.max(needs.bathrooms?.want ?? 0, c.bathrooms)) / homes);
  const storeys = Math.max(needs.floors?.want ?? 0, c.floors);
  if (!bedrooms || !bathrooms) return { why: 'New plans are made for homes with a bedroom and a bathroom.' };
  if (bedrooms > WIZARD_LIMITS.bedrooms[1] || bathrooms > WIZARD_LIMITS.bathrooms[1] || storeys > WIZARD_LIMITS.storeys[1]) return { why: 'This home is larger than the homes the program can lay out by itself.' };
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const lengths = boxes.map((b) => Math.round(CONTAINER_SPECS[b.spec as SpecId].external.lengthMm / 304.8));
  const usual = [...WIZARD_LENGTHS].sort((a, b) => lengths.filter((x) => x === b).length - lengths.filter((x) => x === a).length)[0] as WizardLength;
  const has = (re: RegExp) => Object.values(d.entities).some((e) => e.kind === 'furniture' && re.test(e.type));
  return {
    options: {
      ...(d.intent?.wizard ? given : { length: usual, highCube: boxes.some((b) => /hc$/.test(b.spec)) }),
      type,
      bedrooms,
      // the beds that are drawn; two homes share them out as the wizard does
      ...(homes === 1 && drawn.length ? { bedroomTypes: drawn } : {}),
      bathrooms,
      storeys,
      laundry: !!needs.laundry || has(/^washer/),
      study: !!needs.study || (given.study ?? false),
      containers: needs.containers?.must ? needs.containers.want : null,
    },
  };
}
/** The construction, site and rates of the design round another plan; what belongs to single parts of the old one is left behind. */
function around(d: Design, plan: Design): Design {
  const next: Design = { ...d, levels: plan.levels, entities: plan.entities, spaces: plan.spaces };
  for (const k of ['selections', 'structure', 'corrections', 'walkthrough', 'alternatives', 'frozenEstimate', 'outdoorRoutes'] as const) delete next[k];
  if (plan.outdoorRoutes) next.outdoorRoutes = true;
  if (d.insulation) {
    next.insulation = { ...d.insulation };
    delete next.insulation.containers;
    delete next.insulation.faces;
    delete next.insulation.raceways;
    delete next.insulation.unconditioned;
  }
  // chosen for walls the new plan does not have; the mat and its price stay
  delete next.backing;
  delete next.acoustics;
  if (d.acoustics?.panel) next.acoustics = { panel: { ...d.acoustics.panel, spots: [] } };
  if (d.foundation) next.foundation = { ...d.foundation, containers: {} };
  return next;
}

/** Auto-Correct's own preference for what counts most here */
const PREFER: Partial<Record<MeasureId, CorrectionPreference>> = { cost: 'cost', space: 'space', structure: 'structure', access: 'access', changes: 'minimal' };

interface Made {
  name: string;
  kind: 'own' | 'new';
  next: Design;
  changes: string[];
}

export interface RoomsAsked {
  /** this many more, or fewer when below zero */
  bedrooms?: number;
  bathrooms?: number;
}
const inWords = (r: RoomsAsked): string =>
  (['bedrooms', 'bathrooms'] as const).flatMap((k) => (r[k] ? [`${Math.abs(r[k])} ${r[k] > 0 ? 'more' : 'fewer'} ${k === 'bedrooms' ? 'bedroom' : 'bathroom'}${Math.abs(r[k]) === 1 ? '' : 's'}`] : [])).join(' and ');
/** The design with what was asked for brought to the rooms asked for now; everything else of it stays. */
function asking(d: Design, f: Facts, r: RoomsAsked): Design {
  const needs = d.intent?.needs;
  if (!d.intent || !needs) return d;
  const c = homeCounts(f);
  const next = { ...needs };
  for (const k of ['bedrooms', 'bathrooms'] as const) if (r[k] && next[k]) next[k] = { ...next[k], want: Math.max(1, c[k] + r[k]) };
  return { ...d, intent: { ...d.intent, needs: next } };
}

export interface OptimizeOptions {
  /** the project's budget is a limit: a plan over it is offered only when the design is over it too and the plan costs less */
  withinBudget?: boolean;
  /** one plan for each goal in place of the best three by the priorities */
  each?: boolean;
  /** with `each`: only these, at most MOST_GOALS, and as many different plans as there are goals where they can be made */
  goals?: readonly GoalId[];
  /** the best plan for each number of containers near that of the design, in place of the best three */
  counts?: boolean;
  /** which other layouts are tried besides the usual ones, with `each`: the same number gives the same plans */
  seed?: number;
  /** another number of rooms than the design has, asked for by the owner: only new plans can have it */
  rooms?: RoomsAsked;
}
/** numbers of containers below that of the design that are looked at, with `counts` */
const FEWER = 3;
/** layouts by the seed that are drawn in full, with `each` */
const VARIANTS = 6;
/** ways the space engine looks at for all the plans shown together, with `each` */
const LOOKS_EACH = 480;
/** Above or below the budget, in words; the estimate has a wide range, and only its middle is compared. */
export function budgetText(cents: number | null, budgetCents: number): string {
  if (cents === null) return 'not known';
  const by = measureText('cost', Math.abs(cents - budgetCents), 'imperial');
  return cents > budgetCents ? `${by} over` : `${by} under, before the work without a price`;
}

/** Up to three plans that serve the priorities better than the design; says what it is making. */
/** larger bedrooms and closets may cost a little of what was chosen, never more than a tenth */
const KEPT_WORTH = 0.9;

export function* optimizing(d: Design, weights: PriorityWeights = {}, options: OptimizeOptions = {}): Generator<string, OptimizeResult> {
  yield 'your design';
  const share = shares(weights);
  const parts = Object.values(d.entities).filter((e) => !(e.kind === 'device' && e.auto)).length;
  const base = measured(d, d, findings(d));
  const facts = designFacts(d);
  const leftOut: OptimizeResult['leftOut'] = [];
  const seen = new Set([stateOf(d)]);
  const plans: (OptimizedPlan & { worth: number })[] = [];
  let tried = 0;
  const budgetCents = options.withinBudget ? (d.budget?.totalCents ?? null) : null;
  const rooms = options.rooms?.bedrooms || options.rooms?.bathrooms ? options.rooms : null;
  const wish = rooms ? asking(d, facts, rooms) : d;
  const over = (m: MeasuredPlan) => (budgetCents === null || m.measures.cost === null ? 0 : Math.max(0, m.measures.cost - budgetCents));

  const worthOf = (p: MeasuredPlan) => sum(MEASURE_IDS.map((id) => share[id] * gain(id, base.measures, p.measures, parts)));
  const look = (m: Made) => {
    if (seen.has(stateOf(m.next))) return;
    seen.add(stateOf(m.next));
    tried++;
    const plan = measured(m.next, d, findings(m.next));
    // what the home needs comes first: money never buys a plan with more problems
    const why = givenUp(wish, m.next) ?? unfit(d, base, plan, rooms ?? {});
    if (why) return void leftOut.push({ name: m.name, why });
    if (over(plan) && over(plan) >= over(base)) return void leftOut.push({ name: m.name, why: `It is ${budgetText(plan.measures.cost, budgetCents!)} your budget${over(base) ? ', no less than your design' : ''}.` });
    const worth = worthOf(plan);
    // the rooms are what was asked for: what they cost is shown, not held against the plan
    if (options.each || options.counts || rooms) return void plans.push({ ...m, ...plan, ...compared(base, plan, parts, d.units), worth });
    // over the budget, a plan that comes nearer to it is worth seeing whatever else matters
    if (worth <= 0 && over(plan) >= over(base)) return void leftOut.push({ name: m.name, why: 'It serves what you chose no better than your design.' });
    plans.push({ ...m, ...plan, ...compared(base, plan, parts, d.units), worth });
  };

  // your own plan first: what can get better without starting again
  const first = [...MEASURE_IDS].filter((id) => PREFER[id]).sort((a, b) => share[b] - share[a])[0]!;
  const prefer = share[first] > 1 / MEASURE_IDS.length ? PREFER[first]! : 'balanced';
  if (!rooms && !options.counts) {
    yield 'your plan, corrected';
    const mended = correctAll(d, { allowAsks: true, sameRooms: true, keepBeds: true, keepShell: true, prefer });
    if (mended.steps.length) look({ name: 'Your plan, corrected', kind: 'own', next: mended.next, changes: mended.steps.map((s) => s.proposal.label) });
    const steel = keepingSteel(mended.next);
    for (;;) {
      const s = steel.next();
      if (!s.done) {
        yield `your plan with more steel kept, ${s.value}`;
        continue;
      }
      if (s.value) look({ name: 'Your plan, more steel kept', kind: 'own', next: s.value.next, changes: [...mended.steps.map((q) => q.proposal.label), ...s.value.changes] });
      break;
    }

    if (share.cost > 1 / MEASURE_IDS.length || over(base)) {
      const cheaper = saving(mended.next);
      for (;;) {
        const s = cheaper.next();
        if (!s.done) {
          yield `your plan with cheaper parts, ${s.value}`;
          continue;
        }
        if (s.value) look({ name: 'Your plan, cheaper parts', kind: 'own', next: s.value.next, changes: [...s.value.changes, ...mended.steps.map((q) => q.proposal.label)] });
        break;
      }
    }

    if (options.each || share.plumbing > 1 / MEASURE_IDS.length) {
      const short = sharingPipes(mended.next);
      for (;;) {
        const s = short.next();
        if (!s.done) {
          yield `your plan with shorter pipes, ${s.value}`;
          continue;
        }
        if (s.value) look({ name: 'Your plan, shorter pipes', kind: 'own', next: s.value.next, changes: [...s.value.changes, ...mended.steps.map((q) => q.proposal.label)] });
        break;
      }
    }

    if (options.each) {
      const roomy = yield* withRoom({ design: mended.next, corrected: [], left: [] });
      if (roomy.corrected.length) look({ name: 'Your plan, a better use of its floor', kind: 'own', next: roomy.design, changes: [...roomy.corrected, ...mended.steps.map((q) => q.proposal.label)] });
    }
  }

  const w = wishes(d, facts, rooms ?? {});
  if (options.counts) {
    plans.length = 0;
    const was = base.traits.counts.containers;
    const why = 'why' in w ? w.why : w.options.containers ? `You asked for ${w.options.containers} containers, no more and no fewer: take that wish away to compare other numbers.` : null;
    const none: string[] = [];
    if (!why && 'options' in w) {
      const has = (hvac: boolean) => Object.values(d.entities).some((e) => e.kind === 'device' && (hvac ? deviceDef(e.type).group === 'hvac' : isHouseWiring(e.type)));
      for (let n = Math.max(1, was - FEWER); n <= was + 1; n++) {
        yield `homes of ${n} containers`;
        const able: { name: string; layout: WizardLayout; drawn: Design; cents: number }[] = [];
        let lost: string | null = null;
        for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardLayout[]) {
          // in containers of the usual length first, then in others
          const o = [...new Set([w.options.length ?? 40, 40, 45, 20])].map((length) => ({ ...w.options, layout, length: length as WizardLength, containers: null })).find((x) => wizardContainerCounts(x).includes(n));
          if (!o) continue;
          const drawn = around(wish, wizardDesign({ ...o, containers: n }));
          const no = givenUp(wish, drawn) ?? tooLarge(d, drawn);
          if (no) lost ??= no;
          else able.push({ name: `${n} containers, ${WIZARD_LAYOUTS[layout].label}`, layout, drawn, cents: planCost(drawn).totalCents });
        }
        const before = plans.length;
        // the cheapest two before they are finished: the finish adds nearly the same to each
        for (const x of able.sort((a, b) => a.cents - b.cents).slice(0, 2)) {
          yield x.name;
          const home = yield* finishing(x.drawn, { electrical: has(false), hvac: has(true), space: false });
          look({ name: x.name, kind: 'new', next: home.design, changes: [`A new plan from what you asked for: ${WIZARD_LAYOUTS[x.layout].about} None of the rooms, furniture and changes you drew are in it.`] });
        }
        const made = plans.splice(before).sort((a, b) => b.worth - a.worth);
        if (made[0]) plans.push(made[0]);
        for (const x of made.slice(1)) leftOut.push({ name: x.name, why: `${made[0]!.name} is better when everything is weighed together.` });
        if (!made[0] && n !== was) none.push(`${n}: ${lost ?? (able.length ? 'the plans had more problems than your design, see below' : 'these rooms do not fit in that many')}`);
      }
    }
    const best = plans.reduce<(typeof plans)[number] | null>((a, p) => (p.worth > Math.max(0, a?.worth ?? 0) ? p : a), null);
    const text = (p: OptimizedPlan) => [...p.better.slice(0, 3)].join('; ');
    const advice = why ?? (best
      ? `Recommended: ${best.traits.counts.containers} containers (${best.name.replace(/^\d+ containers, /, '')}). With every measure weighed the same it is better than your design and the other numbers. ${text(best)}.${best.worse.length ? ` What it gives up: ${best.worse.slice(0, 3).join('; ')}.` : ''}`
      : `Your ${was} containers are recommended: with every measure weighed the same, no plan with another number is better.`);
    yield 'every figure side by side';
    const figures = plans.length ? comparisonSections([{ name: 'Your design', design: d }, ...plans.map((p) => ({ name: p.name, design: p.next, compromises: p.worse }))]) : [];
    return { base, budgetCents, plans: plans.map(({ worth: _w, ...p }) => { void _w; return p; }), tried, leftOut, noNew: null, advice, figures, fewer: none.length ? `No plan with ${none.join('. ')}.` : null };
  }
  if ('options' in w) {
    const has = (hvac: boolean) => Object.values(d.entities).some((e) => e.kind === 'device' && (hvac ? deviceDef(e.type).group === 'hvac' : isHouseWiring(e.type)));
    const systems = { electrical: has(false), hvac: has(true) };
    for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardLayout[]) {
      const sized = inLength({ ...w.options, layout }, d);
      const options = { ...sized.options, layout };
      const name = `${WIZARD_LAYOUTS[layout].label}${sized.note}`;
      const counts = wizardContainerCounts(options);
      if (!counts.length || (w.options.containers && !counts.includes(w.options.containers))) {
        leftOut.push({ name, why: w.options.containers ? `These rooms cannot be laid out this way with ${w.options.containers} containers.` : 'These rooms do not fit this shape.' });
        continue;
      }
      yield `a new plan, ${name.toLowerCase()}`;
      const drawn = around(wish, wizardDesign(options));
      const lost = givenUp(wish, drawn) ?? tooLarge(d, drawn);
      if (lost) {
        leftOut.push({ name, why: lost });
        continue;
      }
      // compared as they are laid out; those that are shown get the better use of their floor below
      const home = yield* finishing(drawn, { ...systems, space: false });
      look({ name, kind: 'new', next: home.design, changes: [`A new plan ${rooms ? `with ${inWords(rooms)}` : 'from what you asked for'}: ${WIZARD_LAYOUTS[layout].about} None of the rooms, furniture and changes you drew are in it.`, ...suiteLost(options)] });
    }
    if (options.each) {
      const drawnAs = plans.filter((p) => p.kind === 'new').map((p) => floorPattern(designFacts(p.next)));
      let made = 0;
      for (const raw of variants(w.options, Object.keys(WIZARD_LAYOUTS) as WizardLayout[], (l) => WIZARD_LAYOUTS[l].label, !!w.options.containers, options.seed ?? 1)) {
        if (made >= VARIANTS) break;
        const sized = inLength(raw.options, d);
        const v = { name: `${raw.name}${sized.note}`, options: sized.options };
        const counts = wizardContainerCounts(v.options);
        if (!counts.length || (v.options.containers && !counts.includes(v.options.containers))) continue;
        yield `a new plan, ${v.name.toLowerCase()}`;
        const drawn = around(wish, wizardDesign(v.options));
        const f = designFacts(drawn);
        const pattern = floorPattern(f);
        // the same rooms in the same places again: not worth finishing
        if (drawnAs.some((q) => apart(q, pattern) < OTHER_LAYOUT)) continue;
        drawnAs.push(pattern);
        const lost = givenUp(wish, drawn) ?? tooLarge(d, drawn);
        if (lost) {
          leftOut.push({ name: v.name, why: lost });
          continue;
        }
        made++;
        const home = yield* finishing(drawn, { ...systems, space: false });
        look({ name: v.name, kind: 'new', next: home.design, changes: [`A new plan ${rooms ? `with ${inWords(rooms)}` : 'from what you asked for'}: ${WIZARD_LAYOUTS[v.options.layout!].about} None of the rooms, furniture and changes you drew are in it.`, ...suiteLost(v.options)] });
      }
    }
  }
  if (options.each) {
    const asked = options.goals ? [...new Set(options.goals)].filter((g) => GOAL_IDS.includes(g)).slice(0, MOST_GOALS) : null;
    const shown = yield* forEachGoal(d, base, plans, parts, leftOut, wish, rooms ?? {}, asked);
    yield 'every figure side by side';
    const figures = shown.plans.length ? comparisonSections([{ name: 'Your design', design: d }, ...shown.plans.map((p) => ({ name: p.name, design: p.next, compromises: p.worse }))]) : [];
    return { base, budgetCents, plans: shown.plans, tried, leftOut, noNew: 'why' in w ? w.why : null, goalsKept: shown.kept, fewer: shown.fewer, figures };
  }
  // within the budget first, then the best; a tie goes to the one that changes least
  plans.sort((a, b) => Number(over(a) > 0) - Number(over(b) > 0) || b.worth - a.worth || (a.measures.changes ?? 0) - (b.measures.changes ?? 0) || a.name.localeCompare(b.name));
  // one place is for the plan that keeps what the owner drew, when it gets better at all
  const mine = plans.find((p) => p.kind === 'own');
  if (mine && plans.indexOf(mine) >= MAX_PLANS) plans.splice(MAX_PLANS - 1, 0, ...plans.splice(plans.indexOf(mine), 1));
  const best: typeof plans = [];
  for (const p of plans) {
    const twin = best.find((b) => alike(b.measures, p.measures));
    if (twin) leftOut.push({ name: p.name, why: `Almost the same in every measure as: ${twin.name}.` });
    else if (best.length < MAX_PLANS) best.push(p);
    else leftOut.push({ name: p.name, why: 'Better than your design by what you chose, but less so than the plans shown.' });
  }
  // the space engine works on the new plans that are shown, and only where what was chosen does not suffer for it
  for (const [i, p] of best.entries()) {
    if (p.kind !== 'new') continue;
    yield `a better use of the floor, ${p.name.toLowerCase()}`;
    const roomy = yield* withRoom({ design: p.next, corrected: [], left: [] });
    if (!roomy.corrected.length) continue;
    const plan = measured(roomy.design, d, findings(roomy.design));
    const worth = worthOf(plan);
    if (givenUp(wish, roomy.design) || unfit(d, base, plan, rooms ?? {}) || over(plan) > over(p) || worth < p.worth * KEPT_WORTH) continue;
    best[i] = { ...p, ...plan, ...compared(base, plan, parts, d.units), worth, next: roomy.design, changes: [...p.changes, ...roomy.corrected] };
  }
  return {
    base,
    budgetCents,
    plans: best.map((p) => {
      const out: OptimizedPlan & { worth?: number } = { ...p };
      delete out.worth;
      return out;
    }),
    tried,
    leftOut,
    noNew: 'why' in w ? w.why : null,
  };
}
/** cutting this much less or more of the steel is another choice even in the same rooms */
const OTHER_STEEL = 0.25;
/** The best plan for each goal, only plans that are really different, each with the better use of its floor. */
function* forEachGoal(d: Design, base: MeasuredPlan, all: readonly OptimizedPlan[], parts: number, leftOut: OptimizeResult['leftOut'], wish: Design, rooms: RoomsAsked, asked: readonly GoalId[] | null): Generator<string, { plans: OptimizedPlan[]; kept: GoalId[]; fewer: string | null }> {
  const other = MEASURE_IDS.filter((id) => id !== 'changes');
  const overall = (p: MeasuredPlan) => sum(other.map((id) => gain(id, base.measures, p.measures, parts))) / other.length;
  const by = (g: GoalId, p: MeasuredPlan) => gain(GOALS[g].measure, base.measures, p.measures, parts);
  const patterns = new Map<OptimizedPlan, FloorPattern>(all.map((p) => [p, floorPattern(designFacts(p.next))]));
  const same = (p: OptimizedPlan, q: OptimizedPlan) => apart(patterns.get(p)!, patterns.get(q)!) < OTHER_LAYOUT && Math.abs(gain('structure', p.measures, q.measures, parts)) < OTHER_STEEL;
  const chosen = new Map<OptimizedPlan, GoalId[]>();
  const kept: GoalId[] = [];
  // the recommended one first; the others go to a plan that is there already when it is as good a choice
  const goals = asked ?? GOAL_IDS;
  const ableFor = (g: GoalId) => {
    // in a set of named plans the name has to be true: the best at it, and the rest only decides between equals
    const rank = (p: MeasuredPlan) => (g === 'J' ? by(g, p) + overall(p) : (asked ? 100 : 3) * by(g, p) + overall(p));
    return all.filter((p) => by(g, p) >= WORTH && (asked || rank(p) > 0)).sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
  };
  for (const g of [...goals].sort((a, b) => Number(b === 'J') - Number(a === 'J'))) {
    const best = ableFor(g)[0];
    if (!best) {
      kept.push(g);
      continue;
    }
    const twin = [...chosen.keys()].find((q) => q === best || (same(q, best) && (asked ? by(g, best) - by(g, q) < WORTH : by(g, q) >= WORTH)));
    if (twin) chosen.get(twin)!.push(g);
    else chosen.set(best, [g]);
  }
  // one plan can be the best at several goals: its other goals give a place to the next best plan that is really different
  const next = new Map<OptimizedPlan, GoalId>();
  const none: string[] = [];
  if (asked) {
    for (const g of goals) {
      const winner = [...chosen].find(([, gs]) => gs.includes(g));
      if (!winner || winner[1][0] === g) continue;
      const other = ableFor(g).find((p) => ![...chosen.keys()].some((q) => q === p || same(q, p)));
      if (other) {
        chosen.set(other, []);
        next.set(other, g);
      } else none.push(`${GOALS[g].label}: “${winner[0].name}” is the best at it, and no other really different plan is better at it than your design`);
    }
  }
  for (const p of all) {
    if (chosen.has(p)) continue;
    const twin = [...chosen.keys()].find((q) => same(p, q));
    leftOut.push({ name: p.name, why: twin ? `Nearly the same rooms in the same places as: ${twin.name}.` : 'Another plan is better at each of the goals.' });
  }
  const plans: OptimizedPlan[] = [];
  const fresh = [...chosen.keys()].filter((p) => p.kind === 'new').length;
  for (const [p, goals] of chosen) {
    let out: OptimizedPlan = p;
    if (p.kind === 'new') {
      yield `a better use of the floor, ${p.name.toLowerCase()}`;
      const roomy = yield* withRoom({ design: p.next, corrected: [], left: [] }, Math.max(40, Math.floor(LOOKS_EACH / fresh)));
      if (roomy.corrected.length) {
        const plan = measured(roomy.design, d, findings(roomy.design));
        if (!givenUp(wish, roomy.design) && !unfit(d, base, plan, rooms) && [...goals, ...(next.has(p) ? [next.get(p)!] : [])].every((g) => by(g, plan) >= by(g, p) * (asked ? 1 : KEPT_WORTH))) out = { ...p, ...plan, ...compared(base, plan, parts, d.units), next: roomy.design, changes: [...p.changes, ...roomy.corrected] };
      }
    }
    const shown: OptimizedPlan & { worth?: number } = { ...out, goals: goals.sort(), ...(next.has(p) ? { nextBest: next.get(p)! } : {}) };
    delete shown.worth;
    plans.push(shown);
  }
  // a better use of its floor can make a plan better at a goal that nothing served before
  const left = kept.filter((g) => {
    const able = plans.filter((p) => by(g, p) >= WORTH && (g !== 'J' || by(g, p) + overall(p) > 0)).sort((a, b) => by(g, b) - by(g, a));
    if (able[0]) able[0].goals = [...able[0].goals!, g].sort();
    return !able[0];
  });
  if (asked) {
    for (const g of left) none.push(`${GOALS[g].label}: no plan that was made is better ${g === 'J' ? 'than your design when everything is weighed together' : 'at it than your design'}`);
    for (const g of kept) if (!left.includes(g)) none.push(`${GOALS[g].label}: “${plans.find((p) => p.goals!.includes(g))!.name}” is the best at it as well`);
  }
  return { plans, kept: left.sort(), fewer: none.length ? `${plans.length} of ${goals.length} plans. ${none.join('. ')}.` : null };
}
/** The whole of it at once. */
export function optimizeDesign(d: Design, weights: PriorityWeights = {}, options: OptimizeOptions = {}): OptimizeResult {
  const run = optimizing(d, weights, options);
  for (;;) {
    const s = run.next();
    if (s.done) return s.value;
  }
}
