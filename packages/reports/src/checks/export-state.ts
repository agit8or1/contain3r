/**
 * The state of a design at the moment its plans are made (directive 2026-12-27, phase 18). It is worked
 * out from the very design object the drawings, schedules and costs of that export are made from, so it
 * can never be about an older one. It informs: plans can always be made, as preliminary plans.
 */
import { CORRECTION_STATUS } from './history.js';
import type { TakeoffV2 } from '@contain3r/engine';
import { formatLength, type Design } from '@contain3r/model/v4';
import { planCost } from '../costs.js';
import type { Section } from '../doc.js';
import { FINDING_CATEGORIES, canCorrect, findings, type Finding, type FindingCategory } from './findings.js';
import type { RuleReviews } from './code.js';
import { stateOf } from './health.js';

export const EXPORT_GROUPS = {
  critical: 'Will not work as drawn',
  correctable: 'The program can propose a correction',
  systems: 'Missing or incomplete systems',
  specs: 'Missing information',
  engineering: 'For an engineer or another professional',
  costs: 'Not in the estimated cost',
} as const;
export type ExportGroupId = keyof typeof EXPORT_GROUPS;
export interface ExportGroup {
  id: ExportGroupId;
  label: string;
  /** an entry may be in more than one group: critical, and correctable */
  items: string[];
  /** the findings behind the entries, in the same order; none for costs */
  of: Finding[];
}
export interface ExportState {
  /** the design it is about */
  doc: Design;
  groups: ExportGroup[];
  findings: Finding[];
}
export interface ExportStateOptions {
  takeoff?: Pick<TakeoffV2, 'records'>;
  permitDate?: string;
  reviews?: RuleReviews;
}
const HARD: ReadonlySet<Finding['severity']> = new Set<Finding['severity']>(['critical', 'warning', 'missing']);
const SYSTEMS: ReadonlySet<string> = new Set(['electrical', 'hvac', 'plumbing']);

export function exportState(d: Design, o: ExportStateOptions = {}): ExportState {
  const all = findings(d, o);
  const of: Record<Exclude<ExportGroupId, 'costs'>, Finding[]> = {
    critical: all.filter((x) => x.severity === 'critical'),
    correctable: all.filter((x) => HARD.has(x.severity) && canCorrect(x.rule)),
    systems: all.filter((x) => HARD.has(x.severity) && SYSTEMS.has(x.category)),
    specs: all.filter((x) => x.severity === 'missing' && !SYSTEMS.has(x.category)),
    engineering: all.filter((x) => x.severity === 'professional'),
  };
  const costs = planCost(d).excluded.map((x) => `${x.label}: ${x.what}`);
  return { doc: d, findings: all, groups: (Object.keys(EXPORT_GROUPS) as ExportGroupId[]).map((id) => ({ id, label: EXPORT_GROUPS[id], ...(id === 'costs' ? { items: costs, of: [] } : { items: of[id].map((x) => x.text), of: of[id] }) })) };
}

/** What a choice would bring that is not open now, and what it would settle. Worked out on a copy. */
export interface AnswerEffect {
  brings: Record<'critical' | 'warning' | 'missing' | 'professional', string[]>;
  settles: number;
}
export function answerEffect(now: Design, then: Design, o: { now?: ExportStateOptions; then?: ExportStateOptions } = {}): AnswerEffect {
  const [a, b] = [findings(now, o.now), findings(then, o.then)];
  const [had, has] = [new Set(a.map((x) => x.id)), new Set(b.map((x) => x.id))];
  const of = (s: Finding['severity']) => b.filter((x) => x.severity === s && !had.has(x.id)).map((x) => x.text);
  return { brings: { critical: of('critical'), warning: of('warning'), missing: of('missing'), professional: of('professional') }, settles: a.filter((x) => x.severity !== 'info' && !has.has(x.id)).length };
}

const count = (s: ExportState, id: ExportGroupId) => s.groups.find((g) => g.id === id)!.items.length;
/** Lines for the first page. Never a verdict: “none found” is about the tests of this program. */
export function stateLines(s: ExportState): [string, string][] {
  const n = count(s, 'critical');
  const look = s.findings.filter((x) => x.severity === 'warning').length;
  return [
    ['State', 'Preliminary. Not approved by an engineer or a building department, not for construction'],
    ['Checked when exported', [n ? `${n} ${n === 1 ? 'point' : 'points'} will not work as drawn` : 'nothing found that will not work as drawn', look ? `${look} to look at` : '', count(s, 'specs') ? `${count(s, 'specs')} missing information` : '', `${count(s, 'engineering')} for professionals`].filter(Boolean).join('; ')],
  ];
}

const SEVERITY: Readonly<Record<Finding['severity'], string>> = { critical: 'Will not work', warning: 'Look at it', missing: 'Missing', professional: 'Professional', info: 'Information' };
/** What was corrected in this design, and what is still open, with the names the Checks tab uses. */
export function stateSections(s: ExportState): Section[] {
  const d = s.doc;
  const len = (mm: number | undefined) => (mm === undefined ? '' : formatLength(mm, d.units));
  const done = d.corrections ?? [];
  const order = Object.keys(SEVERITY) as Finding['severity'][];
  const notes = s.findings.filter((x) => x.severity === 'info');
  const unsure = notes.filter((x) => stateOf(x) !== 'advisory');
  const advice = notes.filter((x) => stateOf(x) === 'advisory');
  const open = s.findings.filter((x) => x.severity !== 'info').sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
  return [
    {
      heading: 'What is still open',
      pageBreak: true,
      paragraphs: [
        'Checked by the program when this file was made, on the same design as every drawing, schedule and cost in it. An empty list would not mean that the design is safe, complies with a code or may be built.',
        ...(open.length ? [] : ['The checks found nothing.']),
      ],
      ...(open.length
        ? {
            table: {
              columns: [{ key: 'i', label: 'No.', kind: 'text', width: 10 }, { key: 's', label: 'Kind', kind: 'text', width: 13 }, { key: 'w', label: 'Where', kind: 'text', width: 24 }, { key: 't', label: 'Found', kind: 'text', width: 62 }, { key: 'm', label: 'Measured', kind: 'text', width: 12 }, { key: 'r', label: 'Planned for', kind: 'text', width: 12 }],
              rows: open.map((x) => [x.id, SEVERITY[x.severity], x.where, x.text, len(x.measured?.mm), len(x.measured?.requiredMm)]),
            },
          }
        : {}),
    },
    {
      heading: 'Corrections made',
      level: 2,
      paragraphs: [done.length ? 'Corrections proposed by the program and applied by the owner.' : 'No correction proposed by the program has been applied to this design.'],
      ...(done.length
        ? {
            table: {
              columns: [{ key: 'd', label: 'Date', kind: 'text', width: 15 }, { key: 'i', label: 'No.', kind: 'text', width: 14 }, { key: 'f', label: 'Was found', kind: 'text', width: 46 }, { key: 'c', label: 'What was done', kind: 'text', width: 36 }, { key: 's', label: 'State', kind: 'text', width: 30 }, { key: 'b', label: 'Before', kind: 'text', width: 12 }, { key: 'a', label: 'After', kind: 'text', width: 12 }, { key: 'e', label: 'Added to the estimate', kind: 'money', width: 14, empty: 'Not recorded' }],
              rows: done.map((c) => [c.at.slice(0, 10), c.findingId, c.finding, [c.label, ...(c.changes ?? [])].join('. '), c.status ? [CORRECTION_STATUS[c.status], ...(c.remaining ?? [])].join(': ') : 'Not recorded', len(c.beforeMm), len(c.afterMm), c.costCents ?? null]),
            },
          }
        : {}),
    },
    // a note is not a pass: what could not be confirmed is kept apart from advice
    ...(unsure.length ? [{ heading: 'Not confirmed', level: 2 as const, paragraphs: ['The program could not confirm these, because something is not entered or not known. They count as open.'], table: { columns: [{ key: 'i', label: 'No.', kind: 'text' as const, width: 10 }, { key: 'w', label: 'Where', kind: 'text' as const, width: 30 }, { key: 't', label: 'Note', kind: 'text' as const, width: 80 }], rows: unsure.map((x) => [x.id, x.where, x.text]) } }] : []),
    ...(advice.length ? [{ heading: 'Advice', level: 2 as const, paragraphs: ['Nothing here stops the plans. Each point makes the home work less well, or is to be looked at with the trade.'], table: { columns: [{ key: 'i', label: 'No.', kind: 'text' as const, width: 10 }, { key: 'w', label: 'Where', kind: 'text' as const, width: 30 }, { key: 't', label: 'Note', kind: 'text' as const, width: 80 }], rows: advice.map((x) => [x.id, x.where, x.text]) } }] : []),
  ];
}

const SHOWN = 5;
/** What the reader has to know first, as rows of the summary: what fails, what the owner decides, what a professional reviews. */
export function stateSummary(s: ExportState): [string, string][] {
  const list = (xs: readonly Finding[], none: string) => (xs.length ? [`${xs.length}.`, ...xs.slice(0, SHOWN).map((x) => x.text), ...(xs.length > SHOWN ? [`And ${xs.length - SHOWN} more: see “What is still open” and the lists after it.`] : [])].join(' ') : none);
  const of = (k: Finding['severity'][], can?: boolean) => s.findings.filter((x) => k.includes(x.severity) && (can === undefined || canCorrect(x.rule) === can));
  const pro = new Map<FindingCategory, number>();
  for (const x of of(['professional'])) pro.set(x.category, (pro.get(x.category) ?? 0) + 1);
  const done = s.doc.corrections ?? [];
  return [
    ['Critical and unresolved', list(of(['critical']), 'None found by the program. That is not a finding that the design is safe or complies.')],
    ['For the owner to decide', list(of(['warning', 'missing'], false), 'Nothing found.')],
    ['The program can correct', list(of(['warning', 'missing'], true), 'Nothing found.')],
    ['Not confirmed', list(s.findings.filter((x) => x.severity === 'info' && stateOf(x) !== 'advisory'), 'Nothing listed.')],
    ['Advice', list(s.findings.filter((x) => x.severity === 'info' && stateOf(x) === 'advisory'), 'None.')],
    ['For professionals to review', pro.size ? `${[...pro.values()].reduce((a, b) => a + b, 0)} points: ${[...pro].map(([c, n]) => `${FINDING_CATEGORIES[c].toLowerCase()} ${n}`).join(', ')}.` : 'None listed. The work still needs their design and approval.'],
    ['Changed by corrections', done.length ? `${done.length}: ${done.slice(-SHOWN).map((c) => c.label).join('; ')}${done.length > SHOWN ? `; and ${done.length - SHOWN} before` : ''}.` : 'Nothing: no correction was applied.'],
  ];
}
