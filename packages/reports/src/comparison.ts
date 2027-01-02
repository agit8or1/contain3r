/**
 * Plans of the same home side by side, in figures (directive of 2026-12-31, the required comparison report). Every
 * figure is worked out from the drawing in the same way for each plan. What the program cannot know for a plan is
 * named with the reason and has no figure: a duration, for one, is never guessed.
 */
import { envelope } from '@contain3r/geometry';
import { buildSchedule, weeksText } from './costing/schedule.js';
import { laborOf } from './costing/labor.js';
import { lifecycle } from './costing/lifecycle.js';
import { budgetState } from './checks/value.js';
import { atSteel, backingPlaces, circuits, crossingHoles, designSnapshot, energyOf, foundationSurvey, hvacPlan, passageRegister, plumbingPlan, roofingSurvey, servedFloor, shellSurvey } from '@contain3r/engine';
import { inText, FOUNDATION_LABELS, ROOF_SYSTEM_LABELS, formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { designFacts } from './checks/facts.js';
import { livabilityRemarks } from './checks/livability.js';
import { findings, type Finding } from './checks/findings.js';
import { bathroomsText, homeCounts } from './checks/counts.js';
import { steelMeasure } from './checks/steel.js';
import { planCost, type PlanCost } from './costs.js';
import type { Cell, Column, ReportDoc, Section } from './doc.js';
import { spaceReport } from './space/score.js';

export const COMPARISON_GROUPS = { size: 'Size', rooms: 'Rooms', steel: 'Steel, foundation and roof', services: 'Pipes, cables and air', cost: 'Estimated cost', open: 'What is open' } as const;
export type ComparisonGroup = keyof typeof COMPARISON_GROUPS;
export interface ComparisonFigure {
  id: string;
  group: ComparisonGroup;
  label: string;
  /** to compare with; null: not known, or no number */
  value: number | null;
  /** as printed; where it is not known, why */
  text: string;
  /** how a difference is written; absent: it is not a matter of more or less */
  diff?: (by: number) => string;
  /** of a sum of money: the work that has no price in it. A plan is not cheaper for what its sum leaves out. */
  lacks?: readonly string[];
}
export interface PlanToCompare {
  name: string;
  design: Design;
  /** what was given up or could not be kept, in words, by whoever made the plan */
  compromises?: readonly string[];
  /** when they are at hand: a whole check takes a while */
  findings?: readonly Finding[];
}
const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
/** what a published price is for, by the key of its row */
const part = (c: PlanCost, re: RegExp) => sum(c.rows.filter((r) => re.test(r.key)).map((r) => r.cents));

export function comparisonFigures(p: PlanToCompare): ComparisonFigure[] {
  const d = p.design;
  const f = designFacts(d);
  const s = designSnapshot(d);
  const steel = steelMeasure(d);
  const cost = planCost(d);
  const served = servedFloor(d);
  const list = p.findings ?? findings(d, { facts: f });
  const counts = homeCounts(f);
  const pipes = plumbingPlan(d).pipe;
  const air = hvacPlan(d);
  const crossings = passageRegister(d);
  const shell = shellSurvey(d);
  const roof = roofingSurvey(d);
  const base = foundationSurvey(d);
  const energy = energyOf(d);
  const backing = backingPlaces(d);
  const u = d.units;
  const out: ComparisonFigure[] = [];
  let group: ComparisonGroup = 'size';
  const number = (id: string, label: string, value: number | null, write: (v: number) => string, unknown = 'not known') => out.push({ id, group, label, value, text: value === null ? unknown : write(value), diff: write });
  const area = (id: string, label: string, v: number | null, unknown?: string) => number(id, label, v, (x) => formatArea(x, u), unknown);
  const length = (id: string, label: string, v: number | null, unknown?: string) => number(id, label, v, (x) => formatLength(x, u), unknown);
  const run = (id: string, label: string, v: number | null, unknown: string) => number(id, label, v, (x) => (u === 'metric' ? `${Math.round(x / 1000).toLocaleString('en-US')} m` : `${Math.round(x / 304.8).toLocaleString('en-US')} ft`), unknown);
  const plain = (id: string, label: string, v: number | null, unknown?: string) => number(id, label, v, String, unknown);
  const words = (id: string, label: string, text: string) => out.push({ id, group, label, value: null, text });

  const kinds = new Map<string, number>();
  for (const c of s.containers) kinds.set(c.spec, (kinds.get(c.spec) ?? 0) + 1);
  plain('containers', 'Containers', s.containers.length);
  words('types', 'Kinds of container', [...kinds].map(([k, n]) => `${n} × ${k}`).join(', ') || 'none');
  area('gross', 'Gross floor, outside faces', s.total.grossMm2);
  area('finished', 'Finished floor', s.total.finishedMm2);
  area('habitable', 'Rooms to live in', s.total.habitableMm2);
  area('free', 'Finished floor with nothing on it', s.total.freeMm2);
  area('thermal', 'Inside the insulated shell', served.thermalMm2);
  area('served', 'With heating and cooling in the room', served.total.undecided || !served.rooms.length ? null : served.total.direct, 'no unit or grille is drawn');
  area('circulation', 'Halls, landings and ways through rooms', s.total.circulationMm2);
  number('circulation-share', 'Of the finished floor', s.total.finishedMm2 ? (100 * s.total.circulationMm2) / s.total.finishedMm2 : null, (v) => `${v.toFixed(0)} %`);
  length('perimeter', 'Outer walls, all around every floor', sum(d.levels.filter((l) => s.containers.some((c) => c.levelId === l.id)).map((l) => envelope(d, l.id).outerPerimeterMm)) || null);
  area('outside', 'Decks, patios and courtyards', s.total.deckMm2 + s.total.courtyardMm2);

  group = 'rooms';
  const lived = s.rooms.filter((r) => r.use !== 'circulation' && r.use !== 'storage');
  const beds = f.rooms.filter((r) => r.kind === 'bedroom');
  const largest = lived.reduce<(typeof lived)[number] | null>((a, r) => (!a || r.usableMm2 > a.usableMm2 ? r : a), null);
  const small = beds.reduce<(typeof beds)[number] | null>((a, r) => (!a || r.areaMm2 < a.areaMm2 ? r : a), null);
  plain('bedrooms', 'Bedrooms', counts.bedrooms);
  out.push({ id: 'bathrooms', group, label: 'Bathrooms', value: counts.bathrooms, text: bathroomsText(s), diff: String });
  area('largest', 'Largest room', largest?.usableMm2 ?? null, 'no room');
  area('bedroom', 'Smallest bedroom', small?.areaMm2 ?? null, 'no bedroom');

  group = 'steel';
  area('removed', 'Container walls cut away', steel.removedMm2);
  number('share', 'Of all container walls', 100 * steel.share, (v) => `${v.toFixed(1)} %`);
  length('longest', 'Longest opening in one line', steel.longestMm);
  number('worst', 'Most of one wall cut away', steel.worst ? 100 * steel.worst.share : 0, (v) => `${v.toFixed(0)} %`);
  plain('cut', 'Containers with a cut', steel.affected);
  number('reinforcement', 'Allowance for walls removed with their beams', part(cost, /^plan\.wallRemoved$/), money);
  words('foundation', 'Foundation', d.foundation && base ? `${FOUNDATION_LABELS[d.foundation.system]}, ${count(base.supports, 'support point')}` : `not chosen; ${count(cost.rows.find((r) => r.key === 'plan.pier')?.quantity ?? 0, 'pier')} assumed`);
  words('roof', 'Roof', d.roofing && roof ? `${ROOF_SYSTEM_LABELS[d.roofing.system]}, ${count(roof.plans.length, 'part')}${d.roofing.system !== 'factory' && roof.plans.some((p) => p.factory) ? `, ${roof.plans.filter((p) => p.factory).length} of them the original steel` : ''}` : 'not chosen');

  group = 'services';
  const holes = crossingHoles(crossings);
  number('crossings', 'Places where a service passes the steel or floor', crossings.length, () => (holes.least < holes.most ? `${holes.least} to ${holes.most}` : String(holes.most)));
  out.at(-1)!.diff = String;
  plain('fastened', 'Layers of walls and ceilings fastened into the steel', shell ? shell.attachments.filter(atSteel).length : null, 'no wall build-up is chosen');
  plain('backing', 'Places that need backing, without a design for it', backing.filter((b) => !b.document).length);
  plain('conflicts', 'Conflicts found between trades', list.filter((x) => x.category === 'trades').length);
  plain('units', 'Heating and cooling units indoors', air.units.filter((x) => x.type === 'miniSplit' || x.type === 'hvac').length);
  run('pipe', 'Pipe, as drawn', pipes.length ? sum(pipes.map((x) => x.lengthMm)) : null, 'no fixture is drawn');
  const cable = sum(circuits(d).map((c) => c.cableMm));
  run('cable', 'Cable, as drawn', cable || null, 'no circuit is drawn');

  group = 'cost';
  number('acquisition', 'Containers', part(cost, /^container\./), money);
  number('delivery', 'Delivery and crane', part(cost, /^plan\.(delivery|crane)$/), money);
  number('fees', 'Engineering and permits', part(cost, /^plan\.(engineer|permits)$/), money);
  number('site', 'Foundation and connections', part(cost, /^plan\.(pier|slab|electricService|waterService|sewerService)$/), money);
  number('total', 'All that has a price', cost.totalCents, money);
  words('range', 'Range of the published prices', `${money(cost.lowCents)} to ${money(cost.highCents)}`);
  const unpriced = cost.excluded.filter((x) => x.label !== 'Land' && x.label !== 'Furniture');
  out.find((x) => x.id === 'total')!.lacks = unpriced.map((x) => x.label);
  plain('unpriced', 'Kinds of work without a price', unpriced.length);
  words('complete', 'Complete budget', unpriced.length ? 'not known while work has no price' : `${money(cost.totalCents)} with what is priced`);
  words('labor', 'Materials and labor apart', 'not known: the published prices do not part them');
  const year = [energy.heat?.dollars, energy.cool?.dollars];
  number('operating', 'Heating and cooling in a year', year.every((x) => typeof x === 'number') ? sum(year as number[]) * 100 : null, money, energy.missing.length ? `not known: ${count(energy.missing.length, 'figure')} not entered under Energy` : 'not known');
  const time = buildSchedule(d, cost);
  words('duration', 'Time to build', time.tasks.length ? `${time.open ? 'at least ' : ''}${weeksText(time.length)}${time.open ? `; ${time.open} of ${time.tasks.length} tasks have no time` : ''}` : 'not known');
  const hours = laborOf(d, cost);
  words('hours', 'Hours of work that are known', hours.hours ? `${Math.round(hours.hours).toLocaleString('en-US')}, and none for ${hours.unknown.length} kinds of work` : 'none');
  const life = lifecycle(d, cost);
  number('upkeep', 'To lay aside for upkeep and wear in a year', life.reserveCents || null, money);
  const far = life.totals.at(-1);
  words('life', far ? `What it costs over ${far.years} years` : 'What it costs over the years', far ? `${life.open.length ? 'at least ' : ''}${money(far.cents)}${life.energyCents === null ? ', without energy: its use is not entered' : ''}` : 'not known');
  const held = budgetState(d, cost);
  words('budget', 'Within the budget', !held ? 'no budget is entered' : held.state === 'short' ? `no: ${money(-held.leftCents)} short` : held.state === 'open' ? 'not certain: work is without a price' : `yes: ${money(held.leftCents)} left`);

  group = 'open';
  const of = (x: Finding['severity']) => list.filter((q) => q.severity === x).length;
  plain('critical', 'Will not work as drawn', of('critical'));
  plain('warnings', 'Worth a look', of('warning'));
  plain('professional', 'For a professional', of('professional'));
  plain('advice', 'Advice about living in it', livabilityRemarks(d, f).length);
  number('score', 'Use of the floor, out of 100', spaceReport(d, { facts: f, findings: list }).score.value, (v) => v.toFixed(0));
  words('compromises', 'What was given up', p.compromises?.length ? p.compromises.join('; ') : p.compromises ? 'nothing that was asked for' : 'not recorded for this plan');
  return out;
}

export const COMPARISON_NOTICE = 'Worked out from the drawings, in the same way for every plan. Costs are published averages for planning and leave out the work without a price: they are no quotes. Nothing here is engineered or checked by a professional.';
const col = (key: string, label: string, width: number): Column => ({ key, label, kind: 'text', width });

/** The first plan is what the others are measured against. */
export function comparisonSections(plans: readonly PlanToCompare[]): Section[] {
  const all = plans.map(comparisonFigures);
  const [base] = all;
  if (!base) return [];
  const text = (i: number, k: number): string => {
    const x = all[i]![k]!;
    const was = base[k]!;
    if (!i || !x.diff || x.value === null || was.value === null) return x.text;
    // a difference that is not seen in the figures as printed is none
    if (x.text === was.text) return x.text;
    const by = x.value - was.value;
    return `${x.text} (${by > 0 ? '+' : '−'}${x.diff(Math.abs(by))})`;
  };
  const width = Math.floor(72 / plans.length);
  return (Object.keys(COMPARISON_GROUPS) as ComparisonGroup[]).map((g, n) => ({
    heading: COMPARISON_GROUPS[g],
    ...(n ? {} : { paragraphs: [`Measured against “${plans[0]!.name}”: the difference stands behind each figure. More is not always better, and a plan with fewer kinds of priced work looks cheaper than it is.`] }),
    table: { columns: [col('w', 'What', 30), ...plans.map((p, i) => col(`p${i}`, p.name, width))], rows: base.flatMap((x, k): Cell[][] => (x.group === g ? [[x.label, ...plans.map((_, i) => text(i, k))]] : [])) },
  }));
}

/**
 * What the ranking looks at: a goal is the mean of its measures, and every goal counts the same, so that five figures about
 * steel do not outweigh one about money. `least`: a smaller difference than this share of the figure is none.
 */
export const RANK_GOALS: readonly { goal: string; of: readonly { id: string; more?: true; least?: number }[] }[] = [
  { goal: 'Steel', of: [{ id: 'removed' }, { id: 'longest' }, { id: 'reinforcement' }] },
  { goal: 'Cost', of: [{ id: 'total' }] },
  { goal: 'Upkeep and energy', of: [{ id: 'upkeep' }, { id: 'operating' }] },
  { goal: 'Services', of: [{ id: 'conflicts', least: 0 }, { id: 'pipe' }, { id: 'cable' }] },
  { goal: 'Living in it', of: [{ id: 'habitable', more: true }, { id: 'circulation' }, { id: 'advice', least: 0 }, { id: 'critical', least: 0 }] },
];
const LEAST = 0.02;
export interface RankedPlan {
  name: string;
  /** 1 is first; plans as good as each other share a place */
  place: number;
  /** mean place over the goals */
  mean: number;
  goals: { goal: string; mean: number }[];
  /** measures in which it is ahead of every other plan, or behind every other, by more than the least difference */
  ahead: string[];
  behind: string[];
}
/** Plans in the order of their measured figures. A measure that is not known for every plan is left out for all. */
export function rankPlans(plans: readonly { name: string }[], figures: readonly ComparisonFigure[][], weights: Readonly<Record<string, number>> = {}): RankedPlan[] {
  const by = figures.map((l) => new Map(l.map((x) => [x.id, x])));
  const rows = plans.map((p): RankedPlan => ({ name: p.name, place: 0, mean: 0, goals: [], ahead: [], behind: [] }));
  for (const g of RANK_GOALS) {
    const places = plans.map((): number[] => []);
    for (const m of g.of) {
      const xs = by.map((l) => l.get(m.id)!);
      if (xs.some((x) => !x || x.value === null)) continue;
      const v = xs.map((x) => (m.more ? -x.value! : x.value!));
      const gap = Math.max(...v.map(Math.abs)) * (m.least ?? LEAST);
      v.forEach((_q, i) => {
        const others = v.map((o, k) => ({ o, k })).filter(({ k }) => k !== i);
        // a sum that leaves out work the other has in it is not the lower one
        const full = (a: number, b: number) => (xs[a]!.lacks ?? []).every((w) => (xs[b]!.lacks ?? []).includes(w));
        const under = (a: number, b: number) => v[a]! < v[b]! - gap && full(a, b);
        places[i]!.push(1 + others.filter(({ k }) => under(k, i)).length);
        const said = `${inText(xs[i]!.label)}: ${xs[i]!.text}`;
        if (others.length && others.every(({ k }) => under(i, k))) rows[i]!.ahead.push(said);
        if (others.length && others.every(({ k }) => under(k, i))) rows[i]!.behind.push(said);
      });
    }
    places.forEach((l, i) => { if (l.length) rows[i]!.goals.push({ goal: g.goal, mean: sum(l) / l.length }); });
  }
  const weight = (g: string) => weights[g] ?? 1;
  for (const r of rows) { const all = sum(r.goals.map((g) => weight(g.goal))); r.mean = all ? sum(r.goals.map((g) => g.mean * weight(g.goal))) / all : 1; }
  for (const r of rows) r.place = 1 + rows.filter((o) => o.mean < r.mean - 1e-9).length;
  return rows.sort((a, b) => a.place - b.place);
}
export function rankingSection(plans: readonly PlanToCompare[]): Section | null {
  if (plans.length < 2) return null;
  const list = rankPlans(plans, plans.map(comparisonFigures));
  const goals = list[0]!.goals.map((g) => g.goal);
  const bounds = plans.map((p) => planCost(p.design));
  const overlap = Math.max(...bounds.map((c) => c.lowCents)) < Math.min(...bounds.map((c) => c.highCents));
  return {
    heading: 'In order, by the figures',
    paragraphs: [
      `The place of each plan among the others in every goal, and the mean of those, each goal counted the same. Measured are: ${RANK_GOALS.filter((g) => goals.includes(g.goal)).map((g) => `${g.goal.toLowerCase()} (${g.of.map((m) => comparisonLabel(m.id)).join(', ')})`).join('; ')}. A difference under ${LEAST * 100} % counts as none. What matters more to you may turn the order round: look at the goals, not only at the place.`,
      ...(overlap ? ['The ranges of the estimates overlap: which of these plans costs least is not certain.'] : []),
      'A plan whose sum leaves out work that another plan has a price for is not placed before it for its cost.',
    ],
    table: {
      columns: [col('n', 'Place', 8), col('p', 'Plan', 28), ...goals.map((g, i) => col(`g${i}`, g, 11)), col('a', 'Ahead of all others in', 36), col('b', 'Behind all others in', 36)],
      rows: list.map((r) => [String(r.place), r.name, ...goals.map((_, i) => r.goals[i]!.mean.toFixed(1)), r.ahead.join('; ') || 'nothing', r.behind.join('; ') || 'nothing']),
    },
  };
}
const LABELS: Readonly<Record<string, string>> = { removed: 'walls cut away', longest: 'longest opening', reinforcement: 'allowance for beams', total: 'all that has a price', conflicts: 'conflicts between trades', pipe: 'pipe', cable: 'cable', habitable: 'rooms to live in', circulation: 'halls', advice: 'advice about living in it', critical: 'what will not work' };
const comparisonLabel = (id: string) => LABELS[id] ?? id;

export function comparisonReport(i: { project: { name: string; revision: number; appVersion: string; build?: string }; at: Date; plans: readonly PlanToCompare[] }): ReportDoc {
  return {
    title: 'Design comparison',
    subtitle: i.project.name,
    meta: [['Project', i.project.name], ['Revision', String(i.project.revision)], ['Date', i.at.toISOString().slice(0, 10)], ['Plans', i.plans.map((p) => p.name).join('; ')], ['Program', `CONTAIN3R ${i.project.appVersion}${i.project.build ? `, build ${i.project.build}` : ''}`]],
    sections: [...comparisonSections(i.plans), ...[rankingSection(i.plans)].filter((x) => x !== null)],
    footer: COMPARISON_NOTICE,
  };
}
