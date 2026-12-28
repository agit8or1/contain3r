/** Narrow places on the walking routes and doors that swing into something (directive R2 2026-12-27, section 3). */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design, type OpeningType } from '@contain3r/model/v4';
import { walkingRoutes } from '@contain3r/render3d';
import { designFacts } from '../src/checks/facts.js';
import { NARROW_WAY_MM, narrowPlaces, swingClashes } from '../src/checks/ways.js';
import { routesOf } from '../src/index.js';

/** one 40 ft box: a bed at the west end, a toilet at the east end, a wall with a door between them */
function home(more: Record<string, object> = {}, door: { type?: OpeningType; widthMm?: number } = {}): Design {
  const d = emptyDesign('ways');
  d.levels = [{ id: 'g', name: 'Ground' }];
  const all: Record<string, object> = {
    c: { kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
    bed: { kind: 'furniture', type: 'bedTwin', cx: -5000, cy: -600, rot: 0 },
    toilet: { kind: 'furniture', type: 'toilet', cx: 5300, cy: 0, rot: 270 },
    way: { kind: 'opening', type: 'door', hostId: 'c', side: 'S', offsetMm: 8500, widthMm: 914, heightMm: 2032, sillMm: 0 },
    wall: { kind: 'wall', type: 'interior', x1: 2000, y1: -1219, x2: 2000, y2: 1219, thicknessMm: 102 },
    door: { kind: 'opening', type: door.type ?? 'door', hostId: 'wall', side: 'N', offsetMm: 1219, widthMm: door.widthMm ?? 864, heightMm: 2032, sillMm: 0 },
    ...more,
  };
  for (const [id, e] of Object.entries(all)) d.entities[id] = { id, levelId: 'g', ...e } as never;
  return d;
}
const narrow = (d: Design) => narrowPlaces(designFacts(d), walkingRoutes(d));

describe('narrow places on the way', () => {
  it('are none where the hall and the door are wide', () => {
    expect(narrow(home())).toEqual([]);
  });
  it('a counter leaves less: measured from its front to the finished wall', () => {
    // a desk turned across the box
    const f = designFacts(home());
    const room = f.rooms.find((r) => r.furniture.some((e) => e.id === 'bed'))!;
    const lo = Math.min(...room.finished!.rects.map((r) => r.minY));
    const hi = Math.max(...room.finished!.rects.map((r) => r.maxY));
    const d = home({ long: { kind: 'furniture', type: 'desk', cx: -1000, cy: hi - FURNITURE_DEFS.desk.depthMm / 2, rot: 0 } });
    const [n, ...more] = narrow(d);
    expect(more).toEqual([]);
    expect(n!.widthMm).toBeLessThan(NARROW_WAY_MM);
    expect(n!.rect.minY).toBeCloseTo(lo, 0);
    expect(n!.widthMm).toBe(Math.round(n!.rect.maxY - n!.rect.minY));
  });
  it('a narrow door counts with its width', () => {
    expect(narrow(home({}, { widthMm: 700 })).map((n) => n.widthMm)).toEqual([700]);
  });
});

describe('doors that swing into something', () => {
  const clashes = (d: Design) => swingClashes(designFacts(d)).map((s) => [...s.ids].sort().join(' '));
  it('none in the plain home, and none in a sample', () => {
    expect(clashes(home())).toEqual([]);
    for (const s of SAMPLE_DESIGNS) expect(clashes(sampleDesign(s.id)!), s.id).toEqual([]);
  }, 60_000);
  it('furniture on one side of the wall only: the side the door opens to', () => {
    const at = (x: number) => clashes(home({ chair: { kind: 'furniture', type: 'armchair', cx: x, cy: 0, rot: 0 } }));
    const hits = [at(1450), at(2550)];
    expect(hits.filter((h) => h.length)).toEqual([['chair door']]);
    expect([1450, 2550].map((x) => clashes(home({ chair: { kind: 'furniture', type: 'armchair', cx: x, cy: 0, rot: 0 } }, { type: 'slidingDoor' })))).toEqual([[], []]);
  });
  it('two doors in one corner', () => {
    const near = (x: number) => clashes(home({ way: { kind: 'opening', type: 'door', hostId: 'c', side: 'S', offsetMm: 6096 - x, widthMm: 914, heightMm: 2032, sillMm: 0 }, door: { kind: 'opening', type: 'door', hostId: 'wall', side: 'N', offsetMm: 1650, widthMm: 864, heightMm: 2032, sillMm: 0 } }));
    expect([near(1500), near(2500)].filter((c) => c.includes('door way'))).toHaveLength(1);
    expect(near(-2500)).toEqual([]);
  });
});

it('the list and the drawing agree', () => {
  const r = routesOf(home({ chair: { kind: 'furniture', type: 'armchair', cx: 1450, cy: 0, rot: 0 }, chair2: { kind: 'furniture', type: 'armchair', cx: 2550, cy: 0, rot: 0 } }, { widthMm: 700 }));
  expect(r.swings).toEqual([expect.stringMatching(/^The door between .* and .* swings into the armchair\.$/)]);
  const ids = r.overlay.parts.map((p) => p.id);
  expect(ids.filter((i) => i.startsWith('swing-'))).toHaveLength(r.swings.length);
  expect(ids.filter((i) => i.startsWith('narrow-'))).toHaveLength(r.narrow.length);
});

describe('the way out, and the way to equipment', () => {
  const heater = { heater: { kind: 'furniture', type: 'waterHeater', cx: -5700, cy: 800, rot: 0 } };
  it('says what else leads out of a bedroom', () => {
    const out = (more: Record<string, object>, drop: string[] = []) => {
      const d = home({ way: { kind: 'opening', type: 'door', hostId: 'c', side: 'N', offsetMm: 10000, widthMm: 914, heightMm: 2032, sillMm: 0 }, ...more });
      for (const id of drop) delete d.entities[id];
      return routesOf(d).lines.find((l) => l.to === 'way out')!;
    };
    expect(out({}).notes).toEqual(['no other way out of the room is drawn']);
    expect(out({ win: { kind: 'opening', type: 'window', hostId: 'c', side: 'N', offsetMm: 3000, widthMm: 914, heightMm: 1219, sillMm: 914 } }).notes[0]).toMatch(/^the room has a window as well; whether one gets out/);
    expect(out({ stove: { kind: 'furniture', type: 'stove', cx: 3000, cy: 800, rot: 180 } }).notes[0]).toBe('past the stove');
    expect(routesOf(home()).lines.find((l) => l.to === 'way out')!.notes).toEqual(expect.arrayContaining([expect.stringMatching(/no other|has a door/)]));
  });
  it('leads from a water heater to the door, also in a home without a bed', () => {
    const d = home(heater);
    const [s, ...more] = routesOf(d).service;
    expect(more).toEqual([]);
    expect(s!.from).toMatch(/^Water Heater in /);
    expect(s!.lengthMm).toBe(2000);
    delete d.entities.bed;
    const r = routesOf(d);
    expect(r.lines).toEqual([]);
    expect(r.service).toHaveLength(1);
    expect(r.overlay.parts.some((p) => p.id.startsWith('route-service-'))).toBe(true);
    expect(routesOf(home()).service).toEqual([]);
  });
  it('is no way when the equipment is walled in', () => {
    const d = home(heater);
    delete d.entities.door;
    d.entities.way = { ...d.entities.way!, side: 'N', offsetMm: 10000 } as never;
    expect(routesOf(d).service[0]!.lengthMm).toBeNull();
  });
});
