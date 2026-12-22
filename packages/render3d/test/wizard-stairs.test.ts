/** A guided walk climbs the stairs of two-storey wizard homes: the planner steps only where the walker's own foot reaches. */
import { expect, it } from 'vitest';
import { levelElevationsMm, wizardDesign } from '@contain3r/model/v4';
import { buildCollisionWorld, findPath, findStart, simulateRoute, standAt } from '../src/index.js';

it.each([
  ['plain', {}],
  ['large kitchen', { kitchen: 'large' as const }],
])('two storeys, %s: walks from outside to every upper container', (_name, o) => {
  const d = wizardDesign({ storeys: 2, bedrooms: 3, bathrooms: 2, ...o });
  const es = Object.values(d.entities);
  const w = buildCollisionWorld(d, { openDoors: new Set(es.filter((e) => e.kind === 'opening' && /door/i.test(e.type)).map((e) => e.id)) });
  const s = findStart(w, d);
  const top = levelElevationsMm(d)[1]!;
  let walked = 0;
  for (const e of es) {
    if (e.kind !== 'container' || e.levelId !== d.levels[1]!.id) continue;
    const goal = standAt(w, e.cx, e.cy, top);
    if (!goal || goal.feet < top) continue; // over the stair
    const r = findPath(w, { x: s.x, z: s.z, feet: s.feet }, goal);
    expect(r.ok, e.id).toBe(true);
    if (!r.ok) continue;
    const sim = simulateRoute(w, { x: s.x, z: s.z, feet: s.feet, vx: 0, vz: 0, vy: 0, grounded: true } as Parameters<typeof simulateRoute>[1], r.points);
    expect(sim.status, e.id).toBe('arrived');
    walked++;
  }
  expect(walked).toBeGreaterThan(0);
});
