/**
 * Editor store: the single owner of the design document.
 *
 * - Every change to the design goes through `execute` (one undo step) or a transaction
 *   (`begin` → `preview`… → `commit`, used for drags: many previews, one undo step).
 * - Changes are recorded as Immer patches; undo/redo apply inverse/forward patches, so history
 *   cost is proportional to what changed, not to the size of the design.
 * - Every change emits a ChangeEvent carrying the patches and the set of dirty entity ids. That
 *   stream drives rendering, the spatial index, autosave and material recalculation.
 * - A trial (`startTrial`) holds edits apart from the design until they are applied (one undo step),
 *   cancelled, or kept as an alternative: `committedDoc` stays the design as it was, and is what is
 *   saved meanwhile.
 * - Selection and the active level are UI state: not saved in the design, not undoable on their
 *   own, but restored with the undo step that changed the design.
 */
import { keptRooms } from './room-names.js';
import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';
import type { Design } from '@contain3r/model/v4';

enablePatches();

/** a command error from this module or from another copy of it (the on-demand panel scripts bundle their own) */
export const isCommandError = (e: unknown): e is Error => e instanceof CommandError || (e instanceof Error && e.name === 'CommandError');

export class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandError';
  }
}

export interface Mutation {
  label: string;
  /** Mutate the draft. Throw CommandError to reject the command without changing anything. */
  recipe: (draft: Draft<Design>) => void;
  /** Selection after the command (default: unchanged, minus deleted ids). */
  select?: string[];
}

export type ChangeSource = 'execute' | 'preview' | 'commit' | 'cancel' | 'undo' | 'redo' | 'load';

export interface ChangeEvent {
  doc: Design;
  prev: Design;
  patches: readonly Patch[];
  /** Entity ids added, changed or removed. */
  dirty: ReadonlySet<string>;
  /** True when something outside `entities` changed (levels, spaces, allowances, name…) or all entities were replaced. */
  structural: boolean;
  source: ChangeSource;
  label: string;
}

interface HistoryEntry {
  label: string;
  patches: Patch[];
  inverse: Patch[];
  selBefore: string[];
  selAfter: string[];
  levelBefore: string;
  levelAfter: string;
}

export interface Result {
  ok: boolean;
  error?: string;
}

export interface Snapshot {
  doc: Design;
  selection: ReadonlySet<string>;
  activeLevelId: string;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  /** increments on every change of any kind */
  version: number;
  inTransaction: boolean;
  /** the design as it was before the trial in progress; null when there is none */
  trialBase: Design | null;
}

export const HISTORY_LIMIT = 500;

export function dirtyFromPatches(patches: readonly Patch[]): { dirty: Set<string>; structural: boolean } {
  const dirty = new Set<string>();
  let structural = false;
  for (const p of patches) {
    if (p.path[0] === 'entities' && p.path.length >= 2) dirty.add(String(p.path[1]));
    else if (p.path[0] !== 'updatedAt') structural = true;
  }
  return { dirty, structural };
}

/** Parts of a design whose change alters what is built (pricing and project data are not among them). */
const BUILT = new Set<string | number>(['entities', 'levels', 'spaces', 'takeoff', 'insulation', 'structure', 'weatherproofing', 'roofing', 'foundation', 'selections']);
const altersBuild = (patches: readonly Patch[]) => patches.some((p) => p.path.length === 0 || BUILT.has(p.path[0]!));

export class EditorStore {
  /** start a trial by itself with the first edit that alters what is built (cost preview) */
  autoTrial = false;
  /** what else belongs in the undo step that led from one design to the other (a copy from before a big change) */
  alongside: ((before: Design, after: Design, at: Date) => Mutation | null) | null = null;
  private trial: { doc: Design; from: number; redo: HistoryEntry[]; selection: ReadonlySet<string>; level: string } | null = null;
  private _doc: Design;
  private _selection: ReadonlySet<string> = new Set();
  private _level: string;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private tx: { label: string; patches: Patch[]; inverse: Patch[]; selBefore: string[]; levelBefore: string; base: Design } | null = null;
  private docListeners = new Set<(e: ChangeEvent) => void>();
  private uiListeners = new Set<() => void>();
  private version = 0;
  private snap: Snapshot | null = null;
  /** Clock for updatedAt (injectable for tests). */
  now: () => Date = () => new Date();

  constructor(doc: Design) {
    this._doc = doc;
    this._level = doc.levels[0]!.id;
  }

  get doc(): Design {
    return this._doc;
  }
  /** the design without the changes being tried: what is saved */
  get committedDoc(): Design {
    return this.trial?.doc ?? this._doc;
  }
  get inTrial(): boolean {
    return !!this.trial;
  }
  get selection(): ReadonlySet<string> {
    return this._selection;
  }
  get activeLevelId(): string {
    return this._level;
  }

  /** Subscribe to design changes (with patches). */
  onChange(fn: (e: ChangeEvent) => void): () => void {
    this.docListeners.add(fn);
    return () => this.docListeners.delete(fn);
  }
  /** Subscribe to any state change (design, selection, level, history). For UI bindings. */
  subscribe = (fn: () => void): (() => void) => {
    this.uiListeners.add(fn);
    return () => this.uiListeners.delete(fn);
  };
  getSnapshot = (): Snapshot => {
    if (!this.snap)
      this.snap = {
        doc: this._doc,
        selection: this._selection,
        activeLevelId: this._level,
        canUndo: this.undoStack.length > (this.trial?.from ?? 0) && !this.tx,
        canRedo: this.redoStack.length > 0 && !this.tx,
        undoLabel: this.undoStack.length > (this.trial?.from ?? 0) ? this.undoStack.at(-1)!.label : null,
        redoLabel: this.redoStack.at(-1)?.label ?? null,
        version: this.version,
        inTransaction: !!this.tx,
        trialBase: this.trial?.doc ?? null,
      };
    return this.snap;
  };

  private notifyUi() {
    this.version++;
    this.snap = null;
    for (const fn of this.uiListeners) fn();
  }

  private emit(prev: Design, patches: readonly Patch[], source: ChangeSource, label: string, forceStructural = false) {
    const { dirty, structural } = dirtyFromPatches(patches);
    const ev: ChangeEvent = { doc: this._doc, prev, patches, dirty, structural: structural || forceStructural, source, label };
    for (const fn of this.docListeners) fn(ev);
  }

  /** Drop selected ids that no longer exist and fix the active level. */
  private reconcile() {
    const sel = [...this._selection].filter((id) => id in this._doc.entities);
    if (sel.length !== this._selection.size) this._selection = new Set(sel);
    if (!this._doc.levels.some((l) => l.id === this._level)) this._level = this._doc.levels[0]!.id;
  }

  private produce(recipe: (d: Draft<Design>) => void, stamp: boolean): [Design, Patch[], Patch[]] {
    const at = this.now().toISOString();
    const [next, patches, inverse] = produceWithPatches(this._doc, (d) => {
      recipe(d);
      if (stamp) d.updatedAt = at;
    });
    return [next, [...patches], [...inverse]];
  }

  /** what `alongside` adds to the step from `before` to the design as it is now */
  private withAlongside(before: Design): [Patch[], Patch[]] {
    const all: [Patch[], Patch[]] = [[], []];
    const add = (recipe: Mutation['recipe']) => {
      const [next, patches, inverse] = this.produce(recipe, false);
      this._doc = next;
      all[0].push(...patches);
      all[1].unshift(...inverse);
    };
    const kept = keptRooms(before, this._doc);
    if (Object.keys(kept).length) add((d) => { for (const [k, tag] of Object.entries(kept)) if (tag) d.spaces[k] = tag; else delete d.spaces[k]; });
    // a trial can be given up as a whole: it counts as one step, when it is applied
    const m = this.trial ? null : this.alongside?.(before, this._doc, this.now());
    if (m) add(m.recipe);
    return all;
  }

  /** Run one command as one undo step. */
  execute(m: Mutation): Result {
    if (this.tx) return { ok: false, error: 'another edit is in progress' };
    let next: Design, patches: Patch[], inverse: Patch[];
    try {
      [next, patches, inverse] = this.produce(m.recipe, true);
    } catch (e) {
      if (isCommandError(e)) return { ok: false, error: e.message };
      throw e;
    }
    if (patches.length <= 1 && patches.every((p) => p.path[0] === 'updatedAt')) {
      if (m.select) this.setSelection(m.select);
      return { ok: true };
    }
    if (this.autoTrial && !this.trial && altersBuild(patches)) this.openTrial();
    const prev = this._doc;
    const selBefore = [...this._selection];
    const levelBefore = this._level;
    this._doc = next;
    const [alsoP, alsoI] = this.withAlongside(prev);
    patches = [...patches, ...alsoP];
    inverse = [...alsoI, ...inverse];
    if (m.select) this._selection = new Set(m.select);
    this.reconcile();
    this.pushHistory({ label: m.label, patches, inverse, selBefore, selAfter: [...this._selection], levelBefore, levelAfter: this._level });
    this.emit(prev, patches, 'execute', m.label);
    this.notifyUi();
    return { ok: true };
  }

  private pushHistory(h: HistoryEntry) {
    this.undoStack.push(h);
    // a trial keeps every step: cancelling needs them all
    if (this.undoStack.length > HISTORY_LIMIT && !this.trial) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Start a transaction (e.g. a drag). */
  begin(label: string): void {
    if (this.tx) this.cancel();
    this.tx = { label, patches: [], inverse: [], selBefore: [...this._selection], levelBefore: this._level, base: this._doc };
    this.notifyUi();
  }

  /** Apply an intermediate change inside the current transaction. */
  preview(recipe: (d: Draft<Design>) => void): Result {
    if (!this.tx) return { ok: false, error: 'no transaction' };
    let next: Design, patches: Patch[], inverse: Patch[];
    try {
      [next, patches, inverse] = this.produce(recipe, false);
    } catch (e) {
      if (isCommandError(e)) return { ok: false, error: e.message };
      throw e;
    }
    if (!patches.length) return { ok: true };
    if (this.autoTrial && !this.trial && altersBuild(patches)) this.openTrial();
    const prev = this._doc;
    this._doc = next;
    this.tx.patches.push(...patches);
    this.tx.inverse = [...inverse, ...this.tx.inverse];
    this.emit(prev, patches, 'preview', this.tx.label);
    this.notifyUi();
    return { ok: true };
  }

  /** Finish the transaction as one undo step (nothing is recorded if nothing changed). */
  commit(select?: string[]): void {
    const tx = this.tx;
    if (!tx) return;
    this.tx = null;
    if (!tx.patches.length) {
      this.dropEmptyTrial();
      if (select) this._selection = new Set(select);
      this.notifyUi();
      return;
    }
    const prev = this._doc;
    const [next, stampP, stampI] = this.produce(() => {}, true);
    this._doc = next;
    const [alsoP, alsoI] = this.withAlongside(tx.base);
    if (select) this._selection = new Set(select);
    this.reconcile();
    this.pushHistory({
      label: tx.label,
      patches: [...compact([...tx.patches, ...stampP]), ...alsoP],
      inverse: [...alsoI, ...compact([...stampI, ...tx.inverse])],
      selBefore: tx.selBefore,
      selAfter: [...this._selection],
      levelBefore: tx.levelBefore,
      levelAfter: this._level,
    });
    this.emit(prev, [...tx.patches, ...stampP, ...alsoP], 'commit', tx.label);
    this.notifyUi();
  }

  /** Abandon the transaction, restoring the design as it was before `begin`. */
  cancel(): void {
    const tx = this.tx;
    if (!tx) return;
    this.tx = null;
    if (tx.inverse.length) {
      const prev = this._doc;
      this._doc = applyPatches(this._doc, tx.inverse);
      this.emit(prev, tx.inverse, 'cancel', tx.label);
    }
    this.dropEmptyTrial();
    this.reconcile();
    this.notifyUi();
  }

  get inTransaction(): boolean {
    return !!this.tx;
  }

  /* ------------------------------------------------------------ trial */

  private openTrial() {
    this.trial = { doc: this._doc, from: this.undoStack.length, redo: this.redoStack, selection: this._selection, level: this._level };
    this.redoStack = [];
  }
  /** a trial begun by a drag that came to nothing */
  private dropEmptyTrial() {
    if (this.autoTrial && this.trial && this.undoStack.length === this.trial.from && !this.redoStack.length) {
      this.redoStack = this.trial.redo;
      this.trial = null;
    }
  }

  /** Hold the edits that follow apart from the design until applyTrial or cancelTrial. */
  startTrial(): boolean {
    if (this.tx || this.trial) return false;
    this.openTrial();
    this.notifyUi();
    return true;
  }

  /** Keep the tried edits, as one undo step. */
  applyTrial(label = 'Apply tried changes'): boolean {
    const t = this.trial;
    if (!t || this.tx) return false;
    const steps = this.undoStack.slice(t.from);
    this.trial = null;
    this.redoStack = [];
    this.undoStack.length = t.from;
    if (steps.length) {
      const [alsoP, alsoI] = this.withAlongside(t.doc);
      const patches = [...steps.flatMap((h) => h.patches), ...alsoP];
      const inverse = [...alsoI, ...steps.toReversed().flatMap((h) => h.inverse)];
      this.pushHistory({ label: steps.length === 1 ? steps[0]!.label : label, patches, inverse, selBefore: steps[0]!.selBefore, selAfter: [...this._selection], levelBefore: steps[0]!.levelBefore, levelAfter: this._level });
      this.emit(t.doc, patches, 'commit', label);
    }
    this.notifyUi();
    return true;
  }

  /** Drop the tried edits: the design is as it was when the trial started. */
  cancelTrial(): boolean {
    if (this.tx) this.cancel();
    const t = this.trial;
    if (!t) return false;
    const inverse = this.undoStack.slice(t.from).toReversed().flatMap((h) => h.inverse);
    this.undoStack.length = t.from;
    this.redoStack = t.redo;
    this.trial = null;
    const prev = this._doc;
    this._doc = t.doc;
    this._selection = t.selection;
    this._level = t.level;
    this.reconcile();
    if (inverse.length) this.emit(prev, inverse, 'cancel', 'Cancel tried changes');
    this.notifyUi();
    return true;
  }

  undo(): boolean {
    if (this.tx || this.undoStack.length <= (this.trial?.from ?? 0)) return false;
    const h = this.undoStack.pop();
    if (!h) return false;
    const prev = this._doc;
    this._doc = applyPatches(this._doc, h.inverse);
    this._selection = new Set(h.selBefore);
    this._level = h.levelBefore;
    this.reconcile();
    this.redoStack.push(h);
    this.emit(prev, h.inverse, 'undo', h.label);
    this.notifyUi();
    return true;
  }

  redo(): boolean {
    if (this.tx) return false;
    const h = this.redoStack.pop();
    if (!h) return false;
    const prev = this._doc;
    this._doc = applyPatches(this._doc, h.patches);
    this._selection = new Set(h.selAfter);
    this._level = h.levelAfter;
    this.reconcile();
    this.undoStack.push(h);
    this.emit(prev, h.patches, 'redo', h.label);
    this.notifyUi();
    return true;
  }

  /** Replace the whole design (open/import/new project). Clears history. */
  load(doc: Design): void {
    if (this.tx) this.tx = null;
    this.trial = null;
    const prev = this._doc;
    this._doc = doc;
    this.undoStack = [];
    this.redoStack = [];
    this._selection = new Set();
    this._level = doc.levels[0]!.id;
    this.emit(prev, [{ op: 'replace', path: [], value: doc }], 'load', 'Open design', true);
    this.notifyUi();
  }

  setSelection(ids: Iterable<string>): void {
    const s = new Set([...ids].filter((id) => id in this._doc.entities));
    if (s.size === this._selection.size && [...s].every((id) => this._selection.has(id))) return;
    this._selection = s;
    this.notifyUi();
  }

  setActiveLevel(levelId: string): void {
    if (levelId === this._level || !this._doc.levels.some((l) => l.id === levelId)) return;
    this._level = levelId;
    this._selection = new Set();
    this.notifyUi();
  }

  historySize(): { undo: number; redo: number } {
    return { undo: this.undoStack.length, redo: this.redoStack.length };
  }
}

/**
 * Collapse successive replace patches to the same path (a drag produces hundreds), keeping
 * the last value. Order of first appearance is preserved. Only safe for 'replace' ops.
 */
function compact(patches: Patch[]): Patch[] {
  // only leaf field replacements (entities/<id>/<field>, updatedAt) can be safely collapsed
  if (patches.some((p) => p.op !== 'replace' || (p.path[0] === 'entities' ? p.path.length < 3 : p.path.length !== 1))) return patches;
  const last = new Map<string, Patch>();
  for (const p of patches) {
    const k = p.path.join('\u0000');
    last.delete(k);
    last.set(k, p);
  }
  return [...last.values()];
}
