/**
 * What people decided about single findings of the design check (directive of 2027-01-01, sections 6 and 91): who looks
 * at it, why it waits, or why it does not apply here. The findings themselves are worked out from the design each time;
 * a mark never takes one away, never counts as an approval, and says so when the finding has changed since.
 */
import * as z from 'zod/mini';

export const ISSUE_STATES = {
  review: { label: 'Given to a professional', who: 'Who looks at it', note: 'What to ask, or what was agreed' },
  deferred: { label: 'Put off', who: 'Who decided it', note: 'Why it can wait, and until when' },
  'not-applicable': { label: 'Does not apply here', who: 'Who says so', note: 'How that is known: a document, a measurement, a product' },
  reopened: { label: 'Opened again', who: 'Who opened it again', note: 'Why' },
} as const;
export type IssueState = keyof typeof ISSUE_STATES;
export const ISSUE_LIMITS = { marks: 1000, log: 30, note: 600, who: 120, text: 1000 } as const;

export interface IssueEvent {
  state: IssueState;
  /** ISO time */
  at: string;
  note?: string;
  who?: string;
}
export interface IssueMark {
  /** rule of the finding, and what it said when it was first marked and last marked */
  rule: string;
  text: string;
  /** everything decided about it, oldest first; the last one counts */
  log: IssueEvent[];
}

const event = z.object({
  state: z.enum(Object.keys(ISSUE_STATES) as [IssueState, ...IssueState[]]),
  at: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/)),
  note: z.optional(z.string().check(z.minLength(1), z.maxLength(ISSUE_LIMITS.note))),
  who: z.optional(z.string().check(z.minLength(1), z.maxLength(ISSUE_LIMITS.who))),
});
export const issueMarkSchema = z.object({
  rule: z.string().check(z.regex(/^[a-z][a-z0-9.-]{0,79}$/)),
  text: z.string().check(z.minLength(1), z.maxLength(ISSUE_LIMITS.text)),
  log: z.array(event).check(z.minLength(1), z.maxLength(ISSUE_LIMITS.log)),
});
export const ISSUE_KEY = /^F-[0-9A-Z]{4,12}$/;

export const issueNow = (m: IssueMark): IssueEvent => m.log.at(-1)!;
/** what a state needs to say something: the reason to wait, the evidence, or who looks at it */
export function issueWants(e: Pick<IssueEvent, 'state' | 'note' | 'who'>): string | null {
  if (e.state === 'review' && !e.who) return 'Enter who looks at it.';
  if (e.state === 'deferred' && !e.note) return 'Enter why it can wait.';
  if (e.state === 'not-applicable' && !e.note) return 'Enter how it is known that this does not apply.';
  return null;
}
