/**
 * Design health (directive 2026-12-27, sections 15 and 28): one status for each part of a design, made from
 * the very findings the Checks tab and the plans list, so that the three cannot disagree. What nobody has
 * entered or looked at is missing, never passed; a part the design does not have is not applicable.
 */
import { drawingFaults, planSheet } from '@contain3r/render2d';
import { designSnapshot } from '@contain3r/engine';
import type { Design } from '@contain3r/model/v4';
import { planCost } from '../costs.js';
import type { Section } from '../doc.js';
import { codeCheck, editionFor } from './code.js';
import { designFacts } from './facts.js';
import { findings, type Finding, type FindingOptions } from './findings.js';

export const HEALTH_AREAS = {
  geometry: 'Geometry',
  rooms: 'Room classification',
  privacy: 'Privacy',
  circulation: 'Indoor circulation',
  furniture: 'Furniture',
  bathrooms: 'Bathroom completeness',
  openings: 'Doors and windows',
  structure: 'Structural coordination',
  foundation: 'Foundation',
  plumbing: 'Plumbing',
  electrical: 'Electrical',
  hvac: 'Heating, cooling and air',
  envelope: 'Building envelope',
  cost: 'Cost completeness',
  drawings: 'Drawing quality',
  code: 'Code screening',
} as const;
export type HealthAreaId = keyof typeof HEALTH_AREAS;
/** worst first: an area has the first of these that applies to anything in it */
export const HEALTH_STATES = {
  failed: 'Failed',
  warning: 'Warning',
  missing: 'Missing information',
  unverified: 'Unverified',
  professional: 'Professional review required',
  advisory: 'Advice open',
  passed: 'Passed applicable automated checks',
  none: 'Not applicable',
} as const;
export type HealthState = keyof typeof HEALTH_STATES;
export interface HealthArea {
  id: HealthAreaId;
  label: string;
  state: HealthState;
  /** how many points of each state, so that the worst does not hide the others */
  counts: Partial<Record<HealthState, number>>;
  /** what the state rests on, in a sentence */
  text: string;
  /** names of its findings, worst first */
  findings: string[];
}
export const HEALTH_NOTICE = 'Automated checks of this program on this design. They are not engineering, not a code approval and not a permission to build.';

/** advice about living in a home, by what it is about; the rest is about furnishing */
const ADVICE: Readonly<Record<string, HealthAreaId>> = { noise: 'privacy', 'bath-door': 'privacy', 'bedroom-door': 'privacy', halls: 'circulation', 'seat-rows': 'circulation', 'dead-end': 'circulation', 'stair-landing': 'circulation', corners: 'rooms', entry: 'circulation', 'kitchen-way': 'circulation', 'dining-far': 'circulation', 'toilet-far': 'circulation', 'split-floor': 'circulation', 'window-way': 'circulation' };
/** The area a finding belongs to: every one has exactly one. */
export function healthArea(x: Pick<Finding, 'rule' | 'category' | 'ids'>, d?: Design): HealthAreaId {
  const { rule } = x;
  // these rules are named after what they say (render3d/src/sense.ts)
  if (/^rooms\.(bedroom-open|bed-standing|reached-only-through|its-toilet-is-through|toilet-without-a-room)/.test(rule)) return 'privacy';
  if (rule.startsWith('sound.')) return 'privacy';
  if (/^accessible\.(toilet|shower|grab-bars)/.test(rule)) return 'bathrooms';
  if (/^accessible\.reach/.test(rule)) return 'electrical';
  if (/^rooms\..*toilet|^rooms\..*(bath|basin)/.test(rule)) return 'bathrooms';
  if (/^rooms\.(no-window|no-daylight)/.test(rule)) return 'openings';
  if (/^trades\..*(drain|water|plumbing|pipe)/.test(rule)) return 'plumbing';
  if (/^trades\..*(duct|unit|hvac|hood)/.test(rule)) return 'hvac';
  if (/^trades\..*(panel|device|outlet|electrical)/.test(rule)) return 'electrical';
  if (x.category === 'service') {
    const heater = x.ids.some((id) => /heater/i.test(String((d?.entities[id] as { type?: string } | undefined)?.type)));
    return heater || rule === 'service.wall-hung' ? 'plumbing' : 'hvac';
  }
  switch (x.category) {
    case 'layout': return 'geometry';
    case 'living': return ADVICE[rule.replace('livable.', '')] ?? 'furniture';
    case 'openings': return 'openings';
    // sun and moving air decide what the envelope has to do
    case 'light': return 'envelope';
    case 'access': return 'circulation';
    case 'furniture': return 'furniture';
    case 'fixtures': return 'bathrooms';
    case 'rooms': return 'rooms';
    case 'electrical': case 'plumbing': case 'hvac': case 'envelope': case 'structure': case 'foundation': return x.category;
    case 'trades': return 'structure';
    default: throw new Error(`No area of the design health for the findings of ${x.category satisfies never}.`);
  }
}
const STATE: Readonly<Record<Finding['severity'], HealthState>> = { critical: 'failed', warning: 'warning', missing: 'missing', professional: 'professional', info: 'advisory' };
/** notes that are more than advice: something could not be confirmed, or is not entered */
const NOTE_STATE: readonly (readonly [RegExp, HealthState])[] = [[/^services\..*-open$|^shell\.unverified$/, 'unverified'], [/^electrical\.undecided$/, 'missing']];
export const stateOf = (x: Pick<Finding, 'severity' | 'rule'>): HealthState => (x.severity === 'info' && NOTE_STATE.find(([r]) => r.test(x.rule))?.[1]) || STATE[x.severity];
const ORDER = Object.keys(HEALTH_STATES) as HealthState[];
const AREAS = Object.keys(HEALTH_AREAS) as HealthAreaId[];
/** what an engineer or a licensed trade designs, whatever the program finds */
const ALWAYS_PROFESSIONAL: ReadonlySet<HealthAreaId> = new Set<HealthAreaId>(['structure', 'foundation', 'code']);
const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

export interface HealthInput extends FindingOptions {
  /** the findings of this very design, where they were already worked out */
  findings?: readonly Finding[];
}
export function designHealth(d: Design, o: HealthInput = {}): HealthArea[] {
  const f = o.facts ?? designFacts(d);
  const list = o.findings ?? findings(d, { ...o, facts: f });
  const es = Object.values(d.entities);
  const built = es.some((e) => e.kind === 'container');
  const of = new Map(AREAS.map((a) => [a, [] as Finding[]]));
  for (const x of list) of.get(healthArea(x, d))!.push(x);
  const more = new Map<HealthAreaId, { state: HealthState; text: string; count: number }[]>();
  const say = (a: HealthAreaId, state: HealthState, count: number, text: string) => {
    if (count) more.set(a, [...(more.get(a) ?? []), { state, text, count }]);
  };

  /* what is no finding of one part of the design, but keeps an area from passing */
  const nameless = f.rooms.filter((r) => r.kind === 'other' && !r.room.tag.name && (r.room.tag.use as string) === 'unassigned');
  say('rooms', 'missing', nameless.length, `${n(nameless.length, 'room has', 'rooms have')} no use: neither the furniture nor an entry says what it is.`);
  // what the measuring itself finds is no finding of its own yet: an area must not pass over it
  const measured = built ? designSnapshot(d).issues.filter((x) => !(x.code === 'overlap' && list.some((y) => y.rule === 'layout.overlap'))) : [];
  for (const [s, state] of [['error', 'failed'], ['warning', 'warning']] as const) {
    const own = measured.filter((x) => x.severity === s);
    say('geometry', state, own.length, own.slice(0, 3).map((x) => x.text).join(' ') + (own.length > 3 ? ` And ${own.length - 3} more.` : ''));
  }
  if (!o.takeoff) for (const a of ['structure', 'foundation', 'envelope'] as const) say(a, 'missing', 1, 'Not looked at in this check.');
  if (built) {
    const cost = planCost(d);
    say('cost', 'missing', cost.excluded.length, `Not in the estimate: ${cost.excluded.map((x) => x.label.toLowerCase()).join(', ')}.`);
    const guess = cost.rows.filter((r) => r.provisional).length;
    say('cost', 'warning', guess, `${n(guess, 'sum rests', 'sums rest')} on an assumption, not on the drawing.`);
    const faults = d.levels.flatMap((l) => (es.some((e) => e.kind === 'container' && e.levelId === l.id) ? drawingFaults(`Plan ${l.name}`, planSheet(d, l.id, { rooms: f.rooms.map((r) => r.room) })) : []));
    say('drawings', 'warning', faults.length, faults.slice(0, 3).join('; '));
    const rows = codeCheck(d, editionFor(o.permitDate ?? '9999-12-31'), o.reviews, f);
    const by = (r: string) => rows.filter((x) => x.result === r).length;
    say('code', 'failed', by('below'), `${n(by('below'), 'rule is', 'rules are')} not met.`);
    say('code', 'missing', by('unknown') + by('product'), `${n(by('unknown') + by('product'), 'rule needs', 'rules need')} information that is not in the design.`);
    say('code', 'missing', by('compare'), `${n(by('compare'), 'rule gives', 'rules give')} no result: nobody has compared ${by('compare') === 1 ? 'it' : 'them'} with the source.`);
    say('code', 'professional', by('confirm'), `${n(by('confirm'), 'rule is', 'rules are')} for a professional to judge.`);
  }

  const beds = f.rooms.some((r) => r.sleeps);
  const fixtures = es.some((e) => e.kind === 'furniture' && /^(toilet|shower|bathtub|tub|vanity)/.test(e.type));
  const absent: Partial<Record<HealthAreaId, string | false>> = {
    privacy: !beds && 'Nobody sleeps in this design.',
    furniture: !es.some((e) => e.kind === 'furniture') && 'There is no furniture in this design.',
    bathrooms: !beds && !fixtures && 'There is no bathroom and nobody sleeps here.',
  };
  return AREAS.map((id): HealthArea => {
    const mine = of.get(id)!;
    const extra = more.get(id) ?? [];
    const counts: Partial<Record<HealthState, number>> = {};
    for (const x of mine) {
      const s = stateOf(x);
      counts[s] = (counts[s] ?? 0) + 1;
    }
    for (const x of extra) counts[x.state] = (counts[x.state] ?? 0) + x.count;
    const base = { id, label: HEALTH_AREAS[id], findings: mine.map((x) => x.id) };
    const worst = ORDER.find((s) => counts[s]);
    if (!built) return { ...base, state: 'none', counts: {}, text: 'There is no container in this design.' };
    if (!worst && absent[id]) return { ...base, state: 'none', counts, text: absent[id] };
    if ((!worst || worst === 'advisory') && ALWAYS_PROFESSIONAL.has(id)) return { ...base, state: 'professional', counts, text: `${worst ? 'There is advice to look at' : 'The program found nothing'}; a professional has to design or approve it.` };
    if (!worst) return { ...base, state: 'passed', counts, text: 'Nothing found.' };
    const first = mine.find((x) => stateOf(x) === worst);
    return { ...base, state: worst, counts, text: [...(first ? [first.text] : []), ...extra.map((x) => x.text)].join(' ') };
  });
}

/** “2 failed, 1 warning”: every state of an area in words. */
export const healthCounts = (a: Pick<HealthArea, 'counts'>): string =>
  ORDER.filter((s) => a.counts[s]).map((s) => `${a.counts[s]} ${{ failed: 'failed', warning: a.counts[s] === 1 ? 'warning' : 'warnings', missing: 'missing', unverified: 'unverified', professional: 'for a professional', advisory: a.counts[s] === 1 ? 'piece of advice' : 'pieces of advice', passed: 'passed', none: '' }[s]}`).join(', ');

export interface HealthChange {
  id: HealthAreaId;
  label: string;
  before: number;
  after: number;
}
/** What corrections change, by area: the problems before and after; areas without a difference are left out. */
export function healthChange(before: readonly Finding[], after: readonly Finding[], from: Design, to: Design): HealthChange[] {
  const count = (xs: readonly Finding[], d: Design, a: HealthAreaId) => xs.filter((x) => ['critical', 'warning', 'missing'].includes(x.severity) && healthArea(x, d) === a).length;
  return AREAS.map((id) => ({ id, label: HEALTH_AREAS[id], before: count(before, from, id), after: count(after, to, id) })).filter((x) => x.before !== x.after);
}

export function healthSection(areas: readonly HealthArea[]): Section {
  return {
    heading: 'Design health',
    level: 2,
    paragraphs: [HEALTH_NOTICE],
    table: {
      columns: [{ key: 'a', label: 'Part', kind: 'text', width: 24 }, { key: 's', label: 'State', kind: 'text', width: 30 }, { key: 'n', label: 'Points', kind: 'text', width: 28 }],
      rows: areas.map((a) => [a.label, HEALTH_STATES[a.state], healthCounts(a) || '—']),
    },
  };
}
