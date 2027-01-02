/**
 * Every part of a building project with what the estimate has for it (cost directive, sections 13 to 16): in the
 * total, left out, not needed, already there, inside another sum, provisional, without a price, or waiting for someone.
 * A part without a price is never one of nothing.
 */
import { BID_PARTS, BID_PART_IDS, COST_SCOPES, COST_SCOPE_IDS, FIXED_SCOPES, type Costing, type CostScope, type ScopeChoice } from '@contain3r/model/v4';
import type { CostRow, PlanCost } from '../costs.js';
import { PLAN_GROUPS } from '../cost-averages.js';

export const STAGES = {
  papers: 'Lot, plans and permits ready',
  delivered: 'Containers bought and made ready',
  foundation: 'Foundation complete',
  placed: 'Containers in their places',
  structure: 'Structural shell complete',
  dry: 'Weather-resistant shell',
  insulated: 'Insulated shell',
  rough: 'Pipes, wires and air in place',
  drywall: 'Drywall up',
  finished: 'Basic finished home',
  furnished: 'Furnished home',
  site: 'Site complete',
} as const;
export type Stage = keyof typeof STAGES;
export const STAGE_IDS = Object.keys(STAGES) as Stage[];

interface ScopeRule {
  /** null: on the whole job, in no stage */
  stage: Stage | null;
  group: keyof typeof PLAN_GROUPS | 'containers' | 'outdoor';
  rows?: RegExp;
  /** names in the list of what has no price that belong here */
  gaps?: RegExp;
  /** a larger sum of the owner that has it in it */
  within?: string;
  /** part of a row that has more in it */
  part?: readonly [RegExp, string];
  /** when there is neither a row nor a gap: `ask` waits for someone, `open` has no price, `no` is not in this design */
  otherwise: readonly ['ask' | 'open' | 'no', string];
}
const INTERIOR = [/^finish\.interior$/, 'the one price for each square foot of floor'] as const;
const SITE = 'plan.sumSite';
export const SCOPE_RULES: Readonly<Record<CostScope, ScopeRule>> = {
  land: { stage: null, group: 'base', gaps: /^Land$/, otherwise: ['open', 'its price is not part of a building estimate'] },
  survey: { stage: 'papers', group: 'fees', rows: /^plan\.survey$/, otherwise: ['open', 'a surveyor offers it'] },
  soil: { stage: 'papers', group: 'fees', rows: /^plan\.soilReport$/, within: SITE, otherwise: ['open', 'a soil engineer offers it'] },
  environment: { stage: 'papers', group: 'fees', otherwise: ['ask', 'the building department says whether the lot needs one: wetland, flood zone, protected trees or animals'] },
  architect: { stage: 'papers', group: 'fees', otherwise: ['ask', 'some places want drawings with an architect’s seal; ask the building department'] },
  engineering: { stage: 'papers', group: 'fees', rows: /^plan\.engineer$/, otherwise: ['open', 'an engineer offers it'] },
  energyCalc: { stage: 'papers', group: 'fees', otherwise: ['ask', 'the building department says which form it wants'] },
  permits: { stage: 'papers', group: 'fees', rows: /^plan\.permits$/, otherwise: ['open', 'the building department says'] },
  impact: { stage: 'papers', group: 'fees', rows: /^plan\.sumFees$/, gaps: /^Impact fees/, otherwise: ['ask', 'the authority says'] },
  insurance: { stage: null, group: 'fees', gaps: /^Insurance during/, otherwise: ['open', 'an insurer says'] },
  financing: { stage: null, group: 'fees', gaps: /^The cost of a loan$/, otherwise: ['open', 'the lender says'] },
  clearing: { stage: 'foundation', group: 'base', rows: /^plan\.sumSite$/, gaps: /^Soil test and site work$|^Clearing, grading/, within: SITE, otherwise: ['ask', 'it depends on what grows on the lot'] },
  demolition: { stage: 'foundation', group: 'base', within: SITE, otherwise: ['ask', 'nobody has said whether something stands on the lot'] },
  grading: { stage: 'foundation', group: 'base', within: SITE, otherwise: ['ask', 'it depends on the slope and the soil'] },
  access: { stage: 'foundation', group: 'base', within: SITE, otherwise: ['ask', 'the truck and the crane need firm ground to stand on'] },
  tempUtilities: { stage: null, group: 'base', gaps: /^Power and water while/, otherwise: ['open', 'it depends on how long the work takes'] },
  toilet: { stage: null, group: 'base', gaps: /^Toilet while/, otherwise: ['open', 'it depends on how long the work takes'] },
  fence: { stage: null, group: 'base', gaps: /^Fence while/, otherwise: ['open', 'it depends on the lot and how long the work takes'] },
  foundation: { stage: 'foundation', group: 'base', rows: /^plan\.(pier|slab|groundCover)$/, gaps: /^Foundation$/, otherwise: ['open', 'none is chosen'] },
  containers: { stage: 'delivered', group: 'containers', rows: /^container\./, gaps: /^(Containers without a rate|Price of the kind of container chosen)$/, otherwise: ['no', 'there is no container in the design'] },
  readying: { stage: 'delivered', group: 'containers', rows: /^prep\./, gaps: /^(Checking, cleaning and rust|Making the containers ready)/, otherwise: ['no', 'nothing is left to do on them by the figures entered'] },
  delivery: { stage: 'placed', group: 'base', rows: /^plan\.delivery$/, otherwise: ['no', 'in the price of the containers by the figures entered'] },
  crane: { stage: 'placed', group: 'base', rows: /^plan\.crane$/, gaps: /^Setting the containers without a crane$/, otherwise: ['open', 'a crane firm offers it'] },
  fabrication: { stage: 'structure', group: 'steel', rows: /^(plan\.(cut\w+|wallRemoved)|steel\.(?!join|coat|inspect)\w+)$/, gaps: /^(Holding the steel up|Steel worked out|Steel work without)/, otherwise: ['no', 'nothing is cut'] },
  reinforcement: { stage: 'structure', group: 'steel', rows: /^plan\.sumSteel$/, gaps: /^Extra steel/, otherwise: ['ask', 'the engineer says'] },
  connections: { stage: 'structure', group: 'steel', rows: /^steel\.join$/, gaps: /^Joining and sealing/, otherwise: ['no', 'no containers touch'] },
  steelTests: { stage: 'structure', group: 'steel', rows: /^steel\.inspect$/, otherwise: ['ask', 'the engineer says which welds are inspected'] },
  waterproofing: { stage: 'dry', group: 'roof', otherwise: ['open', 'flashing and sealant at seams and openings: no published price was found'] },
  corrosion: { stage: 'structure', group: 'steel', rows: /^steel\.coat$/, otherwise: ['open', 'paint on cut edges, welds and the underside: no published price was found'] },
  roofing: { stage: 'dry', group: 'roof', rows: /^plan\.(roof\w+|gutter)$/, gaps: /^(Roof covering and gutters|Original steel roofs|Frame of the separate roof)/, within: 'plan.sumOutside', otherwise: ['open', 'no covering is chosen'] },
  exterior: { stage: 'dry', group: 'shell', rows: /^plan\.(sumOutside|out\w+)$/, gaps: /^(Outside paint or cladding|What holds the layers)/, otherwise: ['open', 'paint or cladding'] },
  openings: { stage: 'dry', group: 'outside', rows: /^opening\./, gaps: /^Doors and windows without/, otherwise: ['no', 'none is drawn'] },
  insulation: { stage: 'insulated', group: 'envelope', rows: /^plan\.fin(BoardFoam|BoardMore|Batt\w+|Foam)$/, part: INTERIOR, otherwise: ['open', 'none is chosen'] },
  framing: { stage: 'rough', group: 'walls', rows: /^(wall\.|plan\.fin(Partition\w*|Lining\w*|CeilingFrame)$)/, gaps: /^(Interior walls without|Parts of the inside)/, part: INTERIOR, otherwise: ['no', 'none is drawn'] },
  electrical: { stage: 'rough', group: 'electrical', rows: /^plan\.(wiring|panel|ceilingFan|recessed|alarm)$/, gaps: /^(Electrical work|Raceways)/, otherwise: ['open', 'none is on the plans'] },
  lights: { stage: 'finished', group: 'electrical', gaps: /^Light fixtures$/, otherwise: ['no', 'none besides those with the wiring'] },
  lowVoltage: { stage: 'rough', group: 'electrical', gaps: /^Network and security$/, otherwise: ['no', 'none is drawn'] },
  solar: { stage: 'site', group: 'electrical', gaps: /^(Solar, battery|Electricity without the grid)/, otherwise: ['no', 'none is drawn'] },
  plumbing: { stage: 'rough', group: 'plumbing', rows: /^plan\.(rough\w+|heater\w+)$/, gaps: /^(Extra for long pipe|(Gas w|W)ater heater)/, otherwise: ['no', 'no fixture is drawn'] },
  gas: { stage: 'rough', group: 'plumbing', gaps: /^Gas pipe/, otherwise: ['no', 'nothing runs on gas'] },
  hvac: { stage: 'rough', group: 'hvac', rows: /^plan\.(zone\w+|centralUnit|ducts)$/, gaps: /^(Ducts|Heating and cooling)$/, otherwise: ['open', 'none is on the plans'] },
  ventilation: { stage: 'rough', group: 'hvac', rows: /^plan\.(hood|bathFan|freshAir)$/, otherwise: ['open', 'no fan is on the plans'] },
  drywall: { stage: 'drywall', group: 'finish', rows: /^plan\.finBoard(Wall|Ceiling)$/, part: INTERIOR, otherwise: ['open', 'none is counted'] },
  interior: { stage: 'finished', group: 'finish', rows: /^(finish\.interior|plan\.fin(Floor\w+|Paint\w+|Shower\w+|Backsplash|Base|Casing\w+))$/, gaps: /^Interior finish without/, otherwise: ['open', 'none is counted'] },
  interiorDoors: { stage: 'finished', group: 'inside', rows: /^plan\.door\w+$/, otherwise: ['no', 'none is drawn'] },
  cabinets: { stage: 'finished', group: 'kitchen', rows: /^plan\.(cabinets|countertop)$/, otherwise: ['no', 'none are drawn'] },
  fixtures: { stage: 'finished', group: 'plumbing', rows: /^plan\.(toilet|vanity|vanityWall|shower|bathtub|tubShower|laundrySink|kitchenSink)$/, otherwise: ['no', 'none is drawn'] },
  appliances: { stage: 'furnished', group: 'kitchen', rows: /^plan\.(fridge|range|dishwasher|washer|dryer)$/, otherwise: ['no', 'none is drawn'] },
  furniture: { stage: 'furnished', group: 'kitchen', gaps: /^Furniture$/, otherwise: ['no', 'none is drawn'] },
  decks: { stage: 'site', group: 'outdoor', rows: /^outdoor\./, gaps: /^Decks, stairs and roofs without/, otherwise: ['no', 'none is drawn'] },
  utilities: { stage: 'site', group: 'fees', rows: /^plan\.\w+Service$/, gaps: /^Bringing /, otherwise: ['no', 'the lot has its own supply'] },
  well: { stage: 'site', group: 'base', rows: /^plan\.well$/, otherwise: ['no', 'water from a main is counted on'] },
  septic: { stage: 'site', group: 'base', rows: /^plan\.septic$/, otherwise: ['no', 'a sewer is counted on'] },
  drainage: { stage: 'site', group: 'base', rows: /^plan\.sumDrainage$/, gaps: /^Rain drainage/, otherwise: ['ask', 'it depends on the lot and the soil'] },
  courtyard: { stage: 'site', group: 'base', rows: /^plan\.yard/, gaps: /^Drainage and surface of the courtyard$/, otherwise: ['no', 'the design has none'] },
  driveway: { stage: 'site', group: 'base', within: SITE, otherwise: ['ask', 'not drawn: its length and surface are open'] },
  landscaping: { stage: 'site', group: 'base', within: SITE, otherwise: ['ask', 'not designed'] },
  inspections: { stage: null, group: 'fees', gaps: /^Site inspections$/, otherwise: ['open', 'the building department says'] },
  waste: { stage: null, group: 'base', gaps: /^Waste disposal$/, otherwise: ['open', 'the dump says'] },
  commissioning: { stage: 'finished', group: 'hvac', otherwise: ['ask', 'ask whether it is in the offers for heating, water and electricity'] },
  cleanup: { stage: 'finished', group: 'base', otherwise: ['open', 'no published price was read'] },
  overhead: { stage: null, group: 'fees', gaps: /^Contractor’s overhead and profit$/, otherwise: ['open', 'enter a percentage under Quantities → Rates'] },
  profit: { stage: null, group: 'fees', gaps: /^Contractor’s overhead and profit$/, otherwise: ['open', 'enter a percentage under Quantities → Rates'] },
  tax: { stage: null, group: 'fees', rows: /^plan\.sumTax$/, gaps: /^Sales tax$/, otherwise: ['open', 'the state and the county say'] },
  reserve: { stage: null, group: 'fees', gaps: /^A reserve for surprises$/, otherwise: ['open', 'enter a percentage under Quantities → Rates'] },
  other: { stage: null, group: 'base', otherwise: ['no', 'nothing else is counted'] },
};
const ADDED = { overhead: 'overhead', markup: 'profit', contingency: 'reserve' } as const;
/** not part of what the building costs */
const APART: ReadonlySet<CostScope> = new Set(['land', 'financing']);

export const scopeOfRow = (key: string): CostScope =>
  key.startsWith('scope.') ? (key.slice(6) as CostScope) : (COST_SCOPE_IDS.find((id) => SCOPE_RULES[id].rows?.test(key)) ?? 'other');
/** named beside what has no price, without being a gap: the owner decided it, or it is in the total */
export const NO_GAP = /: left out on your word$|^Work you do yourself/;
/** named at the part the quote is for, not a second time among other work */
const QUOTE_GAP = /^Quote of /;
export const scopeOfGap = (label: string): CostScope => COST_SCOPE_IDS.find((id) => SCOPE_RULES[id].gaps?.test(label)) ?? 'other';

/** what was said about a part, or the quote whose sum has it in it */
export type Said = ScopeChoice & { within?: string; /** what the chosen quote says it leaves out */ gaps?: string[] };
/** The choices for each part, the chosen quotes among them: the sum stands at the first part of a quote, the others are inside it. */
export function withBids(costing: Costing | undefined): Partial<Record<CostScope, Said>> {
  const out: Partial<Record<CostScope, Said>> = { ...costing?.scopes };
  for (const b of costing?.bids ?? []) {
    if (!b.chosen) continue;
    const parts = b.scopes.filter((x) => !FIXED_SCOPES.has(x));
    // what is not stated is not known to be in it
    const named = (f: (x: 'in' | 'out' | undefined) => boolean) => BID_PART_IDS.filter((p) => f(b.has[p])).map((p) => BID_PARTS[p].toLowerCase()).join(', ');
    const [left, unsaid] = [named((x) => x === 'out'), named((x) => !x)];
    const gaps = [...(left ? [`Quote of ${b.from}, without: ${left}`] : []), ...(unsaid ? [`Quote of ${b.from}, does not say whether it has: ${unsaid}`] : []), ...(b.without ? [`Quote of ${b.from}, leaves out: ${b.without}`] : [])];
    parts.forEach((x, i) => { out[x] = i ? { say: 'quote', within: COST_SCOPES[parts[0]!], note: `in the quote of ${b.from}` } : { say: 'quote', cents: b.cents, note: `${b.from}${b.date ? `, ${b.date}` : ''}`, ...(gaps.length ? { gaps } : {}) }; });
  }
  return out;
}

/** What the owner said about parts of the project, put in the place of what the estimate had for them. Changes both lists. */
export function applyScopes<R extends { key: string; group: string; cents: number }>(
  said: Partial<Record<CostScope, Said>>,
  raw: R[],
  excluded: { label: string; what: string }[],
  row: (r: { key: string; group: string; label: string; cents: number; quote: boolean; note?: string }) => R,
): void {
  for (const id of COST_SCOPE_IDS) {
    const choice = said[id];
    if (!choice || FIXED_SCOPES.has(id)) continue;
    const gone = raw.filter((r) => scopeOfRow(r.key) === id);
    raw.splice(0, raw.length, ...raw.filter((r) => scopeOfRow(r.key) !== id));
    excluded.splice(0, excluded.length, ...excluded.filter((x) => scopeOfGap(x.label) !== id));
    const label = COST_SCOPES[id];
    for (const g of choice.gaps ?? []) excluded.push({ label: g, what: `${label}: ask, or count it beside the quote` });
    if (choice.say === 'excluded') excluded.push({ label: `${label}: left out on your word`, what: choice.note ?? 'somebody has to pay for it if this home needs it' });
    if (choice.cents !== undefined && !APART.has(id)) {
      const g = SCOPE_RULES[id].group;
      raw.push(row({ key: `scope.${id}`, group: gone[0]?.group ?? (g === 'containers' ? 'Containers' : g === 'outdoor' ? 'Decks, stairs and roofs' : PLAN_GROUPS[g]), label, cents: choice.cents, quote: choice.say === 'quote', ...(choice.note ? { note: choice.note } : {}) }));
    }
  }
}

export const SCOPE_STATES = {
  included: 'In the total',
  provisional: 'In the total, provisional',
  within: 'Inside another sum',
  owned: 'Already yours',
  excluded: 'Left out by you',
  none: 'Not needed',
  missing: 'No price',
  waiting: 'Waits for someone',
} as const;
export type ScopeState = keyof typeof SCOPE_STATES;
export interface ScopeLine {
  id: CostScope;
  label: string;
  stage: Stage | null;
  state: ScopeState;
  /** null: no amount; never a zero that stands for not known */
  cents: number | null;
  /** parts of it without a price, although it is in the total */
  gaps: string[];
  why: string;
  /** the owner said so */
  said: boolean;
}
type Cost = Pick<PlanCost, 'rows' | 'excluded' | 'added' | 'scopes'>;
export function scopeLines(c: Cost): ScopeLine[] {
  const own = new Set(c.rows.map((r) => r.key));
  return COST_SCOPE_IDS.map((id): ScopeLine => {
    const rule = SCOPE_RULES[id];
    const at = { id, label: COST_SCOPES[id], stage: rule.stage };
    const choice = c.scopes[id];
    const rows = c.rows.filter((r) => scopeOfRow(r.key) === id);
    const added = c.added.filter((a) => ADDED[a.category] === id);
    const gaps = c.excluded.filter((x) => !NO_GAP.test(x.label) && !QUOTE_GAP.test(x.label) && (id === 'profit' || scopeOfGap(x.label) === id) && (id !== 'profit' || rule.gaps!.test(x.label)));
    const said = (state: ScopeState, cents: number | null, why: string): ScopeLine => ({ ...at, state, cents, gaps: [], why: choice?.note ?? why, said: true });
    if (choice && !FIXED_SCOPES.has(id)) {
      if (choice.within) return said('within', null, `in “${choice.within}”`);
      if (choice.cents !== undefined) return { ...said(choice.say === 'quote' ? 'included' : 'provisional', choice.cents, choice.say === 'quote' ? 'a quote you have' : 'your own allowance'), gaps: choice.gaps ?? [] };
      return said(choice.say === 'owned' ? 'owned' : choice.say === 'excluded' ? 'excluded' : 'none', null, 'you said so');
    }
    const names = gaps.map((x) => x.label);
    if (rows.length || added.length) {
      const cents = [...rows, ...added].reduce((t, r) => t + r.cents, 0);
      const open = rows.find((r) => r.provisional);
      return { ...at, state: open ? 'provisional' : 'included', cents, gaps: names, why: added.length ? added.map((a) => `${a.label}, ${a.percent}%`).join('; ') : open ? open.provisional! : rows.every((r) => r.own) ? 'your own figures' : 'counted from the drawing at published prices', said: false };
    }
    if (rule.within && own.has(rule.within)) return { ...at, state: 'within', cents: null, gaps: [], why: `in your own sum “${c.rows.find((r) => r.key === rule.within)!.label}”`, said: false };
    if (rule.part && c.rows.some((r) => rule.part![0].test(r.key))) return { ...at, state: 'within', cents: null, gaps: [], why: `in ${rule.part[1]}`, said: false };
    if (id === 'fabrication' && gaps.length === 0) return { ...at, state: 'none', cents: null, gaps: [], why: rule.otherwise[1], said: false };
    if (gaps.length) return { ...at, state: rule.otherwise[0] === 'ask' ? 'waiting' : 'missing', cents: null, gaps: names, why: gaps.map((x) => x.what).join('; '), said: false };
    const [how, why] = rule.otherwise;
    return { ...at, state: how === 'no' ? 'none' : how === 'ask' ? 'waiting' : 'missing', cents: null, gaps: [], why, said: false };
  });
}
/** parts of the project that keep a total from being complete */
export const openScopes = (lines: readonly ScopeLine[]) => lines.filter((x) => x.state === 'missing' || x.state === 'waiting' || x.gaps.length > 0);

export interface CostTotals {
  quotesCents: number;
  /** at the owner's own rates, without being a quote */
  ownCents: number;
  countedCents: number;
  provisionalCents: number;
  /** material alone, for work the owner does */
  ownerSuppliedCents: number;
  /** above the typical price, by the level of finish chosen */
  upgradesCents: number;
  overheadCents: number | null;
  profitCents: number | null;
  taxCents: number | null;
  reserveCents: number | null;
  constructionCents: number;
  landCents: number | null;
  financingCents: number | null;
  allInCents: number;
  /** nothing the building needs is without a price */
  complete: boolean;
  open: number;
}
/** The totals, apart; the first nine come to the construction total to the cent. */
export function costTotals(c: Cost): CostTotals {
  const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0);
  const lines = scopeLines(c);
  const of = (id: CostScope) => lines.find((x) => x.id === id)!.cents;
  const kind = (r: CostRow) => (scopeOfRow(r.key) === 'tax' ? 'tax' : r.quoted ? 'quote' : r.provisional ? 'provisional' : r.self ? 'self' : r.own ? 'own' : 'counted');
  const up = (r: CostRow) => r.upgradeCents ?? 0;
  const rows = (k: ReturnType<typeof kind>) => sum(c.rows.filter((r) => kind(r) === k).map((r) => r.cents - up(r)));
  const constructionCents = sum(c.rows.map((r) => r.cents)) + sum(c.added.map((a) => a.cents));
  const open = openScopes(lines).filter((x) => !APART.has(x.id) && x.id !== 'furniture').length;
  return {
    quotesCents: rows('quote'), ownCents: rows('own'), countedCents: rows('counted'), provisionalCents: rows('provisional'), ownerSuppliedCents: rows('self'), upgradesCents: sum(c.rows.map(up)),
    overheadCents: of('overhead'), profitCents: of('profit'), taxCents: of('tax'), reserveCents: of('reserve'),
    constructionCents, landCents: of('land'), financingCents: of('financing'), allInCents: constructionCents + (of('land') ?? 0) + (of('financing') ?? 0), complete: open === 0, open,
  };
}

export interface StageLine { stage: Stage; label: string; cents: number; upToCents: number; /** parts of this stage without a price */ open: string[] }
/** What it costs to get to each stage, without what is paid over the whole job: that is returned beside it. */
export function costStages(c: Cost): { stages: StageLine[]; whole: { cents: number; labels: string[]; open: string[] } } {
  const lines = scopeLines(c).filter((x) => !APART.has(x.id));
  const open = (xs: readonly ScopeLine[]) => openScopes(xs).map((x) => x.label);
  let upTo = 0;
  const stages = STAGE_IDS.map((stage): StageLine => {
    const mine = lines.filter((x) => x.stage === stage);
    const cents = mine.reduce((t, x) => t + (x.cents ?? 0), 0);
    upTo += cents;
    return { stage, label: STAGES[stage], cents, upToCents: upTo, open: open(mine) };
  });
  const rest = lines.filter((x) => x.stage === null);
  return { stages, whole: { cents: rest.reduce((t, x) => t + (x.cents ?? 0), 0), labels: rest.filter((x) => x.cents).map((x) => x.label), open: open(rest) } };
}

export interface ScopeTrust { id: CostScope; label: string; cents: number; /** shares of the amount, 0 to 1 */ quoted: number; provisional: number; weak: number; /** high less low, over the amount */ spread: number; gaps: number; word: 'quoted' | 'firm' | 'fair' | 'weak' }
/**
 * How far each amount can be relied on, by rules that can be checked: quoted = nine tenths from a quote; weak = half or more
 * provisional, or on few or differing sources, or the published range wider than the amount itself; firm = a part without gaps,
 * of which less than a tenth is either and whose range is under half the amount; fair = the rest.
 */
export function scopeTrust(c: Cost): ScopeTrust[] {
  return scopeLines(c).filter((x) => x.cents).flatMap((x): ScopeTrust[] => {
    const rows = c.rows.filter((r) => scopeOfRow(r.key) === x.id);
    const cents = rows.reduce((t, r) => t + r.cents, 0);
    if (!cents) return [];
    const share = (f: (r: CostRow) => boolean) => rows.filter(f).reduce((t, r) => t + r.cents, 0) / cents;
    const [quoted, provisional, weak] = [share((r) => !!r.quoted), share((r) => !!r.provisional), share((r) => !!r.weak)];
    const spread = rows.reduce((t, r) => t + r.highCents - r.lowCents, 0) / cents;
    const word = quoted >= 0.9 ? 'quoted' : provisional >= 0.5 || weak >= 0.5 || spread > 1 ? 'weak' : !x.gaps.length && provisional < 0.1 && weak < 0.1 && spread < 0.5 ? 'firm' : 'fair';
    return [{ id: x.id, label: x.label, cents, quoted, provisional, weak, spread, gaps: x.gaps.length, word }];
  });
}

/** What a square foot, a bedroom or a container comes to, with what it is divided by. */
export function costPer(c: PlanCost): { label: string; of: number; unit: string; cents: number }[] {
  const at = (label: string, of: number, unit: string) => (of > 0 && c.totalCents > 0 ? [{ label, of, unit, cents: Math.round(c.totalCents / of) }] : []);
  return [
    ...at('gross floor, to the outside faces of the containers', c.grossSf, 'sq ft'),
    ...at('finished floor, between the finishes', c.finishedSf, 'sq ft'),
    ...at('floor in rooms with a heating and cooling unit or grille', c.servedSf, 'sq ft'),
    ...at('floor in rooms to live in', c.habitableSf, 'sq ft'),
    ...at('bedroom', c.bedrooms, ''),
    ...at('container', c.containers, ''),
  ];
}
