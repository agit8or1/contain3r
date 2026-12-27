import * as fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, type Design } from '@contain3r/model/v4';
import { SpatialIndex } from '@contain3r/geometry';
import {
  EditorStore,
  addEntities,
  addLevel,
  combineContainers,
  deleteEntities,
  makeContainer,
  makeHostedOpening,
  makeOutdoor,
  makeWall,
  moveEntities,
  containerContents,
  moveRecipe,
  setAllowanceRate,
  setProps,
  stackContainers,
} from '@contain3r/editor-core';
import { TakeoffEngine, computeTakeoff, designWarnings, rollUpAllowances } from '../src/index.js';

const SQFT = 304.8 * 304.8;

function demo(): Design {
  const r = parseDesignFile(readFileSync(resolve(process.cwd(), 'tests/fixtures/legacy/demo-v2.json'), 'utf8'));
  if (!r.ok) throw new Error('fixture');
  return r.design;
}

describe('takeoff: hand-calculated quantities', () => {
  it('imported legacy demo', () => {
    const t = computeTakeoff(demo());
    const q = Object.fromEntries(t.lines.map((l) => [l.key, l.quantity]));
    expect(q['container.40hc']).toBe(1);
    expect(q['container.20hc']).toBe(1);
    expect(q['container.40std']).toBe(1);
    expect(q['opening.slidingDoor']).toBe(1);
    expect(q['opening.picWindow']).toBe(1);
    expect(q['wall.interior']).toBeCloseTo(8, 9); // 8 ft wall
    expect(q['outdoor.deck']).toBeCloseTo(38 * 8, 9); // 304 sf
    expect(q['furniture.sofa']).toBe(1);
    // ground: 40' HC + 20' HC (0.4 mm apart, no overlap); level 2: 40' std, all ISO 668 sizes
    const ground = 12192 * 2438 + 6058 * 2438;
    const upper = 12192 * 2438;
    expect(t.levels.map((l) => l.footprintMm2)).toEqual([ground, upper]);
    expect(q['finish.interior']).toBeCloseTo((ground + upper) / SQFT, 9);
    expect(t.totals).toMatchObject({ containers: 3, openings: 5, doors: 2, windows: 3, furniture: 1, walls: 1, joins: 0 });
  });
  it('allowances: published average rates × measured quantities, lines add up, furniture unpriced', () => {
    const t = computeTakeoff(demo());
    const a = Object.fromEntries(t.allowances.lines.map((l) => [l.key, l.amountCents]));
    // $5,000 per 40' HC; deck 304 sf × $42; interior wall 8 lf × $35
    expect(a['container.40hc']).toBe(500_000);
    expect(a['outdoor.deck']).toBe(Math.round(304 * 4200));
    expect(a['wall.interior']).toBe(Math.round(8 * 3500));
    expect(t.allowances.totalCents).toBe(t.allowances.lines.reduce((s, l) => s + l.amountCents, 0));
    expect(t.allowances.lines.some((l) => l.key.startsWith('furniture'))).toBe(false);
    expect(t.allowances.lines.every((l) => l.source === 'market-average')).toBe(true);
  });
  it('items with no placeholder are listed as unpriced, never given an invented price', () => {
    const d = emptyDesign('x');
    const L = d.levels[0]!.id;
    const s = new EditorStore(d);
    const a = makeContainer('45hc', { levelId: L, cx: 0, cy: 0 });
    const b = makeContainer('custom', { levelId: L, cx: 0, cy: 2438 }, { lengthMm: 13716, widthMm: 2438, heightMm: 2896 });
    s.execute(addEntities([a, b]));
    s.execute(combineContainers(a.id, b.id));
    const t = computeTakeoff(s.doc);
    expect(t.allowances.unpriced.map((l) => l.key).sort()).toEqual(['container.45hc', 'container.custom.13716x2438x2896', 'structure.wallRemoval']);
    expect(t.lines.find((l) => l.key === 'structure.wallRemoval')).toMatchObject({ class: 'preliminary-engineering' });
    expect(t.allowances.lines.map((l) => l.key)).toEqual(['finish.interior']);
  });
  it('user-edited allowance rates are applied and marked', () => {
    const s = new EditorStore(demo());
    s.execute(setAllowanceRate('container.40hc', 700_000));
    const l = computeTakeoff(s.doc).allowances.lines.find((x) => x.key === 'container.40hc')!;
    expect(l).toMatchObject({ amountCents: 700_000, source: 'user' });
    expect(rollUpAllowances([]).totalCents).toBe(0);
  });
});

describe('takeoff: incremental recalculation', () => {
  it('only recomputes what changed', () => {
    const s = new EditorStore(demo());
    const eng = new TakeoffEngine();
    eng.update(s.doc);
    expect(eng.lastRecomputed).toBe(Object.keys(s.doc.entities).length);
    s.execute(moveEntities(['i9'], 100, 0)); // the deck
    eng.update(s.doc);
    expect(eng.lastRecomputed).toBe(1);
    expect(eng.lastLevelsRecomputed).toBe(0);
    // a container with the sofa and the inner wall in it: its level's footprint is recomputed
    expect(containerContents(s.doc, ['i1']).map((id) => s.doc.entities[id]!.kind).sort()).toEqual(['furniture', 'wall']);
    s.execute(moveEntities(['i1'], 0, -5000));
    eng.update(s.doc);
    expect(eng.lastRecomputed).toBe(3);
    expect(eng.lastLevelsRecomputed).toBe(1);
  });
  it('after any sequence of edits, incremental results equal a full recomputation', async () => {
    const op = fc.oneof(
      fc.record({ t: fc.constant('add' as const), x: fc.integer({ min: -30_000, max: 30_000 }), y: fc.integer({ min: -30_000, max: 30_000 }), spec: fc.constantFrom('20std', '40hc', '45std', '10hc') }),
      fc.record({ t: fc.constant('move' as const), i: fc.nat(), dx: fc.integer({ min: -9000, max: 9000 }) }),
      fc.record({ t: fc.constant('del' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('spec' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('stack' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('wall' as const), len: fc.integer({ min: 100, max: 9000 }) }),
      fc.record({ t: fc.constant('deck' as const), w: fc.integer({ min: 500, max: 20_000 }) }),
      fc.record({ t: fc.constant('door' as const), i: fc.nat() }),
      fc.record({ t: fc.constant('undo' as const) }),
      fc.record({ t: fc.constant('drag' as const), i: fc.nat() }),
    );
    await fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        const s = new EditorStore(demo());
        const L = s.doc.levels[0]!.id;
        const eng = new TakeoffEngine();
        s.onChange((e) => {
          if (e.source !== 'preview') eng.update(e.doc);
        });
        eng.update(s.doc);
        const pick = (i: number) => {
          const ids = Object.keys(s.doc.entities).filter((id) => s.doc.entities[id]!.kind === 'container');
          return ids.length ? ids[i % ids.length]! : null;
        };
        for (const o of ops) {
          const id = 'i' in o ? pick(o.i) : null;
          if (o.t === 'add') s.execute(addEntities([makeContainer(o.spec, { levelId: L, cx: o.x, cy: o.y })]));
          else if (o.t === 'wall') s.execute(addEntities([makeWall('partition', L, 0, 0, o.len, 0)]));
          else if (o.t === 'deck') s.execute(addEntities([{ ...makeOutdoor('patio', { levelId: L, cx: 0, cy: 0 }), widthMm: o.w } as never]));
          else if (o.t === 'undo') s.undo();
          else if (!id) continue;
          else if (o.t === 'move') s.execute(moveEntities([id], o.dx, 0));
          else if (o.t === 'del') s.execute(deleteEntities([id]));
          else if (o.t === 'spec') s.execute(setProps(id, { spec: '20hc' }));
          else if (o.t === 'stack') s.execute(stackContainers(s.doc, [id]));
          else if (o.t === 'door') s.execute(addEntities([makeHostedOpening('door', s.doc.entities[id]!.levelId, id, 'S', 1000)]));
          else if (o.t === 'drag') {
            s.begin('drag');
            for (let k = 0; k < 5; k++) s.preview(moveRecipe([id], 0, 333));
            s.commit();
          }
        }
        expect(eng.update(s.doc)).toEqual(computeTakeoff(s.doc));
      }),
      { numRuns: 1000 },
    );
  });
});

describe('design warnings (preliminary screening)', () => {
  function setup() {
    const d = emptyDesign('w');
    const s = new EditorStore(d);
    const L = d.levels[0]!.id;
    s.execute(addLevel('Upper'));
    const U = s.doc.levels[1]!.id;
    return { s, L, U };
  }
  const warn = (d: Design) => {
    const i = new SpatialIndex();
    i.rebuild(d);
    return designWarnings(d, i);
  };
  it('reports overlaps, cantilevers, roof bearing and wall removals; engineering items are flagged', () => {
    const { s, L, U } = setup();
    const a = makeContainer('40hc', { levelId: L, cx: 0, cy: 0 });
    const b = makeContainer('40hc', { levelId: L, cx: 0, cy: 2438 });
    const clash = makeContainer('20std', { levelId: L, cx: 1000, cy: 0 });
    const top = makeContainer('40hc', { levelId: U, cx: 0, cy: 0 });
    // a 20' box straddling two ground boxes: its corners bear on their roofs, not on castings
    const g1 = makeContainer('40hc', { levelId: L, cx: 30_000, cy: 0 });
    const g2 = makeContainer('40hc', { levelId: L, cx: 30_000, cy: 2438 });
    const roof = makeContainer('20std', { levelId: U, cx: 30_000, cy: 1219 });
    // overhangs the east end of the ground box
    const over = makeContainer('20std', { levelId: U, cx: 9000, cy: 0 });
    s.execute(addEntities([a, b, clash, g1, g2, top, roof, over]));
    s.execute(combineContainers(a.id, b.id));
    const w = warn(s.doc);
    const codes = w.map((x) => x.code).sort();
    // `top` and `over` stand on the upper level over the removed shared wall (directive 2026-12-18 §4)
    expect(codes).toEqual(['bearing', 'overlap', 'overlap', 'removal-load-above', 'removal-load-above', 'unsupported', 'wall-removal']);
    expect(w.filter((x) => x.code === 'removal-load-above').map((x) => x.ids[1]).sort()).toEqual([top.id, over.id].sort());
    expect(w.filter((x) => x.engineering).map((x) => x.code).sort()).toEqual(['bearing', 'removal-load-above', 'removal-load-above', 'unsupported', 'wall-removal']);
    expect(w.find((x) => x.code === 'wall-removal')!.message).toMatch(/licensed engineer/);
  });
  it('a clean stacked design has no warnings; moving a joined box apart reports the broken join', () => {
    const { s, L, U } = setup();
    const a = makeContainer('40hc', { levelId: L, cx: 0, cy: 0 });
    const b = makeContainer('40hc', { levelId: L, cx: 0, cy: 2438 });
    s.execute(addEntities([a, b, makeContainer('40hc', { levelId: U, cx: 0, cy: 0 })]));
    expect(warn(s.doc)).toEqual([]);
    s.execute(combineContainers(a.id, b.id));
    s.execute(moveEntities([b.id], 0, 5000));
    expect(warn(s.doc).map((x) => x.code).sort()).toEqual(['join-broken', 'wall-removal']);
  });
});
