/**
 * Checking and correcting a design (directive 2026-12-27, phases 1–3 and 17), in the Checks tab. Every
 * problem with its own buttons; a correction is tried on the design first (red where things were, green
 * where they would be, the cost beside it) and kept only when it is applied. In the on-demand dialogs script.
 */
import { ReviewsPanel } from './ReviewsPanel';
import { AskedFor } from './AskedFor';
import { GettingAbout } from './GettingAbout';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  changeSummary,
  changedIds, dependents,
  CORRECTION_CLASSES,
  CORRECTION_PREFERENCES,
  EXTRA_ROOM_MM,
  engineerQuestions,
  reviewDesks,
  forProfessionals,
  feasibility,
  FEASIBILITY_NOTICE,
  FEASIBILITY_STATES,
  FEASIBILITY_STEPS,
  type FeasibilityRow,
  FINDING_CATEGORIES,
  FINDING_SEVERITY,
  STATEMENTS,
  CUT_WALL,
  canCorrect,
  ruleFacts,
  statementOf,
  tiedTo,
  isAdvice,
  CORRECTION_STATUS,
  correctionRecord,
  type CorrectAllOptions,
  type CorrectionPlan,
  type CorrectionPreference,
  type CorrectionResult,
  type RedesignResult,
  type CostDifference,
  healthChange,
  type DesignCheck,
  type HealthAreaId,
  type Finding,
  type FindingCategory,
  type WalkingRoutes, type FireItem, type WiringSketch,
  DELIVERY_STATES,
  type DeliveryRow,
  type FindingSeverity,
  type Proposal,
  type RuleReview,
  SUBJECTS,
  SUBJECT_IDS,
  subjectOf,
  type Subject,
  closedIssues,
  issueCount,
  issueView,
} from '@contain3r/reports';
import { clearProductSelection, saveSnapshot, setAdviceQuiet, setOutdoorRoutes } from '@contain3r/editor-core';
import { ISSUE_STATES, containerLabel, formatArea, issueNow, formatLength, type CorrectionRecord, type Design } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import type { Room } from '@contain3r/geometry';
import { loadReviews } from './BuildPlansContent';
import { AreaStates } from './AreaStates';
import { HealthGrid } from './HealthGrid';
import { FloorSketch } from './WizardSketch';
import { ChangeIn3D, changedPart } from './PlansIn3D';
import { download, safeFileName } from '../format';
import { wordsFor } from '../findingWords';
import { READERS, isReader, type Reader } from '../steps';
import { goToSection } from './goto';
import { useEditor, useStore, useUi } from './hooks';
import { IssueNote } from './IssueNote';
import { LastPlansNote } from './LastPlansNote';
import { SpaceUseSection } from './SpaceUse';
import { fmtQty } from './Takeoff';

type Reviews = Record<string, RuleReview>;
export interface DesignCheckActions {
  check(reviews: Reviews): Promise<DesignCheck>;
  correct(x: Finding, wish: { prefer: CorrectionPreference; marginMm?: number }, before: readonly Finding[], reviews: Reviews): Promise<CorrectionResult>;
  /** other layouts of some rooms; null when it was stopped */
  redesign(rooms: readonly string[], wish: { prefer: CorrectionPreference; marginMm?: number; grow?: boolean }, before: readonly Finding[], reviews: Reviews, step: (text: string) => void, stopped: () => boolean): Promise<RedesignResult | null>;
  /** null when it was stopped */
  correctAll(o: CorrectAllOptions, reviews: Reviews, step: (text: string) => void, stopped: () => boolean): Promise<CorrectionPlan | null>;
  cost(base: Design, next: Design): Promise<CostDifference>;
  /** select, zoom to and mark what a finding is about, in the plan and in 3D */
  show(x: Finding): Promise<void>;
  /** draw the ways people walk from where they sleep, and list them */
  routes(): Promise<Omit<WalkingRoutes, 'overlay'>>;
  /** draw the circuits as they could run over the ceiling, and list them */
  wiring(): Promise<Omit<WiringSketch, 'overlay'>>;
  /** fire and life safety, subject by subject */
  fire(): Promise<FireItem[]>;
  deliveries(step: (what: string) => void, stopped: () => boolean): Promise<DeliveryRow[] | null>;
  /** try a corrected design; what stands in the way, or null */
  preview(base: Design, next: Design, label: string, records: readonly CorrectionRecord[]): Promise<string | null>;
  /** take one correction of the history back; what stands in the way, or null */
  takeBack(index: number): Promise<string | null>;
  clear(): void;
}

const FILTERS = { all: 'Everything', fixable: 'Can be corrected', critical: 'Will not work', warning: 'Worth a look', missing: 'Missing information', professional: 'Needs a professional', info: 'For information', noted: 'With a note', resolved: 'Resolved' } as const;
type Filter = keyof typeof FILTERS;
const GROUPS = { system: 'System', room: 'Room', container: 'Container', level: 'Floor' } as const;
type Group = keyof typeof GROUPS;

/** one correction on trial */
interface Trying {
  /** the design on screen while it is tried */
  doc: Design;
  base: Design;
  finding: Finding | null;
  proposals: Proposal[];
  at: number;
  all: CorrectionPlan | null;
  cost: CostDifference;
}
interface Session {
  check: DesignCheck | null;
  busy: string | null;
  said: { text: string; bad?: boolean } | null;
  trying: Trying | null;
  /** options of the list being tried, to work it out again when one is left out */
  all: CorrectAllOptions;
  selected: ReadonlySet<string>;
  /** why a finding has no correction, by its name */
  reasons: Readonly<Record<string, string>>;
  open: ReadonlySet<string>;
  filter: Filter;
  /** only one room, container or floor: “room:key” */
  place: string;
  /** found by an earlier check since the page was opened, and gone now; `of`: the design they belong to */
  resolved: { of: string; list: Finding[] };
  /** the part of the design health whose findings are listed */
  part: HealthAreaId | null;
  /** only findings about this */
  subject: Subject | null;
  group: Group;
  prefer: CorrectionPreference;
  /** extra room at a toilet beyond the minimum, mm; null: what goes with the preference */
  margin: number | null;
  /** the area chosen for a redesign */
  area: { id: string; of: string } | null;
  /** the ways that are drawn, and the design they were worked out for */
  routes: ({ doc: Design } & Omit<WalkingRoutes, 'overlay'>) | null;
  wiring: ({ doc: Design } & Omit<WiringSketch, 'overlay'>) | null;
  fire: { doc: Design; items: FireItem[] } | null;
  deliveries: { doc: Design; rows: DeliveryRow[] } | null;
  building?: { doc: Design; rows: FeasibilityRow[] } | null;
  /** asked for from another dialog */
  request: 'check' | 'all' | null;
}
const FIRE_ORDER: readonly FireItem['state'][] = ['look', 'open', 'seen', 'none'];
const FIRE_LABELS: Readonly<Record<FireItem['state'], string>> = { look: 'Look at this first', open: 'Information missing', seen: 'Nothing stands out', none: 'Not in the design' };
let session: Session = { check: null, busy: null, said: null, trying: null, all: {}, selected: new Set(), reasons: {}, open: new Set(), filter: 'all', place: '', resolved: { of: '', list: [] }, part: null, subject: null, group: 'system', prefer: 'balanced', margin: null, area: null, routes: null, wiring: null, fire: null, deliveries: null, request: null };
const listeners = new Set<() => void>();
/** kept while the page is open: the panel closes and opens without losing its list */
const set = (p: Partial<Session>) => {
  session = { ...session, ...p };
  for (const f of listeners) f();
};
const wish = () => ({ prefer: session.prefer, ...(session.margin !== null ? { marginMm: session.margin } : {}) });
const useSession = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => session);

/** What the last check since the page was opened found, for the list of steps; null without one of this project. */
export function checkState(doc: Design): { current: boolean; critical: number; warning: number; fixable: number } | null {
  const c = session.check;
  if (!c || c.doc.id !== doc.id) return null;
  const of = (s: FindingSeverity) => c.findings.filter((x) => x.severity === s).length;
  return { current: c.doc === doc, critical: of('critical'), warning: of('warning'), fixable: c.findings.filter(fixable).length };
}
/** Open the Checks tab and start there; from the Build plans dialog. */
export function openDesignCheck(ed: ReturnType<typeof useEditor>, request: 'check' | 'all') {
  set({ request });
  ed.setSettings({ rightOff: false });
  ed.setUi({ panelAsked: ed.ui.panelAsked + 1 });
  ed.setUi({ modal: null });
  requestAnimationFrame(() => document.getElementById('rtab-checks')?.click());
}

/** what can be redesigned: the rooms of what is selected, then each room, container of several rooms, and floor */
function areasOf(doc: Design, derived: { rooms: readonly Room[]; snapRooms: ReadonlyMap<string, { name: string }> }, selection: ReadonlySet<string>): { id: string; label: string; rooms: string[] }[] {
  const items = Object.values(doc.entities).filter((e) => e.kind === 'furniture');
  const inside = (r: Room, p: { levelId: string; cx: number; cy: number }) => p.levelId === r.levelId && r.rects.some((q) => p.cx > q.minX && p.cx < q.maxX && p.cy > q.minY && p.cy < q.maxY);
  const rooms = derived.rooms.filter((r) => items.some((e) => inside(r, e)));
  const name = (r: Room) => derived.snapRooms.get(r.key)?.name || 'Room';
  const out: { id: string; label: string; rooms: string[] }[] = [];
  const picked = rooms.filter((r) => [...selection].some((id) => {
    const e = doc.entities[id];
    return !!e && (e.kind === 'container' ? r.containerIds.includes(id) : 'cx' in e && inside(r, e));
  }));
  if (picked.length) out.push({ id: 'selected', label: `Selected: ${picked.map(name).join(', ')}`, rooms: picked.map((r) => r.key) });
  for (const r of rooms) out.push({ id: r.key, label: name(r), rooms: [r.key] });
  for (const c of Object.values(doc.entities)) {
    if (c.kind !== 'container') continue;
    const mine = rooms.filter((r) => r.containerIds.includes(c.id));
    if (mine.length > 1) out.push({ id: c.id, label: `Rooms in ${containerLabel(c)}: ${mine.map(name).join(', ')}`, rooms: mine.map((r) => r.key) });
  }
  for (const l of doc.levels) {
    const mine = rooms.filter((r) => r.levelId === l.id);
    if (mine.length > 1) out.push({ id: l.id, label: `All rooms on ${l.name}`, rooms: mine.map((r) => r.key) });
  }
  if (new Set(rooms.map((r) => r.levelId)).size > 1) out.push({ id: 'home', label: 'All rooms of the home', rooms: rooms.map((r) => r.key) });
  return out;
}

const CHIP: Readonly<Record<FindingSeverity, string>> = { critical: 'bad', warning: 'partial', missing: 'open', professional: 'partial', info: 'open' };
const HARD: ReadonlySet<FindingSeverity> = new Set<FindingSeverity>(['critical', 'warning', 'missing']);
const fixable = (x: Finding) => HARD.has(x.severity) && canCorrect(x.rule);
const money = (c: number) => (c === 0 ? 'no change' : `${c > 0 ? '+' : '−'}$${Math.round(Math.abs(c) / 100).toLocaleString('en-US')}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PREFIX = 'Auto-correct: ';
let stop = false;

export function DesignCheckContent(a: DesignCheckActions) {
  const ed = useEditor();
  const s = useStore();
  const { ui, derived } = useUi();
  const reader: Reader = isReader(ui.settings.reader) ? ui.settings.reader : 'owner';
  const v = useSession();
  const doc = s.doc;
  const units = doc.units;
  const stale = !!v.check && v.check.doc !== (s.trialBase ?? doc);
  const busy = v.busy !== null;
  const trying = v.trying;

  // the trial ended from the cost bar, or another design was opened
  useEffect(() => {
    if (!trying || s.trialBase) return;
    a.clear();
    set({ trying: null });
    if (doc === trying.base) return;
    if (doc.id === trying.base.id) void check();
  }, [s.trialBase, trying]);
  useEffect(() => {
    if (v.check && v.check.doc.id !== doc.id) set({ check: null, selected: new Set(), reasons: {}, said: null });
  }, [doc.id]);
  useEffect(() => {
    // what runs already is finished first: a request is never lost
    if (!v.request || v.busy) return;
    const what = v.request;
    set({ request: null });
    void (what === 'all' ? all({}) : check());
  }, [v.request, v.busy]);

  const run = async (what: string, f: () => Promise<void>) => {
    if (session.busy) return;
    set({ busy: what, said: null });
    try {
      await f();
    } catch (e) {
      set({ said: { text: (e as Error).message, bad: true } });
    } finally {
      set({ busy: null });
    }
  };
  const look = async () => {
    const c = await a.check(loadReviews());
    const was = session.check;
    const same = was?.doc.id === c.doc.id;
    const now = new Set(c.findings.map((x) => x.id));
    // of another design nothing is kept, and what came back is no longer resolved
    const resolved = same ? [...was!.findings, ...(session.resolved.of === c.doc.id ? session.resolved.list : [])].filter((x, i, l) => !now.has(x.id) && l.findIndex((q) => q.id === x.id) === i) : [];
    set({ ...(same ? {} : { place: '', ...(session.filter === 'resolved' ? { filter: 'all' as const } : {}) }), resolved: { of: c.doc.id, list: resolved }, check: c, selected: new Set([...session.selected].filter((id) => c.findings.some((x) => x.id === id))), reasons: {} });
    ed.setUi({ found: { doc: c.doc, list: c.findings.map((x) => ({ text: x.text, ids: x.ids, word: FINDING_SEVERITY[x.severity], tone: x.severity === 'critical' ? 'bad' : x.severity === 'warning' || x.severity === 'missing' ? 'partial' : 'none' })) } });
    return c;
  };
  const check = () => run('Checking…', async () => void (await look()));
  /** from a red area of the plan to its line in the list, where the correction is */
  const toFinding = (id: string) =>
    run('Checking…', async () => {
      await fresh();
      set({ filter: 'all', place: '', part: null });
      let tries = 0;
      const go = () => {
        const li = document.querySelector<HTMLElement>(`[data-finding="${CSS.escape(id)}"]`);
        if (!li) return void (tries++ < 60 && requestAnimationFrame(go));
        for (let q = li.closest('details'); q; q = q.parentElement?.closest('details') ?? null) q.open = true;
        li.scrollIntoView({ block: 'center' });
        li.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
      };
      requestAnimationFrame(go);
    });
  const fresh = async () => (session.check && session.check.doc === ed.store.doc ? session.check : look());

  const tryOne = async (x: Finding, proposals: Proposal[], at: number) => {
    const p = proposals[at]!;
    const cost = await a.cost(p.base, p.next);
    const no = await a.preview(p.base, p.next, PREFIX + p.label, [correctionRecord(x, p, p.label, p.after, cost.cents)]);
    if (no) return set({ said: { text: no, bad: true } });
    set({ trying: { doc: ed.store.doc, base: p.base, finding: x, proposals, at, all: null, cost } });
  };
  const correct = (x: Finding, from = 0) =>
    run('Working out a correction…', async () => {
      if (ed.store.inTrial) return set({ said: { text: 'You are trying other changes. Apply or cancel them first.', bad: true } });
      const c = await fresh();
      const now = c.findings.find((y) => y.id === x.id);
      if (!now) return set({ said: { text: 'This is no longer a problem in the design.' } });
      const r = await a.correct(now, wish(), c.findings, loadReviews());
      if (!r.proposals.length) return set({ reasons: { ...session.reasons, [x.id]: r.reason ?? '' }, open: new Set([...session.open, x.id]) });
      await tryOne(now, r.proposals, Math.min(from, r.proposals.length - 1));
    });
  const redesign = (rooms: readonly string[], grow = false) =>
    run(grow ? 'Looking for a place for a container…' : 'Working out other layouts…', async () => {
      if (ed.store.inTrial) return set({ said: { text: 'You are trying other changes. Apply or cancel them first.', bad: true } });
      stop = false;
      const c = await fresh();
      const r = await a.redesign(rooms, { ...wish(), ...(grow ? { grow } : {}) }, c.findings, loadReviews(), (t) => set({ busy: `Redesigning: ${t}` }), () => stop);
      if (!r) return set({ said: { text: 'Stopped. Nothing was changed.' } });
      if (!r.proposals.length || !r.finding) return set({ said: { text: r.reason ?? 'No other layout was found.', bad: true } });
      await tryOne(r.finding, r.proposals, 0);
    });
  const all = (o: CorrectAllOptions) =>
    run('Working out the corrections…', async () => {
      if (ed.store.inTrial) return set({ said: { text: 'You are trying other changes. Apply or cancel them first.', bad: true } });
      stop = false;
      await fresh();
      const work = (q: CorrectAllOptions) => a.correctAll({ ...q, ...wish() }, loadReviews(), (t) => set({ busy: `Correcting: ${t}` }), () => stop);
      let plan = await work(o);
      // only choices are left: they are shown on trial, each to be left out, instead of saying that nothing can be done
      if (plan && !plan.steps.length && plan.offers.length && !o.allowAsks) plan = await work((o = { ...o, allowAsks: true }));
      if (!plan) return set({ said: { text: 'Stopped. Nothing was changed.' } });
      set({ all: o, reasons: { ...session.reasons, ...Object.fromEntries(plan.stays.filter((q) => HARD.has(q.finding.severity)).map((q) => [q.finding.id, q.reason])) } });
      if (!plan.steps.length) return set({ said: { text: plan.stays.some((q) => HARD.has(q.finding.severity)) ? 'Nothing here can be corrected without you. The reasons are in the list.' : 'Nothing to correct.' } });
      const cost = await a.cost(plan.base, plan.next);
      const each: number[] = [];
      for (const q of plan.steps) each.push((await a.cost(q.proposal.base, q.proposal.next)).cents);
      const label = `${PREFIX}${plural(plan.steps.length, 'correction')}`;
      const no = await a.preview(plan.base, plan.next, label, plan.steps.map((q, i) => correctionRecord(q.finding, q.proposal, q.proposal.label, plan.after, each[i]!)));
      if (no) return set({ said: { text: no, bad: true } });
      set({ trying: { doc: ed.store.doc, base: plan.base, finding: null, proposals: [], at: 0, all: plan, cost } });
    });
  /** leave the trial without the effect above taking it for the user's own */
  const leave = () => {
    set({ trying: null });
    a.clear();
    ed.store.cancelTrial();
  };
  const apply = () => {
    const t = session.trying!;
    set({ trying: null });
    a.clear();
    // the design as it was, beside the project: undo is gone when the page is closed, this is not
    const kept = ed.store.execute(saveSnapshot(`Before ${t.all ? 'Auto-Correct' : `“${t.proposals[t.at]!.label}”`.slice(0, 80)}, ${new Date().toLocaleString()}`, t.base, new Date(), t.all ? 'all' : 'one')).ok;
    const label = t.all ? `${PREFIX}${plural(t.all.steps.length, 'correction')}` : PREFIX + t.proposals[t.at]!.label;
    if (!ed.store.applyTrial(label)) return;
    void run('Checking the result…', async () => {
      const before = t.all?.before ?? session.check?.findings ?? [];
      const c = await look();
      const n = (fs: readonly Finding[]) => fs.filter((x) => HARD.has(x.severity)).length;
      const gone = t.finding ? !c.findings.some((x) => x.id === t.finding!.id) : true;
      set({ said: gone ? { text: `Applied and checked again: ${plural(n(before), 'problem')} before, ${n(c.findings)} now.${kept ? ' The design as it was is kept under “Try changes and compare alternatives”.' : ' No copy of the design as it was could be kept: remove an alternative first. Undo still takes this back.'}` } : { text: 'Applied, but the check still finds this problem. Undo takes it back.', bad: true } });
    });
  };
  const next = () => {
    const t = session.trying!;
    leave();
    void run('Showing the next one…', () => tryOne(t.finding!, t.proposals, (t.at + 1) % t.proposals.length));
  };
  const without = (id: string, on: boolean) => {
    const exclude = new Set(session.all.exclude ?? []);
    if (on) exclude.delete(id);
    else exclude.add(id);
    leave();
    void all({ ...session.all, exclude });
  };

  const deliver = () =>
    run('Carrying things in…', async () => {
      stop = false;
      const rows = await a.deliveries((t) => set({ busy: `Carrying in: ${t}` }), () => stop);
      if (rows) set({ deliveries: { doc: ed.store.doc, rows } });
      else set({ said: { text: 'Stopped.' } });
    });
  /** the owner's yes or no to one correction that is theirs to decide */
  const accept = (id: string, on: boolean) => {
    const yes = new Set(session.all.accept ?? []);
    if (on) yes.add(id);
    else yes.delete(id);
    // with a yes to all of them, a no is for this one
    if (!on && session.all.allowAsks) return without(id, false);
    leave();
    void all({ ...session.all, accept: yes });
  };

  const acceptAll = () => {
    leave();
    void all({ ...session.all, allowAsks: true });
  };

  const takeBack = (index: number) =>
    run('Taking it back…', async () => {
      const no = await a.takeBack(index);
      if (no) return set({ said: { text: no, bad: true } });
      await look();
      set({ said: { text: 'Taken back and checked again.' } });
    });

  const fs = v.check?.findings ?? [];
  const places = placesOf(doc, fs);
  const at = places.some((p) => p.id === v.place) ? v.place : '';
  const gone = v.resolved.of === doc.id ? v.resolved.list : [];
  // what a person marked as not applying, where that is theirs to say, is under “With a note” only
  const settled = (x: Finding) => !!issueView(x, doc)?.settled;
  const of = (f: Filter) => (f === 'resolved' ? gone : f === 'noted' ? fs.filter((x) => doc.issues?.[x.id]) : fs.filter((x) => !settled(x))).filter((x) => pass(x, f) && isAt(x, at));
  const counts = issueCount(fs, doc);
  const closed = v.check ? closedIssues(doc, fs) : [];
  const count = (f: Filter) => of(f).length;
  const part = v.check?.health.find((h) => h.id === v.part);
  const mine = part && new Set(part.findings);
  const before = of(v.filter).filter((x) => !mine || v.filter === 'resolved' || mine.has(x.id));
  const listed = before.filter((x) => !v.subject || subjectOf(x) === v.subject);
  // what no drawing shows: there is no room or container to ask for it by, and nothing the program can correct
  const onPaper = (v.filter === 'all' || v.filter === 'missing') && !at && !mine ? (v.check?.papers ?? []) : [];
  const papers = onPaper.filter((x) => !v.subject || x.subject === v.subject);
  const about = (k: Subject) => before.filter((x) => subjectOf(x) === k).length + onPaper.filter((x) => x.subject === k).length;
  const groups = grouped(listed, v.group, doc);
  const chosen = [...v.selected].filter((id) => fs.some((x) => x.id === id && fixable(x)));
  const history = [...(doc.corrections ?? [])].reverse();
  const undoable = !!s.undoLabel?.startsWith(PREFIX) && !s.trialBase;
  const areas = areasOf(doc, derived, s.selection);
  // a new selection is a new choice
  const picked = [...s.selection].join();
  const area = areas.find((q) => v.area?.of === picked && q.id === v.area.id) ?? areas[0];

  return (
    <div id="design-check">
      <h2>Check and correct</h2>
      <div className="row wrap">
        <button className="btn small primary" id="btn-check" disabled={busy || !!trying} onClick={() => void check()}>
          Check design
        </button>
        <button className="btn small" id="btn-correct-all" disabled={busy || !!trying} onClick={() => void all({})}>
          Auto-Correct All
        </button>
        <button className="btn small" id="btn-correct-improve" disabled={busy || !!trying} title="Problems first, then small rooms, wasted floor, storage and steel, as far as you allow. Each change is shown and can be left out" onClick={() => ed.setUi({ modal: 'space', overlay: null, spaceAt: null })}>
          Auto-Correct and improve…
        </button>
        <button className="btn small" id="btn-optimize" disabled={busy || !!trying} title="Compare other plans for what matters to you; your design stays as it is" onClick={() => ed.setUi({ modal: 'optimize' })}>
          Optimize Design…
        </button>
        <button className="btn small" id="btn-correct-selected" disabled={busy || !!trying || !chosen.length} onClick={() => void all({ only: new Set(chosen) })}>
          Correct selected{chosen.length ? ` (${chosen.length})` : ''}
        </button>
        <button className="btn small" id="btn-correct-undo" disabled={busy || !undoable} onClick={() => ed.store.undo() && void check()}>
          Undo last correction
        </button>
        <button className="btn small" id="btn-routes" disabled={busy || !!trying} title="From every room someone sleeps in to a toilet, the kitchen, the laundry and the way out" onClick={() => void run('Walking through the home…', async () => { const doc = ed.store.doc; const found = await a.routes(); set({ routes: { doc, ...found }, wiring: null }); reveal('check-routes'); })}>
          Show walking routes
        </button>
        <button className="btn small" id="btn-wiring" disabled={busy || !!trying} title="Each circuit from the panel to its devices, as it could run over the ceiling" onClick={() => void run('Sketching the wiring…', async () => { const doc = ed.store.doc; const found = await a.wiring(); set({ wiring: { doc, ...found }, routes: null }); reveal('check-wiring'); })}>
          Show wiring
        </button>
        <button className="btn small" id="btn-fire" disabled={busy || !!trying} title="Ways out, alarms, glass, stairs, guards and what else matters in a fire" onClick={() => void run('Looking at fire safety…', async () => { const doc = ed.store.doc; const items = await a.fire(); set({ fire: { doc, items } }); reveal('check-fire'); })}>
          Look at fire safety
        </button>
        <button className="btn small" id="btn-deliveries" disabled={busy || !!trying} title="Whether large furniture and equipment can be carried to where it stands, and out again" onClick={deliver}>
          Check deliveries
        </button>
        <button className="btn small" id="btn-feasibility" disabled={busy || !!trying} title="Each step of the work on site: what the drawing says about it, and who has to settle it" onClick={() => set({ building: { doc: ed.store.doc, rows: feasibility(ed.store.doc) } })}>
          Check building it
        </button>
      </div>
      <label className="line">
        Prefer{' '}
        <select id="correct-prefer" value={v.prefer} disabled={busy || !!trying} onChange={(e) => set({ prefer: e.target.value as CorrectionPreference })}>
          {Object.entries(CORRECTION_PREFERENCES).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="line" title="For building tolerances. It is a wish, not a rule: where only the minimum fits, that is offered and said.">
        Extra room at toilets{' '}
        <select id="correct-margin" value={v.margin ?? ''} disabled={busy || !!trying} onChange={(e) => set({ margin: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">As preferred above</option>
          {EXTRA_ROOM_MM.map((mm) => (
            <option key={mm} value={mm}>
              {mm ? `${formatLength(mm, units)} beyond the minimum` : 'None, the minimum'}
            </option>
          ))}
        </select>
      </label>
      <SpaceUseSection disabled={busy || !!trying} toFinding={(id) => void toFinding(id)} />
      <LastPlansNote quiet />
      {areas.length > 0 && (
        <div className="line row wrap" id="redesign-area" title="Other layouts of the furniture and fixtures there. Everything outside stays as it is, and nothing changes until you apply one.">
          <label>
            Redesign this area{' '}
            <select id="redesign-which" value={area?.id} disabled={busy || !!trying} onChange={(e) => set({ area: { id: e.target.value, of: picked } })}>
              {areas.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}
                </option>
              ))}
            </select>
          </label>
          <button className="btn small" id="btn-redesign" disabled={busy || !!trying} onClick={() => void redesign(area!.rooms)}>
            Show other layouts
          </button>
          {area!.rooms.length === 1 && doc.levels[0]?.id === derived.rooms.find((r) => r.key === area!.rooms[0])?.levelId && (
            <button className="btn small" id="btn-redesign-grow" disabled={busy || !!trying} title="Another container beside this room, with an opening between them. You see it, its cost and what is open before anything changes." onClick={() => void redesign(area!.rooms, true)}>
              Larger with a container
            </button>
          )}
        </div>
      )}
      {busy && (
        <p role="status" id="correct-busy">
          {v.busy}{' '}
          {/^(Correcting|Carrying in|Redesigning)/.test(v.busy!) && (
            <button className="btn small" onClick={() => (stop = true)}>
              Stop
            </button>
          )}
        </p>
      )}
      {v.said && (
        <p className={`note${v.said.bad ? ' bad' : ''}`} role={v.said.bad ? 'alert' : 'status'} id="correct-said">
          {v.said.text}
        </p>
      )}
      {trying && <Trial t={trying} units={units} changed={doc !== trying.doc} busy={busy} apply={apply} next={next} cancel={leave} without={without} accept={accept} acceptAll={acceptAll} />}
      {!trying && <AskedFor states={v.check?.needs ?? null} disabled={busy} />}
      {!trying && <GettingAbout disabled={busy} />}
      {!v.check && !busy && <p className="fine">Looks through the whole design, says what will not work, and offers corrections. Nothing changes until you apply one.</p>}
      {v.check && !trying && (
        <>
          {stale && !busy && (
            <p className="note warn" role="status">
              The design has changed since this check. Check it again.
            </p>
          )}
          <details className="find-group" id="design-health" open>
            <summary>
              <b>Design health</b>
            </summary>
            <HealthGrid areas={v.check.health} picked={v.part} pick={(id) => set({ part: id, filter: 'all' })} />
          </details>
          <details className="find-group" id="design-states">
            <summary>
              <b>What is known and what is not</b>
            </summary>
            <AreaStates states={v.check.states} findings={v.check.findings} show={toFinding} />
          </details>
          <details className="find-group" id="design-reviews">
            <summary>
              <b>Engineers, trades and makers</b> <span className="fine">{doc.reviews?.length ?? 0} documents</span>
            </summary>
            <ReviewsPanel desks={reviewDesks(doc, v.check.findings)} />
          </details>
          {forProfessionals(v.check.findings).length > 0 && (
            <p>
              <button className="btn small" id="btn-engineer-questions" title="A text file of what a professional decides, with the site entries. Nothing is sent." onClick={() => questions(v.check!.findings)}>
                Save questions for the engineer ({forProfessionals(v.check.findings).length})
              </button>
            </p>
          )}
          {part && (
            <p className="note" role="status" id="health-part">
              <b>{part.label}.</b> {part.text}{' '}
              <button className="btn small" onClick={() => set({ part: null })}>
                Show every part
              </button>
            </p>
          )}
          <div className="chips" role="group" aria-label="Which findings to list" id="check-filters">
            {(Object.keys(FILTERS) as Filter[]).filter((f) => f === 'all' || count(f) || (f === 'noted' && closed.length > 0)).map((f) => (
              <button key={f} className="btn small" aria-pressed={v.filter === f} data-filter={f} onClick={() => set({ filter: f })}>
                {FILTERS[f]} {count(f)}
              </button>
            ))}
          </div>
          <label className="line">
            Only in{' '}
            <select id="check-place" value={at} onChange={(e) => set({ place: e.target.value })}>
              <option value="">the whole design</option>
              {(['room', 'container', 'level'] as const).map((k) => (
                <optgroup key={k} label={GROUPS[k]}>
                  {places.filter((p) => p.id.startsWith(`${k}:`)).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="line">
            About{' '}
            <select id="check-subject" value={v.subject ?? ''} onChange={(e) => set({ subject: (e.target.value || null) as Subject | null })}>
              <option value="">every subject</option>
              {SUBJECT_IDS.map((k) => (
                <option key={k} value={k}>
                  {SUBJECTS[k]} ({about(k)})
                </option>
              ))}
            </select>
          </label>
          {v.subject && !listed.length && !papers.length && <p className="fine" id="check-subject-none">Nothing is listed about this here. That does not mean it is complete.</p>}
          {v.filter === 'resolved' && <p className="fine">Found by an earlier check since this page was opened, and no longer there. What was corrected is also under “Corrections applied”.</p>}
          <label className="line">
            Group by{' '}
            <select id="check-group" value={v.group} onChange={(e) => set({ group: e.target.value as Group })}>
              {Object.entries(GROUPS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="line">
            Explain for{' '}
            <select id="check-reader" value={reader} onChange={(e) => isReader(e.target.value) && ed.setSettings({ reader: e.target.value })}>
              {(Object.keys(READERS) as Reader[]).map((r) => (
                <option key={r} value={r}>
                  {READERS[r]}
                </option>
              ))}
            </select>
          </label>
          {!!doc.quietAdvice?.length && (
            <p className="fine" id="advice-quiet">
              {plural(doc.quietAdvice.length, 'kind')} of advice put aside.{' '}
              <button className="linklike" disabled={busy} onClick={() => ed.run(setAdviceQuiet(null, false)).ok && void check()}>
                Show again
              </button>
            </p>
          )}
          {fs.length > 0 && (
            <p className="fine" id="check-count">
              {counts.own} to settle{counts.follow ? `, and ${counts.follow} more that only follow from one of them` : ''}{counts.info ? `; ${counts.info} for information` : ''}.
              {counts.settled ? ` ${plural(counts.settled, 'matter')} of comfort marked as not applying ${counts.settled === 1 ? 'is' : 'are'} under “${FILTERS.noted}”.` : ''}
            </p>
          )}
          {v.filter === 'noted' && closed.length > 0 && (
            <ul className="checks" id="issues-closed">
              {closed.map(([id, m]) => (
                <li key={id} data-closed={id}>
                  <span className="chip met">No longer found</span> {m.text}{' '}
                  <span className="fine">
                    {ISSUE_STATES[issueNow(m).state].label}, {issueNow(m).at.slice(0, 10)}
                    {issueNow(m).note ? `: ${issueNow(m).note}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!fs.length && <p>Nothing was found. That does not mean the design is safe, complete or allowed.</p>}
          {papers.length > 0 && (
            <details className="find-group" id="check-papers" open={!!v.subject}>
              <summary>
                <b>Prices, code and documents</b> <span className="fine">{papers.length}</span>
              </summary>
              <ul className="checks">
                {papers.map((x, i) => (
                  <li key={x.id} data-paper={x.id} data-subject={x.subject}>
                    <b>{SUBJECTS[x.subject]}.</b> {x.text} <span className="fine">{papers.findIndex((y) => y.why === x.why) === i ? `${x.why} ` : ''}{x.id}</span>{' '}
                    {x.ids.length > 0 && <button className="btn small" disabled={busy} onClick={() => { const e = doc.entities[x.ids[0]!]; if (e) { ed.store.setActiveLevel(e.levelId); ed.store.setSelection(x.ids.filter((id) => doc.entities[id]?.levelId === e.levelId)); } }}>Show</button>}{' '}
                    {x.open === 'rates' && <button className="btn small" onClick={() => ed.setUi({ modal: 'allowances' })}>Enter prices</button>}
                    {x.open === 'reviews' && <button className="btn small" onClick={() => { const e = document.getElementById('design-reviews'); if (e instanceof HTMLDetailsElement) { e.open = true; e.scrollIntoView({ block: 'start' }); } }}>Record a document</button>}
                    {x.open === 'readiness' && <button className="btn small" onClick={() => ed.setUi({ modal: 'readiness' })}>Permit</button>}
                    {x.url && <a href={x.url} target="_blank" rel="noreferrer noopener">Source</a>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {groups.map((g) => (
            <details key={g.key} className="find-group" data-group={g.key} open={g.list.some((x) => x.severity === 'critical' || x.severity === 'warning' || fixable(x)) || v.filter !== 'all'}>
              <summary>
                <b>{g.name}</b> <span className="fine">{g.list.length}</span>
                {v.group === 'system' && v.filter !== 'resolved' && g.list.some(fixable) && (
                  <button
                    className="btn small"
                    data-correct-group={g.key}
                    disabled={busy}
                    onClick={(e) => {
                      e.preventDefault();
                      void all({ category: g.key as FindingCategory });
                    }}
                  >
                    Correct these
                  </button>
                )}
              </summary>
              {v.filter === 'resolved' ? (
                <ul className="checks">
                  {g.list.map((x) => (
                    <li key={x.id} data-resolved={x.id}>
                      <span className="chip met">Resolved</span> {x.where && <b>{x.where}. </b>}
                      {x.text}
                    </li>
                  ))}
                </ul>
              ) : runs(g.list).map((r) =>
                r.length > 3 ? (
                  <details key={r[0]!.id} className="find-same">
                    <summary>
                      {r[0]!.area}: {r.length} places
                    </summary>
                    <ul className="checks">{r.map(row)}</ul>
                  </details>
                ) : (
                  <ul className="checks" key={r[0]!.id}>
                    {r.map(row)}
                  </ul>
                ),
              )}
            </details>
          ))}
          <details className="find-group" id="check-passed">
            <summary>
              <b>Looked at, nothing found</b> <span className="fine">{v.check.passed.length}</span>
            </summary>
            <ul className="checks">
              {v.check.passed.map((p) => (
                <li key={p.area}>
                  <span className="chip met">OK</span> <b>{p.area}.</b> {p.text}
                </li>
              ))}
            </ul>
            <p className="fine">
              Building code: {plural(v.check.rules.unverified, 'rule gives', 'rules give')} no result because nobody has compared {v.check.rules.unverified === 1 ? 'it' : 'them'} with the source yet; {v.check.rules.meets} met; {v.check.rules.none} not applicable. The rules are under Build plans.
            </p>
          </details>
          {v.check.rules.short.length > 0 && (
            <details className="find-group" id="check-screening">
              <summary>
                <b>Building code, provisional</b> <span className="fine">{plural(v.check.rules.short.length, 'rule', 'rules')} to look at</span>
              </summary>
              <p className="fine">
                These sizes look short of limits that a computer copied from the Florida code and that nobody has verified yet. It is a place to look first, not a result and not a statement that the rest complies. Compare the source before you change anything.
              </p>
              <ul className="checks">
                {v.check.rules.short.map((r) => (
                  <li key={r.section + r.topic} data-screened={r.topic}>
                    <b>{r.topic}</b> ({r.section}), in short: {r.text}.{' '}
                    <a href={r.url} target="_blank" rel="noopener noreferrer">
                      Source
                    </a>
                    <ul>
                      {r.places.map((q) => (
                        <li key={q.text}>
                          {q.text}{' '}
                          {q.ids.length > 0 && (
                            <button className="btn small" onClick={() => { const e = doc.entities[q.ids[0]!]; if (e) { ed.store.setActiveLevel(e.levelId); ed.store.setSelection(q.ids.filter((id) => doc.entities[id]?.levelId === e.levelId)); } }}>
                              Show
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {history.length > 0 && !trying && (
        <details className="find-group" id="check-history">
          <summary>
            <b>Corrections applied</b> <span className="fine">{history.length}</span>
          </summary>
          <ul className="checks">
            {history.map((h, i) => (
              <li key={i}>
                <b>{h.label}</b> <span className="fine">{new Date(h.at).toLocaleString()}</span>
                <br />
                {h.finding}
                {h.beforeMm !== undefined && h.afterMm !== undefined && ` Now ${formatLength(h.afterMm, units)}.`}
                {h.status && (
                  <>
                    <br />
                    <b>{CORRECTION_STATUS[h.status]}</b>
                    {h.remaining?.length ? `: ${h.remaining.join(' ')}` : ''}
                  </>
                )}
                {h.changes?.length ? <span className="fine"> Changed: {h.changes.join('; ')}.</span> : null}
                {h.costCents !== undefined && <span className="fine"> Cost: {money(h.costCents)}</span>}{' '}
                {h.undo && (
                  <button className="btn small" data-take-back="" disabled={busy || !!s.trialBase} onClick={() => takeBack(history.length - 1 - i)}>
                    Take back
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="fine">“Take back” undoes one correction on its own, as long as nothing has changed the same parts since.</p>
        </details>
      )}
      {ui.overlay && !trying && ui.overlay.parts.some((p) => /^(now|needs|route)-/.test(p.id)) && (
        <p>
          <button className="btn small" id="btn-check-unmark" onClick={a.clear}>
            Remove the marks from the drawing
          </button>
        </p>
      )}
      {v.building && v.building.doc === doc && !trying && (
        <details className="find-group" id="check-feasibility" open>
          <summary>
            <b>Building it</b> <span className="fine">{v.building.rows.length}</span>
          </summary>
          <p className="fine">{FEASIBILITY_NOTICE}</p>
          {!v.building.rows.length && <p>There is no container yet.</p>}
          <ul className="checks">
            {v.building.rows.map((r) => (
              <li key={r.step} data-step={r.step} data-state={r.state}>
                <span className={`chip ${{ problem: 'bad', settle: 'partial', clear: 'met' }[r.state]}`}>{FEASIBILITY_STATES[r.state]}</span> <b>{FEASIBILITY_STEPS[r.step].label}</b> <span className="fine">{FEASIBILITY_STEPS[r.step].who}</span>
                <div>{r.text}</div>
                {r.ids.length > 0 && (
                  <button className="btn small" onClick={() => ed.store.setSelection(r.ids)}>
                    Select in the drawing
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {v.deliveries && v.deliveries.doc === doc && !trying && (
        <details className="find-group" id="check-deliveries" open>
          <summary>
            <b>Deliveries</b> <span className="fine">{v.deliveries.rows.length}</span>
          </summary>
          <p className="fine">At the sizes of the library, on the plans as drawn, with door leaves lifted off and loose furniture moved aside. To another floor it goes over the straight flights that are drawn: beside, over and past their last step. Handrails, the way over your land and the box a product comes in are not looked at. This is no proof that a delivery works.</p>
          {!v.deliveries.rows.length && <p>Nothing large is drawn.</p>}
          {(Object.keys(DELIVERY_STATES) as DeliveryRow['state'][]).map((k) => {
            const rows = v.deliveries!.rows.filter((r) => r.state === k);
            return rows.length > 0 && (
              <details key={k} data-delivery={k} open={k !== 'fits' && k !== 'up' && k !== 'stairs'}>
                <summary>
                  {DELIVERY_STATES[k]} <span className="fine">{rows.length}</span>
                </summary>
                <ul className="checks">
                  {rows.map((r) => (
                    <li key={r.id} data-item={r.id}>
                      <b>{r.label}</b>, {r.room}. <span className="fine">{r.text}</span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </details>
      )}
      {v.fire && v.fire.doc === doc && !trying && (
        <details className="find-group" id="check-fire" open>
          <summary>
            <b>Fire and life safety</b> <span className="fine">{v.fire.items.filter((x) => x.state === 'look').length} to look at first</span>
          </summary>
          <ul className="checks">
            {[...v.fire.items].sort((x, y) => FIRE_ORDER.indexOf(x.state) - FIRE_ORDER.indexOf(y.state)).map((x) => (
              <li key={x.id} data-fire={x.id} data-state={x.state}>
                <b>{x.subject}:</b> {FIRE_LABELS[x.state]}. {x.found.join(' ')} {x.missing.length > 0 && <span className="fine">Not known: {x.missing.join('; ')}.</span>}
                {x.ids.length > 0 && <button className="btn small" onClick={() => ed.store.setSelection(x.ids)}>Select</button>}
              </li>
            ))}
          </ul>
          <p className="fine">“Nothing stands out” is no pass: this is no code check and no approval.</p>
        </details>
      )}
      {v.wiring && v.wiring.doc === doc && !trying && (
        <details className="find-group" id="check-wiring" open>
          <summary>
            <b>Wiring sketch</b> <span className="fine">{v.wiring.circuits.length}</span>
          </summary>
          {v.wiring.circuits.length ? (
            <ul className="checks">
              {v.wiring.circuits.map((c) => (
                <li key={c.name}>
                  <span className="wire-key" style={{ background: c.color }} aria-hidden="true" /> {c.name}: about {formatLength(Math.round(c.lengthMm / 304.8) * 304.8, units)} of {c.cable} <span className="fine">to {plural(c.devices, 'device')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">There is no circuit in this design yet.</p>
          )}
          {v.wiring.noPanel && v.wiring.circuits.length > 0 && <p className="fine">No electrical panel is drawn: each circuit starts at its first device.</p>}
          <p className="fine">Drawn over the ceiling, from the panel to the nearest device and on to the next. It is a sketch for lengths and places to go through steel. The electrician chooses the real routes, sizes and protection.</p>
        </details>
      )}
      {v.routes && v.routes.doc === doc && !trying && (
        <details className="find-group" id="check-routes" open>
          <summary>
            <b>Walking routes</b> <span className="fine">{v.routes.lines.length + v.routes.service.length}</span>
          </summary>
          {v.routes.lines.length + v.routes.service.length ? (
            <ul className="checks">
              {[...v.routes.lines, ...v.routes.service].map((r, i) => (
                <li key={i}>
                  <span className={`chip ${r.lengthMm === null ? 'bad' : r.outdoors ? 'partial' : 'met'}`}>{r.lengthMm === null ? 'No way' : r.outdoors ? 'Outdoors' : 'Indoors'}</span> {r.from} to the {r.to}
                  {r.lengthMm !== null && `: ${formatLength(r.lengthMm, units)}`}
                  {r.through.length > 0 && <span className="fine"> through {r.through.join(', ')}</span>}
                  {r.notes.length > 0 && <span className="fine">; {r.notes.join('; ')}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">There is no bed and no water heater or HVAC unit in this design to walk from.</p>
          )}
          {(v.routes.narrow.length > 0 || v.routes.swings.length > 0) && (
            <ul className="checks" id="check-tight">
              {v.routes.narrow.map((n, i) => (
                <li key={`n${i}`}>
                  <span className="chip partial">Narrow</span> {formatLength(n.widthMm, units)} wide{n.room ? ` in ${n.room}` : ' at a doorway'}
                </li>
              ))}
              {v.routes.swings.map((t, i) => (
                <li key={`s${i}`}>
                  <span className="chip partial">Door</span> {t}
                </li>
              ))}
            </ul>
          )}
          <p className="fine">Green is indoors, amber outdoors, with every door open. Red marks places less than {formatLength(762, units)} wide on the way, and floor where a door meets another door or furniture. Lengths follow the dots, to about a foot; the width is a planning value, not a rule of a building code.</p>
        </details>
      )}
    </div>
  );

  /** the owner's word on rooms reached outdoors: one undo step, then the list again */
  function meant(yes: boolean) {
    if (!ed.run(setOutdoorRoutes(yes)).ok) return;
    void check();
  }

  function row(x: Finding) {
    const open = v.open.has(x.id);
    const reason = v.reasons[x.id];
    const can = fixable(x) && !reason;
    const about = ruleFacts(x.rule, x.category);
    const root = x.follows ? fs.find((q) => q.id === x.follows) : undefined;
    return (
      <li key={x.id} data-finding={x.id} data-rule={x.rule} data-severity={x.severity}>
        <label className="find-text">
          {fixable(x) && <input type="checkbox" aria-label={`Select ${x.id}`} checked={v.selected.has(x.id)} onChange={(e) => set({ selected: toggled(v.selected, x.id, e.target.checked) })} />}
          <span>
            <span className={`chip ${CHIP[x.severity]}`}>{FINDING_SEVERITY[x.severity]}</span> {x.text} {x.where && <span className="fine">{x.where}</span>}
          </span>
        </label>
        <span className="row wrap">
          {(x.ids.length > 0 || x.containerIds.length > 0 || x.rooms.length > 0) && (
            <button className="btn small" data-do="show" onClick={() => void a.show(x)}>
              Show
            </button>
          )}
          {can && (
            <button className="btn small primary" data-do="correct" disabled={busy} onClick={() => void correct(x)}>
              Auto-Correct
            </button>
          )}
          {x.rule === CUT_WALL && !reason && x.ids.some((id) => doc.entities[id]?.kind === 'join') && (
            <button className="btn small" data-do="keep-steel" title="Shorter openings in place of this one, to compare. An engineer still designs each of them." disabled={busy} onClick={() => void correct(x)}>
              Options to keep more steel
            </button>
          )}
          {can && !['electrical', 'hvac'].includes(x.category) && (
            <button className="btn small" data-do="alternatives" disabled={busy} title="Start with the second way, when there is one" onClick={() => void correct(x, 1)}>
              Alternatives
            </button>
          )}
          {isAdvice(x.rule) && canCorrect(x.rule) && !reason && (
            <button className="btn small" data-do="advice-way" title="Looks for a way and shows it first; nothing changes without your yes" disabled={busy} onClick={() => void correct(x)}>
              Look for a way
            </button>
          )}
          {isAdvice(x.rule) && (
            <button className="btn small" data-do="quiet" title="This kind of advice is not given again for this project" disabled={busy || !!trying} onClick={() => ed.run(setAdviceQuiet(x.rule, true)).ok && void check()}>
              Not for this project
            </button>
          )}
          {/^access\.outdoors/.test(x.rule) && (
            <button className="btn small" data-do="outdoor-routes" disabled={busy || !!trying} onClick={() => meant(x.rule === 'access.outdoors')}>
              {x.rule === 'access.outdoors' ? 'This is intended' : 'Should connect indoors'}
            </button>
          )}
          {x.rule === 'livable.split-floor' && (
            <button className="btn small" data-do="floor-ways" title="Cost, floor, walks, weather and structure of each way, side by side" onClick={() => ed.setUi({ modal: 'floors' })}>
              Compare the ways
            </button>
          )}
          {x.rule === 'layout.product-orphaned' && (
            <button className="btn small" data-do="drop-product" title="Takes the choice away; the product stays in the catalog" disabled={busy || !!trying} onClick={dropProducts}>
              Remove the product
            </button>
          )}
          {x.action && (
            <button className="btn small" data-do="action" onClick={() => go(x.action!.open, x)}>
              {x.action.label}
            </button>
          )}
          <button className="btn small" data-do="details" aria-expanded={open} onClick={() => set({ open: toggled(v.open, x.id, !open) })}>
            Details
          </button>
        </span>
        {reader === 'designer' && !open && (
          <p className="fine" data-role="for-reader">
            {wordsFor(x, reader, (mm) => formatLength(mm, units))}
          </p>
        )}
        {reason && (
          <p className="note">
            {reason}{' '}
            {x.rooms.length > 0 && (
              <button className="btn small" data-do="redesign" disabled={busy || !!trying} onClick={() => void redesign(x.rooms.slice(0, 1).map((r) => r.key))}>
                Redesign {x.rooms[0]!.name}
              </button>
            )}
          </p>
        )}
        {(open || doc.issues?.[x.id]) && <IssueNote x={x} doc={doc} disabled={busy || !!trying || stale} noted={() => set({ check: { ...v.check!, doc: ed.store.doc } })} />}
        {open && (
          <dl className="find-details">
            <dt>For {READERS[reader].toLowerCase()}s</dt>
            <dd data-role="for-reader">{wordsFor(x, reader, (mm) => formatLength(mm, units))}</dd>
            <dt>Kind</dt>
            <dd>{STATEMENTS[statementOf(x)]}</dd>
            <dt>Why</dt>
            <dd>{x.why}</dd>
            {root && (
              <>
                <dt>Follows from</dt>
                <dd>{root.text}</dd>
              </>
            )}
            <dt>Applies to</dt>
            <dd>{about.applies}</dd>
            <dt>Looks at</dt>
            <dd>{about.needs}</dd>
            {x.measured && (
              <>
                <dt>Measured</dt>
                <dd>
                  {formatLength(x.measured.mm, units)}, {formatLength(x.measured.shortMm, units)} less than the {formatLength(x.measured.requiredMm, units)} planned for. {x.measured.method}.
                </dd>
              </>
            )}
            <dt>Source</dt>
            <dd>
              {x.source.url ? (
                <a href={x.source.url} target="_blank" rel="noreferrer">
                  {x.source.title}
                </a>
              ) : (
                x.source.title
              )}
              . {x.source.status}.
            </dd>
            <Tied ids={x.ids} />
            <dt>Correction</dt>
            <dd>
              {CORRECTION_CLASSES[x.correction]}
              {x.professional ? '. A professional decides it.' : ''}
            </dd>
            <dt>Name</dt>
            <dd>
              {x.id}, rule {x.rule} v{x.ruleVersion}
            </dd>
          </dl>
        )}
      </li>
    );
  }
  function dropProducts() {
    for (const q of Object.values(doc.selections ?? {})) if (!doc.entities[q.entityId]) ed.run(clearProductSelection(q.id));
    void check();
  }
  function questions(list: readonly Finding[]) {
    download(`${safeFileName(doc.name)}-questions-for-the-engineer.txt`, new Blob([engineerQuestions(doc, list, { version: ed.ui.deployment?.version ?? '', date: new Date().toISOString().slice(0, 10) })], { type: 'text/plain' }));
  }
  function go(where: NonNullable<Finding['action']>['open'], x: Finding) {
    if (where === 'engineer') return questions([x]);
    if (where === 'product' || where === 'opening') {
      const id = x.ids.find((q) => doc.entities[q]?.kind === 'opening');
      if (id) ed.store.setSelection([id]);
      return goToSection(ed, 'props', where === 'product' ? 'product-section' : undefined);
    }
    if (where === 'wizard') return ed.setUi({ modal: 'wizard' });
    if (where === 'code') return ed.setUi({ modal: 'build-plans' });
    document.getElementById('rtab-qty')?.click();
    let tries = 0;
    const find = () => {
      const el = document.getElementById(SECTIONS[where]);
      if (el) el.scrollIntoView({ block: 'start' });
      else if (tries++ < 60) requestAnimationFrame(find);
    };
    requestAnimationFrame(find);
  }
}
/** where a next step is taken, in the Quantities tab */
export const SECTIONS: Readonly<Record<Exclude<NonNullable<Finding['action']>['open'], 'code' | 'wizard' | 'product' | 'opening' | 'engineer'>, string>> = { foundation: 'foundation', structure: 'structure', site: 'site-conditions', insulation: 'insulation', roofing: 'roofing', weatherproofing: 'weatherproofing' };

/** the problems in each part of the design, before and after the corrections being tried */
function Difference({ plan }: { plan: CorrectionPlan }) {
  const rows = healthChange(plan.before, plan.after, plan.base, plan.next);
  if (!rows.length) return null;
  return (
    <table id="correct-difference">
      <caption>Problems before and after</caption>
      <thead>
        <tr>
          <th scope="col">Part</th>
          <th scope="col">Before</th>
          <th scope="col">After</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <th scope="row">{r.label}</th>
            <td>{r.before}</td>
            <td>{r.after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** the plan as it is and as it would be, and every kind of change by name */
function Changes({ base, next, follows }: { base: Design; next: Design; follows: string[] }) {
  const { groups, ids } = useMemo(() => ({ groups: changeSummary(base, next), ids: changedIds(base, next) }), [base, next]);
  const part = useMemo(() => changedPart(base, next, ids), [base, next, ids]);
  const [both, setBoth] = useState(false);
  const [touched, setTouched] = useState(false);
  return (
    <>
      <details id="correct-both" onToggle={(e) => setBoth(e.currentTarget.open)}>
        <summary>Original and proposed plan, side by side</summary>
        {both && (
          <>
            <div className="sketch-pair">
              <div>
                <b>Original</b>
                <FloorSketch design={base} furnished marks={ids} id="correct-original" />
              </div>
              <div>
                <b>Proposed</b>
                <FloorSketch design={next} furnished marks={ids} id="correct-proposed" />
              </div>
            </div>
            {part && <ChangeIn3D base={base} next={next} part={part} id="correct-3d" />}
          </>
        )}
      </details>
      <details id="correct-changes">
        <summary>What changes, by kind</summary>
        <dl>
          {groups.map((g) => (
            <div key={g.group} data-group={g.group}>
              <dt>{g.label}</dt>
              <dd>{g.texts.length ? <ul>{g.texts.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="fine">No change</span>}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details id="correct-dependents" onToggle={(e) => setTouched(e.currentTarget.open)}>
        <summary>What else it touches: pipes, wiring, steel, insulation, daylight …</summary>
        {touched && <Dependents base={base} next={next} />}
      </details>
      {follows.length > 0 && (
        <details id="correct-follows">
          <summary>What this assumes and asks for ({follows.length})</summary>
          <ul>
            {follows.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

const amount = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US');
function Dependents({ base, next }: { base: Design; next: Design }) {
  const list = useMemo(() => dependents(base, next), [base, next]);
  if (!list.length) return <p className="fine">Nothing else depends on it.</p>;
  return (
    <ul>
      {list.map((x) => (
        <li key={x.system} data-system={x.system}>
          <b>{x.label}</b> <span className="fine">({x.because})</span>
          {x.figure && `: ${x.figure.what} ${x.figure.before === x.figure.after ? `stays ${x.figure.after}` : `${x.figure.before} → ${x.figure.after}`}`}. <span className="fine">{x.left[0]!.toUpperCase() + x.left.slice(1)}.</span>
          {x.materials.length > 0 && <span className="fine"> {x.materials.map((m) => `${m.label} ${amount(m.before)} → ${amount(m.after)} ${m.unit}`).join('; ')}.</span>}
        </li>
      ))}
    </ul>
  );
}

/** a list that was asked for is further down than its button */
const reveal = (id: string) => requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' })));

function Trial({ t, units, changed, busy, apply, next, cancel, without, accept, acceptAll }: { t: Trying; units: Design['units']; changed: boolean; busy: boolean; apply(): void; next(): void; cancel(): void; without(id: string, on: boolean): void; accept(id: string, on: boolean): void; acceptAll(): void }) {
  const p = t.proposals[t.at];
  const m = p?.measured;
  const left = t.all?.stays.filter((q) => HARD.has(q.finding.severity) && !t.all!.offers.some((o) => o.finding.id === q.finding.id)) ?? [];
  const experts = t.all?.stays.filter((q) => q.finding.severity === 'professional') ?? [];
  const facts = left.filter((q) => q.finding.correction === 'information');
  const rest = left.filter((q) => q.finding.correction !== 'information');
  return (
    <section id="correct-trial" aria-label="Correction being tried">
      <h3>{t.all ? plural(t.all.steps.length, 'correction') : p!.label}</h3>
      <p className="fine">
        On trial, not applied yet. <span className="key was">was</span> <span className="key will">would be</span>
      </p>
      {p && (
        <>
          {m && (
            <p data-role="measure">
              {m.what}: {formatLength(m.beforeMm, units)} → <b>{formatLength(m.afterMm, units)}</b> (planned for: {formatLength(m.requiredMm, units)})
            </p>
          )}
          <ul>
            {p.changes.map((c, i) => (
              <li key={i}>{c.text}</li>
            ))}
          </ul>
          {p.resolves.length > 1 && <p>Also corrects {plural(p.resolves.length - 1, 'other finding')}.</p>}
          {p.asks && <p className="note warn">This changes something that is yours to decide. Apply it only if that is all right.</p>}
          {p.affects.map((x) => (
            <p key={x} className="fine">
              {x}
            </p>
          ))}
        </>
      )}
      {t.all && (
        <>
          <Difference plan={t.all} />
          <ul className="checks" id="correct-steps">
            {t.all.steps.map((q) => (
              <li key={q.finding.id} data-finding={q.finding.id}>
                <label className="find-text">
                  <input type="checkbox" checked disabled={busy} onChange={() => (q.proposal.asks ? accept(q.finding.id, false) : without(q.finding.id, false))} />
                  <span>
                    <b>{q.proposal.label}.</b> {q.finding.text} {q.proposal.asks && <span className="fine">Yours to decide: untick it to leave it out. {q.proposal.affects.join(' ')}</span>}
                  </span>
                </label>
              </li>
            ))}
            {t.all.excluded.map((x) => (
              <li key={x.id} data-finding={x.id} data-left-out="">
                <label className="find-text">
                  <input type="checkbox" checked={false} disabled={busy} onChange={() => without(x.id, true)} />
                  <span>Left out: {x.text}</span>
                </label>
              </li>
            ))}
          </ul>
          {t.all.offers.length > 0 && (
            <>
              <h4>Needs your yes</h4>
              <p className="fine">These change something that is yours to decide. Tick them one by one, or take them all: more problems may be solved once they are in, and nothing is applied before you press Apply.</p>
              <button type="button" id="btn-accept-all" disabled={busy} onClick={acceptAll}>
                Say yes to {t.all.offers.length === 1 ? 'it' : `all ${t.all.offers.length}`} and correct further
              </button>
              <ul className="checks" id="correct-offers">
                {t.all.offers.map((q) => (
                  <li key={q.finding.id} data-finding={q.finding.id}>
                    <label className="find-text">
                      <input type="checkbox" checked={false} disabled={busy} onChange={() => accept(q.finding.id, true)} />
                      <span>
                        <b>{q.proposal.label}.</b> {q.finding.text} <span className="fine">{q.proposal.affects.join(' ')}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {t.all.ended !== 'all' && <p className="note warn">{t.all.ended === 'repeat' ? 'Stopped: two things here want the opposite, and correcting one brings the other back.' : 'Stopped after a very large number of steps. Apply these and run it again.'}</p>}
          {([['stay', 'would stay', rest], ['information', 'need information from you', facts], ['professional', 'need a professional', experts]] as const).map(
            ([key, what, qs]) =>
              qs.length > 0 && (
                <details key={key} data-stays={key}>
                  <summary>
                    {plural(qs.length, 'point')} {qs.length === 1 ? what.replace(/^need/, 'needs') : what}
                  </summary>
                  <ul className="checks">
                    {qs.map((q) => (
                      <li key={q.finding.id}>
                        {q.finding.text} <span className="fine">{q.reason}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ),
          )}
        </>
      )}
      <Changes base={t.base} next={t.all?.next ?? p!.next} follows={t.all ? [...new Set(t.all.steps.flatMap((q) => q.proposal.affects))] : []} />
      <p data-role="cost">
        Estimated cost: <b>{t.cost.cents === 0 ? 'no change in the estimate' : money(t.cost.cents)}</b>
        {t.cost.cents !== 0 && t.cost.lowCents !== t.cost.highCents && ` (${money(t.cost.lowCents)} to ${money(t.cost.highCents)})`} <span className="fine">At published averages or your own rates, as in the build plans.{t.cost.without.length > 0 && ` Not in it: ${t.cost.without.join(', ').toLowerCase()}.`}</span>
      </p>
      <p data-role="floor">
        Usable floor: <b>{Math.abs(t.cost.floorMm2) < 5000 ? 'no change' : `${t.cost.floorMm2 > 0 ? '+' : '−'}${formatArea(Math.abs(t.cost.floorMm2), units)}`}</b>
      </p>
      {t.cost.materials.length > 0 && (
        <details id="correct-materials">
          <summary>Materials that change ({t.cost.materials.length})</summary>
          <ul>
            {t.cost.materials.map((m) => (
              <li key={`${m.label}|${m.unit}`}>
                {m.label}: {fmtQty(m.before, m.unit)} → <b>{fmtQty(m.after, m.unit)}</b> {m.unit}
              </li>
            ))}
          </ul>
        </details>
      )}
      {changed && <p className="note warn">You changed more since: applying keeps that as well, cancelling drops it.</p>}
      <div className="row wrap">
        <button className="btn small primary" id="btn-correct-apply" disabled={busy} onClick={apply}>
          Apply {t.all ? 'corrections' : t.finding?.rule === 'redesign' ? 'this layout' : 'correction'}
        </button>
        {t.proposals.length > 1 && (
          <button className="btn small" id="btn-correct-next" disabled={busy || changed} onClick={next}>
            Next alternative ({t.at + 1} of {t.proposals.length})
          </button>
        )}
        <button className="btn small" id="btn-correct-cancel" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

const toggled = (s: ReadonlySet<string>, id: string, on: boolean) => {
  const n = new Set(s);
  if (on) n.add(id);
  else n.delete(id);
  return n;
};
const pass = (x: Finding, f: Filter) => f === 'all' || f === 'resolved' || f === 'noted' || (f === 'fixable' ? fixable(x) : x.severity === f);
/** the rooms, containers and floors with something found in them, by their marks on the plans */
function placesOf(d: Design, fs: readonly Finding[]): { id: string; name: string }[] {
  const out = new Map<string, string>();
  for (const x of fs) {
    for (const r of x.rooms) out.set(`room:${r.key}`, roomNameOf(d, r));
    for (const c of x.containerIds) out.set(`container:${c}`, nameOf(d, c));
    if (x.levelId) out.set(`level:${x.levelId}`, d.levels.find((l) => l.id === x.levelId)?.name ?? '');
  }
  return [...out].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}
const isAt = (x: Finding, place: string) => !place || x.rooms.some((r) => `room:${r.key}` === place) || x.containerIds.some((c) => `container:${c}` === place) || `level:${x.levelId}` === place;
const roomNameOf = (d: Design, r: { key: string; name: string }) => `${designSnapshot(d).rooms.find((q) => q.key === r.key)?.mark ?? ''} ${r.name}`.trim();
function grouped(list: readonly Finding[], by: Group, d: Design) {
  const levels = new Map(d.levels.map((l) => [l.id, l.name]));
  const m = new Map<string, { key: string; name: string; list: Finding[] }>();
  const put = (key: string, name: string, x: Finding) => (m.get(key) ?? m.set(key, { key, name, list: [] }).get(key)!).list.push(x);
  for (const x of list) {
    if (by === 'system') put(x.category, FINDING_CATEGORIES[x.category], x);
    else if (by === 'level') put(x.levelId ?? '', x.levelId ? (levels.get(x.levelId) ?? '') : 'Whole design', x);
    else {
      const places = by === 'room' ? x.rooms.map((r) => [r.key, roomNameOf(d, r)] as const) : x.containerIds.map((c) => [c, nameOf(d, c)] as const);
      for (const [key, name] of places.length ? places : [['', 'Whole design'] as const]) put(key, name, x);
    }
  }
  return [...m.values()];
}
const nameOf = (d: Design, id: string) => {
  const c = d.entities[id];
  return c?.kind === 'container' ? `${designSnapshot(d).marks.containers.get(id) ?? ''} ${containerLabel(c)}`.trim() : id;
};
/** findings of one rule together */
function runs(list: readonly Finding[]): Finding[][] {
  const m = new Map<string, Finding[]>();
  for (const x of list) m.set(`${x.rule}|${x.severity}`, [...(m.get(`${x.rule}|${x.severity}`) ?? []), x]);
  return [...m.values()];
}

/** What is changed along with the parts of a finding. */
function Tied({ ids }: { ids: readonly string[] }) {
  const { doc } = useStore();
  const tied = tiedTo(doc, ids);
  if (!tied.length) return null;
  return (
    <>
      <dt>Goes along with it</dt>
      <dd data-role="tied">{tied.join('; ')}</dd>
    </>
  );
}
