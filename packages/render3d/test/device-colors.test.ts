/** Outlets, switches, alarms and lights stand out from the wall whatever its colour (owner request 2026-12-29). */
import { describe, expect, it } from 'vitest';
import { DEVICE_TYPES, EXTERIOR_LOOKS, FINISHES, PAINT_COLORS, deviceDef, sampleDesign, type DeviceEntity, type Rotation } from '@contain3r/model/v4';
import { withElectrical } from '@contain3r/engine';
import { deviceEdges, entityParts, luminance, partsContext, type Part } from '../src/index.js';

const contrast = (a: number, b: number) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const hex = (c: string) => parseInt(c.slice(1), 16);
const WALLS = [...new Set([...PAINT_COLORS.map(([c]) => c), ...Object.values(FINISHES).flatMap((f) => ('color' in f && f.color ? [f.color] : [])), ...EXTERIOR_LOOKS.flatMap(([, c]) => (c.color ? [c.color] : []))])];
const BARE = ['heatPump', 'generator', 'rangeHood', 'pendant', 'ceilingFan'];
const parts = (type: DeviceEntity['type'], rot: Rotation) => {
  const d = structuredClone(sampleDesign('one-bedroom')!);
  const e: DeviceEntity = { id: 'dev', kind: 'device', type, levelId: d.levels[0]!.id, cx: 0, cy: 0, rot, heightMm: deviceDef(type).heightMm };
  d.entities.dev = e;
  return entityParts(d, e, 2896).filter((p): p is Part => p.bucket !== 'gable');
};

describe('devices stand out from what they are fixed to', () => {
  it('looks at the paint colours, finishes and looks the program offers', () => expect(WALLS.length).toBeGreaterThan(20));
  it.each(DEVICE_TYPES.filter((t) => !BARE.includes(t)))('%s: its plate or its edge has 3 to 1 on every wall colour', (type) => {
    const body = hex(deviceDef(type).color);
    for (const w of WALLS) expect(Math.max(...[body, ...deviceEdges(body)].map((c) => contrast(c, hex(w)))), w).toBeGreaterThanOrEqual(3);
    expect(parts(type, 0).map((p) => p.color)).toEqual(expect.arrayContaining([body, ...deviceEdges(body)]));
  });
  it.each([0, 90, 180, 270] as const)('an outlet turned %s: the edge is wider than the plate and its sockets are on the front', (rot) => {
    const [plate, edge, ...sockets] = parts('outlet', rot);
    const across = (p: Part) => (rot % 180 ? p.sz : p.sx);
    const deep = (p: Part) => (rot % 180 ? p.sx : p.sz);
    expect(across(edge!)).toBeGreaterThan(across(plate!));
    expect(edge!.sy).toBeGreaterThan(plate!.sy);
    expect(deep(edge!)).toBeLessThan(deep(plate!));
    const front = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[rot];
    expect(sockets).toHaveLength(2);
    for (const s of sockets) expect((s.cx - plate!.cx) * front[0]! + (s.cz - plate!.cz) * front[1]!).toBeGreaterThan(0);
  });
  it.each(['light', 'smokeAlarm', 'freshAir', 'miniSplit', 'tanklessHeater', 'panel'] as const)('%s: its edge is a line by the wall or the ceiling, not a band', (type) => {
    for (const rot of [0, 90, 180, 270] as const) {
      const [body, ...rest] = parts(type, rot);
      const edges = rest.slice(0, deviceEdges(body!.color).length);
      const front = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[rot];
      for (const e of edges) {
        if (body!.bucket === 'overhead') {
          expect(e.sy).toBeLessThanOrEqual(14);
          expect(body!.y0 + body!.sy - e.y0).toBeLessThan(20);
        } else {
          const deep = rot % 180 ? 'sx' : 'sz';
          expect(e[deep]).toBeLessThanOrEqual(body![deep] > 45 ? 14 : 27);
          expect((e.cx - body!.cx) * front[0]! + (e.cz - body!.cz) * front[1]!).toBeLessThanOrEqual(0);
        }
      }
    }
  });
  it.each(['l-shaped', 'kitchen-theater-six', 'two-bedroom'] as const)('%s: no outlet or switch is inside the lining of a wall', (id) => {
    const d = withElectrical(sampleDesign(id)!);
    const ctx = partsContext(d);
    const all = Object.values(d.entities);
    const lining = all.flatMap((e) => (e.kind === 'container' ? entityParts(d, e, 2896, ctx).flatMap((p) => (p.bucket === 'lining' ? [{ ...p, levelId: e.levelId }] : [])) : []));
    let n = 0;
    for (const e of all) {
      if (e.kind !== 'device' || deviceDef(e.type).mount !== 'wall') continue;
      const p = entityParts(d, e, 2896, ctx)[0] as Part;
      const [fx, fz] = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[e.rot] as [number, number];
      const [x, y, z] = [p.cx + fx * (p.sx / 2 + 1), p.y0 + p.sy / 2, p.cz + fz * (p.sz / 2 + 1)];
      const hit = lining.find((l) => l.levelId === e.levelId && Math.abs(x - l.cx) < l.sx / 2 && Math.abs(z - l.cz) < l.sz / 2 && y > l.y0 && y < l.y0 + l.sy);
      expect(hit, `${e.type} at ${e.cx}, ${e.cy}`).toBeUndefined();
      n++;
    }
    expect(n).toBeGreaterThan(20);
  });
});
