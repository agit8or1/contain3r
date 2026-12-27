/**
 * The one way a home made by the program (a sample, the design wizard, any later template) is finished
 * before anyone sees it: its systems are laid out, it is checked like every other design, what can be
 * corrected is corrected, and it is checked again (directive 2026-12-27, phases 4 and 21). Designs people
 * drew are never put through this: theirs are corrected only when they ask (correct-all.ts).
 */
import type { Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { correctAll } from './correct-all.js';
import { canCorrect, findings, type Finding } from './findings.js';

export interface HomeSystems {
  electrical: boolean;
  hvac: boolean;
}
export interface FinishedHome {
  design: Design;
  /** what was corrected on the way, in words */
  corrected: string[];
  /** what still does not work or should be looked at; empty for a home without an avoidable problem */
  left: Finding[];
}
const HARD: ReadonlySet<Finding['severity']> = new Set<Finding['severity']>(['critical', 'warning', 'missing']);

export function finishHome(d: Design, systems: HomeSystems = { electrical: true, hvac: true }): FinishedHome {
  let design = systems.electrical ? withElectrical(d) : d;
  if (systems.hvac) design = withHvac(design);
  // a system left out on purpose is not put back
  const unwanted = (x: Finding) => (!systems.electrical && (x.category === 'electrical' || x.rule === 'hvac.airless' || x.rule === 'hvac.no-fan')) || (!systems.hvac && (x.category === 'hvac' || x.rule === 'plumbing.no-heater'));
  const found = findings(design).filter((x) => HARD.has(x.severity));
  const want = found.filter((x) => canCorrect(x.rule) && !unwanted(x));
  if (!want.length) return { design, corrected: [], left: found };
  // nobody has chosen anything in this home yet, so another door or a smaller basin takes nothing away
  const plan = correctAll(design, { allowAsks: true, exclude: new Set(found.filter(unwanted).map((x) => x.id)) });
  design = plan.next;
  return { design, corrected: plan.steps.map((s) => s.proposal.label), left: plan.after.filter((x) => HARD.has(x.severity)) };
}
