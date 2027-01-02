/**
 * How long the work takes (cost directive, section 61): the tasks of the construction checklist in the order they depend on
 * each other, each with the time entered, the time its hours take, or a published average, and no time where there is none.
 * While a task has no time the whole is "at least". Sources: docs/PRICE-RESEARCH-2027-01-01.md.
 */
import type { BuildSchedule, Design } from '@contain3r/model/v4';
import { computeTakeoffV2, constructionChecklist, type ChecklistTask } from '@contain3r/engine';
import { planCost, type PlanCost } from '../costs.js';
import { laborOf } from './labor.js';
import { costStages, type Stage } from './scopes.js';

/** weeks in an average detached home built for sale by a builder; no container home */
export const STAGE_WEEKS: Readonly<Record<string, number>> = { 'rough-in': 3.7, 'interior-finishes': 6.4 };
export const WEEKS_SOURCE = 'NAHB survey of builders, October 2026: average house built for sale';
/** months for one home, United States, 2025 */
export const BUILD_MONTHS = { contractor: { before: 1.4, build: 10.5 }, owner: { before: 1.7, build: 12.8 } } as const;
export const MONTHS_SOURCE = 'Census Bureau, Survey of Construction, 2025';
/** counted with until something else is entered */
export const SCHEDULE_ASSUMED = { contractor: { people: 2, week: 5 }, owner: { people: 1, week: 2 } } as const;
const DAY_HOURS = 8;

/** the tasks in which the hours of a row of the estimate are worked */
const HOURS_IN: readonly (readonly [RegExp, string])[] = [
  [/^plan\.finPartitionSteel/, 'framing'], [/^plan\.fin(Batt|BoardFoam)/, 'insulation'], [/^opening\.window/, 'windows-doors'], [/^plan\.(fin|doorInside)/, 'interior-finishes'],
];
/** the task with which a stage of the costs is reached: the last of these that the design has */
const REACHED: Readonly<Record<Stage, readonly string[]>> = {
  papers: ['permit-issued'], delivered: ['buy-containers'], foundation: ['foundation'], placed: ['set-containers'], structure: ['set-containers', 'reinforcement', 'weld-inspection'], dry: ['leak-test'],
  insulated: ['insulation'], rough: ['rough-in'], drywall: ['interior-finishes'], finished: ['interior-finishes'], furnished: ['fixtures'], site: ['final-verification'],
};

export type TimeFrom = 'entered' | 'hours' | 'average' | 'done' | 'open';
export interface PlannedTask {
  task: ChecklistTask;
  from: TimeFrom;
  /** days of work; null: not known */
  days: number | null;
  wait: number;
  hours: number;
  /** calendar days from the beginning */
  start: number;
  end: number;
  /** calendar days it can slip without moving the end, by the times that are known */
  slack: number;
  /** on the longest chain */
  critical: boolean;
  /** why it may be held up */
  risks: string[];
}
export interface Schedule {
  by: 'contractor' | 'owner';
  people: number;
  week: number;
  start: string | null;
  tasks: PlannedTask[];
  /** calendar days to the end, by the times that are known */
  length: number;
  /** tasks without a time */
  open: number;
  hours: number;
  payments: { label: string; cents: number; day: number; /** after which task */ after: string; unpriced: number }[];
}
export const dayOf = (start: string, n: number): string => new Date(Date.parse(`${start}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function buildSchedule(d: Design, c: PlanCost = planCost(d)): Schedule {
  const s: BuildSchedule = d.schedule ?? {};
  const by = s.by ?? 'contractor';
  const people = s.people ?? SCHEDULE_ASSUMED[by].people;
  const week = s.week ?? SCHEDULE_ASSUMED[by].week;
  const list = constructionChecklist(d, computeTakeoffV2(d)).tasks;
  const hoursIn = new Map<string, number>();
  const labor = laborOf(d, c);
  for (const l of labor.lines) {
    const t = HOURS_IN.find(([re]) => re.test(l.key))?.[1];
    if (t) hoursIn.set(t, (hoursIn.get(t) ?? 0) + l.hours);
  }
  const ends = new Map<string, number>();
  const tasks = list.map((task): PlannedTask => {
    const own = s.tasks?.[task.id];
    const hours = hoursIn.get(task.id) ?? 0;
    const finished = task.status === 'done' || task.status === 'not-needed';
    const weeks = by === 'contractor' ? STAGE_WEEKS[task.id] : undefined;
    const [from, days]: [TimeFrom, number | null] = finished ? ['done', 0] : own?.days !== undefined ? ['entered', own.days] : weeks !== undefined ? ['average', weeks * 5] : hours > 0 ? ['hours', hours / (people * DAY_HOURS)] : ['open', null];
    const wait = finished ? 0 : own?.wait ?? 0;
    const start = Math.max(0, ...task.after.map((a) => ends.get(a) ?? 0));
    // an average is in weeks of the calendar already
    const end = start + wait + (from === 'average' ? Math.ceil(weeks! * 7) : Math.ceil(((days ?? 0) * 7) / week - 1e-9));
    ends.set(task.id, end);
    return { task, from, days, wait, hours, start, end, slack: 0, critical: false, risks: finished ? [] : [...(task.issues.length ? [`${task.issues.length} open ${task.issues.length === 1 ? 'point' : 'points'} in the design`] : []), ...(task.hold ? ['work stops until someone has looked'] : []), ...(task.professional ? [`depends on: ${task.professional}`] : [])] };
  });
  const length = Math.max(0, ...tasks.map((t) => t.end));
  const latest = new Map<string, number>();
  for (const t of [...tasks].reverse()) {
    const end = latest.get(t.task.id) ?? length;
    t.slack = end - t.end;
    for (const a of t.task.after) latest.set(a, Math.min(latest.get(a) ?? length, end - (t.end - t.start)));
    t.critical = t.slack === 0 && t.end > t.start;
  }
  const payments = costStages(c).stages.filter((x) => x.cents > 0 || x.open.length).flatMap((x) => {
    const at = tasks.filter((t) => REACHED[x.stage].includes(t.task.id)).at(-1);
    return at ? [{ label: x.label, cents: x.cents, day: at.end, after: at.task.label, unpriced: x.open.length }] : [];
  });
  return { by, people, week, start: s.start ?? null, tasks, length, open: tasks.filter((t) => t.from === 'open').length, hours: labor.hours, payments };
}
export const TIME_FROM: Readonly<Record<TimeFrom, string>> = { entered: 'entered', hours: 'from known hours, at least', average: 'average house', done: 'done', open: 'not known' };
export const weeksText = (days: number) => `${Math.ceil(days / 7)} ${Math.ceil(days / 7) === 1 ? 'week' : 'weeks'}`;
/** The whole in a sentence. */
export const scheduleText = (x: Schedule): string => {
  const m = BUILD_MONTHS[x.by];
  const part = x.tasks.some((t) => t.from === 'hours');
  return `${x.open || part ? 'At least ' : ''}${weeksText(x.length)}${x.open ? `: ${x.open} of ${x.tasks.length} tasks have no time yet` : part ? ': some hours of its tasks are not known' : ' by the times of its tasks'}. For comparison: in 2025 homes ${x.by === 'owner' ? 'built by their owners' : 'built by a contractor for an owner'} took ${m.build} months from start to completion on average, and ${m.before} months from permit to start (${MONTHS_SOURCE}); none of these figures is for container homes.`;
};
