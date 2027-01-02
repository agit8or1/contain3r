/** The checks as pages of the build plans. */
import type { TakeoffV2 } from '@contain3r/engine';
import { REVIEW_KINDS, REVIEW_SAYS, type Design } from '@contain3r/model/v4';
import type { Section } from '../doc.js';
import { CODE_RESULTS, SCREENING, CONTAINER_PACK, READ_LABELS, RESIDENTIAL_STORIES, codeCheck, editionFor, otherState, packApplies, storiesOf, type CodeRow, type RulePack, type RuleReviews } from './code.js';
import { planCheck } from './plan.js';
import { REVIEW_NOTICE, REVIEW_WORDS, reviewDesks } from './review-workspace.js';
import { FIRE_WORDS, fireScreen } from './fire-screen.js';
import { PROFILE_READ, PROFILE_WORDS, placeProfile } from './place-profile.js';
import { structureCheck } from './structure.js';
import { CHECK_STATUS, CODE_CHECK_NOTICE, PLAN_CHECK_NOTICE, STRUCTURE_CHECK_NOTICE, type CheckItem } from './types.js';

/** which checks to print with the plans */
export interface PlanChecks {
  plan?: boolean;
  structure?: boolean;
  /** the date of the permit application decides the edition */
  code?: { permitDate: string; reviews: RuleReviews };
}

const items = (heading: string, notice: string, list: readonly CheckItem[]): Section => ({
  heading,
  pageBreak: true,
  paragraphs: [notice],
  table: { columns: [{ key: 's', label: 'Result', kind: 'text', width: 18 }, { key: 'a', label: 'Looked at', kind: 'text', width: 18 }, { key: 't', label: 'Found', kind: 'text', width: 76 }], rows: list.map((i) => [CHECK_STATUS[i.status], i.area, i.text]) },
});
/** “Florida Building Code, Residential, 8th Edition (2023)” */
export const packTitle = (p: RulePack) => `${p.code}, ${p.edition}`;
const LINES = 8;
const rows = (list: readonly CodeRow[]) =>
  list.map((r) => {
    const shown = [...r.measured].sort((a, b) => Number(!!(b.below || b.short)) - Number(!!(a.below || a.short))).slice(0, LINES);
    const more = r.measured.length - shown.length;
    return [r.rule.section, `${r.rule.topic}, in short: ${r.rule.text}.${r.rule.exceptions ? ` ${r.rule.exceptions}` : ''}`, [...shown.map((m) => `${m.text}${m.below ? ' (does not meet it)' : m.short ? ' (looks short)' : ''}`), ...(more > 0 ? [`and ${more} more`] : [])].join('; ') || '—', r.screening ? `${CODE_RESULTS[r.result]}. ${SCREENING[r.screening]}` : CODE_RESULTS[r.result], `${READ_LABELS[r.rule.read]}. ${r.review ? `Compared by ${r.review.by}, ${r.review.at}` : 'Not compared by a person'}`];
  });
/** “26 rules: 2 fail, 24 not verified. …”: never one verdict for the whole code */
export function tally(list: readonly CodeRow[]): string {
  const n = (Object.keys(CODE_RESULTS) as (keyof typeof CODE_RESULTS)[]).map((k) => [list.filter((r) => r.result === k).length, CODE_RESULTS[k].replace(/:.*/, '').toLowerCase()] as const).filter(([c]) => c);
  const short = list.filter((r) => r.screening === 'short').length;
  return `${list.length} rules looked at: ${n.map(([c, s]) => `${c} ${s}`).join(', ')}.${short ? ` Against limits nobody has verified, ${short} ${short === 1 ? 'looks' : 'look'} short: a place to look first, not a result.` : ''} The rest of the code was not looked at, so this is not a finding that the design complies.`;
}
const codeSection = (heading: string, level: 1 | 2, pack: RulePack, list: readonly CodeRow[], paragraphs: string[]): Section => ({
  heading,
  level,
  ...(level === 1 ? { pageBreak: true } : {}),
  paragraphs: [...paragraphs, tally(list), ...(pack.note ? [pack.note] : []), `Sources: ${[...new Set(pack.rules.map((r) => r.sourceUrl))].join(' ')}`],
  table: {
    columns: [{ key: 's', label: 'Section', kind: 'text', width: 11 }, { key: 'r', label: 'Rule', kind: 'text', width: 42 }, { key: 'm', label: 'In this design', kind: 'text', width: 40 }, { key: 'o', label: 'Result', kind: 'text', width: 18 }, { key: 'v', label: 'Rule text', kind: 'text', width: 22 }],
    rows: rows(list),
  },
});

/** what the owner wrote down about local changes to the code, said as theirs and never applied by itself */
export function localCode(d: Design): string {
  const c = d.conditions?.localCode;
  const said = String(c?.value ?? '').trim();
  return said ? `Local changes to the code, as entered for this project${c!.reference ? ` (${c!.reference})` : ''}: ${said.replace(/\.$/, '')}. They are not applied to the results below: compare them.` : 'Local changes to the code are not included and none are written down: ask the building department.';
}

export function checkSections(d: Design, takeoff: Pick<TakeoffV2, 'records'>, c: PlanChecks): Section[] {
  const out: Section[] = [];
  if (c.plan) {
    out.push(items('Plan check: will it work as drawn?', PLAN_CHECK_NOTICE, planCheck(d)));
    out.push({
      heading: 'Fire and life safety, subject by subject',
      level: 2,
      paragraphs: ['What is drawn or entered for each subject and what is not known. “Nothing stands out” is no pass: this is no code check and no approval. The building department and the designer decide.'],
      table: { columns: [{ key: 's', label: 'Subject', kind: 'text', width: 26 }, { key: 'r', label: 'State', kind: 'text', width: 20 }, { key: 'f', label: 'Found', kind: 'text', width: 50 }, { key: 'm', label: 'Missing', kind: 'text', width: 50 }], rows: fireScreen(d).map((x) => [x.subject, FIRE_WORDS[x.state], x.found.join(' ') || '—', x.missing.join('; ') || '—']) },
    });
  }
  if (c.structure) {
    out.push({
      heading: 'For engineers, trades and makers, by discipline',
      pageBreak: true,
      paragraphs: [REVIEW_NOTICE],
      table: {
        columns: [{ key: 'g', label: 'Discipline', kind: 'text', width: 24 }, { key: 's', label: 'State', kind: 'text', width: 24 }, { key: 'q', label: 'Open questions', kind: 'text', width: 12 }, { key: 'd', label: 'Documents: who, date, revision, what it says', kind: 'text', width: 84 }],
        rows: reviewDesks(d).map((k) => [k.label, REVIEW_WORDS[k.state], String(k.questions.length), k.records.map(({ r, current }) => `${r.title}, ${REVIEW_KINDS[r.kind].toLowerCase()}: ${r.by}, ${r.date}${r.revision ? `, revision ${r.revision}` : ''}. ${REVIEW_SAYS[r.says]}${current ? '' : '; the design has changed since'}.`).join(' ') || '—']),
      },
    });
    out.push(items('Structural check', STRUCTURE_CHECK_NOTICE, structureCheck(d, takeoff)));
    out.push(codeSection('Compared with the model code’s limits for containers', 2, CONTAINER_PACK, codeCheck(d, CONTAINER_PACK, c.code?.reviews), []));
  }
  if (c.code) {
    const pack = editionFor(c.code.permitDate);
    const at = placeProfile(d, c.code.permitDate);
    out.push({
      heading: 'Who decides at this place, and what has to be known',
      pageBreak: true,
      paragraphs: [at.text, `Official pages, read on ${PROFILE_READ}: ${[...new Map(at.rows.flatMap((r) => (r.link ? [[r.link.url, r.link] as const] : []))).values()].map((l) => `${l.title}, ${l.url}`).join('; ')}.`],
      table: {
        columns: [{ key: 't', label: 'Subject', kind: 'text', width: 26 }, { key: 's', label: 'State', kind: 'text', width: 20 }, { key: 'v', label: 'Entered', kind: 'text', width: 24 }, { key: 'w', label: 'Why', kind: 'text', width: 40 }, { key: 'a', label: 'From whom', kind: 'text', width: 34 }],
        rows: at.rows.map((r) => [r.topic, PROFILE_WORDS[r.state], r.value || '—', r.why, r.ask]),
      },
    });
    out.push(codeSection(`Code check: ${packTitle(pack)}`, 1, pack, codeCheck(d, pack, c.code.reviews), [CODE_CHECK_NOTICE, `For one- and two-family homes in Florida, with a permit application dated ${c.code.permitDate}. ${localCode(d)} Only the sections listed were looked at.`, ...(otherState(d) ? [`This home is to stand in ${otherState(d)}, and these are Florida’s rules: the code there may ask for something else. Take them as a hint and ask the building department.`] : []), ...(packApplies(d, pack) ? [] : [`This home has ${storiesOf(d)} stories with containers. The residential code is for up to ${RESIDENTIAL_STORIES}: a taller home follows the building code, which is not in this program, so no rule below is applied.`]), 'A rule gives a result only after a person has compared its text with the source. The others show what the design measures, for you to compare.']));
  }
  return out;
}
