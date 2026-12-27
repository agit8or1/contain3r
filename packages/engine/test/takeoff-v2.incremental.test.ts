/**
 * Takeoff v2 incremental recompute (S9 test 3, ROADMAP T1 acceptance):
 * - a design edit changes exactly the affected records;
 * - incremental results equal a full recompute after any sequence of edits.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { emptyDesign, type ProductRef } from '@contain3r/model/v4';
import {
  EditorStore,
  addEntities,
  combineContainers,
  deleteEntities,
  makeContainer,
  makeFurniture,
  makeHostedOpening,
  makeOutdoor,
  makeWall,
  moveEntities,
  moveRecipe,
  replaceProduct,
  selectProduct,
  setProps,
  setSpaceTag,
  stackContainers,
} from '@contain3r/editor-core';
import { TakeoffV2Engine, computeTakeoffV2, type ParamOverrides, type TakeoffV2 } from '../src/index.js';

const strip = (t: TakeoffV2) => ({ records: t.records.map((r) => ({ ...r, revision: 0 })), items: t.items, byConfidence: t.byConfidence });

function scene() {
  const s = new EditorStore(emptyDesign('inc'));
  const lv = s.doc.levels[0]!.id;
  const a = makeContainer('40hc', { levelId: lv, cx: 0, cy: 0 });
  const b = makeContainer('20std', { levelId: lv, cx: 30000, cy: 0 });
  const win = makeHostedOpening('window', lv, a.id, 'N', 3000);
  const wall = makeWall('interior', lv, -1524, -1000, 1524, -1000);
  const deck = makeOutdoor('deck', { levelId: lv, cx: 0, cy: 10000 });
  s.execute(addEntities([a, b, win, wall, deck]));
  const eng = new TakeoffV2Engine();
  let rev = 0;
  const run = () => eng.update(s.doc, ++rev);
  run();
  return { s, lv, a, b, win, wall, deck, eng, run };
}

describe('takeoff v2: a design edit changes exactly the affected records', () => {
  it('moving a deck recomputes the deck only and changes no record', () => {
    const { s, deck, run } = scene();
    s.execute(moveEntities([deck.id], 500, 0));
    const t = run();
    expect(t.recomputed).toEqual([`outdoor:${deck.id}`]);
    expect(t.changed).toEqual([]);
  });
  it('widening a window changes its own records and the host container’s area-based records, nothing else', () => {
    const { s, a, win, run } = scene();
    const before = run();
    s.execute(setProps(win.id, { widthMm: 1219.2 }));
    const t = run();
    // the window's steel cut is its own subject (cutting and fabrication, directive 2026-12-18 §3)
    expect(t.recomputed.sort()).toEqual([`container:${a.id}`, `cut:${win.id}`, `opening:${win.id}`].sort());
    const c = `container:${a.id}`;
    const o = `opening:${win.id}`;
    const expected = [
      ...[
        'framing.furring-strip',
        'fastener.furring-screw',
        'adhesive.construction',
        'insulation.spray-foam',
        'drywall.gypsum-board',
        'fastener.drywall-screw',
        'drywall.joint-tape',
        'drywall.joint-compound',
        'paint.primer-interior',
        'paint.interior',
      ].map((i) => `container.interior-finish|${c}|${i}`),
      `container.exterior|${c}|container.skin-walls`,
      ...['container.panel-removed', 'steel.cut-perimeter', 'steel.opening-frame'].map((i) => `opening.container-cut|${o}|${i}`),
      ...['flashing.tape', 'sealant.exterior', 'sealant.interior-air-seal', 'trim.casing', 'trim.exterior'].map((i) => `opening.window.install|${o}|${i}`),
      // the unit line is by size: the 36 × 48 in line goes, a 48 × 48 in line comes
      `opening.unit|${o}|opening.window.36x48`,
      `opening.unit|${o}|opening.window.48x48`,
      // the steel cut is recomputed, but with no method or panel weight its records are gaps and
      // counts (one panel, one opening) that do not change
    ].sort();
    expect(t.changed).toEqual(expected);
    // unchanged records keep their identity and revision
    const same = t.records.filter((r) => !expected.includes(r.id));
    for (const r of same) expect(before.records.find((x) => x.id === r.id)).toBe(r);
    const gone = `opening.unit|${o}|opening.window.36x48`;
    expect(t.records.some((r) => r.id === gone)).toBe(false);
    for (const id of expected.filter((x) => x !== gone)) expect(t.records.find((r) => r.id === id)!.revision).toBe(t.designRevision);
  });
  it('lengthening an interior wall changes only that wall’s records', () => {
    const { s, wall, run } = scene();
    s.execute(setProps(wall.id, { x2: 2524 }));
    const t = run();
    expect(t.recomputed).toEqual([`wall:${wall.id}`]);
    expect(t.changed.length).toBeGreaterThan(0);
    expect(t.changed.every((id) => id.includes(`|wall:${wall.id}|`))).toBe(true);
  });
  it('placing a container against another changes that neighbour’s exterior skin and adds the new records', () => {
    const { s, lv, b, run } = scene();
    const n = makeContainer('20std', { levelId: lv, cx: 30000, cy: 2438 });
    s.execute(addEntities([n]));
    const t = run();
    const nb = `container:${b.id}`;
    const fromOld = t.changed.filter((id) => !id.includes(`container:${n.id}`));
    // the shared face is no longer exterior skin, and the shared roof edge now needs seam sealing
    expect(fromOld).toEqual([`container.exterior|${nb}|container.skin-walls`, `container.exterior|${nb}|sealant.roof-seam`].sort());
    expect(t.changed.filter((id) => id.includes(`container:${n.id}`)).length).toBe(t.records.filter((r) => r.subject.id === n.id).length);
  });
  it('replacing the selected product changes only that opening’s records (S9 test 5)', () => {
    const { s, win, run } = scene();
    const ref = (id: string, w: number): ProductRef => ({ productId: id, category: 'window', manufacturer: 'Synthetic', model: id, name: id, level: 'user', source: 'test', roughOpening: { widthMm: w, heightMm: 1250, source: 'test' }, synthetic: true });
    s.execute(selectProduct(win.id, ref('A', 950), { id: 'S1' }));
    run();
    s.execute(replaceProduct('S1', ref('B', 1000)));
    const t = run();
    // a new rough opening changes the steel cut too
    expect(t.recomputed.sort()).toEqual([`cut:${win.id}`, `opening:${win.id}`]);
    expect(t.changed.length).toBeGreaterThan(0);
    expect(t.changed.every((id) => id.includes(`|opening:${win.id}|`) || id.includes(`|cut:${win.id}|`))).toBe(true);
  });
  it('changing one assembly parameter recomputes only the subjects using that assembly', () => {
    const { s, wall, run, eng } = scene();
    run();
    const t = eng.update(s.doc, 99, { overrides: { 'outdoor.deck': { screwsPerSf: 4 } } });
    expect(t.recomputed).toHaveLength(1);
    expect(t.recomputed[0]).toMatch(/^outdoor:/);
    expect(t.changed).toEqual([t.records.find((r) => r.itemKey === 'fastener.deck-screw')!.id]);
    expect(t.records.some((r) => r.subject.id === wall.id)).toBe(true);
  });
});

describe('takeoff v2: incremental = full recompute', () => {
  it('after any sequence of edits (500 random sequences)', async () => {
    const op = fc.oneof(
      fc.record({ t: fc.constant('add' as const), x: fc.integer({ min: -20_000, max: 20_000 }), y: fc.constantFrom(0, 2438, -2438, 7000), spec: fc.constantFrom('20std', '40hc', '10hc') }),
      fc.record({ t: fc.constant('move' as const), i: fc.nat(), dx: fc.integer({ min: -9000, max: 9000 }) }),
      fc.record({ t: fc.constant('del' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('spec' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('stack' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('combine' as const), i: fc.nat(), j: fc.nat() }),
      fc.record({ t: fc.constant('wall' as const), len: fc.integer({ min: 100, max: 9000 }), type: fc.constantFrom('interior', 'partition') }),
      fc.record({ t: fc.constant('outdoor' as const), w: fc.integer({ min: 500, max: 20_000 }), type: fc.constantFrom('deck', 'patio', 'roofFlat', 'roofPitched', 'stairs') }),
      fc.record({ t: fc.constant('door' as const), i: fc.nat(), type: fc.constantFrom('door', 'window', 'doubleDoor') }),
      fc.record({ t: fc.constant('bath' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('fixture' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('product' as const), w: fc.integer({ min: 600, max: 2000 }) }),
      fc.record({ t: fc.constant('param' as const), v: fc.integer({ min: 0, max: 30 }) }),
      fc.record({ t: fc.constant('undo' as const) }),
      fc.record({ t: fc.constant('drag' as const), i: fc.nat() }),
    );
    await fc.assert(
      fc.property(fc.array(op, { maxLength: 25 }), (ops) => {
        const s = new EditorStore(emptyDesign('p'));
        const L = s.doc.levels[0]!.id;
        const eng = new TakeoffV2Engine();
        let overrides: ParamOverrides = {};
        let rev = 0;
        s.onChange((e) => {
          if (e.source !== 'preview') eng.update(e.doc, ++rev, { overrides });
        });
        const ids = (k: string) => Object.keys(s.doc.entities).filter((id) => s.doc.entities[id]!.kind === k);
        const pick = (k: string, i: number) => {
          const a = ids(k);
          return a.length ? a[i % a.length]! : null;
        };
        let n = 0;
        for (const o of ops) {
          try {
            if (o.t === 'add') s.execute(addEntities([makeContainer(o.spec, { levelId: L, cx: o.x, cy: o.y })]));
            else if (o.t === 'wall') s.execute(addEntities([makeWall(o.type, L, 0, 0, o.len, 0)]));
            else if (o.t === 'outdoor') s.execute(addEntities([{ ...makeOutdoor(o.type, { levelId: L, cx: 0, cy: 20000 }), widthMm: o.w } as never]));
            else if (o.t === 'undo') s.undo();
            else if (o.t === 'param') {
              overrides = { ...overrides, 'container.interior-finish': { foamThickness_in: o.v / 10 } };
              eng.update(s.doc, ++rev, { overrides });
            } else if (o.t === 'product') {
              const op = pick('opening', o.w);
              if (!op) continue;
              const ref: ProductRef = { productId: `P${o.w}`, category: 'window', manufacturer: 'Synthetic', name: 'x', level: 'user', source: 'test', roughOpening: { widthMm: o.w, heightMm: 1200, source: 'test' }, synthetic: true };
              const sel = Object.values(s.doc.selections ?? {}).find((x) => x.entityId === op);
              s.execute(sel ? replaceProduct(sel.id, ref) : selectProduct(op, ref, { id: `S${++n}` }));
            } else if (o.t === 'bath') {
              const c = pick('container', o.i);
              if (c) s.execute(setSpaceTag(c, { use: 'bathroom' }));
            } else if (o.t === 'combine') {
              const a = pick('container', o.i);
              const b = pick('container', o.j);
              if (a && b && a !== b) s.execute(combineContainers(a, b));
            } else {
              const id = pick(o.t === 'drag' ? 'container' : 'container', o.i);
              if (!id) continue;
              const c = s.doc.entities[id]!;
              if (o.t === 'move') s.execute(moveEntities([id], o.dx, 0));
              else if (o.t === 'del') s.execute(deleteEntities([id]));
              else if (o.t === 'spec') s.execute(setProps(id, { spec: '20hc' }));
              else if (o.t === 'stack') s.execute(stackContainers(s.doc, [id]));
              else if (o.t === 'door') s.execute(addEntities([makeHostedOpening(o.type, c.levelId, id, 'S', 1200)]));
              else if (o.t === 'fixture' && c.kind === 'container') s.execute(addEntities([makeFurniture('toilet', { levelId: c.levelId, cx: c.cx, cy: c.cy })]));
              else if (o.t === 'drag') {
                s.begin('drag');
                for (let k = 0; k < 4; k++) s.preview(moveRecipe([id], 0, 333));
                s.commit();
              }
            }
          } catch {
            /* a command the store refused: the design is unchanged */
          }
        }
        expect(strip(eng.update(s.doc, ++rev, { overrides }))).toEqual(strip(computeTakeoffV2(s.doc, rev, { overrides })));
      }),
      { numRuns: 500 },
    );
  });
});
