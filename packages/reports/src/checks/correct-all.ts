/**
 * Auto-Correct All (directive 2026-12-27, phase 3): one corrected copy of a design, made one checked step
 * at a time. Every step must take its finding away without a new problem (correct.ts), so the list only
 * gets shorter and the work always ends; what cannot be corrected stays in the list with the reason.
 * The caller shows the steps, leaves out the ones not wanted, and applies the result as one edit.
 */
import { CommandError, type Mutation } from '@contain3r/editor-core';
import { MAX_CORRECTIONS, type CorrectionRecord, type Design, type Entity } from '@contain3r/model/v4';
import { corrections, newProblems, type CorrectionOptions, type Proposal } from './correct.js';
import { stateOf } from './counts.js';
import { canCorrect, findings, type Finding, type FindingCategory } from './findings.js';

export interface CorrectionStep {
  finding: Finding;
  proposal: Proposal;
}
export interface CorrectionPlan {
  base: Design;
  next: Design;
  before: Finding[];
  after: Finding[];
  steps: CorrectionStep[];
  /** corrections left out on request: their findings stay */
  excluded: Finding[];
  /** corrections that change something the owner decides: shown, and made only when accepted */
  offers: CorrectionStep[];
  /** all: nothing more can be corrected. repeat: a design came back that was there before. limit: too many steps */
  ended: 'all' | 'repeat' | 'limit';
  /** what stays and could not be corrected, with why */
  stays: { finding: Finding; reason: string }[];
}
export interface CorrectAllOptions extends CorrectionOptions {
  /** findings to leave as they are, by id */
  exclude?: ReadonlySet<string>;
  /** only these findings, or only this kind */
  only?: ReadonlySet<string>;
  category?: FindingCategory;
  /** also use corrections that replace or resize something; without it they are left for the owner */
  allowAsks?: boolean;
  /** the same for these findings only, by id: the owner said yes to them */
  accept?: ReadonlySet<string>;
}

/** what others depend on comes first: containers, then walls and openings, then items, then the systems laid out around them */
const ORDER: readonly FindingCategory[] = ['layout', 'openings', 'access', 'fixtures', 'furniture', 'rooms', 'trades', 'plumbing', 'hvac', 'electrical', 'structure', 'foundation'];
const MAX_STEPS = 200;

/** A home with nothing electrical gets that first: its layout brings the bathroom fans, and is named for what it answers. */
const rank = (x: Finding) => (x.rule === 'electrical.none' ? ORDER.indexOf('hvac') - 0.5 : ORDER.indexOf(x.category));

/** one yes for one change: what another offer solves as well is not asked again */
const distinct = (offers: readonly CorrectionStep[]) => offers.filter((q, i) => !offers.some((o, j) => j < i && o.proposal.resolves.includes(q.finding.id)));

/** The whole of it at once. */
export function correctAll(d: Design, o: CorrectAllOptions = {}): CorrectionPlan {
  const run = correcting(d, o);
  for (;;) {
    const r = run.next();
    if (r.done) return r.value;
  }
}

/** The same in pieces: it says what it is working on, so a page can stay awake and stop it. */
export function* correcting(d: Design, o: CorrectAllOptions = {}): Generator<string, CorrectionPlan> {
  const opts: CorrectionOptions = { ...o, max: 3, tried: new Map() };
  delete opts.facts;
  const before = findings(d, opts);
  const wanted = (x: Finding) => (!o.only || o.only.has(x.id)) && (!o.category || x.category === o.category);
  const excluded = before.filter((x) => wanted(x) && o.exclude?.has(x.id));
  const steps: CorrectionStep[] = [];
  const failed = new Map<string, string>();
  const offers = new Map<string, CorrectionStep>();
  const states = new Set([stateOf(d)]);
  let ended: CorrectionPlan['ended'] = 'limit';
  // findings that come up in place of one that was asked for (“no light in A” after “no light in A and B”)
  const rules = new Set(before.filter((x) => wanted(x) && !o.exclude?.has(x.id)).map((x) => x.rule));
  let cur = d;
  let now = before;
  /** how many steps there were when what failed was last tried again */
  let retried = 0;
  for (let n = 0; n < MAX_STEPS; n++) {
    const next = now
      .filter((x) => !failed.has(x.id) && !o.exclude?.has(x.id) && rules.has(x.rule) && canCorrect(x.rule) && !['professional', 'info'].includes(x.severity) && (wanted(x) || !before.some((b) => b.id === x.id)))
      .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
    if (!next) {
      // something may fit now that did not before: what failed gets one more try after the last change
      if (steps.length === retried || !failed.size) {
        ended = 'all';
        break;
      }
      retried = steps.length;
      failed.clear();
      offers.clear();
      continue;
    }
    yield next.text;
    // a correction may not take away a finding the owner wants left alone
    const enough = (q: Proposal) => (o.allowAsks || !!o.accept?.has(next.id) || !q.asks) && !excluded.some((e) => q.resolves.includes(e.id));
    const r = corrections(cur, next, { ...opts, enough }, now);
    const p = r.proposals.find(enough);
    if (!p) {
      const asks = r.proposals.find((q) => q.asks && !excluded.some((e) => q.resolves.includes(e.id)));
      if (asks) offers.set(next.id, { finding: next, proposal: asks });
      failed.set(next.id, r.reason ?? (r.proposals.some((q) => q.asks) ? `Needs your choice: ${r.proposals.find((q) => q.asks)!.label.toLowerCase()}.` : 'Correcting it would also change something you left out.'));
      continue;
    }
    // two rules that undo each other would go on for ever
    const state = stateOf(p.next);
    if (states.has(state)) {
      ended = 'repeat';
      failed.set(next.id, 'Correcting it leads back to a design that was there before: two things here want the opposite. Choose one yourself.');
      break;
    }
    states.add(state);
    steps.push({ finding: next, proposal: p });
    cur = p.next;
    now = findings(cur, opts);
  }
  // the whole against the start once more: steps are checked one by one, the result as one edit
  if (newProblems(before, now).length) return { base: d, next: d, before, after: before, steps: [], excluded, offers: [], ended, stays: before.map((finding) => ({ finding, reason: 'The corrections together would cause another problem. Correct them one at a time.' })) };
  const stays = now.map((finding) => ({ finding, reason: failed.get(finding.id) ?? (o.exclude?.has(finding.id) ? 'Left out by you.' : (corrections(cur, finding, { ...opts, max: 0 }, now).reason ?? 'Not looked at in this run.')) }));
  return { base: d, next: cur, before, after: now, steps, excluded, offers: distinct([...offers.values()].filter((q) => now.some((x) => x.id === q.finding.id))), ended, stays };
}

/**
 * The edit that turns the design a proposal was made from into the proposed one, as a single step.
 * Refused when any part it touches has changed since: an old preview never overwrites newer work.
 */
/** One correction of the history taken back, as one step that can itself be undone. */
export function undoCorrection(base: Design, index: number, next: Design): Mutation {
  const r = base.corrections![index]!;
  return {
    label: `Take back: ${r.label}`,
    recipe: (d) => {
      for (const { id } of r.undo ?? []) {
        const e = next.entities[id];
        if (e) d.entities[id] = structuredClone(e) as (typeof d.entities)[string];
        else delete d.entities[id];
      }
      d.corrections = (d.corrections ?? []).filter((_, i) => i !== index);
    },
  };
}
export function applyCorrection(base: Design, next: Design, label: string, records: readonly CorrectionRecord[] = []): Mutation {
  return {
    label,
    recipe: (d) => {
      const ids = new Set([...Object.keys(base.entities), ...Object.keys(next.entities)].filter((id) => base.entities[id] !== next.entities[id]));
      const same = (a: Entity | undefined, b: Entity | undefined) => JSON.stringify(a) === JSON.stringify(b);
      for (const id of ids) if (!same(d.entities[id] as Entity | undefined, base.entities[id])) throw new CommandError('The design has changed since this correction was worked out. Check it again.');
      for (const id of ids) {
        const e = next.entities[id];
        if (!e) delete d.entities[id];
        else if (!same(base.entities[id], e)) d.entities[id] = structuredClone(e) as (typeof d.entities)[string];
      }
      // a new room brings its name and use; a wish for a number of containers grows with one that is added
      for (const key of new Set([...Object.keys(base.spaces), ...Object.keys(next.spaces)])) {
        if (JSON.stringify(base.spaces[key]) === JSON.stringify(next.spaces[key])) continue;
        if (!next.spaces[key]) delete d.spaces[key];
        else d.spaces[key] = structuredClone(next.spaces[key]!);
      }
      const want = next.intent?.needs.containers;
      if (want && d.intent && JSON.stringify(want) !== JSON.stringify(base.intent?.needs.containers)) d.intent.needs.containers = structuredClone(want);
      if (records.length) d.corrections = [...(d.corrections ?? []), ...records].slice(-MAX_CORRECTIONS);
    },
  };
}
