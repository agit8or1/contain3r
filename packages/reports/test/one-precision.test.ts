/** One set of plans writes a length in one way (owner's brief of 2026-12-31, section 4). */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2 } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { atPrecision, formatLength, sampleDesign, type Design, type DrawingPrecision } from '@contain3r/model/v4';
import { buildPlans } from '../src/index.js';

const words = (d: Design, precision?: DrawingPrecision) => {
  const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(precision ? { precision } : {}) });
  return [JSON.stringify(p.doc.sections).replaceAll('\\"', '"'), ...[...p.sheets.values()].flatMap((s) => s.prims.flatMap((t) => (t.t === 'text' ? [t.text] : [])))];
};
/** fractions in lengths written as 3'-5 7/16", by their lower number */
const fractions = (texts: string[]) => new Set(texts.flatMap((t) => [...t.matchAll(/\d'-\d+ \d+\/(\d+)"/g)].map((m) => Number(m[1]))));

describe('one precision in a set of plans', () => {
  const d = sampleDesign('pinwheel-eight', new Date(0))!;
  it.each([[undefined, 8], [16, 16], [4, 4], [1, 1]] as const)('asked for %s: no finer fraction than 1/%i anywhere', (asked, most) => {
    const f = fractions(words(d, asked));
    expect(Math.max(1, ...f)).toBe(most);
  });
  it('metric: whole millimetres, never metres with decimals', () => {
    const t = words({ ...d, units: 'metric' }).join('\n');
    expect(t).not.toMatch(/\d\.\d{3} m\b/);
  });
  it('the precision ends with the plans, also when they fail', () => {
    expect(() => atPrecision(2, () => { throw new Error('x'); })).toThrow();
    expect(formatLength(1054.1 + 1.6)).toBe(`3'-5 9/16"`);
  });
});
