import * as fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { emptyDesign, serializeDesignV4, type ContainerEntity, type Design, type HostedOpening } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import {
  Autosaver,
  EditorStore,
  IdbRepository,
  MemoryRepository,
  storedBeforeRepairs,
  addEntities,
  addLevel,
  alignEntities,
  combineContainers,
  deleteEntities,
  deleteLevel,
  distributeEntities,
  duplicateEntities,
  expandGroups,
  groupEntities,
  makeContainer,
  makeFreeOpening,
  makeFurniture,
  makeHostedOpening,
  makeOutdoor,
  makeWall,
  moveEntities,
  moveLevel,
  moveRecipe,
  moveToLevel,
  renameDesign,
  renameLevel,
  resetAllowances,
  rotateEntities,
  separateContainers,
  setAllowanceRate,
  setProps,
  setSpaceTag,
  setUnits,
  stackContainers,
  ungroupEntities,
  type ChangeEvent,
} from '../src/index.js';

function fresh(): { store: EditorStore; L: string } {
  const d = emptyDesign('Test', new Date('2026-12-12T00:00:00Z'));
  const store = new EditorStore(d);
  store.now = () => new Date('2026-12-12T01:00:00Z');
  return { store, L: d.levels[0]!.id };
}
function addBox(store: EditorStore, L: string, cx: number, cy: number, spec: ContainerEntity['spec'] = '40hc'): string {
  const c = makeContainer(spec, { levelId: L, cx, cy });
  expect(store.execute(addEntities([c])).ok).toBe(true);
  return c.id;
}

describe('store: execute, undo, redo', () => {
  it('records one undo step per command and restores exactly', () => {
    const { store, L } = fresh();
    const d0 = store.doc;
    const a = addBox(store, L, 0, 0);
    const d1 = store.doc;
    store.execute(moveEntities([a], 1000, 0));
    expect((store.doc.entities[a] as ContainerEntity).cx).toBe(1000);
    expect(store.getSnapshot().undoLabel).toBe('Move');
    store.undo();
    expect(store.doc).toEqual(d1);
    store.undo();
    expect(store.doc).toEqual(d0);
    expect(store.undo()).toBe(false);
    store.redo();
    store.redo();
    expect((store.doc.entities[a] as ContainerEntity).cx).toBe(1000);
    expect(store.redo()).toBe(false);
  });
  it('rejects invalid commands without changing anything', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const before = store.doc;
    const r = store.execute(setProps(a, { cx: Number.NaN }));
    expect(r).toEqual({ ok: false, error: expect.stringContaining('cx must be between') });
    expect(store.doc).toBe(before);
    expect(store.historySize().undo).toBe(1);
    expect(store.execute(setProps('nope', { cx: 1 })).ok).toBe(false);
    expect(store.execute(setProps(a, { spec: '53hc' })).error).toMatch(/unknown container spec/);
    expect(store.execute(setProps(a, { bogus: 1 })).error).toMatch(/unknown property/);
  });
  it('a command that changes nothing adds no undo step', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    store.execute(setProps(a, { cx: 0 }));
    expect(store.historySize().undo).toBe(1);
  });
  it('new commands clear the redo stack; history is bounded', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    store.execute(moveEntities([a], 1, 0));
    store.undo();
    store.execute(moveEntities([a], 2, 0));
    expect(store.getSnapshot().canRedo).toBe(false);
    for (let i = 0; i < 600; i++) store.execute(moveEntities([a], 1, 0));
    expect(store.historySize().undo).toBe(500);
  });
  it('undo restores the selection and level that went with the step', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    expect([...store.selection]).toEqual([a]);
    store.execute(deleteEntities([a]));
    expect(store.selection.size).toBe(0);
    store.undo();
    expect([...store.selection]).toEqual([a]);
  });
});

describe('store: transactions (drags)', () => {
  it('many previews commit as one compacted undo step', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const before = store.doc;
    store.begin('Move');
    for (let i = 1; i <= 200; i++) store.preview(moveRecipe([a], 10, 5));
    expect(store.getSnapshot().canUndo).toBe(false); // no undo mid-drag
    store.commit([a]);
    expect((store.doc.entities[a] as ContainerEntity).cx).toBe(2000);
    expect(store.historySize().undo).toBe(2);
    store.undo();
    expect(store.doc.entities).toEqual(before.entities);
    store.redo();
    expect((store.doc.entities[a] as ContainerEntity).cy).toBe(1000);
  });
  it('cancel restores the design and records nothing; an empty drag records nothing', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const before = store.doc;
    store.begin('Move');
    store.preview(moveRecipe([a], 500, 0));
    store.cancel();
    expect(store.doc).toEqual(before);
    store.begin('Move');
    store.commit();
    expect(store.historySize().undo).toBe(1);
    expect(store.execute(moveEntities([a], 1, 1)).ok).toBe(true);
    store.begin('x');
    expect(store.execute(moveEntities([a], 1, 1)).ok).toBe(false);
    store.cancel();
  });
});

describe('store: change events', () => {
  it('report dirty entity ids, structural changes and sources', () => {
    const { store, L } = fresh();
    const evs: ChangeEvent[] = [];
    store.onChange((e) => evs.push(e));
    const a = addBox(store, L, 0, 0);
    store.execute(moveEntities([a], 5, 5));
    store.execute(addLevel('Upper'));
    store.undo();
    store.begin('drag');
    store.preview(moveRecipe([a], 1, 0));
    store.commit();
    expect(evs.map((e) => [e.source, [...e.dirty], e.structural])).toEqual([
      ['execute', [a], false],
      ['execute', [a], false],
      ['execute', [], true],
      ['undo', [], true],
      ['preview', [a], false],
      ['commit', [a], false],
    ]);
    const d2 = emptyDesign('Other');
    store.load(d2);
    expect(evs.at(-1)).toMatchObject({ source: 'load', structural: true });
    expect(store.historySize()).toEqual({ undo: 0, redo: 0 });
  });
  it('UI snapshot is stable between changes and updates after one', () => {
    const { store, L } = fresh();
    const s1 = store.getSnapshot();
    expect(store.getSnapshot()).toBe(s1);
    const fn = vi.fn();
    store.subscribe(fn);
    addBox(store, L, 0, 0);
    expect(fn).toHaveBeenCalled();
    expect(store.getSnapshot()).not.toBe(s1);
  });
});

describe('commands', () => {
  it('add validates level, coordinates and opening hosts, and clamps openings', () => {
    const { store, L } = fresh();
    expect(store.execute(addEntities([makeContainer('20std', { levelId: 'nope', cx: 0, cy: 0 })])).error).toMatch(/level/);
    expect(store.execute(addEntities([makeContainer('20std', { levelId: L, cx: 1e12, cy: 0 })])).error).toMatch(/out of range/);
    expect(store.execute(addEntities([makeHostedOpening('door', L, 'ghost', 'N', 0)])).error).toMatch(/opening/);
    const a = addBox(store, L, 0, 0, '20std');
    const o = makeHostedOpening('door', L, a, 'N', 99_999);
    store.execute(addEntities([o]));
    expect((store.doc.entities[o.id] as HostedOpening).offsetMm).toBeCloseTo(6058 - 457.2);
  });
  it('delete cascades to hosted openings and joins; locked items are kept', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const b = addBox(store, L, 0, 2438);
    store.execute(addEntities([makeHostedOpening('window', L, a, 'N', 3000)]));
    store.execute(combineContainers(a, b));
    expect(Object.keys(store.doc.entities)).toHaveLength(4);
    store.execute(deleteEntities([a]));
    expect(Object.keys(store.doc.entities)).toEqual([b]);
    store.execute(setProps(b, { locked: true }));
    expect(store.execute(deleteEntities([b])).ok).toBe(false);
  });
  it('setProps edits typed values and keeps openings on walls when a container shrinks', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0, '40hc');
    const o = makeHostedOpening('door', L, a, 'N', 11_000);
    store.execute(addEntities([o]));
    store.execute(setProps(a, { spec: '20std' }));
    expect((store.doc.entities[o.id] as HostedOpening).offsetMm).toBeCloseTo(6058 - 457.2);
    store.execute(setProps(a, { spec: 'custom' }));
    expect((store.doc.entities[a] as ContainerEntity).custom).toEqual({ lengthMm: 6058, widthMm: 2438, heightMm: 2591 });
    expect(store.execute(setProps(a, { custom: { lengthMm: 3000, widthMm: 2438, heightMm: 99_999 } })).ok).toBe(false);
    store.execute(setProps(a, { custom: { lengthMm: 3000, widthMm: 2438, heightMm: 2700 } }));
    expect((store.doc.entities[o.id] as HostedOpening).offsetMm).toBeCloseTo(3000 - 457.2);
    store.execute(setProps(a, { label: '  Kitchen box ' }));
    expect((store.doc.entities[a] as ContainerEntity).label).toBe('Kitchen box');
    store.execute(setProps(o.id, { type: 'slidingDoor' }));
    expect(store.doc.entities[o.id]).toMatchObject({ type: 'slidingDoor', widthMm: 1828.8 });
    store.execute(setProps(o.id, { side: 'E' }));
    // a 1828.8 mm door on the 2438 mm end wall: its centre must stay within [914.4, 1523.6]
    expect((store.doc.entities[o.id] as HostedOpening).offsetMm).toBeCloseTo(1523.6);
    expect(store.execute(setProps(a, { rot: 93 })).ok).toBe(true);
    expect((store.doc.entities[a] as ContainerEntity).rot).toBe(90);
  });
  it('rotate turns a group about its centre; hosted openings follow', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0, '20std');
    const b = addBox(store, L, 6058, 0, '20std');
    store.execute(rotateEntities([a, b]));
    const ra = containerRect(store.doc.entities[a] as ContainerEntity);
    const rb = containerRect(store.doc.entities[b] as ContainerEntity);
    // was a 12116 × 2438 row centred at (3029, 0); now a column of the same size
    expect([ra.minX, ra.maxX, ra.minY, rb.maxY]).toEqual([3029 - 1219, 3029 + 1219, -6058, 6058]);
    store.execute(rotateEntities([a, b], true));
    expect(store.doc.entities[a]).toMatchObject({ cx: 0, cy: 0, rot: 0 });
  });
  it('duplicate copies openings and joins with fresh ids', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const b = addBox(store, L, 0, 2438);
    store.execute(addEntities([makeHostedOpening('door', L, a, 'N', 3000)]));
    store.execute(combineContainers(a, b));
    store.execute(duplicateEntities(store.doc, [a, b], 0, 10_000));
    const ents = Object.values(store.doc.entities);
    expect(ents.filter((e) => e.kind === 'container')).toHaveLength(4);
    expect(ents.filter((e) => e.kind === 'opening')).toHaveLength(2);
    expect(ents.filter((e) => e.kind === 'join')).toHaveLength(2);
    expect(store.selection.size).toBe(2);
    for (const id of store.selection) expect((store.doc.entities[id] as ContainerEntity).cy).toBeGreaterThan(9000);
  });
  it('align, distribute, group and ungroup', () => {
    const { store, L } = fresh();
    const ids = [addBox(store, L, 0, 0, '20std'), addBox(store, L, 9000, 3000, '20std'), addBox(store, L, 30_000, -2000, '20std')];
    store.execute(alignEntities(store.doc, ids, 'top'));
    expect(ids.map((id) => containerRect(store.doc.entities[id] as ContainerEntity).minY)).toEqual([-3219, -3219, -3219]);
    store.execute(distributeEntities(store.doc, ids, 'h'));
    const xs = ids.map((id) => containerRect(store.doc.entities[id] as ContainerEntity));
    expect(xs[1]!.minX - xs[0]!.maxX).toBeCloseTo(xs[2]!.minX - xs[1]!.maxX);
    expect(store.execute(alignEntities(store.doc, [ids[0]!], 'left')).ok).toBe(false);
    store.execute(groupEntities(ids.slice(0, 2)));
    expect(expandGroups(store.doc, [ids[0]!]).sort()).toEqual(ids.slice(0, 2).sort());
    store.execute(ungroupEntities(ids));
    expect(expandGroups(store.doc, [ids[0]!])).toEqual([ids[0]]);
    expect(store.execute(groupEntities([ids[0]!])).ok).toBe(false);
  });
  it('combine needs a shared wall; separate removes the join', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    const b = addBox(store, L, 0, 2438);
    const c = addBox(store, L, 0, 20_000);
    expect(store.execute(combineContainers(a, c)).error).toMatch(/share a wall/);
    expect(store.execute(combineContainers(a, b)).ok).toBe(true);
    expect(store.execute(combineContainers(b, a)).error).toMatch(/already/);
    const j = Object.values(store.doc.entities).find((e) => e.kind === 'join')!;
    expect(j).toMatchObject({ status: 'preliminary-engineering' });
    store.execute(separateContainers([j.id]));
    expect(store.doc.entities[j.id]).toBeUndefined();
  });
  it('stack copies containers to the level above, creating it if needed', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    store.execute(stackContainers(store.doc, [a]));
    expect(store.doc.levels).toHaveLength(2);
    const up = [...store.selection][0]!;
    expect(store.doc.entities[up]).toMatchObject({ levelId: store.doc.levels[1]!.id, cx: 0, cy: 0, spec: '40hc' });
    store.execute(stackContainers(store.doc, [a]));
    expect(store.doc.levels).toHaveLength(2);
  });
  it('levels: add, rename, reorder, move items, delete with contents', () => {
    const { store, L } = fresh();
    const a = addBox(store, L, 0, 0);
    store.execute(addEntities([makeHostedOpening('door', L, a, 'S', 1000)]));
    store.execute(addLevel('Upper'));
    const U = store.doc.levels[1]!.id;
    expect(store.execute(renameLevel(U, '   ')).ok).toBe(false);
    store.execute(renameLevel(U, 'Loft'));
    store.execute(moveToLevel([a], U));
    expect(Object.values(store.doc.entities).every((e) => e.levelId === U)).toBe(true);
    store.execute(moveLevel(U, -1));
    expect(store.doc.levels.map((l) => l.name)).toEqual(['Loft', 'Ground']);
    expect(store.execute(moveLevel(U, -1)).ok).toBe(false);
    store.execute(deleteLevel(U));
    expect(store.doc.levels).toHaveLength(1);
    expect(Object.keys(store.doc.entities)).toHaveLength(0);
    expect(store.execute(deleteLevel(store.doc.levels[0]!.id)).ok).toBe(false);
  });
  it('design-level edits: name, units, spaces, allowances', () => {
    const { store } = fresh();
    store.execute(renameDesign('  House  '));
    store.execute(setUnits('metric'));
    store.execute(setSpaceTag('a+b', { use: 'kitchen', name: 'Kitchen' }));
    store.execute(setAllowanceRate('container.40hc', 700_000, new Date('2026-12-12T00:00:00Z')));
    expect(store.doc).toMatchObject({ name: 'House', units: 'metric', spaces: { 'a+b': { use: 'kitchen', name: 'Kitchen' } } });
    expect(store.doc.allowances['container.40hc']).toMatchObject({ rateCents: 700_000, source: 'user' });
    expect(store.execute(setAllowanceRate('container.40hc', -1)).ok).toBe(false);
    expect(store.execute(setAllowanceRate('nope', 1)).ok).toBe(false);
    store.execute(resetAllowances());
    expect(store.doc.allowances['container.40hc']!.source).toBe('market-average');
    store.execute(setSpaceTag('a+b', null));
    expect(store.doc.spaces).toEqual({});
  });
  it('factories make every element kind', () => {
    const { store, L } = fresh();
    const items = [makeFurniture('sofa', { levelId: L, cx: 0, cy: 0 }), makeOutdoor('deck', { levelId: L, cx: 0, cy: 0 }), makeWall('interior', L, 0, 0, 1000, 0), makeFreeOpening('window', { levelId: L, cx: 0, cy: 0 })];
    expect(store.execute(addEntities(items)).ok).toBe(true);
    expect(Object.values(store.doc.entities).map((e) => e.kind).sort()).toEqual(['furniture', 'opening', 'outdoor', 'wall']);
  });
});

describe('undo/redo (property-based)', () => {
  it('undoing every step of a random edit session returns the original design; redoing returns the final one', async () => {
    const op = fc.oneof(
      fc.record({ t: fc.constant('add' as const), x: fc.integer({ min: -20_000, max: 20_000 }), y: fc.integer({ min: -20_000, max: 20_000 }) }),
      fc.record({ t: fc.constant('move' as const), i: fc.nat(), dx: fc.integer({ min: -5000, max: 5000 }) }),
      fc.record({ t: fc.constant('rotate' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('delete' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('dup' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('drag' as const), i: fc.nat(), steps: fc.integer({ min: 1, max: 20 }) }),
      fc.record({ t: fc.constant('level' as const) }),
      fc.record({ t: fc.constant('door' as const), i: fc.nat(), off: fc.integer({ min: -1000, max: 15_000 }) }),
    );
    await fc.assert(
      fc.property(fc.array(op, { maxLength: 25 }), (ops) => {
        const { store, L } = fresh();
        const initial = store.doc;
        const pick = (i: number) => {
          const ids = Object.keys(store.doc.entities).filter((id) => store.doc.entities[id]!.kind === 'container');
          return ids.length ? ids[i % ids.length]! : null;
        };
        for (const o of ops) {
          const id = 'i' in o ? pick(o.i) : null;
          if (o.t === 'add') store.execute(addEntities([makeContainer('20hc', { levelId: L, cx: o.x, cy: o.y })]));
          else if (o.t === 'level') store.execute(addLevel());
          else if (!id) continue;
          else if (o.t === 'move') store.execute(moveEntities([id], o.dx, 0));
          else if (o.t === 'rotate') store.execute(rotateEntities([id]));
          else if (o.t === 'delete') store.execute(deleteEntities([id]));
          else if (o.t === 'dup') store.execute(duplicateEntities(store.doc, [id], 0, 3000));
          else if (o.t === 'door') store.execute(addEntities([makeHostedOpening('door', L, id, 'N', o.off)]));
          else if (o.t === 'drag') {
            store.begin('drag');
            for (let s = 0; s < o.steps; s++) store.preview(moveRecipe([id], 7, -3));
            store.commit();
          }
        }
        const final = store.doc;
        while (store.undo());
        expect(store.doc).toEqual(initial);
        while (store.redo());
        expect(store.doc).toEqual(final);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('persistence', () => {
  const repos = () => [new MemoryRepository(), new IdbRepository(new IDBFactory(), 'test-' + Math.random())];
  it.each([0, 1])('repository %i: save, list, load, delete, settings', async (i) => {
    const repo = repos()[i]!;
    const d1 = emptyDesign('One', new Date('2026-01-01T00:00:00Z'));
    const d2 = emptyDesign('Two', new Date('2026-02-01T00:00:00Z'));
    d2.entities.c = { id: 'c', levelId: d2.levels[0]!.id, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 };
    await repo.save(d1);
    const m2 = await repo.save(d2);
    expect(m2).toMatchObject({ name: 'Two', containers: 1, levels: 1 });
    expect((await repo.list()).map((m) => m.name)).toEqual(['Two', 'One']);
    const r = await repo.load(d2.id);
    expect(r.ok && r.design).toEqual(d2);
    await repo.delete(d1.id);
    expect((await repo.list()).map((m) => m.name)).toEqual(['Two']);
    expect((await repo.load('missing')).ok).toBe(false);
    await repo.setSetting('last', d2.id);
    expect(await repo.getSetting('last')).toBe(d2.id);
    expect(await repo.getSetting('none')).toBeNull();
  });
  it('a damaged stored record loads as an error, not a crash', async () => {
    const f = new IDBFactory();
    const repo = new IdbRepository(f, 'dmg');
    const d = emptyDesign('x');
    await repo.save(d);
    const db = await repo.open();
    await new Promise<void>((res) => {
      const t = db.transaction('designs', 'readwrite');
      t.objectStore('designs').put('{"schema":"contain3r/design","schemaVersion":4,', d.id);
      t.oncomplete = () => res();
    });
    const r = await repo.load(d.id);
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/not valid JSON/) });
    await new Promise<void>((res) => {
      const t = db.transaction('designs', 'readwrite');
      t.objectStore('designs').put(JSON.stringify({ ...d, entities: { x: { kind: 'evil' } } }), d.id);
      t.oncomplete = () => res();
    });
    expect(await storedBeforeRepairs(repo, d.id)).toBeNull();
    const r2 = await repo.load(d.id);
    expect(r2.ok && r2.issues).toHaveLength(1);
    // saving writes the repaired project; as it was is still there, also after opening it again
    if (r2.ok) await repo.save(r2.design);
    expect((await repo.load(d.id)) as object).toMatchObject({ ok: true, issues: [] });
    expect(await storedBeforeRepairs(repo, d.id)).toContain('evil');
    await repo.delete(d.id);
    expect(await storedBeforeRepairs(repo, d.id)).toBeNull();
  });
  it('autosave: debounced, skips drag previews, saves once on commit, reports status, retries on error', async () => {
    vi.useFakeTimers();
    const { store, L } = fresh();
    const repo = new MemoryRepository();
    const save = vi.spyOn(repo, 'save');
    const saver = new Autosaver(store, repo, 400);
    const statuses: string[] = [];
    saver.onStatus((s) => statuses.push(s));
    const a = addBox(store, L, 0, 0);
    store.execute(moveEntities([a], 1, 1));
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(1);
    store.begin('drag');
    for (let i = 0; i < 50; i++) store.preview(moveRecipe([a], 1, 0));
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
    store.commit();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses).toEqual(['pending', 'pending', 'saving', 'saved', 'pending', 'saving', 'saved']);
    const r = await repo.load(store.doc.id);
    expect(r.ok && serializeDesignV4(r.design)).toBe(serializeDesignV4(store.doc));
    save.mockRejectedValueOnce(new Error('quota exceeded'));
    store.execute(moveEntities([a], 1, 1));
    await vi.advanceTimersByTimeAsync(500);
    expect(saver.status).toBe('error');
    expect(saver.lastError).toBe('quota exceeded');
    await vi.advanceTimersByTimeAsync(3000);
    expect(saver.status).toBe('saved');
    store.execute(moveEntities([a], 1, 1));
    await saver.flush();
    expect(saver.status).toBe('saved');
    saver.dispose();
    vi.useRealTimers();
  });
});

describe('scale', () => {
  it('a drag of 100 containers in a 1,000-container design stays cheap per frame', () => {
    const { store, L } = fresh();
    const items = Array.from({ length: 1000 }, (_, i) => makeContainer('40hc', { levelId: L, cx: (i % 25) * 12_500, cy: Math.floor(i / 25) * 2500 }));
    store.execute(addEntities(items));
    const ids = items.slice(0, 100).map((c) => c.id);
    store.begin('Move');
    const t0 = performance.now();
    for (let f = 0; f < 60; f++) store.preview(moveRecipe(ids, 10, 0));
    const perFrame = (performance.now() - t0) / 60;
    store.commit();
    expect(perFrame).toBeLessThan(16);
    const t1 = performance.now();
    store.undo();
    expect(performance.now() - t1).toBeLessThan(50);
  });
});

/** Keep the type import used. */
export type _D = Design;
