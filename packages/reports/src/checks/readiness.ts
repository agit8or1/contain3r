/**
 * What a design still needs (blueprint directive §19). Every area is a list of requirements that
 * apply to this design, counted as “16 of 38”: a percentage would say that they weigh the same. What is missing counts as not met,
 * and stays in the count. A person's approval is an area of its own: no amount of finished drawing
 * moves it, and nothing here says that a design is safe, engineered or permitted.
 */
import { constructionChecklist, designSnapshot, hvacPlan, openCircuits, plumbingPlan, projectEstimate, supportPlan, type PriceBook, type TakeoffV2 } from '@contain3r/engine';
import { inText, CONDITIONS, CONDITION_IDS, conditionProblems, deviceDef, type Design, RECORD_NOTES, TRADE_RECORDS, foundationRecord, tradeRecord, tradeRecordNote, type TradeRecordId } from '@contain3r/model/v4';
import { codeCheck, editionFor, otherState, type RuleReviews } from './code.js';
import { conflicts, type Conflict } from './conflicts.js';
import { designFacts } from './facts.js';
import { geometryRemarks } from './measured.js';
import { planCheck } from './plan.js';
import { structureCheck } from './structure.js';
import type { Finding } from './findings.js';
import type { Section } from '../doc.js';
import type { CheckItem } from './types.js';

export const NEED_STATES = {
  error: 'Error',
  missing: 'Missing information',
  warning: 'Warning',
  assumed: 'Unverified assumption',
  review: 'Professional review',
  met: 'Met',
} as const;
export type NeedState = keyof typeof NEED_STATES;
export interface Need {
  state: NeedState;
  text: string;
  /** parts of the design to show */
  ids?: string[];
  levelId?: string;
  /** section of the Quantities tab where it is entered */
  where?: string;
}
export const READY_AREAS = {
  geometry: 'Geometry',
  architecture: 'Architecture',
  structure: 'Structural information',
  site: 'Building site',
  foundation: 'Foundation',
  roofing: 'Roofing',
  weatherproofing: 'Weatherproofing',
  insulation: 'Insulation',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  hvac: 'Heating, cooling and air',
  code: 'Code screening',
  takeoff: 'Material takeoff',
  cost: 'Product prices',
  drawings: 'Drawings',
  professional: 'Professional review',
} as const;
export type ReadyAreaId = keyof typeof READY_AREAS;
export interface ReadyArea {
  id: ReadyAreaId;
  label: string;
  needs: Need[];
  met: number;
  total: number;
}
export interface Readiness {
  areas: ReadyArea[];
  counts: Record<NeedState, number>;
  conflicts: Conflict[];
}
export const READINESS_NOTICE =
  'How complete the information in this design is, counted by the program. It is not a judgement of the design: only licensed professionals and the building department can approve it. Professional review is counted apart.';

export interface ReadinessInput {
  doc: Design;
  takeoff: TakeoffV2;
  prices?: PriceBook | null;
  now: Date;
  /** ISO date of the permit application, for the code edition */
  permitDate?: string;
  reviews?: RuleReviews;
}

export const DOCUMENT_CLASSES = {
  concept: 'Concept design',
  preliminary: 'Preliminary design',
  geometry: 'Preliminary design, geometry coordinated',
  coordinated: 'Coordinated preliminary plans',
  review: 'Professional review package',
  pending: 'Construction documentation pending professional approval',
} as const;
export type DocumentClassId = keyof typeof DOCUMENT_CLASSES;
/** what each class needs beyond the one before it: areas in which none of these states is left */
const CLASS_NEEDS: readonly (readonly [Exclude<DocumentClassId, 'concept'>, readonly ReadyAreaId[], readonly NeedState[]])[] = [
  ['preliminary', ['geometry', 'architecture'], ['error']],
  ['geometry', ['geometry', 'architecture'], ['error', 'warning', 'missing', 'assumed']],
  ['coordinated', ['electrical', 'plumbing', 'hvac'], ['error', 'warning', 'missing', 'assumed']],
  ['review', ['site', 'foundation', 'roofing', 'weatherproofing', 'insulation', 'takeoff'], ['error', 'warning', 'missing', 'assumed']],
  ['pending', ['structure', 'code', 'drawings'], ['error', 'warning', 'missing', 'assumed', 'review']],
];
export const CLASS_ORDER = Object.keys(DOCUMENT_CLASSES) as DocumentClassId[];
/** the same in words; standing.ts shows them beside each step */
export const CLASS_RULES: Readonly<Record<DocumentClassId, string>> = {
  concept: 'A design is begun.',
  preliminary: 'Containers and rooms are drawn, without a fault in either.',
  geometry: 'Nothing is open in the geometry and the rooms.',
  coordinated: 'Nothing is open in the electrical, plumbing and heating and cooling plans, conflicts between them included.',
  review: 'Site, foundation, roof, weatherproofing, insulation and quantities are entered, with nothing open.',
  pending: 'Structure, code screening and drawings have nothing open, and nothing there waits for a professional.',
};
export interface DocumentClass {
  id: DocumentClassId;
  label: string;
  /** the next class and what stands before it, by area; null at the last one, which people approve */
  next: { label: string; open: { label: string; count: number }[] } | null;
}
/** What a set of plans of this design may be called. Counted from what is open; no class is an approval. */
export function documentClass(r: Readiness): DocumentClass {
  let id: DocumentClassId = 'concept';
  for (const [to, areas, states] of CLASS_NEEDS) {
    const open = areas.flatMap((a) => {
      const area = r.areas.find((x) => x.id === a)!;
      // an area in which nothing is settled yet has nothing drawn: without a home there is no preliminary design
      const count = area.needs.filter((n) => states.includes(n.state) || (to === 'preliminary' && !area.met)).length;
      return count ? [{ label: area.label, count }] : [];
    });
    if (open.length) return { id, label: DOCUMENT_CLASSES[id], next: { label: DOCUMENT_CLASSES[to], open } };
    id = to;
  }
  return { id, label: DOCUMENT_CLASSES[id], next: null };
}
/** One sentence on the class, for the screen and the plans. */
export function classText(c: DocumentClass): string {
  return c.next ? `${c.label}. Before it is “${c.next.label}” these are open: ${c.next.open.map((o) => `${inText(o.label)} ${o.count}`).join(', ')}.` : `${c.label}. Only licensed professionals and the building department can approve it.`;
}
/** what has to be settled before anything is built, in the words of the cover; the order is that of building */
const BLOCKERS: readonly (readonly [ReadyAreaId, string])[] = [
  ['foundation', 'Foundation'],
  ['structure', 'Steel around the openings'],
  ['roofing', 'Roof'],
  ['weatherproofing', 'Waterproofing'],
  ['insulation', 'Insulation'],
  ['electrical', 'Electrical'],
  ['plumbing', 'Plumbing'],
  ['hvac', 'Heating, cooling and air'],
];
/**
 * What stands before building, by trade, for the first page and the summary: the number of open points and the
 * one that weighs most. Advice and what is for a professional to review are counted elsewhere. A closed courtyard without a way
 * out for its water is named by itself: the walls around it make it a basin.
 */
export function openBlockers(r: Readiness, found: readonly Pick<Finding, 'rule' | 'text'>[] = []): { label: string; count: number; first: string }[] {
  const yard = found.filter((x) => x.rule.startsWith('weather.courtyard'));
  return [
    ...BLOCKERS.flatMap(([id, label]) => {
      const open = r.areas.find((a) => a.id === id)!.needs.filter((n) => n.state !== 'met' && n.state !== 'review');
      return open.length ? [{ label, count: open.length, first: open[0]!.text }] : [];
    }),
    ...(yard.length ? [{ label: 'Drainage of the courtyard', count: yard.length, first: yard[0]!.text }] : []),
  ];
}
/** The same table the screen shows, for the plans. */
export function readySection(r: Readiness): Section {
  const c = documentClass(r);
  const states = (Object.keys(NEED_STATES) as NeedState[]).filter((s) => s !== 'met');
  return {
    heading: 'What is known and what is open',
    level: 2,
    paragraphs: [`Kind of document: ${classText(c)}`, READINESS_NOTICE],
    table: {
      columns: [{ key: 'a', label: 'Part', kind: 'text', width: 26 }, { key: 'm', label: 'Settled', kind: 'text', width: 14 }, { key: 'o', label: 'Open', kind: 'text', width: 80 }],
      rows: r.areas.map((a) => [a.label, `${a.met} of ${a.total}`, states.flatMap((s) => { const k = a.needs.filter((n) => n.state === s).length; return k ? [`${NEED_STATES[s].toLowerCase()} ${k}`] : []; }).join(', ') || 'nothing']),
    },
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function readiness(i: ReadinessInput): Readiness {
  const d = i.doc;
  const needs = Object.fromEntries(Object.keys(READY_AREAS).map((k) => [k, [] as Need[]])) as Record<ReadyAreaId, Need[]>;
  const say = (a: ReadyAreaId, ok: boolean, met: string, state: Exclude<NeedState, 'met'>, open: string, more: Partial<Need> = {}) => needs[a].push(ok ? { state: 'met', text: met } : { state, text: open, ...more });
  const es = Object.values(d.entities);
  if (!es.some((e) => e.kind === 'container')) {
    for (const k of Object.keys(READY_AREAS) as ReadyAreaId[]) needs[k].push({ state: 'missing', text: 'Place containers first.' });
    return finish(needs, []);
  }
  const snap = designSnapshot(d);
  const facts = designFacts(d);
  const found = conflicts(d);
  const plan = planCheck(d, facts);
  const list = constructionChecklist(d, i.takeoff);
  const task = new Map(list.tasks.map((t) => [t.id, t]));

  /** an area of the plan check: met when nothing was found, else one need for each finding */
  const checked = (a: ReadyAreaId, area: string, from: readonly CheckItem[] = plan) => {
    for (const c of from.filter((x) => x.area === area)) {
      if (c.status === 'professional') continue; // counted under professional review
      needs[a].push(c.status === 'clear' ? { state: 'met', text: c.text } : { state: c.status === 'fix' ? 'error' : c.status === 'unknown' ? 'missing' : 'warning', text: c.text, ...(c.ids ? { ids: c.ids } : {}), ...(c.levelId ? { levelId: c.levelId } : {}) });
    }
  };
  /** the open points a system's own check lists, or that nothing is entered */
  const entered = (a: ReadyAreaId, id: string, has: boolean, what: string, without = `No ${what} is entered.`) => {
    const where = task.get(id)?.where;
    say(a, has, `A ${what} is entered.`, 'missing', without, where ? { where } : {});
    if (!has) return;
    const open = task.get(id)?.issues ?? [];
    if (!open.length) needs[a].push({ state: 'met', text: `The check of the ${what} has no open point.` });
    for (const text of open) needs[a].push({ state: 'warning', text, ...(where ? { where } : {}) });
  };
  const clash = (a: ReadyAreaId, letter: string) => {
    const mine = found.filter((c) => c.sheets.some((s) => s.startsWith(letter)) && c.severity !== 'note' && !(letter !== 'A' && c.sheets.some((s) => s.startsWith('A'))));
    if (!mine.length) needs[a].push({ state: 'met', text: 'No conflict with other trades was found.' });
    for (const c of mine) needs[a].push({ state: c.severity === 'error' ? 'error' : 'warning', text: `${c.id}: ${c.text} ${c.fix}`, ids: c.ids, levelId: c.levelId });
  };

  /* geometry */
  checked('geometry', 'Containers and walls');
  // the very findings of the Checks tab: what the plan check named is not listed again
  for (const x of geometryRemarks(snap, plan.map((c) => ({ rule: c.rule ?? '', ids: c.ids ?? [] })))) needs.geometry.push({ state: x.severity === 'critical' ? 'error' : 'warning', text: x.text, ids: x.ids, ...(x.levelId ? { levelId: x.levelId } : {}) });
  if (!snap.issues.length) needs.geometry.push({ state: 'met', text: 'Dimensions add up; no gaps or overlaps were found.' });
  say('geometry', snap.finishBasis !== 'assumed', 'Finished sizes come from the insulation design.', 'assumed', 'The lining of walls and ceilings is assumed: finished room sizes change with the insulation design.', { where: 'insulation' });

  /* architecture */
  for (const a of ['Doors and windows', 'Getting around', 'Furniture and fixtures', 'Rooms']) checked('architecture', a);
  for (const r of snap.rooms) say('architecture', r.basis !== 'none', `${r.mark} ${r.name}: its use is known.`, 'missing', `Room ${r.mark}: its use is not known. Give it a use in Spaces.`, { ids: r.room.containerIds, levelId: r.levelId });
  for (const o of snap.openings) if (o.type !== 'cutout') say('architecture', !!o.rough, `${o.mark}: product chosen.`, 'missing', `${o.mark}: no product is chosen, so its rough and clear openings are not known.`, { ids: [o.id], levelId: o.levelId });
  clash('architecture', 'A');

  /* structure */
  checked('structure', 'What stands on what', structureCheck(d, i.takeoff));
  for (const x of snap.structural) {
    const ref = { ids: [x.id], levelId: x.levelId, where: 'structure' };
    say('structure', x.reinforcement > 0, `${x.mark}: reinforcement entered.`, 'missing', `${x.mark}, ${inText(x.label)}: no reinforcement is entered from an engineer’s design.`, ref);
    say('structure', x.engineering === 'documented', `${x.mark}: an engineering document is on file.`, 'missing', `${x.mark}: no engineering document is on file.`, ref);
  }
  if (!snap.structural.length) needs.structure.push({ state: 'met', text: 'No container steel is cut.' });
  clash('structure', 'S');

  /* foundation */
  const sp = supportPlan(d);
  if (sp.basis === 'assumed') needs.foundation.push({ state: 'missing', text: 'No foundation is chosen.', where: 'foundation' }, { state: 'assumed', text: `${plural(sp.points.length, 'support')} under the container corners are assumed in the plans and in the average costs.`, where: 'foundation' });
  else entered('foundation', 'foundation-design', true, 'foundation design');
  if (sp.unplaced) needs.foundation.push({ state: 'missing', text: `${plural(sp.unplaced, 'extra support')} entered by number only: where they stand is not known.`, where: 'foundation' });
  say('foundation', sp.basis === 'documented', 'An engineer’s foundation document is recorded.', 'missing', RECORD_NOTES[foundationRecord(d)] || 'No engineered foundation document is recorded.', { where: 'foundation' });
  for (const id of CONDITION_IDS) {
    const c = d.conditions?.[id];
    const label = CONDITIONS[id].label;
    const ref = { where: 'site-conditions' };
    if (!c) needs.site.push({ state: 'missing', text: `${label}: not entered.`, ...ref });
    else say('site', c.source !== 'own', `${label}: entered with its source.`, 'assumed', `${label}: your own entry, not verified.`, ref);
  }
  for (const text of conditionProblems(d.conditions ?? {})) needs.site.push({ state: 'warning', text, where: 'site-conditions' });

  /* envelope */
  entered('roofing', 'roofing', !!d.roofing, 'roofing design', 'No roof is chosen. The original steel roofs can stay, with or without a coating, or a new roof can go over them.');
  entered('weatherproofing', 'waterproofing', !!d.weatherproofing, 'weatherproofing design');
  entered('insulation', 'insulation', !!d.insulation, 'insulation design');
  for (const text of task.get('thermal-barrier')?.issues ?? []) needs.insulation.push({ state: 'warning', text, where: 'insulation' });

  /* services */
  const trade = (id: TradeRecordId, none: string) => {
    const r = d.tradeRecords?.[id];
    say(id, tradeRecord(d, id) === 'current', `${TRADE_RECORDS[id].label}: recorded${r?.reference ? `, ${r.reference}` : ''}. The program has not read it.`, 'missing', tradeRecordNote(d, id) || none, { where: 'trade-records' });
  };
  const devices = es.flatMap((e) => (e.kind === 'device' ? [e] : []));
  checked('electrical', 'Electrical');
  const loose = openCircuits(d);
  if (devices.some((e) => deviceDef(e.type).group !== 'hvac')) say('electrical', !loose.length, 'Every device is on a circuit of the panel schedule.', 'missing', `Without a circuit: ${plural(loose.filter((x) => x.why === 'product').length, 'item')} that wait for the product, ${loose.filter((x) => x.why === 'unassigned').length} not assigned.`, { ids: loose.map((x) => x.device.id) });
  trade('electrical', 'No load calculation is recorded: the electrician makes it from the ratings of the equipment.');
  clash('electrical', 'E');
  const w = plumbingPlan(d);
  checked('plumbing', 'Water and drains');
  if (w.fixtures.length) trade('plumbing', 'Where water and sewer enter is a place on the drawing to be confirmed; vents are not drawn; the places of cleanouts and the fall of the drains are proposals. No plumber’s design is recorded.');
  clash('plumbing', 'P');
  checked('hvac', 'Heating, cooling and air');
  if (hvacPlan(d).units.length) trade('hvac', 'Unit sizes: no load calculation is recorded.');
  clash('hvac', 'M');

  /* code: a rule is met only when a person compared it and the design meets it */
  const rows = codeCheck(d, editionFor(i.permitDate ?? i.now.toISOString().slice(0, 10)), i.reviews ?? {}, facts);
  if (otherState(d)) needs.code.push({ state: 'missing', text: `The code of ${otherState(d)} is not in this program: Florida’s rules are compared, as a hint.` });
  for (const r of rows) {
    if (r.result === 'none') continue;
    const what = `${r.rule.section}, ${r.rule.topic}`;
    needs.code.push(r.result === 'meets' ? { state: 'met', text: `${what}: meets the rule as compared.` } : { state: r.result === 'below' ? 'error' : r.result === 'confirm' ? 'review' : 'missing', text: `${what}: ${{ below: 'does not meet it', unknown: 'information is missing', product: 'product data is missing', confirm: 'a professional has to confirm it', compare: 'nobody has compared the rule with its source', outside: 'the design is outside this method, which is for one container' }[r.result]}.` });
  }

  /* quantities and money */
  for (const it of i.takeoff.items) say('takeoff', it.withWaste !== null, `${it.label}: counted.`, 'missing', `${it.label}: no quantity, because a size or choice is missing.`);
  const e = projectEstimate({ doc: d, takeoff: i.takeoff, prices: i.prices ?? null, now: i.now });
  for (let n = 0; n < e.priced; n++) needs.cost.push({ state: 'met', text: 'An item has a price.' });
  for (const u of e.unpriced) needs.cost.push({ state: 'missing', text: `${u.label}: ${u.why}` });
  if (!e.priced && !e.unpriced.length) needs.cost.push({ state: 'missing', text: 'No item has a price.' });

  /* drawings: what a full set holds, and whether this design can fill it */
  const draw = (label: string, ok: boolean, open: string, more: Partial<Need> = {}) => say('drawings', ok, `${label}: drawn.`, 'missing', `${label}: ${open}`, more);
  draw('Floor plans, elevations, sections and schedules', true, '');
  draw('Site plan', !!d.property, 'the shape of the lot is not in the design.', { where: 'site-conditions' });
  draw('Foundation plan', sp.basis !== 'assumed', 'drawn from assumed supports only.', { where: 'foundation' });
  draw('Structural details', snap.structural.every((x) => x.engineering === 'documented'), 'they come from the engineer.', { where: 'structure' });
  draw('Roof plan', !!d.roofing, 'drawn from the factory roofs only: no slope or drainage is entered.', { where: 'roofing' });
  draw('Electrical plans', devices.some((x) => deviceDef(x.type).group !== 'hvac'), 'lay out electrical first (Build plans).');
  draw('Plumbing plans', w.fixtures.length > 0, 'there is no kitchen or bathroom.');
  draw('Plumbing riser diagrams', w.fixtures.length > 0, 'there is no kitchen or bathroom.');
  if (w.fixtures.length) draw('Vents and cleanouts', false, 'not designed.');
  draw('Heating and cooling plans', hvacPlan(d).units.length > 0, 'lay out heating and cooling first (Build plans).');

  /* people */
  for (const t of list.tasks) if (t.professional) say('professional', t.status === 'done', `${t.label}: ticked as done by you.`, 'review', `${t.label}: ${t.professional}.`, { where: 'construction-checklist' });
  return finish(needs, found);
}

function finish(needs: Record<ReadyAreaId, Need[]>, found: Conflict[]): Readiness {
  const counts = Object.fromEntries(Object.keys(NEED_STATES).map((k) => [k, 0])) as Record<NeedState, number>;
  const order = Object.keys(NEED_STATES);
  const areas = (Object.keys(READY_AREAS) as ReadyAreaId[]).map((id): ReadyArea => {
    const list = needs[id].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
    for (const n of list) counts[n.state]++;
    const met = list.filter((n) => n.state === 'met').length;
    return { id, label: READY_AREAS[id], needs: list, met, total: list.length };
  });
  return { areas, counts, conflicts: found };
}
