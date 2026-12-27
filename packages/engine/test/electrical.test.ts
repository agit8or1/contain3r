import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, deviceDef, validateDesign, type DeviceEntity, type Entity } from '@contain3r/model/v4';
import { containerRect, containsPt, detectRooms, detectSpaces, facing, openingHost, openingPlacement, wallRuns } from '@contain3r/geometry';
import { ELECTRICAL_PLAN, breakerSpaces, circuits, electricalMaterials, roomOf, withElectrical } from '../src/index.js';

const devicesOf = (d: { entities: Record<string, unknown> }) => Object.values(d.entities).filter((e): e is DeviceEntity => (e as DeviceEntity).kind === 'device');

describe.each(SAMPLE_DESIGNS.map((s) => [s.id, s] as const))('electrical layout: %s', (_id, s) => {
  const d = withElectrical(s.build());
  const devices = devicesOf(d);

  it('is a valid design', () => {
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.issues).toEqual([]);
  });

  it('puts wall devices on a wall, never in a door', () => {
    for (const level of d.levels) {
      const runs = wallRuns(d, level.id);
      for (const e of devices) {
        const def = deviceDef(e.type);
        if (e.levelId !== level.id || def.mount !== 'wall' || e.type === 'outletFloor' || e.type.endsWith('Outdoor')) continue;
        // a home with no clear wall inside has its panel on the outside of a container
        if (e.type === 'panel') {
          const [fx, fy] = ({ 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] } as const)[e.rot];
          const front = { x: e.cx + fx * 300, y: e.cy + fy * 300 };
          if (!Object.values(d.entities).some((c) => c.kind === 'container' && c.levelId === e.levelId && containsPt(containerRect(c), front))) continue;
        }
        const on = runs.some((w) => w.rot === e.rot && Math.abs((w.horiz ? e.cy : e.cx) - w.at) < 2 && (w.horiz ? e.cx : e.cy) >= w.from - 1 && (w.horiz ? e.cx : e.cy) <= w.to + 1);
        expect(on, `${e.type} ${e.id} at ${e.cx},${e.cy} rot ${e.rot}`).toBe(true);
      }
      for (const o of Object.values(d.entities)) {
        if (o.kind !== 'opening' || o.levelId !== level.id || !/oor/.test(o.type)) continue;
        const p = openingPlacement(o, openingHost(d, o));
        if (!p) continue;
        for (const e of devices)
          if (e.levelId === level.id && deviceDef(e.type).mount === 'wall') {
            const along = Math.abs((e.cx - p.center.x) * p.dir.x + (e.cy - p.center.y) * p.dir.y);
            const across = Math.abs((e.cx - p.center.x) * p.normal.x + (e.cy - p.center.y) * p.normal.y);
            expect(along < o.widthMm / 2 && across < 120, `${e.id} in door ${o.id}`).toBe(false);
          }
      }
    }
  });

  it('lights and switches every room, with outlets in every room but the smallest', () => {
    const { rooms } = detectRooms(d, detectSpaces(d));
    for (const r of rooms) {
      const at = devices.filter((e) => {
        const f = facing(e.rot);
        const wall = deviceDef(e.type).mount === 'wall';
        return e.levelId === r.levelId && roomOf(rooms, r.levelId, { x: e.cx + (wall ? f.x * 150 : 0), y: e.cy + (wall ? f.y * 150 : 0) }) === r;
      });
      const has = (g: string) => at.some((e) => deviceDef(e.type).group === g);
      const name = `${r.tag.name || r.tag.use} ${r.key}`;
      expect(has('light'), `light in ${name}`).toBe(true);
      expect(has('switch'), `switch in ${name}`).toBe(true);
      if (r.areaMm2 > 5e6) expect(has('outlet'), `outlet in ${name}`).toBe(true);
    }
  });

  it('has one panel, circuits with cable, and is the same when laid out again', () => {
    expect(devices.filter((e) => e.type === 'panel').length).toBe(1);
    const cs = circuits(d);
    expect(cs.every((c) => c.name !== 'Unassigned')).toBe(true);
    expect(cs.every((c) => c.cableMm > 0 && c.amps >= 15)).toBe(true);
    expect(breakerSpaces(cs)).toBeGreaterThanOrEqual(cs.length);
    expect(electricalMaterials(d).every((m) => m.qty > 0)).toBe(true);
    expect(withElectrical(d).entities).toEqual(d.entities);
  });
});

it('keeps devices placed or edited by hand', () => {
  const d = withElectrical(SAMPLE_DESIGNS[0]!.build());
  const e = devicesOf(d).find((x) => x.type === 'outlet')!;
  const mine = { ...e, id: 'mine', heightMm: 900 } as DeviceEntity;
  delete mine.auto;
  const entities: Record<string, Entity> = { ...d.entities, mine };
  delete entities[e.id];
  const again = withElectrical({ ...d, entities });
  expect(again.entities.mine).toEqual(mine);
  expect(devicesOf(again).filter((x) => x.type === 'outlet' && x.cx === e.cx && x.cy === e.cy).length).toBe(1);
});

describe('lighting circuits', () => {
  it('fills a lighting circuit by its lights, not its rooms', () => {
    const lit = (e: { type: string }) => ['light', 'recessed', 'pendant', 'ceilingFan', 'wallLight', 'lightOutdoor'].includes(e.type);
    const cs = circuits(withElectrical(SAMPLE_DESIGNS.find((s) => s.id === 'kitchen-theater-six')!.build())).filter((c) => c.name.startsWith('Lights'));
    expect(cs.length).toBeGreaterThan(1);
    // only a circuit of one large room may pass the limit
    expect(cs.filter((c) => c.devices.filter(lit).length > ELECTRICAL_PLAN.lightsPerCircuit).length).toBeLessThanOrEqual(1);
  });
});
