/** The walking routes and the findings say the same about a home: no "no way" where none is reported (directive 2026-12-27, section 4). */
import { expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { unreachable, walkingRoutes } from '@contain3r/render3d';
import { correctAll } from '../src/checks/correct-all.js';

it.each(['garden-studio', 'one-bedroom', 'stacked-duplex'])('%s after Auto-Correct: every room has its ways', (id) => {
  const d = correctAll(sampleDesign(id)!, { allowAsks: true }).next;
  expect(unreachable(d)).toEqual([]);
  expect(walkingRoutes(d).filter((r) => !r.points).map((r) => `${r.from.key} to ${r.to}`)).toEqual([]);
}, 60_000);
