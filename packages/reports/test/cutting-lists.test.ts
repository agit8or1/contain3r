/** The cutting pages of the build plans (owner's brief of 2026-12-31, section 20). */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2 } from '@contain3r/engine';
import { sampleDesign } from '@contain3r/model/v4';
import { buildPlans } from '../src/index.js';

describe('cutting lists', () => {
  it.each(['pinwheel-eight', 'tiny-home'])('%s: each piece says which wall it is for, and the board figures are explained', (id) => {
    const d = sampleDesign(id, new Date(0))!;
    const s = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['cuts'] }).doc.sections;
    const board = s.find((x) => x.heading.startsWith('Gypsum board'))!;
    const names = board.table!.rows.map((r) => String(r[0]));
    expect(names.some((n) => /^IW\d+ .* — face 1/.test(n))).toBe(true);
    expect(names.filter((n) => /^(interior wall|partition) —/.test(n))).toEqual([]);
    expect(board.paragraphs!.join(' ')).toMatch(/measured with the openings taken off.*Use one or the other/);
    // no width under 6 in: “0'-0 1/4" × 8'-10 1/4"” was in build 104
    expect(board.table!.rows.map((r) => String(r[4])).join(' ')).not.toMatch(/of 0'-[0-5]( \d+\/\d+)?" ×/);
    // what is used as it comes is one line, not one for each piece
    const trim = s.find((x) => x.heading.startsWith('Baseboard'))!;
    expect(JSON.stringify(trim.table!.rows)).not.toMatch(/"(interior wall|partition) —/);
    expect(trim.table!.rows.filter((r) => String(r[1]).includes('no cut')).length).toBeLessThanOrEqual(1);
    expect(JSON.stringify(trim.table!.rows)).not.toMatch(/part \d+ of \d+, part/);
  });
});
