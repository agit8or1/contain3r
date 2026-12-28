/**
 * Commands of the cost dashboard (milestone 9): budget, saved estimate revisions and design
 * alternatives. Each is one undo step. An alternative never changes the design it is compared with;
 * using one replaces what is built and keeps the project's name, budget, history and alternatives.
 */
import type { Draft } from 'immer';
import {
  CHECKLIST_KEY,
  CHECKLIST_LIMITS,
  ESTIMATE_LIMITS,
  alternativeDesign,
  budgetSchema,
  checklistMarkSchema,
  estimateRevisionSchema,
  newId,
  type AlternativeDesign,
  type ChecklistMark,
  type Design,
  type EstimateRevision,
  type ProjectBudget,
} from '@contain3r/model/v4';
import { CommandError, type Mutation } from './store.js';

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Set the project's budget; null, or a budget without amounts, removes it. */
export function setBudget(b: ProjectBudget | null): Mutation {
  return {
    label: 'Change budget',
    recipe: (d) => {
      const by = Object.fromEntries(Object.entries(b?.byCategory ?? {}).filter(([, v]) => v !== undefined));
      const next: ProjectBudget = { ...(b?.totalCents !== undefined ? { totalCents: b.totalCents } : {}), ...(Object.keys(by).length ? { byCategory: by } : {}) };
      const r = budgetSchema.safeParse(next);
      if (!r.success) throw new CommandError('the budget must be amounts of zero or more');
      if (Object.keys(next).length) d.budget = next;
      else delete d.budget;
    },
  };
}

/** Save the estimate as it stands (the oldest one goes when the list is full). */
export function saveEstimateRevision(rev: EstimateRevision): Mutation {
  return {
    label: 'Save estimate revision',
    recipe: (d) => {
      const r = estimateRevisionSchema.safeParse(rev);
      if (!r.success) throw new CommandError(`estimate revision: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      if (d.estimateHistory?.some((x) => x.id === rev.id)) throw new CommandError('this revision is already saved');
      d.estimateHistory = [...(d.estimateHistory ?? []), r.data as EstimateRevision].slice(-ESTIMATE_LIMITS.maxRevisions);
    },
  };
}
export function removeEstimateRevision(id: string): Mutation {
  return {
    label: 'Remove estimate revision',
    recipe: (d) => {
      const left = (d.estimateHistory ?? []).filter((r) => r.id !== id);
      if (left.length === (d.estimateHistory ?? []).length) throw new CommandError('no such revision');
      if (left.length) d.estimateHistory = left;
      else delete d.estimateHistory;
    },
  };
}

const cleanName = (name: string) => {
  const n = name.trim().slice(0, 120);
  if (!n) throw new CommandError('give the alternative a name');
  return n;
};

/** Keep a design beside this one as an alternative. */
export function saveAlternative(name: string, design: Design | AlternativeDesign, opts: { id?: string; at?: Date } = {}): Mutation {
  return {
    label: 'Save alternative',
    recipe: (d) => {
      const n = cleanName(name);
      const all = (d.alternatives ??= {});
      const id = opts.id ?? newId();
      if (!all[id] && Object.keys(all).length >= ESTIMATE_LIMITS.maxAlternatives) throw new CommandError(`at most ${ESTIMATE_LIMITS.maxAlternatives} alternatives: remove one first`);
      all[id] = { ...(all[id]?.notes ? { notes: all[id].notes } : {}), id, name: n, createdAt: (opts.at ?? new Date()).toISOString(), design: alternativeDesign(design as Design) as Draft<AlternativeDesign> };
    },
  };
}
/** copies made by the program before it corrects a design as a whole: the newest ones are kept beside the owner's own */
const SNAPSHOT = 'before-correct-';
/** how many of each: single corrections come often, and may not push out the copy from before a whole run */
const SNAPSHOTS = { all: 3, one: 2, optimize: 1 } as const;
export type SnapshotOf = keyof typeof SNAPSHOTS;
const kindOf = (id: string): SnapshotOf => (id.startsWith(`${SNAPSHOT}one-`) ? 'one' : id.startsWith(`${SNAPSHOT}optimize-`) ? 'optimize' : 'all');
export function saveSnapshot(name: string, design: Design, at = new Date(), of: SnapshotOf = 'all'): Mutation {
  return {
    label: 'Keep a copy',
    recipe: (d) => {
      const all = (d.alternatives ??= {});
      const mine = Object.values(all).filter((a) => a.id.startsWith(SNAPSHOT)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      const same = mine.filter((a) => kindOf(a.id) === of);
      while (same.length >= SNAPSHOTS[of]) delete all[same.shift()!.id];
      // no room beside the owner's own: the oldest copy of a single correction goes first
      const oldest = mine.filter((a) => all[a.id]).sort((a, b) => Number(kindOf(b.id) === 'one') - Number(kindOf(a.id) === 'one'));
      while (oldest.length && Object.keys(all).length >= ESTIMATE_LIMITS.maxAlternatives) delete all[oldest.shift()!.id];
      if (Object.keys(all).length >= ESTIMATE_LIMITS.maxAlternatives) throw new CommandError(`at most ${ESTIMATE_LIMITS.maxAlternatives} alternatives: remove one first`);
      const id = `${SNAPSHOT}${of === 'all' ? '' : `${of}-`}${newId()}`;
      all[id] = { id, name: cleanName(name), createdAt: at.toISOString(), design: alternativeDesign(design) as Draft<AlternativeDesign> };
    },
  };
}
export function renameAlternative(id: string, name: string): Mutation {
  return {
    label: 'Rename alternative',
    recipe: (d) => {
      const a = d.alternatives?.[id];
      if (!a) throw new CommandError('no such alternative');
      a.name = cleanName(name);
    },
  };
}
export function removeAlternative(id: string): Mutation {
  return {
    label: 'Remove alternative',
    recipe: (d) => {
      if (!d.alternatives?.[id]) throw new CommandError('no such alternative');
      delete d.alternatives[id];
      if (!Object.keys(d.alternatives).length) delete d.alternatives;
    },
  };
}

/** what stays the project's own when an alternative is used */
const PROJECT_KEYS = new Set(['schema', 'schemaVersion', 'id', 'name', 'createdAt', 'updatedAt', 'units', 'provenance', 'alternatives', 'estimateHistory', 'checklist', 'budget', 'frozenEstimate', 'intent']);

/**
 * Make the design what an alternative holds. Unchanged parts are left alone and items are replaced
 * one by one, so the views and the takeoff update only what differs.
 */
export function applyAlternative(id: string): Mutation {
  return {
    label: 'Use alternative',
    select: [],
    recipe: (draft) => {
      const alt = draft.alternatives?.[id];
      if (!alt) throw new CommandError('no such alternative');
      const from = JSON.parse(JSON.stringify(alt.design)) as Record<string, unknown>;
      const d = draft as unknown as Record<string, unknown>;
      const next = from.entities as Record<string, unknown>;
      const cur = d.entities as Record<string, unknown>;
      for (const k of Object.keys(cur)) if (!Object.hasOwn(next, k)) delete cur[k];
      for (const [k, v] of Object.entries(next)) if (!Object.hasOwn(cur, k) || !same(cur[k], v)) cur[k] = v;
      for (const k of new Set([...Object.keys(d), ...Object.keys(from)])) {
        if (k === 'entities' || PROJECT_KEYS.has(k)) continue;
        if (!Object.hasOwn(from, k)) delete d[k];
        else if (!same(d[k], from[k])) d[k] = from[k];
      }
    },
  };
}

/** Tick a task of the construction checklist, mark it not needed, or note something; null clears the state. */
export function markChecklistTask(task: string, state: 'done' | 'not-needed' | null, note?: string, now = new Date()): Mutation {
  return {
    label: state === null ? 'Change checklist' : state === 'done' ? 'Tick checklist task' : 'Mark task not needed',
    recipe: (d) => {
      if (!CHECKLIST_KEY.test(task)) throw new CommandError('no such task');
      const old = d.checklist?.[task];
      const text = (note ?? old?.note ?? '').trim();
      const r = checklistMarkSchema.safeParse({ ...(state ? { state, at: (old?.state === state && old.at) || now.toISOString() } : {}), ...(text ? { note: text } : {}) });
      if (!r.success) throw new CommandError(`a note is at most ${CHECKLIST_LIMITS.note} characters`);
      const next = { ...(d.checklist ?? {}) };
      if (Object.keys(r.data).length) next[task] = r.data as ChecklistMark;
      else delete next[task];
      if (Object.keys(next).length > CHECKLIST_LIMITS.marks) throw new CommandError('too many checklist marks');
      if (Object.keys(next).length) d.checklist = next;
      else delete d.checklist;
    },
  };
}
