/**
 * The project at a glance (cost directive, section 62): each figure from the one place that works it out, with the way there.
 * A figure that is not known says so and counts as no zero.
 */
import { bathroomCount, bathroomSort, formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { designSnapshot, energyYear } from '@contain3r/engine';
import { planCost, unpricedWork, type PlanCost } from '../costs.js';
import { laborOf } from '../costing/labor.js';
import { buildSchedule, scheduleText, weeksText } from '../costing/schedule.js';
import { lifecycle } from '../costing/lifecycle.js';
import { budgetState } from './value.js';
import { findings, type Finding } from './findings.js';
import { reviewDesks } from './review-workspace.js';
import { steelMeasure } from './steel.js';

/** where a figure is worked out or entered, in the app */
export type DashPlace = 'rates' | 'checks' | 'reviews' | 'site' | 'versions' | 'energy' | 'life' | 'steel' | 'rooms' | 'schedule' | 'cost';
export interface DashItem { id: string; label: string; value: string; /** how full a bar is, 0 to 1; only where there is a whole to compare with */ share?: number; tone: 'good' | 'watch' | 'bad' | 'plain' | 'unknown'; note: string; place: DashPlace }
export interface Dashboard { status: { word: string; text: string }; groups: { title: string; items: DashItem[] }[]; /** what matters most, worst first */ first: { id: string; text: string; why: string }[]; more: number }

const usd = (c: number) => `${c < 0 ? '−' : ''}$${(Math.round(Math.abs(c) / 1000) * 10).toLocaleString('en-US')}`;
const WORST: readonly Finding['severity'][] = ['critical', 'warning', 'missing', 'professional'];
const HEAVY: readonly Finding['category'][] = ['structure', 'foundation', 'access', 'openings', 'trades', 'rooms', 'envelope', 'plumbing', 'electrical', 'hvac'];

export function dashboard(d: Design, list: readonly Finding[] = findings(d), c: PlanCost = planCost(d)): Dashboard {
  const snap = designSnapshot(d);
  const area = (mm2: number) => formatArea(mm2, d.units);
  const sf = (n: number) => area(n * 92_903.04);
  const n = (s: Finding['severity']) => list.filter((x) => x.severity === s).length;
  const critical = n('critical');
  const warning = n('warning');
  const item = (id: string, label: string, value: string | null, place: DashPlace, note = '', tone: DashItem['tone'] = 'plain', share?: number): DashItem => ({ id, label, place, note, value: value ?? 'not known', tone: value === null ? 'unknown' : tone, ...(share === undefined ? {} : { share: Math.max(0, Math.min(1, share)) }) });
  const open = unpricedWork(c).length;
  const budget = budgetState(d, c);
  const projected = c.totalCents + c.added.reduce((t, a) => t + a.cents, 0);
  const energy = energyYear(d);
  const life = lifecycle(d, c);
  const steel = snap.marks.containers.size ? steelMeasure(d) : null;
  const beds = snap.rooms.filter((r) => r.use === 'bedroom').length;
  const baths = snap.rooms.filter((r) => r.use === 'bathroom').flatMap((r) => bathroomSort(r.furniture.map((f) => f.type)) ?? []);
  const hours = laborOf(d, c);
  const time = buildSchedule(d, c);
  const desks = reviewDesks(d, list);
  const asked = desks.filter((k) => k.questions.length || k.records.length);
  const settled = asked.filter((k) => k.state === 'recorded').length;
  const many = (k: number, one: string, more: string) => `${k} ${k === 1 ? one : more}`;
  return {
    status: critical ? { word: 'Has faults', text: `${many(critical, 'fault', 'faults')} to correct first.` } : warning ? { word: 'Needs a look', text: `${many(warning, 'point', 'points')} to look at; no fault found.` } : list.some((x) => x.severity === 'missing') ? { word: 'Information missing', text: 'No fault found. Some entries are open.' } : { word: 'For professionals', text: 'No fault found by the program. That is no approval.' },
    groups: [
      { title: 'Money', items: [
        item('priced', 'Priced so far', usd(c.totalCents), 'cost', `range ${usd(c.lowCents)} to ${usd(c.highCents)}, published averages and your entries`),
        item('projected', 'With your added percentages', c.added.length ? usd(projected) : null, 'rates', c.added.length ? c.added.map((a) => `${a.label} ${a.percent}%`).join(', ') : 'no overhead, profit or reserve is entered'),
        item('unpriced', 'Work without a price', String(open), 'rates', open ? 'the home costs more than what is priced so far; land, furniture and loan come on top' : '', open ? 'watch' : 'good'),
        item('budget', 'Budget', budget ? usd(budget.budgetCents) : null, 'rates', budget ? '' : 'none is entered'),
        item('left', 'Left of the budget', budget ? usd(budget.leftCents) : null, 'rates', budget?.text ?? '', budget?.state === 'short' ? 'bad' : budget?.state === 'within' ? 'good' : 'watch', budget ? budget.costCents / Math.max(1, budget.budgetCents) : undefined),
      ] },
      { title: 'The home', items: [
        item('containers', 'Containers', String(c.containers), 'rooms', `${sf(c.grossSf)} outside`),
        item('finished', 'Finished floor', sf(c.finishedSf), 'rooms', `${Math.round((100 * c.finishedSf) / Math.max(1, c.grossSf))}% of the outside area`, 'plain', c.finishedSf / Math.max(1, c.grossSf)),
        item('conditioned', 'Floor with heating and cooling', c.servedSf > 0 ? sf(c.servedSf) : null, 'rooms', c.servedSf > 0 ? 'rooms with a unit or grille of their own' : 'no heating or cooling is drawn', 'plain', c.servedSf > 0 ? c.servedSf / Math.max(1, c.finishedSf) : undefined),
        item('rooms', 'Bedrooms and bathrooms', `${beds} and ${baths.length ? bathroomCount(baths) : '0'}`, 'rooms'),
        item('kept', 'Steel walls kept', steel ? `${Math.round(100 * (1 - steel.share))}%` : null, 'steel', steel ? `${area(steel.removedMm2)} taken out, longest opening ${formatLength(steel.longestMm, d.units)}` : '', 'plain', steel ? 1 - steel.share : undefined),
        item('cuts', 'Openings in steel', steel ? String(steel.openings) : null, 'steel', steel ? `${steel.affected} of ${steel.containers} containers are cut` : ''),
      ] },
      { title: 'Living in it', items: [
        item('energy', 'Electricity in a year', energy.kwh > 0 ? `${energy.open.length ? 'at least ' : ''}${Math.round(energy.kwh).toLocaleString('en-US')} kWh` : null, 'energy', energy.open.length ? `open: ${energy.open.join(', ').toLowerCase()}` : ''),
        item('bill', 'Cost of electricity in a year', energy.dollars === null ? null : `${energy.open.length ? 'at least ' : ''}${usd(energy.dollars * 100)}`, 'energy', energy.dollars === null ? 'no price or no use is entered' : ''),
        item('reserve', 'To lay aside a year', usd(life.reserveCents), 'life', 'upkeep and what wears out, at the prices of today'),
      ] },
      { title: 'On the way to building', items: [
        item('time', 'Time to build', time.length ? `${time.open ? 'at least ' : ''}${weeksText(time.length)}` : null, 'schedule', time.tasks.length ? scheduleText(time).split('. ')[0]!.replace(/^At least [^:]*: /, '') : ''),
        item('hours', 'Hours of work', hours.hours > 0 ? `${hours.unknown.length ? 'at least ' : ''}${Math.round(hours.hours).toLocaleString('en-US')}` : null, 'rates', hours.hours > 0 ? `not known for ${hours.unknown.length} kinds of work; how long it takes depends on crews, weather, inspections and deliveries` : 'no hours are entered or published for this work'),
        item('faults', 'Faults and points to look at', `${critical} and ${warning}`, 'checks', '', critical ? 'bad' : warning ? 'watch' : 'good'),
        item('missing', 'Information missing', String(n('missing')), 'checks', '', n('missing') ? 'watch' : 'good'),
        item('reviews', 'Disciplines with documents', `${settled} of ${asked.length}`, 'reviews', 'recorded for the design as it is now; no approval of the whole', 'plain', asked.length ? settled / asked.length : undefined),
        item('location', 'Place', d.conditions?.location ? String(d.conditions.location.value) : null, 'site', d.conditions?.location ? '' : 'it decides code, wind, flood and prices'),
      ] },
    ],
    ...(() => {
      const sorted = [...list].filter((x) => WORST.includes(x.severity)).sort((a, b) => WORST.indexOf(a.severity) - WORST.indexOf(b.severity) || rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
      return { first: sorted.slice(0, 5).map((x) => ({ id: x.id, text: x.text, why: x.why })), more: Math.max(0, sorted.length - 5) };
    })(),
  };
}
const rank = (x: Finding) => { const i = HEAVY.indexOf(x.category); return i < 0 ? HEAVY.length : i; };
