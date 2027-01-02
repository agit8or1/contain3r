/**
 * All that is open, by subject (cost directive, section 72): each finding has exactly one of these, and what no drawing
 * shows (a price, a rule of the code, a paper) stands in the same list with a number of its own. That number stays the same
 * as long as the matter does.
 */
import { PERMIT_STEPS, permitCurrent, type Design } from '@contain3r/model/v4';
import { planCost, unpricedWork } from '../costs.js';
import type { CodeRow } from './code.js';
import { hash, type Finding } from './findings.js';
import { reviewDesks } from './review-workspace.js';
import { budgetState } from './value.js';

export const SUBJECTS = {
  architecture: 'Architecture', structure: 'Structure', foundation: 'Foundation', electrical: 'Electrical', plumbing: 'Plumbing', hvac: 'Heating, cooling and air',
  energy: 'Energy and insulation', waterproofing: 'Roof and waterproofing', cost: 'Cost', code: 'Code', documents: 'Documents',
} as const;
export type Subject = keyof typeof SUBJECTS;
export const SUBJECT_IDS = Object.keys(SUBJECTS) as Subject[];

export function subjectOf(x: Pick<Finding, 'rule' | 'category'>): Subject {
  const { rule } = x;
  if (/^(roof|weather)(\.|$)/.test(rule)) return 'waterproofing';
  if (/^(site|lot)\./.test(rule)) return 'foundation';
  if (/^trades\..*(drain|water|plumbing|pipe)/.test(rule)) return 'plumbing';
  if (/^trades\..*(duct|unit|hvac|hood)/.test(rule)) return 'hvac';
  if (/^trades\..*(panel|device|outlet|electrical|wiring|fan)/.test(rule)) return 'electrical';
  switch (x.category) {
    case 'electrical': case 'plumbing': case 'hvac': case 'structure': case 'foundation': return x.category;
    case 'service': return 'hvac';
    case 'fixtures': return 'plumbing';
    case 'envelope': return 'energy';
    case 'trades': return 'structure';
    default: return 'architecture';
  }
}

/** something open that no place on the plan shows */
export interface PaperIssue {
  /** P-1A2B3C */
  id: string;
  subject: 'cost' | 'code' | 'documents';
  text: string;
  why: string;
  /** parts of the design it is about, to show */
  ids: string[];
  /** where it is settled */
  open: 'rates' | 'reviews' | 'readiness' | null;
  url?: string;
}
export function paperIssues(d: Design, list: readonly Finding[], code: readonly CodeRow[]): PaperIssue[] {
  if (!Object.values(d.entities).some((e) => e.kind === 'container')) return [];
  const out = new Map<string, PaperIssue>();
  const say = (subject: PaperIssue['subject'], key: string, x: Omit<PaperIssue, 'id' | 'subject'>) => {
    let id = `P-${hash(`${subject}|${key}`)}`;
    for (let n = 2; out.has(id); n++) id = `P-${hash(`${subject}|${key}#${n}`)}`;
    out.set(id, { id, subject, ...x });
  };
  const cost = planCost(d);
  const money = budgetState(d, cost);
  if (money?.state === 'short') say('cost', 'budget', { text: money.text, why: 'What is asked for costs more than what is there to spend.', ids: [], open: 'rates' });
  for (const x of unpricedWork(cost)) say('cost', x.label, { text: `${x.label}: ${x.what}.`.replace(/\.+$/, '.'), why: 'The home costs more than the total shown, by an amount nobody has named yet.', ids: [], open: 'rates' });
  for (const r of code) if (r.screening === 'short') say('code', r.rule.id, {
    text: `${r.rule.section}, ${r.rule.topic}: ${r.measured.filter((m) => m.short).map((m) => m.text).join('; ')}.`,
    why: 'It looks short of a limit that a computer copied and nobody has verified yet. The building department decides.', ids: [...new Set(r.measured.filter((m) => m.short).flatMap((m) => m.ids ?? []))], open: null, url: r.rule.sourceUrl,
  });
  for (const k of reviewDesks(d, list)) {
    const why = 'Somebody licensed for it has to decide this; the program does not.';
    if (k.state === 'open') say('documents', k.group, { text: `${k.label}: ${k.questions.length} ${k.questions.length === 1 ? 'question waits' : 'questions wait'} for a professional, and no document is recorded.`, why, ids: [], open: 'reviews' });
    if (k.state === 'changed') say('documents', k.group, { text: `${k.label}: the design has changed since a document was made.`, why: 'A document is for the design on its day. Ask whether it still applies.', ids: [], open: 'reviews' });
    if (k.state === 'asks') say('documents', k.group, { text: `${k.label}: a document asks for changes.`, why, ids: [], open: 'reviews' });
  }
  for (const p of d.permits ?? []) if (!permitCurrent(d, p)) say('documents', `permit ${p.step}`, { text: `${PERMIT_STEPS[p.step]} (${p.date}): the design has changed since.`, why: 'A permit is for what was handed in. Ask the department whether it still holds.', ids: [], open: 'readiness' });
  return [...out.values()];
}
