/**
 * Command validation and edge cases: every command must refuse bad input with a clear error
 * and leave the design (and history) untouched.
 */
import { describe, expect, it, vi } from 'vitest';
import { emptyDesign, type ContainerEntity, type Design, type HostedOpening } from '@contain3r/model/v4';
import {
  Autosaver,
  CommandError,
  EditorStore,
  MemoryRepository,
  addEntities,
  addLevel,
  alignEntities,
  combineContainers,
  deleteEntities,
  deleteLevel,
  dependents,
  distributeEntities,
  duplicateEntities,
  groupEntities,
  makeContainer,
  makeFreeOpening,
  makeFurniture,
  makeHostedOpening,
  makeOutdoor,
  makeWall,
  moveLevel,
  moveToLevel,
  placeOpeningRecipe,
  renameDesign,
  renameLevel,
  rotateEntities,
  separateContainers,
  setAllowanceRate,
  setProps,
  setSpaceTag,
  stackContainers,
  ungroupEntities,
  type ProjectRepository,
} from '../src/index.js';

function setup() {
  const d = emptyDesign('b', new Date('2026-01-01T00:00:00Z'));
  const L = d.levels[0]!.id;
  const a = makeContainer('20std', { levelId: L, cx: 3029, cy: 1219 });
  const b = makeContainer('20std', { levelId: L, cx: 3029, cy: 1219 + 2438 });
  const far = makeContainer('40hc', { levelId: L, cx: 40000, cy: 40000 });
  const door = makeHostedOpening('door', L, a.id, 'N', 2000) as HostedOpening;
  const free = makeFreeOpening('window', { levelId: L, cx: -5000, cy: 0 });
  const wall = makeWall('interior', L, 0, 5000, 3000, 5000);
  const sofa = makeFurniture('sofa', { levelId: L, cx: 1000, cy: 9000 });
  const deck = makeOutdoor('deck', { levelId: L, cx: 0, cy: 20000 });
  for (const e of [a, b, far, door, free, wall, sofa, deck]) d.entities[e.id] = e;
  const s = new EditorStore(d);
  return { s, L, a, b, far, door, free, wall, sofa, deck };
}

function rejects(s: EditorStore, m: Parameters<EditorStore['execute']>[0], msg: RegExp) {
  const before = s.doc;
  const h = s.historySize;
  const r = s.execute(m);
  expect(r.ok).toBe(false);
  expect(r.error).toMatch(msg);
  expect(s.doc).toBe(before);
  expect(s.historySize).toBe(h);
}

describe('setProps validation', () => {
  it('refuses identity fields, out-of-range numbers and fields that do not apply', () => {
    const { s, a, sofa, door, wall } = setup();
    rejects(s, setProps(a.id, { id: 'x' }), /cannot be edited/);
    rejects(s, setProps(a.id, { kind: 'wall' }), /cannot be edited/);
    rejects(s, setProps(a.id, { cx: Number.NaN }), /must be between/);
    rejects(s, setProps(a.id, { cx: 1e12 }), /must be between/);
    rejects(s, setProps(sofa.id, { widthMm: 1000 }), /does not apply/);
    rejects(s, setProps(wall.id, { rot: 90 }), /cannot be rotated/);
    rejects(s, setProps(sofa.id, { spec: '20std' }), /spec applies/);
    rejects(s, setProps(a.id, { spec: '99xx' }), /unknown container spec/);
    rejects(s, setProps(a.id, { custom: { lengthMm: 5000, widthMm: 2438, heightMm: 2591 } }), /custom container/);
    rejects(s, setProps(sofa.id, { label: 'x' }), /label applies/);
    rejects(s, setProps(a.id, { type: 'door' }), /unknown type/);
    rejects(s, setProps(sofa.id, { type: 'nope' }), /unknown type/);
    rejects(s, setProps(sofa.id, { side: 'N' }), /side applies/);
    rejects(s, setProps(door.id, { side: 'Q' }), /side must be/);
    rejects(s, setProps(a.id, { status: 'engineer-specified' }), /invalid status/);
    rejects(s, setProps(a.id, { colour: 'red' }), /unknown property/);
    rejects(s, setProps('missing', { cx: 0 }), /.+/);
  });
  it('custom containers: switching keeps the size, limits are enforced, switching back drops it', () => {
    const { s, a } = setup();
    expect(s.execute(setProps(a.id, { spec: 'custom' })).ok).toBe(true);
    const c = s.doc.entities[a.id] as ContainerEntity;
    expect(c.custom).toEqual({ lengthMm: 6058, widthMm: 2438, heightMm: 2591 });
    rejects(s, setProps(a.id, { custom: { lengthMm: 10, widthMm: 2438, heightMm: 2591 } }), /lengthMm must be between/);
    rejects(s, setProps(a.id, { custom: null }), /lengthMm must be between/);
    expect(s.execute(setProps(a.id, { custom: { lengthMm: 7000, widthMm: 2500, heightMm: 2700 } })).ok).toBe(true);
    expect(s.execute(setProps(a.id, { spec: '40hc' })).ok).toBe(true);
    expect((s.doc.entities[a.id] as ContainerEntity).custom).toBeUndefined();
  });
  it('labels are trimmed and cleared; types reset sizes; locks toggle', () => {
    const { s, a, door, wall, deck } = setup();
    s.execute(setProps(a.id, { label: '  Kitchen  ' }));
    expect((s.doc.entities[a.id] as ContainerEntity).label).toBe('Kitchen');
    s.execute(setProps(a.id, { label: '   ' }));
    expect((s.doc.entities[a.id] as ContainerEntity).label).toBeUndefined();
    s.execute(setProps(door.id, { type: 'slidingDoor' }));
    expect((s.doc.entities[door.id] as HostedOpening).widthMm).toBeGreaterThan(1500);
    s.execute(setProps(wall.id, { type: 'partition' }));
    s.execute(setProps(deck.id, { type: 'patio' }));
    expect(s.doc.entities[deck.id]!.kind).toBe('outdoor');
    s.execute(setProps(a.id, { locked: true }));
    expect(s.doc.entities[a.id]!.locked).toBe(true);
    s.execute(setProps(a.id, { locked: false }));
    expect(s.doc.entities[a.id]!.locked).toBeUndefined();
    // shrinking the host re-clamps the opening so it stays on the wall
    s.execute(setProps(door.id, { offsetMm: 5500 }));
    s.execute(setProps(a.id, { spec: '10std' }));
    const o = s.doc.entities[door.id] as HostedOpening;
    expect(o.offsetMm + o.widthMm / 2).toBeLessThanOrEqual(2991 + 1e-9);
  });
});

describe('command refusals', () => {
  it('add / delete / place', () => {
    const { s, a, door, far } = setup();
    rejects(s, addEntities([a]), /duplicate id/);
    // locked items are skipped by delete; nothing deletable is an error-free no-op or refusal
    s.execute(setProps(a.id, { locked: true }));
    s.execute(deleteEntities([a.id]));
    expect(s.doc.entities[a.id]).toBeDefined();
    const m = { label: 'p', recipe: placeOpeningRecipe(door.id, 'missing', 'N', 0) };
    rejects(s, m, /.+/);
    const m2 = { label: 'p', recipe: placeOpeningRecipe(far.id, a.id, 'N', 0) };
    rejects(s, m2, /cannot place/);
    expect(s.execute(deleteEntities([door.id, far.id])).ok).toBe(true);
  });
  it('dependents include openings and joins of deleted containers', () => {
    const { s, a, b, door } = setup();
    s.execute(combineContainers(a.id, b.id));
    const dep = dependents(s.doc, [a.id]);
    expect(dep.has(door.id)).toBe(true);
    expect([...dep].some((id) => s.doc.entities[id]?.kind === 'join')).toBe(true);
  });
  it('rotate skips hosted openings and locked items, rotates walls about the centre', () => {
    const { s, wall, door, sofa } = setup();
    expect(s.execute(rotateEntities([wall.id, door.id])).ok).toBe(true);
    const w1 = s.doc.entities[wall.id] as { x1: number; x2: number; y1: number; y2: number };
    expect(Math.abs(w1.x1 - w1.x2)).toBeLessThan(1e-9);
    s.execute(setProps(sofa.id, { locked: true }));
    rejects(s, rotateEntities([sofa.id]), /.+/);
    expect(s.execute(rotateEntities([wall.id], true)).ok).toBe(true);
  });
  it('duplicate keeps group structure and copies walls', () => {
    const { s, a, wall } = setup();
    s.execute(groupEntities([a.id, wall.id]));
    const n0 = Object.keys(s.doc.entities).length;
    expect(s.execute(duplicateEntities(s.doc, [a.id, wall.id], 0, 10000)).ok).toBe(true);
    const copies = Object.values(s.doc.entities).slice(n0);
    expect(copies.length).toBeGreaterThanOrEqual(2);
    const gids = new Set(copies.map((e) => e.groupId).filter(Boolean));
    expect(gids.size).toBe(1);
    expect([...gids][0]).not.toBe(s.doc.entities[a.id]!.groupId);
  });
  it('align (every mode) and distribute (both axes) with too few items', () => {
    const { s, a, far, sofa } = setup();
    for (const mode of ['left', 'right', 'hcenter', 'top', 'bottom', 'vcenter'] as const) expect(s.execute(alignEntities(s.doc, [a.id, far.id], mode)).ok).toBe(true);
    rejects(s, alignEntities(s.doc, [a.id], 'left'), /.+/);
    rejects(s, distributeEntities(s.doc, [a.id, far.id], 'h'), /.+/);
    expect(s.execute(distributeEntities(s.doc, [a.id, far.id, sofa.id], 'v')).ok).toBe(true);
  });
  it('group / ungroup / combine / separate refusals', () => {
    const { s, a, b, far, sofa } = setup();
    rejects(s, ungroupEntities([a.id]), /nothing is grouped/);
    rejects(s, groupEntities([a.id]), /.+/);
    rejects(s, combineContainers(a.id, sofa.id), /select two containers/);
    rejects(s, combineContainers(a.id, far.id), /.+/);
    rejects(s, combineContainers(a.id, a.id), /.+/);
    expect(s.execute(combineContainers(a.id, b.id)).ok).toBe(true);
    rejects(s, combineContainers(b.id, a.id), /already combined/);
    rejects(s, separateContainers([a.id]), /nothing to separate/);
  });
  it('stack: nothing selected, top level creates a new level, several at once', () => {
    const { s, a, b, sofa } = setup();
    rejects(s, stackContainers(s.doc, [sofa.id]), /.+/);
    expect(s.execute(stackContainers(s.doc, [a.id, b.id])).ok).toBe(true);
    expect(s.doc.levels).toHaveLength(2);
    const up = [...s.selection];
    expect(up).toHaveLength(2);
    expect(s.execute(stackContainers(s.doc, up)).ok).toBe(true);
    expect(s.doc.levels).toHaveLength(3);
  });
  it('levels: limits, missing levels, moves at the ends, delete cascades', () => {
    const { s, L, a } = setup();
    rejects(s, moveToLevel([a.id], 'nope'), /.+/);
    rejects(s, renameLevel('nope', 'x'), /level does not exist/);
    rejects(s, deleteLevel('nope'), /at least one level/);
    rejects(s, moveLevel(L, -1), /.+/);
    rejects(s, deleteLevel(L), /.+/); // last level cannot be deleted
    expect(s.execute(addLevel('Mezzanine', 0)).ok).toBe(true);
    expect(s.doc.levels[0]!.name).toBe('Mezzanine');
    expect(s.execute(moveLevel(L, -1)).ok).toBe(true);
    rejects(s, deleteLevel('nope'), /level does not exist/);
    expect(s.execute(deleteLevel(L)).ok).toBe(true);
    expect(s.doc.entities[a.id]).toBeUndefined();
    let r = s.execute(addLevel());
    while (r.ok) r = s.execute(addLevel());
    expect(r.error).toMatch(/too many levels/);
  });
  it('design-level commands validate input', () => {
    const { s } = setup();
    rejects(s, renameDesign('   '), /name cannot be empty/);
    rejects(s, setSpaceTag('x'.repeat(5000), { name: 'a', use: 'living' }), /invalid space/);
    expect(s.execute(setSpaceTag('k', { name: 'Kitchen', use: 'kitchen' })).ok).toBe(true);
    expect(s.execute(setSpaceTag('k', null)).ok).toBe(true);
    expect(s.doc.spaces.k).toBeUndefined();
    rejects(s, setAllowanceRate('nope', 100), /.+/);
    rejects(s, setAllowanceRate('container.20std', -1), /.+/);
  });
});

describe('store edge cases', () => {
  it('transactions: preview without a transaction is refused; begin replaces; cancel restores; empty commit records nothing', () => {
    const { s, a } = setup();
    expect(s.preview(() => {}).ok).toBe(false);
    const h0 = s.historySize;
    s.commit(); // no transaction: no-op
    expect(s.historySize).toBe(h0);
    s.begin('drag');
    s.preview((d) => void ((d.entities[a.id] as ContainerEntity).cx += 100));
    s.begin('again'); // a new gesture abandons the unfinished one
    expect((s.doc.entities[a.id] as ContainerEntity).cx).toBe(a.cx);
    s.preview((d) => void ((d.entities[a.id] as ContainerEntity).cx += 100));
    s.cancel();
    expect((s.doc.entities[a.id] as ContainerEntity).cx).toBe(a.cx);
    expect(s.inTransaction).toBe(false);
    s.begin('noop');
    s.commit([a.id]);
    expect(s.historySize).toBe(h0);
    expect([...s.selection]).toEqual([a.id]);
    s.begin('bad');
    const r = s.preview(() => {
      throw new CommandError('nope');
    });
    expect(r).toEqual({ ok: false, error: 'nope' });
    s.cancel();
    expect(s.doc.entities[a.id]).toEqual(a);
  });
  it('undo/redo with nothing to do are no-ops; selection and level validate', () => {
    const { s } = setup();
    expect(s.undo()).toBe(false);
    expect(s.redo()).toBe(false);
    s.setSelection(['missing']);
    expect(s.selection.size).toBe(0);
    s.setActiveLevel('missing');
    expect(s.activeLevelId).toBe(s.doc.levels[0]!.id);
  });
});

describe('autosave failures', () => {
  it('retries with backoff after a failed save and reports the error', async () => {
    vi.useFakeTimers();
    try {
      const { s } = setup();
      const inner = new MemoryRepository();
      let fail = 2;
      const repo: ProjectRepository = Object.assign(Object.create(inner), {
        save: (d: Design) => (fail-- > 0 ? Promise.reject(new Error('disk full')) : inner.save(d)),
      });
      const saver = new Autosaver(s, repo, 100);
      const statuses: string[] = [];
      saver.onStatus((st) => statuses.push(st));
      s.execute(renameDesign('A'));
      await vi.advanceTimersByTimeAsync(150);
      expect(saver.status).toBe('error');
      expect(saver.lastError).toBe('disk full');
      await vi.advanceTimersByTimeAsync(5000);
      await vi.advanceTimersByTimeAsync(10000);
      expect(saver.status).toBe('saved');
      expect((await inner.load(s.doc.id)).ok).toBe(true);
      expect(statuses).toContain('error');
      saver.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
