/**
 * What is left to engineers, trades and makers, by discipline, beside the documents recorded for it (cost directive, section
 * 58). An open question stays open when a document is recorded: the program does not read documents, and a person decides.
 */
import { REVIEW_GROUPS, REVIEW_GROUP_IDS, reviewCurrent, type Design, type ReviewGroup, type ReviewRecord } from '@contain3r/model/v4';
import { findings, type Finding, type FindingCategory } from './findings.js';
import { forProfessionals } from './engineer-questions.js';

const OF: Readonly<Record<FindingCategory, ReviewGroup>> = {
  layout: 'architectural', openings: 'architectural', access: 'architectural', furniture: 'architectural', fixtures: 'plumbing', rooms: 'architectural', living: 'architectural',
  electrical: 'electrical', plumbing: 'plumbing', hvac: 'mechanical', service: 'mechanical', envelope: 'energy', light: 'architectural', trades: 'structural', structure: 'structural', foundation: 'foundation',
};
export const reviewGroupOf = (x: Pick<Finding, 'category' | 'rule'>): ReviewGroup =>
  x.rule.startsWith('site.') || x.rule.startsWith('lot.') ? 'civil' : /drain(age)?|rain/.test(x.rule) && x.category === 'envelope' ? 'drainage' : OF[x.category];
export type ReviewState = 'none' | 'open' | 'changed' | 'asks' | 'recorded';
export const REVIEW_WORDS: Readonly<Record<ReviewState, string>> = {
  none: 'Nothing recorded, no question found', open: 'No document yet', changed: 'The design has changed since', asks: 'A document asks for changes', recorded: 'Documents recorded for the design as it is',
};
export interface ReviewDesk { group: ReviewGroup; label: string; state: ReviewState; questions: Finding[]; records: { r: ReviewRecord; current: boolean }[] }
export function reviewDesks(d: Design, list: readonly Finding[] = findings(d)): ReviewDesk[] {
  const asked = forProfessionals(list);
  return REVIEW_GROUP_IDS.map((group): ReviewDesk => {
    const questions = asked.filter((x) => reviewGroupOf(x) === group);
    const records = (d.reviews ?? []).filter((r) => r.group === group).map((r) => ({ r, current: reviewCurrent(d, r) })).sort((a, b) => (a.r.date < b.r.date ? 1 : a.r.date > b.r.date ? -1 : a.r.id < b.r.id ? -1 : 1));
    const counts = records.filter((x) => x.r.says !== 'note');
    const state: ReviewState = !counts.length ? (questions.length ? 'open' : 'none') : counts.some((x) => x.current && x.r.says === 'changes') ? 'asks' : counts.some((x) => !x.current) ? 'changed' : 'recorded';
    return { group, label: REVIEW_GROUPS[group], state, questions, records };
  });
}
export const REVIEW_NOTICE = 'A document is the record of the person named on it, for the design on the day it was recorded. It settles nothing in another discipline, and no document here approves the whole project.';
