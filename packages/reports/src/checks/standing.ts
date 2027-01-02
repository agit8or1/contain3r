/**
 * Where the project stands (cost directive, section 71): the design, the price, the review by professionals and the permit,
 * each for itself. A step is reached by rules that are written beside it, and only with every step before it. There is no
 * percentage for the whole, and no step of one is taken for a step of another.
 */
import { PERMIT_STEPS, PERMIT_STEP_IDS, inText, permitCurrent, type Design } from '@contain3r/model/v4';
import { unpricedWork, type PlanCost } from '../costs.js';
import type { Section } from '../doc.js';
import { CLASS_ORDER, CLASS_RULES, DOCUMENT_CLASSES, documentClass, type Readiness } from './readiness.js';
import { reviewDesks } from './review-workspace.js';
import type { Finding } from './findings.js';

export interface StandingStep { label: string; /** what has to be so */ needs: string; reached: boolean }
export interface Standing {
  id: 'design' | 'price' | 'review' | 'permit';
  label: string;
  /** the last step reached */
  now: string;
  steps: StandingStep[];
  /** what stands before the next step; empty at the last one */
  open: string[];
}
/** less than this share of the amount may be a sum set aside, and this share from offers, as in the trust of each part (scopes.ts) */
const SET_ASIDE = 0.1;
const OFFERED = 0.9;
export const STANDING_NOTICE = 'Four different things, each counted for itself. A complete drawing is not a reviewed one, a reviewed one is not permitted, and none of these is a statement that it is safe to build.';

const climb = (none: string, steps: StandingStep[]): { now: string; steps: StandingStep[] } => {
  // a later step does not count while an earlier one is open
  let ok = true;
  const out = steps.map((s) => ({ ...s, reached: (ok &&= s.reached) }));
  return { now: out.filter((s) => s.reached).at(-1)?.label ?? none, steps: out };
};

export function standings(d: Design, r: Readiness, cost: PlanCost, list: readonly Finding[]): Standing[] {
  const cls = documentClass(r);
  const at = CLASS_ORDER.indexOf(cls.id);
  const design = climb(DOCUMENT_CLASSES.concept, CLASS_ORDER.map((id, i) => ({ label: DOCUMENT_CLASSES[id], needs: CLASS_RULES[id], reached: i <= at })));

  const open = unpricedWork(cost);
  const total = Math.max(1, cost.totalCents);
  const offered = cost.rows.filter((x) => x.quoted).reduce((n, x) => n + x.cents, 0) / total;
  const aside = cost.provisionalCents / total;
  const price = climb('No price yet', [
    { label: 'Partly priced', needs: 'Some of the work has a price.', reached: cost.totalCents > 0 },
    { label: 'Substantially complete', needs: 'All work of the building has a price, and less than a tenth of the amount is a sum set aside.', reached: open.length === 0 && aside < SET_ASIDE },
    { label: 'Based on offers', needs: 'Nine tenths of the amount come from offers that were entered.', reached: offered >= OFFERED },
  ]);

  const desks = reviewDesks(d, list).filter((k) => k.questions.length || k.records.length);
  const done = desks.filter((k) => k.state === 'recorded');
  const review = climb('No document recorded', [
    { label: 'Some documents recorded', needs: 'A document of a professional is recorded and applies to the design as it is.', reached: done.length > 0 },
    { label: 'Documents for every open discipline', needs: 'Each discipline with an open question has a document for the design as it is, and none asks for changes.', reached: desks.length > 0 && done.length === desks.length },
  ]);

  const papers = new Map((d.permits ?? []).map((p) => [p.step, p]));
  const permit = climb('No application recorded', PERMIT_STEP_IDS.map((s) => ({ label: PERMIT_STEPS[s], needs: 'Recorded by a person from the paper, for the design as it is.', reached: papers.has(s) && permitCurrent(d, papers.get(s)!) })));
  const stale = PERMIT_STEP_IDS.filter((s) => papers.has(s) && !permitCurrent(d, papers.get(s)!));
  const next = PERMIT_STEP_IDS.find((_, i) => !permit.steps[i]!.reached);

  return [
    { id: 'design', label: 'Design', ...design, open: cls.next ? cls.next.open.map((o) => `${o.label}: ${o.count} open`) : [] },
    { id: 'price', label: 'Price', ...price, open: [...open.map((x) => `No price: ${inText(x.label.replace(/ without a (price|rate)$/, ''))}`), ...(aside >= SET_ASIDE ? [`${Math.round(aside * 100)}% of the amount is set aside, not counted`] : []), ...(!open.length && offered < OFFERED ? [`${Math.round(offered * 100)}% of the amount comes from offers`] : [])] },
    { id: 'review', label: 'Review by professionals', ...review, open: desks.filter((k) => k.state !== 'recorded').map((k) => `${k.label}: ${k.state === 'changed' ? 'the design has changed since the document' : k.state === 'asks' ? 'a document asks for changes' : 'no document yet'}`) },
    { id: 'permit', label: 'Permit', ...permit, open: [...stale.map((s) => `${PERMIT_STEPS[s]}: the design has changed since. Ask the department whether it still holds`), ...(next && !stale.length ? [`${PERMIT_STEPS[next]}: not recorded`] : [])] },
  ];
}
/** faults stand first, whatever else is complete */
export const standingFaults = (list: readonly Finding[]): string | null => {
  const n = list.filter((x) => x.severity === 'critical').length;
  return n ? `${n} ${n === 1 ? 'fault is' : 'faults are'} open. Whatever else is complete, the home does not work as drawn until ${n === 1 ? 'it is' : 'they are'} corrected.` : null;
};
export function standingSection(all: readonly Standing[], faults: string | null): Section {
  return {
    heading: 'Where the project stands', level: 2,
    paragraphs: [...(faults ? [faults] : []), STANDING_NOTICE],
    table: {
      columns: [{ key: 'w', label: 'What', kind: 'text', width: 24 }, { key: 'n', label: 'Reached', kind: 'text', width: 34 }, { key: 'x', label: 'Next step, and what it needs', kind: 'text', width: 48 }, { key: 'o', label: 'Open before it', kind: 'text', width: 44 }],
      rows: all.map((s) => { const n = s.steps.find((x) => !x.reached); const more = s.open.length - 4; return [s.label, s.now, n ? `${n.label}. ${n.needs}` : 'None', s.open.length ? `${s.open.slice(0, 4).map((x, i) => (i ? inText(x) : x)).join('; ')}${more > 0 ? `; and ${more} more` : ''}` : 'Nothing']; }),
    },
  };
}
