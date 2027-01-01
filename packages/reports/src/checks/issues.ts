/** Findings with what people decided about them (directive of 2027-01-01, sections 6, 7 and 91). */
import { ISSUE_LIMITS, ISSUE_STATES, issueNow, type Design, type IssueEvent, type IssueMark } from '@contain3r/model/v4';
import type { Section } from '../doc.js';
import { FINDING_SEVERITY, type Finding, type FindingCategory } from './findings.js';

/** Comfort and habit: here a person may say that it does not apply, and it is listed apart. Anything else stays in the list. */
const TASTE: ReadonlySet<FindingCategory> = new Set(['living', 'furniture']);

export interface IssueView {
  mark: IssueMark;
  now: IssueEvent;
  /** the finding says something else than when this was decided */
  changed: boolean;
  /** it may be listed apart: a matter of comfort, marked with its evidence, and unchanged since */
  settled: boolean;
  /** what has to be said beside the mark */
  says: string;
}
export function issueView(x: Pick<Finding, 'id' | 'text' | 'severity' | 'category' | 'professional'>, d: Pick<Design, 'issues'>): IssueView | null {
  const mark = d.issues?.[x.id];
  if (!mark) return null;
  const now = issueNow(mark);
  const changed = mark.text !== x.text.slice(0, ISSUE_LIMITS.text);
  const settled = now.state === 'not-applicable' && !changed && !x.professional && TASTE.has(x.category) && (x.severity === 'info' || x.severity === 'warning');
  const says = changed
    ? 'The finding has changed since: look at it again.'
    : settled || now.state === 'reopened' ? '' : 'It is still open: this note corrects nothing and approves nothing.';
  return { mark, now, changed, settled, says };
}
/** notes on findings that are no longer there */
export const closedIssues = (d: Pick<Design, 'issues'>, found: readonly Pick<Finding, 'id'>[]): [string, IssueMark][] => {
  const open = new Set(found.map((x) => x.id));
  return Object.entries(d.issues ?? {}).filter(([id]) => !open.has(id));
};

/** How many things there are to settle: what follows from another finding is not one more problem, and advice is none. */
export function issueCount(found: readonly Finding[], d: Pick<Design, 'issues'>): { own: number; follow: number; info: number; settled: number } {
  const left = found.filter((x) => !issueView(x, d)?.settled);
  const info = left.filter((x) => x.severity === 'info').length;
  const follow = left.filter((x) => x.follows && x.severity !== 'info').length;
  return { own: left.length - info - follow, follow, info, settled: found.length - left.length };
}

const line = (e: IssueEvent) => `${ISSUE_STATES[e.state].label} on ${e.at.slice(0, 10)}${e.who ? `, ${e.who}` : ''}${e.note ? `: ${e.note}` : ''}`;
/** What was decided about the findings, for the plans; null when nothing was. */
export function issueSection(d: Pick<Design, 'issues'>, found: readonly Finding[]): Section | null {
  const open = found.flatMap((x) => { const v = issueView(x, d); return v ? [{ x, v }] : []; });
  const gone = closedIssues(d, found);
  if (!open.length && !gone.length) return null;
  const col = (key: string, label: string, width: number) => ({ key, label, width, kind: 'text' as const });
  return {
    heading: 'Notes on findings',
    level: 2,
    paragraphs: ['What people entered about single findings of the check. A note corrects nothing and is no approval: a finding stays in the lists until the design is changed.'],
    table: {
      columns: [col('i', 'Finding', 10), col('k', 'Kind', 16), col('t', 'What was found', 44), col('s', 'What was entered', 44), col('o', 'Now', 22)],
      rows: [
        ...open.map(({ x, v }) => [x.id, FINDING_SEVERITY[x.severity], x.where ? `${x.where}. ${x.text}` : x.text, v.mark.log.map(line).join('. '), v.changed ? 'Found, and changed since' : v.settled ? 'Does not apply here' : 'Open']),
        ...gone.map(([id, m]) => [id, '—', m.text, m.log.map(line).join('. '), 'No longer found']),
      ],
    },
  };
}
