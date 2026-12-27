import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type Entity } from '@contain3r/model/v4';
import { DesignScene, QUALITY_PRESETS, modeConfig } from '../src/index.js';

/** A row of 40' containers along x, 20 m apart, each with a door and a window, and a wall door. */
function row(n: number): Design {
  const d = emptyDesign('lod row');
  const g = d.levels[0]!.id;
  const add = (e: Entity) => (d.entities[e.id] = e);
  for (let i = 0; i < n; i++) {
    add({ id: `c${i}`, levelId: g, kind: 'container', spec: '40hc', cx: i * 20000, cy: 0, rot: 0 });
    add({ id: `d${i}`, levelId: g, kind: 'opening', type: 'door', hostId: `c${i}`, side: 'S', offsetMm: 3000, widthMm: 900, heightMm: 2032, sillMm: 0 });
    add({ id: `w${i}`, levelId: g, kind: 'opening', type: 'window', hostId: `c${i}`, side: 'S', offsetMm: 6000, widthMm: 1200, heightMm: 900, sillMm: 900 });
  }
  add({ id: 'wall', levelId: g, kind: 'wall', type: 'interior', x1: 0, y1: 10000, x2: 6000, y2: 10000, thicknessMm: 100.6 });
  add({ id: 'wd', levelId: g, kind: 'opening', type: 'door', hostId: 'wall', side: 'S', offsetMm: 3000, widthMm: 900, heightMm: 2032, sillMm: 0 });
  return d;
}
const shapes = (s: DesignScene, id: string) => new Set(s.entityInstances(id).map((x) => x.split(':')[0]!.split('|')[1] ?? 'box'));
const boxOf = (s: DesignScene, id: string) => {
  const b = s.entityBoxMm(id)!;
  return [...b.min.toArray(), ...b.max.toArray()].map((v) => Math.round(v));
};

describe('distance level of detail', () => {
  it('near containers keep corrugation and opening hardware; far ones are their shell boxes', () => {
    const d = row(10);
    const s = new DesignScene();
    s.lodDistanceM = 60;
    s.sync(d);
    expect(s.updateLod({ x: 0, y: 2, z: 10 })).toBe(false);
    // c0…c2 within 60 m (± band), c4 and beyond far
    for (const id of ['c0', 'c1', 'c2']) expect([...shapes(s, id)].some((x) => x.startsWith('corr')), id).toBe(true);
    for (const id of ['c4', 'c9']) expect([...shapes(s, id)], id).toEqual(['box']);
    expect(s.entityInstances('d9').length).toBeLessThan(s.entityInstances('d0').length);
    expect(s.farIds().has('c9')).toBe(true);
    expect(s.farIds().has('d9')).toBe(false); // openings follow their container
    // the wall door is near the eye
    expect(s.farIds().has('wd')).toBe(false);
  });

  it('bounds (picking, framing, fit selection) do not change with the level', () => {
    const d = row(6);
    const full = new DesignScene();
    full.sync(d);
    const lod = new DesignScene();
    lod.lodDistanceM = 1;
    lod.sync(d);
    lod.updateLod({ x: 500, y: 500, z: 500 });
    expect(lod.farIds().size).toBe(7); // 6 containers + the wall door
    for (const id of Object.keys(d.entities)) expect(boxOf(lod, id), id).toEqual(boxOf(full, id));
  });

  it('coming back near draws exactly what a fresh full-detail build draws', () => {
    const d = row(5);
    const ref = new DesignScene();
    ref.sync(d);
    const s = new DesignScene();
    s.lodDistanceM = 30;
    s.sync(d);
    s.updateLod({ x: 1000, y: 0, z: 0 });
    expect(s.farIds().size).toBeGreaterThan(0);
    s.updateLod({ x: 40, y: 2, z: 0 });
    s.lodDistanceM = null;
    s.updateLod({ x: 40, y: 2, z: 0 });
    expect(s.farIds().size).toBe(0);
    for (const id of Object.keys(d.entities)) expect(s.entityInstances(id), id).toEqual(ref.entityInstances(id));
  });

  it('a band of ±10 % keeps items from flickering at the threshold', () => {
    const d = row(1);
    const s = new DesignScene();
    s.lodDistanceM = 50;
    s.sync(d);
    // container centre at (0, 1.4, 0); eye along +z
    s.updateLod({ x: 0, y: 1.4, z: 54 });
    expect(s.farIds().has('c0')).toBe(false); // < 55: stays near
    s.updateLod({ x: 0, y: 1.4, z: 56 });
    expect(s.farIds().has('c0')).toBe(true);
    s.updateLod({ x: 0, y: 1.4, z: 46 });
    expect(s.farIds().has('c0')).toBe(true); // > 45: stays far
    s.updateLod({ x: 0, y: 1.4, z: 44 });
    expect(s.farIds().has('c0')).toBe(false);
  });

  it('redraws at most `budget` items per call, nearest first, and reports what is left', () => {
    const d = row(10);
    const s = new DesignScene();
    s.lodDistanceM = 1;
    s.sync(d);
    expect(s.updateLod({ x: 0, y: 0, z: 0 }, 4)).toBe(true);
    expect(s.farIds().size).toBe(4);
    expect(['c0', 'c1', 'wd'].every((id) => s.farIds().has(id))).toBe(true);
    while (s.updateLod({ x: 0, y: 0, z: 0 }, 4));
    expect(s.farIds().size).toBe(11);
    // nothing to do: no redraw
    expect(s.updateLod({ x: 0, y: 0, z: 0 }, 4)).toBe(false);
  });

  it('orthographic views: one distance for everything', () => {
    const d = row(4);
    const s = new DesignScene();
    s.lodDistanceM = 60;
    s.sync(d);
    s.updateLod({ x: 0, y: 0, z: 0 }, 60, 200);
    expect(s.farIds().size).toBe(5);
    s.updateLod({ x: 0, y: 0, z: 0 }, 60, 20);
    expect(s.farIds().size).toBe(0);
  });

  it('edits keep the level; removed items leave the set; geometry and materials do not grow', () => {
    const d = row(4);
    const s = new DesignScene();
    s.lodDistanceM = 30;
    s.sync(d);
    s.updateLod({ x: 0, y: 2, z: 0 });
    expect(s.farIds().has('c3')).toBe(true);
    const mats = s.materialCount;
    const next = structuredClone(d);
    (next.entities['c3'] as { cy: number }).cy = 500;
    s.sync(next, ['c3']);
    expect([...shapes(s, 'c3')]).toEqual(['box']);
    delete next.entities['c3'];
    delete next.entities['d3'];
    delete next.entities['w3'];
    s.sync(next, ['c3', 'd3', 'w3']);
    s.updateLod({ x: 0, y: 2, z: 0 });
    expect(s.farIds().has('c3')).toBe(false);
    for (let i = 0; i < 5; i++) {
      s.updateLod({ x: 1000, y: 2, z: 0 });
      s.updateLod({ x: 0, y: 2, z: 0 });
    }
    expect(s.materialCount).toBe(mats);
  });

  it('simple detail (above the container limit) needs no distance redraws', () => {
    const d = row(5);
    const s = new DesignScene();
    s.lodDistanceM = 1;
    s.detailMode = 'simple';
    s.sync(d);
    expect(s.updateLod({ x: 1000, y: 0, z: 0 })).toBe(false);
    expect(s.farIds().size).toBe(0);
  });

  it('presets: distance grows with quality; Presentation reaches 1.5 times as far', () => {
    expect(QUALITY_PRESETS.low.lodDistanceM).toBeLessThan(QUALITY_PRESETS.medium.lodDistanceM);
    expect(QUALITY_PRESETS.medium.lodDistanceM).toBeLessThan(QUALITY_PRESETS.high.lodDistanceM);
    expect(QUALITY_PRESETS.high.lodDistanceM).toBeLessThan(QUALITY_PRESETS.ultra.lodDistanceM);
    expect(modeConfig({ mode: 'presentation', shadows: true }, 'high').lodDistanceM).toBe(QUALITY_PRESETS.high.lodDistanceM * 1.5);
    expect(modeConfig({ mode: 'realistic', shadows: true }, 'high').lodDistanceM).toBe(QUALITY_PRESETS.high.lodDistanceM);
  });
});
