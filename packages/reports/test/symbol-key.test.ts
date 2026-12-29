/** The list of electrical symbols: no name runs into the symbols of the next column. */
import { expect, it } from 'vitest';
import { wizardDesign } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { textWidthMm } from '@contain3r/render2d';
import { buildPlans, finishHome } from '../src/index.js';

it('leaves every name in the symbol list clear of the symbols beside it', () => {
  const d = finishHome(wizardDesign({ layout: 'line', bedrooms: 3, bathrooms: 2 } as never, new Date(0)), { electrical: true, hvac: true, space: false }).design;
  const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms } as never);
  const texts = [...r.sheets.values()].map((s) => s.prims.flatMap((p) => (p.t === 'text' ? [p] : []))).find((ts) => ts.some((t) => t.text.startsWith('Wired connection, 240 V')) && ts.some((t) => t.text === 'Thermostat'))!;
  const long = texts.find((t) => t.text.startsWith('Wired connection, 240 V'))!;
  const end = long.x + textWidthMm(long.text, long.size, true);
  const beside = texts.filter((t) => t !== long && t.x > long.x + 1 && Math.abs(t.y - long.y) < 3);
  expect(beside.length).toBeGreaterThan(0);
  for (const t of beside) expect(t.x, t.text).toBeGreaterThan(end);
});
