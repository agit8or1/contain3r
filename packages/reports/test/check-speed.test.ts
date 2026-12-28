/** The whole design check of the largest homes stays quick (directive section 20.1). The limit is wide: test machines are shared. */
import { expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { findings } from '../src/index.js';

it.each(['courtyard-ten', 'pinwheel-sixteen'])('%s is checked in seconds', (id) => {
  const d = withHvac(withElectrical(sampleDesign(id, new Date(0))!));
  const at = performance.now();
  const list = findings(d, { takeoff: computeTakeoffV2(d) });
  const ms = performance.now() - at;
  expect(list.length).toBeGreaterThan(10);
  expect(ms).toBeLessThan(15_000);
}, 60_000);
