/** Trials, alternatives, budget and estimate revisions (construction estimating milestone 9). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validateDesign, type Design, type EstimateRevision } from '@contain3r/model/v4';
import { TakeoffV2Engine, computeTakeoffV2 } from '@contain3r/engine';
import { Autosaver, EditorStore, MemoryRepository, applyAlternative, removeAlternative, removeEstimateRevision, renameAlternative, saveAlternative, saveEstimateRevision, setBudget, setRateLine, type Mutation } from '../src/index.js';

const box = (id: string, cy = 0): Mutation => ({ label: `Add ${id}`, recipe: (d) => void (d.entities[id] = { id, kind: 'container', levelId: d.levels[0]!.id, spec: '40hc', cx: 0, cy, rot: 0 }) });
const start = () => {
  const s = new EditorStore(emptyDesign('t'));
  s.execute(box('a'));
  return s;
};

describe('trial', () => {
  it('cancel gives back the very same design, history and redo', () => {
    const s = start();
    s.execute(box('gone', 9_000));
    s.undo();
    const before = s.doc;
    s.startTrial();
    s.execute(box('b', 5_000));
    s.execute(box('c', 10_000));
    expect(s.committedDoc).toBe(before);
    expect(Object.keys(s.doc.entities)).toEqual(['a', 'b', 'c']);
    s.cancelTrial();
    expect(s.doc).toBe(before);
    expect(s.inTrial).toBe(false);
    expect(s.redo()).toBe(true);
    expect(s.doc.entities.gone).toBeDefined();
  });
  it('apply is one undo step', () => {
    const s = start();
    const before = s.doc;
    s.startTrial();
    s.execute(box('b', 5_000));
    s.execute(box('c', 10_000));
    s.applyTrial();
    expect(s.historySize().undo).toBe(2);
    s.undo();
    expect(s.doc.entities).toEqual(before.entities);
    s.redo();
    expect(Object.keys(s.doc.entities)).toEqual(['a', 'b', 'c']);
  });
  it('undo inside a trial stops at its start', () => {
    const s = start();
    s.startTrial();
    expect(s.getSnapshot().canUndo).toBe(false);
    expect(s.undo()).toBe(false);
    s.execute(box('b', 5_000));
    expect(s.undo()).toBe(true);
    expect(s.undo()).toBe(false);
    expect(Object.keys(s.doc.entities)).toEqual(['a']);
  });
  it('listeners see every change: an incremental takeoff equals a full one through try, cancel, apply', () => {
    const s = start();
    const eng = new TakeoffV2Engine();
    let items = eng.update(s.doc).items;
    s.onChange((e) => (items = eng.update(e.doc).items));
    s.startTrial();
    s.execute(box('b', 2_438));
    s.cancelTrial();
    expect(items).toEqual(computeTakeoffV2(s.doc).items);
    s.startTrial();
    s.execute(box('b', 2_438));
    s.applyTrial();
    expect(items).toEqual(computeTakeoffV2(s.doc).items);
  });
  it('starts by itself with a building edit, not with a price; a drag that comes to nothing leaves none', () => {
    const s = start();
    s.autoTrial = true;
    s.execute(setRateLine({ category: 'permit', unit: 'lump', rateCents: 100, priceClass: 'estimate', diy: false, include: true }));
    expect(s.inTrial).toBe(false);
    s.begin('Move');
    s.preview((d) => void ((d.entities.a as { cx: number }).cx = 500));
    expect(s.inTrial).toBe(true);
    s.cancel();
    expect(s.inTrial).toBe(false);
    s.execute(box('b', 5_000));
    expect(s.inTrial).toBe(true);
    expect(Object.keys(s.committedDoc.entities)).toEqual(['a']);
  });
  it('tried changes are not saved until they are applied', async () => {
    const s = start();
    const repo = new MemoryRepository();
    const saver = new Autosaver(s, repo, 1);
    saver.markDirty();
    await saver.flush();
    const saved = async () => {
      const r = await repo.load(s.doc.id);
      return r.ok ? Object.keys(r.design.entities) : [];
    };
    s.startTrial();
    s.execute(box('b', 5_000));
    saver.markDirty();
    await saver.flush();
    expect(await saved()).toEqual(['a']);
    s.applyTrial();
    await saver.flush();
    expect(await saved()).toEqual(['a', 'b']);
    saver.dispose();
  });
});

describe('alternatives', () => {
  const withAlternative = () => {
    const s = start();
    s.execute(setBudget({ totalCents: 10_000_00 }));
    const base = s.doc;
    s.startTrial();
    s.execute(box('b', 5_000));
    s.execute({ label: 'takeoff', recipe: (d) => void (d.takeoff = { slots: { 'cut.method': 'cut.plasma' } }) });
    const tried = s.doc;
    s.cancelTrial();
    expect(s.execute(saveAlternative('Two boxes', tried, { id: 'alt' })).ok).toBe(true);
    return { s, base };
  };
  it('saved beside the design without changing what is built, and kept in the file', () => {
    const { s, base } = withAlternative();
    expect(s.doc.entities).toBe(base.entities);
    expect(Object.keys(s.doc.alternatives!.alt!.design.entities)).toEqual(['a', 'b']);
    expect('budget' in s.doc.alternatives!.alt!.design).toBe(false);
    const f = parseDesignFile(serializeDesignV4(s.doc));
    expect(f.ok && f.design.alternatives).toEqual(s.doc.alternatives);
  });
  it('using it replaces what is built, keeps name, budget and alternatives; undo gives the design back', () => {
    const { s } = withAlternative();
    const before = s.doc;
    s.execute(applyAlternative('alt'));
    expect(Object.keys(s.doc.entities)).toEqual(['a', 'b']);
    expect(s.doc.entities.a).toBe(before.entities.a); // unchanged items are not touched
    expect(s.doc.takeoff).toEqual({ slots: { 'cut.method': 'cut.plasma' } });
    expect(s.doc).toMatchObject({ id: before.id, name: 't', budget: { totalCents: 10_000_00 } });
    expect(s.doc.alternatives!.alt).toBeDefined();
    s.undo();
    expect(s.doc.entities).toEqual(before.entities);
    expect(s.doc.takeoff).toBeUndefined();
  });
  it('rename, remove, a name is needed, at most eight', () => {
    const { s } = withAlternative();
    s.execute(renameAlternative('alt', ' Pair '));
    expect(s.doc.alternatives!.alt!.name).toBe('Pair');
    expect(s.execute(saveAlternative('  ', s.doc)).ok).toBe(false);
    for (let i = 0; i < 7; i++) expect(s.execute(saveAlternative(`n${i}`, s.doc)).ok).toBe(true);
    expect(s.execute(saveAlternative('ninth', s.doc)).ok).toBe(false);
    for (const id of Object.keys(s.doc.alternatives!)) s.execute(removeAlternative(id));
    expect(s.doc.alternatives).toBeUndefined();
  });
  it('a damaged alternative is dropped with a warning; the design still opens', () => {
    const { s } = withAlternative();
    const raw = JSON.parse(serializeDesignV4(s.doc)) as Design;
    raw.alternatives!.bad = { ...raw.alternatives!.alt!, id: 'other' };
    (raw.alternatives!.alt!.design as Design).alternatives = { x: raw.alternatives!.bad };
    const v = validateDesign(raw);
    if (!v.ok) throw new Error('not opened');
    expect(Object.keys(v.design.alternatives!)).toEqual(['alt']);
    expect('alternatives' in v.design.alternatives!.alt!.design).toBe(false);
    expect(v.issues.some((i) => i.path === 'alternatives.bad')).toBe(true);
  });
});

describe('budget and revisions', () => {
  const rev = (id: string): EstimateRevision => ({ id, at: '2026-12-22T12:00:00.000Z', label: id, totalCents: 5, complete: false, priced: 1, toPrice: 2, livingSf: 600, byCategory: { other: 5 }, byClass: { estimate: 5 } });
  it('budget: set, saved in the file, cleared', () => {
    const s = start();
    s.execute(setBudget({ totalCents: 500, byCategory: { roofing: 100 } }));
    const f = parseDesignFile(serializeDesignV4(s.doc));
    expect(f.ok && f.design.budget).toEqual({ totalCents: 500, byCategory: { roofing: 100 } });
    expect(s.execute(setBudget({ totalCents: -1 })).ok).toBe(false);
    s.execute(setBudget(null));
    expect(s.doc.budget).toBeUndefined();
  });
  it('revisions: saved once each, kept in the file, the oldest goes past 100', () => {
    const s = start();
    for (let i = 0; i < 101; i++) expect(s.execute(saveEstimateRevision(rev(`r${i}`))).ok).toBe(true);
    expect(s.execute(saveEstimateRevision(rev('r5'))).ok).toBe(false);
    expect(s.doc.estimateHistory).toHaveLength(100);
    expect(s.doc.estimateHistory![0]!.id).toBe('r1');
    const f = parseDesignFile(serializeDesignV4(s.doc));
    expect(f.ok && f.design.estimateHistory).toEqual(s.doc.estimateHistory);
    s.execute(removeEstimateRevision('r1'));
    expect(s.doc.estimateHistory).toHaveLength(99);
  });
});
