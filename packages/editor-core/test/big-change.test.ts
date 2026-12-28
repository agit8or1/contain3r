/** Copies the program keeps by itself before a big change (directive section 32.2). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { EditorStore, MemoryRepository, alternativesFull, applyAlternative, copyBeforeBigChange, deleteEntities, keepStoredText, moveEntities, moveRecipe, renameDesign, saveAlternative, saveSnapshot, startInsulation, storedBeforeRepairs } from '../src/index.js';

const open = () => {
  const s = new EditorStore(structuredClone(sampleDesign('kitchen-theater-six')!));
  let t = Date.parse('2026-01-01T10:00:00Z');
  s.now = () => new Date(t);
  s.alongside = copyBeforeBigChange;
  return { s, later: (min: number) => void (t += min * 60_000) };
};
const names = (d: Design) => Object.values(d.alternatives ?? {}).map((a) => a.name.split(',')[0]);
const boxes = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container').map((e) => e.id);
const other = (d: Design) => Object.values(d.entities).find((e) => e.kind === 'furniture')!.id;

describe('a copy from before a big change', () => {
  it('holds the design as it was before containers moved, in the same undo step', () => {
    const { s } = open();
    const was = s.doc;
    expect(s.execute(moveEntities([boxes(was)[0]!], 500, 0)).ok).toBe(true);
    expect(names(s.doc)).toEqual(['Before the containers were moved']);
    expect(Object.values(s.doc.alternatives!)[0]!.design.entities).toEqual(was.entities);
    expect(s.historySize().undo).toBe(1);
    const moved = s.doc;
    s.undo();
    expect(s.doc).toEqual(was);
    s.redo();
    expect(s.doc).toEqual(moved);
    expect(validateDesign(JSON.parse(JSON.stringify(s.doc)))).toMatchObject({ ok: true, issues: [] });
  });
  it('is the design from before the drag, not from halfway', () => {
    const { s } = open();
    const was = s.doc;
    const id = boxes(was)[0]!;
    s.begin('Move');
    for (let i = 0; i < 5; i++) s.preview(moveRecipe([id], 100, 0));
    expect(s.doc.alternatives).toBeUndefined();
    s.commit();
    expect(Object.values(s.doc.alternatives!)[0]!.design.entities).toEqual(was.entities);
    s.undo();
    expect(s.doc).toEqual(was);
  });
  it('comes once an hour for each kind, and the newest replaces the one before', () => {
    const { s, later } = open();
    const id = boxes(s.doc)[0]!;
    s.execute(moveEntities([id], 500, 0));
    later(30);
    s.execute(moveEntities([id], 500, 0));
    expect(names(s.doc)).toHaveLength(1);
    s.execute(startInsulation('A'));
    expect(names(s.doc)).toEqual(['Before the containers were moved', 'Before the construction was changed']);
    later(61);
    const was = s.doc;
    s.execute(moveEntities([id], 500, 0));
    expect(names(s.doc)).toHaveLength(2);
    expect(Object.values(s.doc.alternatives!).some((a) => JSON.stringify(a.design.entities) === JSON.stringify(was.entities))).toBe(true);
  });
  it('is kept when a container is deleted, not when furniture moves or the project is renamed', () => {
    const { s } = open();
    s.execute(moveEntities([other(s.doc)], 100, 0));
    s.execute(renameDesign('Other'));
    expect(s.doc.alternatives).toBeUndefined();
    s.execute(deleteEntities([boxes(s.doc)[0]!]));
    expect(names(s.doc)).toEqual(['Before the containers were moved']);
  });
  it('a trial counts as one step, when it is applied; given up, it leaves nothing', () => {
    const { s } = open();
    const was = s.doc;
    s.startTrial();
    s.execute(moveEntities([boxes(was)[0]!], 500, 0));
    s.execute(moveEntities([boxes(was)[0]!], 500, 0));
    expect(s.doc.alternatives).toBeUndefined();
    s.applyTrial();
    expect(Object.values(s.doc.alternatives!)[0]!.design.entities).toEqual(was.entities);
    s.undo();
    expect(s.doc).toEqual(was);
    s.startTrial();
    s.execute(moveEntities([boxes(was)[0]!], 500, 0));
    s.cancelTrial();
    expect(s.doc).toEqual(was);
  });
  it('is not made twice when the step brings its own', () => {
    const { s, later } = open();
    const was = s.doc;
    s.startTrial();
    s.execute(saveSnapshot('Own', was, s.now(), 'optimize'));
    s.execute(moveEntities([boxes(was)[0]!], 500, 0));
    later(20);
    s.applyTrial();
    expect(names(s.doc)).toEqual(['Own']);
  });
  it('gives way to the owner’s own alternatives, which stay', () => {
    const { s } = open();
    s.execute(moveEntities([boxes(s.doc)[0]!], 500, 0));
    for (let i = 0; i < 8; i++) expect(s.execute(saveAlternative(`Mine ${i}`, s.doc)).ok).toBe(true);
    expect(names(s.doc)).toEqual(Array.from({ length: 8 }, (_, i) => `Mine ${i}`));
    expect(alternativesFull(s.doc)).toBe(true);
    expect(s.execute(saveAlternative('Ninth', s.doc)).ok).toBe(false);
    // nothing can be kept: the move itself still works
    expect(s.execute(startInsulation('A')).ok).toBe(true);
    expect(names(s.doc)).toHaveLength(8);
  });
  it('can be used again, and what it replaces is kept then', () => {
    const { s, later } = open();
    const was = s.doc;
    s.execute(moveEntities([boxes(was)[0]!], 500, 0));
    later(90);
    const moved = s.doc;
    expect(s.execute(applyAlternative(Object.keys(s.doc.alternatives!)[0]!)).ok).toBe(true);
    expect(s.doc.entities).toEqual(was.entities);
    expect(Object.values(s.doc.alternatives!).map((a) => a.design.entities)).toEqual([moved.entities]);
  });
});

it('the text of a converted project stays with it until the project is deleted', async () => {
  const repo = new MemoryRepository();
  await keepStoredText(repo, 'p1', '{"floors":[]}');
  expect(await storedBeforeRepairs(repo, 'p1')).toBe('{"floors":[]}');
  await repo.delete('p1');
  expect(await storedBeforeRepairs(repo, 'p1')).toBeNull();
});
