/** Where electrical devices may not be, names that stay, and what the schedule says about them (directive 2026-12-27, phase 9). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardDesign, type Design, type DeviceEntity, type Entity } from '@contain3r/model/v4';
import { openingHost, openingPlacement, runPoint, wallRuns } from '@contain3r/geometry';
import { circuitProtection, circuits, devicePlaces, loadInventory, withElectrical } from '../src/index.js';

const devices = (d: Design) => Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device');
const put = (d: Design, ...es: Entity[]): Design => ({ ...d, entities: { ...d.entities, ...Object.fromEntries(es.map((e) => [e.id, e])) } });
const home = () => withElectrical(wizardDesign({ bedrooms: 2 }, new Date(0)));

describe('places of devices', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s: none in a door or window, behind a fixed item or off its wall', (id) => {
    const d = withElectrical(sampleDesign(id)!);
    expect(devicePlaces(d).map((p) => `${p.fault} ${p.device.id}`)).toEqual([]);
  });

  it('finds a device in a door, behind the refrigerator, and off its wall', () => {
    const d = home();
    const outlet = devices(d).find((e) => e.type === 'outlet')!;
    const door = Object.values(d.entities).find((o) => o.kind === 'opening' && d.entities[o.hostId ?? '']?.kind === 'wall' && /oor/.test(o.type))!;
    if (door.kind !== 'opening') throw new Error('no door');
    const p = openingPlacement(door, openingHost(d, door))!;
    const rot = p.normal.x > 0.5 ? 90 : p.normal.x < -0.5 ? 270 : p.normal.y > 0.5 ? 180 : 0;
    const inDoor: DeviceEntity = { ...outlet, id: 'in-door', levelId: door.levelId, cx: Math.round(p.center.x), cy: Math.round(p.center.y), rot };
    const fridge = devices(d).find((e) => e.circuit === 'Refrigerator')!;
    const behind: DeviceEntity = { ...fridge, id: 'behind', type: 'switch', heightMm: 1168 };
    const run = wallRuns(d, d.levels[0]!.id).find((w) => w.to - w.from > 2000)!;
    const q = runPoint(run, run.to - 5);
    const off: DeviceEntity = { ...outlet, id: 'off', levelId: run.levelId, cx: Math.round(q.x), cy: Math.round(q.y), rot: run.rot };
    const found = new Map(devicePlaces(put(d, inDoor, behind, off)).map((x) => [x.device.id, x]));
    expect(found.get('in-door')).toMatchObject({ fault: 'opening', by: door.id });
    expect(found.get('behind')).toMatchObject({ fault: 'hidden' });
    expect(found.get('off')).toBeDefined();
    expect(found.size).toBe(3);
  });
});

it('the light and the outlet outside a door are on its two sides, whatever is on the wall inside', () => {
  const d = home();
  for (const light of devices(d).filter((e) => e.type === 'lightOutdoor')) {
    const outlet = d.entities[light.id.replace('lightOutdoor', 'outletOutdoor')];
    if (outlet?.kind !== 'device') throw new Error(`no outlet for ${light.id}`);
    expect(Math.hypot(light.cx - outlet.cx, light.cy - outlet.cy), light.id).toBeGreaterThan(900);
  }
});

it('an edit in one place does not rename the devices of another', () => {
  const d = home();
  const table = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'fridge')!;
  const rest = { ...d.entities };
  delete rest[table.id];
  const again = withElectrical({ ...d, entities: rest });
  const kept = devices(d).filter((e) => { const x = again.entities[e.id]; return x?.kind === 'device' && x.type === e.type && x.cx === e.cx && x.cy === e.cy; });
  // all but the refrigerator's own outlet and what stands where it stood
  expect(kept.length).toBeGreaterThanOrEqual(devices(d).length - 3);
  expect(new Set(devices(d).map((e) => e.id)).size).toBe(devices(d).length);
});

describe('schedule', () => {
  const d = home();
  const cs = circuits(d);
  it('takes every circuit past each of its devices once', () => {
    for (const c of cs) expect([...c.route].sort((a, b) => a.id.localeCompare(b.id)), c.name).toEqual([...c.devices].sort((a, b) => a.id.localeCompare(b.id)));
  });
  it('says where protection has to be decided', () => {
    const p = circuitProtection(d, cs);
    expect(p.size).toBe(cs.length);
    expect(p.get('Outdoor outlets')!.ground).toEqual(['outdoors']);
    expect(p.get('Kitchen counter 1')!.ground).toContain('kitchen');
    expect([...p].filter(([k]) => /athroom.* outlets/.test(k)).every(([, v]) => v.ground.includes('bathroom') && !v.arc)).toBe(true);
    expect(p.get('General outlets 1')!.arc).toBe(true);
    expect(p.get('Range')!.arc).toBe(false);
  });
  it('lists every load once, and gives no rating', () => {
    const l = loadInventory(d, cs);
    expect(new Set(l.map((x) => x.circuit)).size).toBe(cs.length);
    expect(l.find((x) => x.circuit === 'Range')).toMatchObject({ volts: 240, count: 1, plate: true });
    expect(Object.keys(l[0]!).some((k) => /watt|va$/i.test(k))).toBe(false);
  });
});
