/**
 * Where money can be saved on this home (cost directive, sections 17 and 18). Every proposal is the whole design changed
 * and looked at again: its price is the new estimate less the old one, it may bring no new problem, and rooms, beds
 * and what the owner locked stay. One that would only leave work out is none. Several together are worked out together.
 */
import { factoryRoofing, presetLayers, type Design, type FinishId, type Finishes, type FinishLevel } from '@contain3r/model/v4';
import { designSnapshot, shellSurvey } from '@contain3r/engine';
import { planCost, unpricedWork, type PlanCost } from '../costs.js';
import { CONTAINER_PRICES, CONTAINER_PRICES_READ } from '../costing/container-prices.js';
import { costTotals, scopeLines, scopeTrust, type ScopeTrust } from '../costing/scopes.js';
import { newProblems } from './correct.js';
import { bathroomsText, countChanges, homeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { insulatedAbove } from './roof-options.js';
import { findings } from './findings.js';
import { saving } from './savings.js';
import { keepingSteel } from './steel.js';

type Made = { next: Design; changes: string[] } | null;
function* making(rule: Rule, d: Design): Generator<string, Made> {
  const r = rule.make(d);
  return r && 'next' in r && typeof r.next === 'function' ? yield* r as Generator<string, Made> : (r as Made);
}
interface Rule {
  title: string;
  /** what is given up */
  gives: string;
  energy: string;
  upkeep: string;
  engineer: string;
  approval: string;
  /** the same home with it; null when it is that way already or cannot be */
  make: (d: Design) => Made | Generator<string, Made>;
}
const SAME = 'no difference the program can tell';
const swap = (d: Design, surface: 'floor' | 'exterior', from: ReadonlySet<string>, to: FinishId): { next: Design; n: number } => {
  let n = 0;
  const one = <T extends { finishes?: Finishes | undefined }>(x: T): T => {
    const was = x.finishes?.[surface]?.id;
    if (!was || !from.has(was)) return x;
    n++;
    return { ...x, finishes: { ...x.finishes, [surface]: { id: to } } };
  };
  const entities = Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, e.kind === 'container' && !e.locked ? one(e) : e]));
return { next: { ...d, entities }, n };
};
const CHEAPER_LEVEL: Partial<Record<FinishLevel, FinishLevel>> = { luxury: 'premium', premium: 'mid-grade', 'mid-grade': 'standard', standard: 'economy', economy: 'utility' };

export const VALUE_RULES: Readonly<Record<string, Rule>> = {
  used: {
    title: 'Used containers, cargo-worthy', gives: 'dents, old paint and a worn floor; where each one has been is not known', energy: SAME, upkeep: 'older paint and rust need looking after sooner', engineer: 'tell the engineer: used ones need a look before they are cut', approval: 'some building departments want papers on used containers',
    make(d) {
      const sizes = [...new Set(Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e.spec] : [])))];
      if (d.containerSupply?.chosen || d.costing?.scopes?.containers || !sizes.length) return null;
      const buy: Record<string, number> = {};
      for (const s of sizes) { const p = s === 'custom' ? undefined : CONTAINER_PRICES['cargo-worthy']![s]; if (!p) return null; buy[s] = p.mid * 100; }
      return { next: { ...d, containerSupply: { offers: { ...d.containerSupply?.offers, 'cargo-worthy': { buy, from: `Published, read ${CONTAINER_PRICES_READ}: ${CONTAINER_PRICES['cargo-worthy']!['40hc']!.from}` } }, chosen: 'cargo-worthy' } }, changes: ['The estimate counts with published prices of cargo-worthy containers'] };
    },
  },
  roof: {
    title: 'Keep the original steel roofs', gives: 'the second covering: the steel itself keeps the rain out', energy: 'insulation that lay on the steel goes inside: the steel ribs then carry more heat through', upkeep: 'paint and seams of the steel roof have to be looked over every year', engineer: 'none beyond openings in the roof', approval: 'ask whether the building department takes the steel as the roof covering',
    make(d) {
      if (!d.roofing || d.roofing.system === 'factory') return null;
      const entities = Object.fromEntries(Object.entries(d.entities).map(([id, e]) => {
        if (e.kind !== 'container' || !e.finishes?.roof) return [id, e];
        const { roof: _roof, ...finishes } = e.finishes;
        void _roof;
        return [id, { ...e, finishes }];
      }));
      const next: Design = { ...d, entities, roofing: factoryRoofing() };
      const changes = ['No second roof covering on the containers, and no gutters with it'];
      // insulation that lies on the steel was kept dry by that covering: it goes inside
      if (insulatedAbove(d)) {
        const ins = d.insulation!;
        const id = Object.hasOwn(ins.systems, 'roof-inside') ? 'roof-inside-2' : 'roof-inside';
        next.insulation = { ...ins, systems: { ...ins.systems, [id]: { id, name: 'Roof, insulated inside under the steel', preset: 'B', layers: presetLayers('B') } }, surfaces: { ...ins.surfaces, roof: id } };
        changes.push('The roof insulation moves from above the steel to inside: closed-cell spray foam under the steel');
      }
      return { next, changes };
    },
  },
  doors: { title: 'Hinged doors in place of pocket and barn doors', gives: 'floor behind the door has to stay free', energy: SAME, upkeep: 'less to go wrong than a door on a track', engineer: 'none', approval: 'none', *make(d) { const s = yield* saving(d, 0); return s && { next: s.next, changes: s.changes }; } },
  windows: { title: 'Narrower windows where they are priced as large openings', gives: 'some daylight and view; each room keeps three fifths of its glass', energy: 'less glass: less heat in summer and less lost in winter', upkeep: 'less glass to clean', engineer: 'smaller cuts in the steel', approval: 'bedroom windows stay large enough to get out by the checks here', *make(d) { const s = yield* saving(d, 1); return s && { next: s.next, changes: s.changes }; } },
  steel: {
    title: 'Keep more of the steel walls', gives: 'openness between rooms', energy: SAME, upkeep: SAME, engineer: 'less steel to replace; the engineer still designs every opening', approval: 'the same papers',
    *make(d) { const s = yield* keepingSteel(d); return s && { next: s.next, changes: s.changes }; },
  },
  floors: { title: 'Vinyl plank in place of hardwood and tile', gives: 'the look and the long life of wood and tile', energy: SAME, upkeep: 'it cannot be sanded: worn places are replaced', engineer: 'none', approval: 'none', make(d) { const s = swap(d, 'floor', new Set(['hardwood', 'tile-ceramic', 'tile-porcelain', 'tile-square']), 'vinyl-plank'); return s.n ? { next: s.next, changes: [`Vinyl plank floor in ${s.n} ${s.n === 1 ? 'place' : 'places'}`] } : null; } },
  siding: {
    title: 'Painted container steel in place of siding', gives: 'the look of a house with siding', energy: SAME, upkeep: 'the steel is painted again every few years', engineer: 'no battens to fasten', approval: 'ask whether there are rules for how a house looks',
    make(d) {
      // insulation outside needs its cover: the siding cannot go
      if ((shellSurvey(d)?.attachments ?? []).length) return null;
      const s = swap(d, 'exterior', new Set(['fibre-cement', 'vinyl-siding', 'timber-cladding', 'board-and-batten', 'aluminium']), 'painted-steel');
      return s.n ? { next: s.next, changes: [`${s.n} ${s.n === 1 ? 'container is' : 'containers are'} painted, without siding`] } : null;
    },
  },
  level: { title: 'One level simpler inside and outside', gives: 'products at the lower end of the published prices', energy: SAME, upkeep: 'cheaper products may wear sooner', engineer: 'none', approval: 'none', make(d) { const to = CHEAPER_LEVEL[d.costing?.level ?? 'standard']; return to ? { next: { ...d, costing: { ...d.costing, level: to } }, changes: ['The estimate stands lower in the range of each published price'] } : null; } },
  own: { title: 'Paint, lay the floors and fit the trim yourself', gives: 'your own time; the home may be ready later', energy: SAME, upkeep: SAME, engineer: 'none', approval: 'ask whether an owner may do this work', make(d) { return d.costing?.way && d.costing.way !== 'contracted' ? null : { next: { ...d, costing: { ...d.costing, way: 'partial' } }, changes: ['Painting, flooring, base and casing by the owner: only the material is paid'] }; } },
};
export const VALUE_IDS = Object.keys(VALUE_RULES);

export interface ValueIdea {
  id: string;
  title: string;
  changes: string[];
  nowCents: number;
  thenCents: number;
  savedCents: number;
  /** of the parts of the project that change: the least sure of them */
  sure: ScopeTrust['word'];
  floorSf: number;
  gives: string;
  energy: string;
  upkeep: string;
  engineer: string;
  approval: string;
  /** work that has no price with this, and had one or was not needed before: the saving is before it */
  opens: string[];
}
const WORDS = ['weak', 'fair', 'firm', 'quoted'] as const;
function surety(a: PlanCost, b: PlanCost): ScopeTrust['word'] {
  const [x, y] = [a, b].map((c) => new Map(scopeLines(c).map((l) => [l.id, l.cents]))) as [Map<string, number | null>, Map<string, number | null>];
  const words = [a, b].flatMap((c) => scopeTrust(c).filter((t) => x.get(t.id) !== y.get(t.id)).map((t) => t.word));
  return WORDS.find((w) => words.includes(w)) ?? 'fair';
}
/** the gaps as they are counted: a label that says how many is the same gap */
const opened = (a: PlanCost, b: PlanCost) => { const had = new Set(unpricedWork(a).map((x) => x.label)); return unpricedWork(b).filter((x) => !had.has(x.label)).map((x) => x.label); };

/** One after the other, those that save something, the largest first. */
export function* valueIdeas(d: Design): Generator<string, ValueIdea[]> {
  const cost = planCost(d);
  const list = findings(d);
  const counts = homeCounts(designFacts(d));
  const out: ValueIdea[] = [];
  for (const [id, rule] of Object.entries(VALUE_RULES)) {
    yield rule.title.toLowerCase();
    const made = yield* making(rule, d);
    if (!made) continue;
    const then = planCost(made.next);
    const savedCents = cost.totalCents - then.totalCents;
    if (savedCents <= 0) continue;
    if (newProblems(list, findings(made.next)).length || countChanges(counts, homeCounts(designFacts(made.next))).length) continue;
    const { make: _make, ...text } = rule;
    void _make;
    out.push({ id, ...text, changes: made.changes, nowCents: cost.totalCents, thenCents: then.totalCents, savedCents, sure: surety(cost, then), floorSf: Math.round(then.finishedSf - cost.finishedSf), opens: opened(cost, then) });
  }
  return out.sort((a, b) => b.savedCents - a.savedCents || a.id.localeCompare(b.id));
}

export interface ValuePlan { next: Design; done: string[]; /** chosen, but it no longer works after the others */ left: { id: string; why: string }[]; changes: string[]; nowCents: number; thenCents: number; /** what the chosen ones would save if each were alone, added up: not the saving */ aloneCents: number }
/** Several together, each on the home the one before left, and the whole priced again. */
export function* valueTogether(d: Design, ids: readonly string[]): Generator<string, ValuePlan> {
  const start = planCost(d).totalCents;
  const counts = homeCounts(designFacts(d));
  let cur = d;
  let list = findings(d);
  const plan: ValuePlan = { next: d, done: [], left: [], changes: [], nowCents: start, thenCents: start, aloneCents: 0 };
  for (const id of VALUE_IDS.filter((x) => ids.includes(x))) {
    const rule = VALUE_RULES[id]!;
    yield rule.title.toLowerCase();
    const alone = yield* making(rule, d);
    if (alone) plan.aloneCents += start - planCost(alone.next).totalCents;
    // nothing is taken yet: the same home would be worked out twice
    const made = cur === d ? alone : yield* making(rule, cur);
    if (!made) { plan.left.push({ id, why: 'nothing is left of it after the others' }); continue; }
    const now = findings(made.next);
    if (newProblems(list, now).length || countChanges(counts, homeCounts(designFacts(made.next))).length) { plan.left.push({ id, why: 'with the others it would bring a problem' }); continue; }
    const cents = planCost(made.next).totalCents;
    if (cents >= plan.thenCents) { plan.left.push({ id, why: 'with the others it saves nothing more' }); continue; }
    cur = made.next;
    list = now;
    plan.thenCents = cents;
    plan.done.push(id);
    plan.changes.push(...made.changes);
  }
  return { ...plan, next: cur };
}

export interface BudgetState {
  budgetCents: number;
  allIn: boolean;
  /** held back from the budget */
  reserveCents: number;
  /** what the estimate has against it: with land and financing for an all-in budget */
  costCents: number;
  /** left after the reserve; below zero it is short */
  leftCents: number;
  /** under the budget is not within it while work has no price */
  state: 'short' | 'open' | 'within';
  open: number;
  /** more than the money at hand, without a figure for the loan */
  loanUnknown: boolean;
  text: string;
}
const usd = (c: number) => `$${(Math.round(Math.abs(c) / 1000) * 10).toLocaleString('en-US')}`;
/** The estimate against the budget; null without one. */
export function budgetState(d: Design, c: PlanCost = planCost(d)): BudgetState | null {
  const budgetCents = d.budget?.totalCents;
  if (budgetCents === undefined) return null;
  const b = d.costing?.budget ?? {};
  const t = costTotals(c);
  const allIn = b.scope === 'all-in';
  // a reserve that is a percentage of the work is in the total already: it is not held back twice
  const reserveCents = t.reserveCents !== null ? 0 : Math.round((budgetCents * (b.reservePct ?? 0)) / 100);
  const costCents = allIn ? t.allInCents : t.constructionCents;
  const leftCents = budgetCents - reserveCents - costCents;
  const land = allIn && t.landCents === null && !['owned', 'none'].includes(c.scopes.land?.say ?? '');
  const needsLoan = b.cashCents !== undefined && costCents + reserveCents > b.cashCents;
  const loanUnknown = needsLoan && t.financingCents === null && c.scopes.financing?.say !== 'none';
  const open = t.open + (land ? 1 : 0) + (allIn && loanUnknown ? 1 : 0);
  const state = leftCents < 0 ? 'short' : open ? 'open' : 'within';
  const what = `${allIn ? 'The whole project' : 'The building'}${reserveCents ? `, with ${usd(reserveCents)} held back,` : ''}`;
  const text = state === 'short'
    ? `${what} is ${usd(leftCents)} over the budget${open ? `, and ${open} ${open === 1 ? 'part has' : 'parts have'} no price yet` : ''}.`
    : state === 'open' ? `${what} leaves ${usd(leftCents)}, but ${open} ${open === 1 ? 'part has' : 'parts have'} no price yet${land ? ', land among them' : ''}: whether the budget is enough is not known.`
    : `${what} is within the budget, with ${usd(leftCents)} left.`;
  return { budgetCents, allIn, reserveCents, costCents, leftCents, state, open, loanUnknown, text: `${text}${loanUnknown ? ` It is more than the ${usd(b.cashCents!)} at hand: what a loan costs is not entered.` : ''}` };
}
/** what would have to be different, when it is short: nobody takes a room away unasked */
export const budgetChoices = (d: Design): string[] => {
  const c = homeCounts(designFacts(d));
  return [
    `The ${c.containers} containers: fewer of them, or shorter ones, is another design. Optimize Design makes some with the same rooms.`,
    ...(c.bedrooms > 1 ? [`${c.bedrooms} bedrooms: one less is your decision, and never made for you.`] : []),
    ...(c.bathrooms > 1 ? [`${c.bathrooms} bathrooms (${bathroomsText(designSnapshot(d))}): each costs pipes, fixtures, tile and a fan.`] : []),
    `The budget itself, or building in stages: the cost to reach each stage stands above.`,
  ];
};
