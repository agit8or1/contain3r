/**
 * Auto-Correct All (directive 2026-12-27, phase 3): one corrected copy of a design, made one checked step
 * at a time. Every step must take its finding away without a new problem (correct.ts), so the list only
 * gets shorter and the work always ends; what cannot be corrected stays in the list with the reason.
 * The caller shows the steps, leaves out the ones not wanted, and applies the result as one edit.
 */
import { CommandError, type Mutation } from '@contain3r/editor-core';
import { inText, MAX_CORRECTIONS, type CorrectionRecord, type Design, type Entity } from '@contain3r/model/v4';
import { changesBetween, corrections, crowding, newProblems, type CorrectionOptions, type Miss, type Proposal } from './correct.js';
import { countChanges, homeCounts, lockedChanges, stateOf } from './counts.js';
import { designFacts } from './facts.js';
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
  /** nobody is asked in this run: no bed is changed for a smaller one or taken away, whatever else is allowed */
  keepBeds?: boolean;
  /** no new door or window is cut into a container: where nobody is asked, a home without a way in has to fail, not to be cut open */
  keepShell?: boolean;
  /** false: one correction at a time, without looking for several that only work together */
  together?: boolean;
}

/** what others depend on comes first: containers, then walls and openings, then items, then the systems laid out around them */
const ORDER: readonly FindingCategory[] = ['layout', 'openings', 'access', 'fixtures', 'furniture', 'rooms', 'trades', 'plumbing', 'hvac', 'electrical', 'structure', 'foundation'];
const MAX_STEPS = 200;
/** of what works only together with further corrections: ways followed for one finding, and in the whole of a run */
const WAYS = 4;
const WAYS_ALL = 24;

/** a wall that no longer closes its room goes back before anything is moved, added or opened because of it */
const WALLS_FIRST = new Set(['rooms.toilet-without-a-room-of-its-own', 'rooms.reached-only-through-another-bedroom-or-a-bathroom', 'intent.bathrooms', 'intent.bedrooms']);

/** A home with nothing electrical gets that first: its layout brings the bathroom fans, and is named for what it answers. */
const rank = (x: Finding) => (WALLS_FIRST.has(x.rule) ? -1 : x.rule === 'electrical.none' ? ORDER.indexOf('hvac') - 0.5 : ORDER.indexOf(x.category));

/** one yes for one change: what another offer solves as well is not asked again */
const distinct = (offers: readonly CorrectionStep[]) => offers.filter((q, i) => !offers.some((o, j) => j < i && o.proposal.resolves.includes(q.finding.id)));

/**
 * A correction that causes something else, followed by the corrections of that: taken together when in the end the
 * finding is gone, nothing is wrong that was not before, and the home has the rooms and beds it had.
 */
function* followed(cur: Design, x: Finding, now: readonly Finding[], miss: Miss, o: CorrectAllOptions): Generator<string, Proposal | null> {
  const f = designFacts(cur);
  const { only: _o, category: _c, exclude: _e, accept: _a, misses: _m, ...rest } = o;
  void [_o, _c, _e, _a, _m];
  const at = findings(miss.next, { ...rest, facts: undefined, trial: true });
  const bad = newProblems(now, at);
  const plan = yield* correcting(miss.next, { ...rest, only: new Set(bad.map((b) => b.id)), together: false, walls: false });
  const { next, after, steps } = plan;
  if (after.some((a) => a.id === x.id) || newProblems(now, after).length || crowding(f, next)) return null;
  const [had, has] = [homeCounts(f), homeCounts(designFacts(next))];
  const asks = miss.asks || steps.some((q) => q.proposal.asks);
  const differ = countChanges(had, has);
  if (lockedChanges(had, has).length || (differ.length && !asks)) return null;
  const gone = now.filter((b) => b.id !== x.id && ['critical', 'warning', 'missing'].includes(b.severity) && !after.some((a) => a.id === b.id));
  return {
    id: `T-${[miss.label, ...steps.map((q) => q.proposal.id)].join('-').replace(/[^A-Za-z0-9-]+/g, '_').slice(0, 80)}`,
    label: [miss.label, ...steps.map((q) => q.proposal.label.charAt(0).toLowerCase() + q.proposal.label.slice(1))].join(', and '),
    next,
    base: cur,
    changes: changesBetween(cur, next, f),
    resolves: [x.id, ...gone.map((g) => g.id)],
    leaves: after.filter((a) => a.category === x.category && a.severity !== 'info').map((a) => a.id),
    measured: null,
    affects: [...new Set([...miss.affects, ...differ, ...steps.flatMap((q) => q.proposal.affects)])],
    after,
    asks,
  };
}

const BED_SIZE = ['bedTwin', 'bedFull', 'bedQueen', 'bedKing'];
/** whether a bed of the first design is smaller in the second, or gone */
export const smallerBeds = (a: Design, b: Design): boolean =>
  Object.values(a.entities).some((e) => {
    if (e.kind !== 'furniture' || !BED_SIZE.includes(e.type)) return false;
    const n = b.entities[e.id];
    return n?.kind !== 'furniture' || BED_SIZE.indexOf(n.type) < BED_SIZE.indexOf(e.type);
  });

/** whether the second design has an opening in a container's own wall that the first has not */
export const newCuts = (a: Design, b: Design): boolean =>
  Object.values(b.entities).some((e) => e.kind === 'opening' && !a.entities[e.id] && b.entities[e.hostId ?? '']?.kind === 'container');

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
  // a room that changes on the way gives its findings new ids: what was left out stays so by what it says
  const said = (x: Finding) => `${x.rule}|${x.text}`;
  const leftOut = new Set(excluded.map(said));
  const isOut = (x: Finding): boolean => {
    if (!o.exclude?.size) return false;
    if (!o.exclude.has(x.id)) return leftOut.has(said(x));
    if (!excluded.some((e) => e.id === x.id)) {
      excluded.push(x);
      leftOut.add(said(x));
    }
    return true;
  };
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
  /** what was looked at for corrections that only work together, in the design as it is now */
  const joined = new Set<string>();
  let ways = 0;
  const yes = (q: Proposal, id: string) => !(o.keepBeds && smallerBeds(cur, q.next)) && !(o.keepShell && newCuts(cur, q.next)) && (o.allowAsks || !!o.accept?.has(id) || !q.asks) && !excluded.some((e) => q.resolves.includes(e.id));
  /** what no single correction solves: one that causes something else, with the correction of that */
  function* together(x: Finding): Generator<string, boolean> {
    const offered = offers.get(x.id);
    if (o.together === false || ways >= WAYS_ALL || joined.has(x.id) || (offered && !yes(offered.proposal, x.id))) return false;
    joined.add(x.id);
    yield x.text;
    const misses: Miss[] = [];
    let p = corrections(cur, x, { ...opts, misses, walls: !o.sameRooms, enough: (q) => yes(q, x.id) }, now).proposals.find((q) => !excluded.some((e) => q.resolves.includes(e.id))) ?? null;
    for (const m of p ? [] : misses.sort((a, b) => Number(a.asks) - Number(b.asks) || a.bad.length - b.bad.length).slice(0, WAYS)) {
      ways++;
      const q = yield* followed(cur, x, now, m, opts);
      if (!q || excluded.some((e) => q.resolves.includes(e.id))) continue;
      if (!p || (p.asks && !q.asks)) p = q;
      if (yes(p, x.id)) break;
    }
    if (!p) return false;
    if (!yes(p, x.id)) {
      offers.set(x.id, { finding: x, proposal: p });
      failed.set(x.id, `Needs your choice: ${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}.`);
      return false;
    }
    const state = stateOf(p.next);
    if (states.has(state)) return false;
    states.add(state);
    steps.push({ finding: x, proposal: p });
    cur = p.next;
    now = findings(cur, { ...opts, trial: true });
    joined.clear();
    return true;
  }
  for (let n = 0; n < MAX_STEPS; n++) {
    const out = new Set(now.filter(isOut).map((x) => x.id));
    const next = now
      .filter((x) => !failed.has(x.id) && !out.has(x.id) && rules.has(x.rule) && canCorrect(x.rule) && !['professional', 'info'].includes(x.severity) && (wanted(x) || !before.some((b) => b.id === x.id)))
      .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
    if (!next) {
      // something may fit now that did not before: what failed gets one more try after the last change
      if (steps.length === retried || !failed.size) {
        if (o.together !== false) {
          let took = false;
          for (const x of now.filter((q) => failed.has(q.id) && ['critical', 'warning'].includes(q.severity)).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))) if ((took = yield* together(x))) break;
          if (took) continue;
        }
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
    const enough = (q: Proposal) => yes(q, next.id);
    const r = corrections(cur, next, { ...opts, enough }, now);
    const p = r.proposals.find(enough);
    if (!p) {
      const asks = r.proposals.find((q) => q.asks && !excluded.some((e) => q.resolves.includes(e.id)));
      if (asks) offers.set(next.id, { finding: next, proposal: asks });
      failed.set(next.id, r.reason ?? (r.proposals.some((q) => q.asks) ? `Needs your choice: ${inText(r.proposals.find((q) => q.asks)!.label)}.` : 'Correcting it would also change something you left out.'));
      if (WALLS_FIRST.has(next.rule)) yield* together(next);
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
    now = findings(cur, { ...opts, trial: true });
  }
  // the advice on ways, left out between the steps, belongs to the result
  if (steps.length) now = findings(cur, opts);
  // the whole against the start once more: steps are checked one by one, the result as one edit
  if (newProblems(before, now).length) return { base: d, next: d, before, after: before, steps: [], excluded, offers: [], ended, stays: before.map((finding) => ({ finding, reason: 'The corrections together would cause another problem. Correct them one at a time.' })) };
  const stays = now.map((finding) => ({ finding, reason: failed.get(finding.id) ?? (isOut(finding) ? 'Left out by you.' : (corrections(cur, finding, { ...opts, max: 0 }, now).reason ?? 'Not looked at in this run.')) }));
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
