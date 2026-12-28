/** Where cables could run, from the panel over the ceiling (directive 2026-12-27 part 2, sections 9.4 and 26). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { circuits, cornerPosts, runMeets, wireCrossings, wiringRuns, withElectrical } from '../src/index.js';

const dev = (id: string, type: DeviceEntity['type'], cx: number, cy: number, circuit?: string, levelId = 'g'): DeviceEntity => ({ id, kind: 'device', type, levelId, cx, cy, rot: 0, heightMm: type === 'light' ? 2400 : 400, ...(circuit ? { circuit } : {}) }) as DeviceEntity;
const box = (...es: DeviceEntity[]): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40std', cx: 0, cy: 2438, rot: 0 };
  for (const e of es) d.entities[e.id] = { ...e, levelId };
  return d;
};

describe('wiring runs', () => {
  it('panel to the nearest device and on, square to the walls; a second container is a crossing', () => {
    const d = box(dev('p', 'panel', -5000, -1000), dev('x', 'outlet', 0, 0, 'Room outlets'), dev('y', 'outlet', 1000, 2438, 'Room outlets'));
    const runs = wiringRuns(d);
    expect(runs.map((r) => [r.from, r.to])).toEqual([['p', 'x'], ['x', 'y']]);
    for (const r of runs) for (const [i, p] of r.pts.entries()) if (i) expect(p.x === r.pts[i - 1]!.x || p.y === r.pts[i - 1]!.y).toBe(true);
    const w = wireCrossings(d, d.levels[0]!.id, runs);
    expect(w).toMatchObject({ between: ['Room outlets'], posts: [], stairs: [] });
    expect(w.containers.sort()).toEqual(['a', 'b']);
  });
  it('goes round a corner post when there is a way', () => {
    const post = cornerPosts({ minX: -6096, maxX: 6096, minY: -1219, maxY: 1219 })[0]!;
    // straight along both walls, the corner of the L would be in the post
    const d = box(dev('p', 'panel', -6000, 0), dev('x', 'outlet', -5000, -1130, 'One'));
    const [r] = wiringRuns(d);
    expect(runMeets(r!.pts, post)).toBe(false);
  });
  it('nothing to join: nothing drawn; every device of a circuit is on a run in every sample', () => {
    expect(wiringRuns(box())).toEqual([]);
    for (const { id } of SAMPLE_DESIGNS) {
      const d = withElectrical(sampleDesign(id)!);
      const runs = wiringRuns(d);
      const on = new Set(runs.flatMap((r) => [r.from, r.to]));
      for (const c of circuits(d)) if (c.name !== 'Unassigned' && c.devices.length > 1) for (const e of c.devices) expect(on.has(e.id), `${id}: ${c.name}`).toBe(true);
      expect(wireCrossings(d, d.levels[0]!.id, runs).posts.length, id).toBeLessThan(20);
    }
  }, 60_000);
});
