/** Whether a change causes something new that has to be looked at: how often each rule finds something, before and after. */
import type { Design } from '@contain3r/model/v4';
import { findings, type Finding } from './findings.js';

const HARD: ReadonlySet<Finding['severity']> = new Set<Finding['severity']>(['critical', 'warning', 'missing']);

export type RuleCounts = ReadonlyMap<string, number>;
const hard = (d: Design) => findings(d).filter((x) => HARD.has(x.severity));
export function ruleCounts(d: Design, found = hard(d)): RuleCounts {
  const n = new Map<string, number>();
  for (const x of found) n.set(x.rule, (n.get(x.rule) ?? 0) + 1);
  return n;
}
/** What a design has more of than before; empty when it is no worse. */
export function newlyFound(before: RuleCounts, next: Design): Finding[] {
  const found = hard(next);
  const now = ruleCounts(next, found);
  return found.filter((x) => now.get(x.rule)! > (before.get(x.rule) ?? 0));
}
