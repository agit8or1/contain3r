/** Extra room at a toilet, chosen by the owner, is a wish on top of the minimum and never part of it (directive 2026-12-27, phases 8.13 and 8.14). */
import { expect, it } from 'vitest';
import { SampleBuilder } from '@contain3r/model/v4';
import { corrections } from '../src/checks/correct.js';
import { findings } from '../src/checks/findings.js';

/** a bathroom `long` mm between two partitions, with a toilet too close to the first */
function bath(long: number) {
  const b = new SampleBuilder('Bath', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  const e = b.ext('a');
  const L = b.d.levels[0]!.id;
  b.wall(L, e.minX + 3000, e.minY, e.minX + 3000, e.maxY);
  b.wallDoor(b.wall(L, e.minX + 3000 + long, e.minY, e.minX + 3000 + long, e.maxY), 1800, 'N', 711);
  b.opening('a', 'S', 3000, 'door');
  b.furn('a', 'toilet', 0, 2960, 60, true);
  const all = findings(b.d);
  return { d: b.d, all, x: all.find((q) => q.rule === 'fixture.toilet-side')! };
}

it('keeps the room asked for where there is place for it', () => {
  const { d, all, x } = bath(1800);
  expect(x).toBeDefined();
  for (const marginMm of [0, 25, 76]) {
    const m = corrections(d, x, { marginMm }, all).proposals[0]!.measured!;
    expect(m.requiredMm).toBe(x.measured!.requiredMm);
    expect(m.afterMm).toBeGreaterThanOrEqual(m.requiredMm + marginMm - 0.5);
  }
}, 60_000);
it('offers the minimum where only that fits, and says so', () => {
  // the narrowest bathroom, 10 mm apart, in which the toilet can still be corrected
  for (let long = 850; long < 1100; long += 10) {
    const { d, all, x } = bath(long);
    if (!x || !corrections(d, x, { marginMm: 0 }, all).proposals.length) continue;
    const p = corrections(d, x, { marginMm: 150 }, all).proposals[0]!;
    expect(p, `${long} mm`).toBeDefined();
    expect(p.measured!.afterMm).toBeGreaterThanOrEqual(p.measured!.requiredMm - 0.5);
    expect(p.affects.join(' ')).toMatch(/not the .* of extra room/);
    return;
  }
  expect.fail('no bathroom was tight enough');
}, 60_000);
