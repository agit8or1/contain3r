/** Every kind of line of a trade on its plans is in the key beside or below them (directive phase 19: missing legends). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import type { Prim, Sheet } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';

const plain = new Set(['#000', '#000000', '#555', '#888', '#9ca3af', '#ffffff']);
const look = (p: Prim): string | null => {
  if (p.t === 'text' || !p.w) return null;
  const color = p.t === 'line' ? p.color : p.stroke;
  // solid red lines are the symbols of devices, which have a table of their own
  return color && !plain.has(color) && (color !== '#b91c1c' || p.dash) && !(p.t === 'poly' && p.closed) ? `${color}${p.dash ? ` dashed ${p.dash.join('-')}` : ''}` : null;
};
/** the samples of the key: level lines of one length with a word right of them */
const inKey = (s: Sheet) => {
  const words = s.prims.flatMap((p) => (p.t === 'text' && p.anchor === 'start' ? [p] : []));
  return new Set(s.prims.flatMap((p) => (p.t === 'line' && p.y1 === p.y2 && p.x2 - p.x1 > 8 && p.x2 - p.x1 < 25 && words.some((w) => w.x > p.x2 && w.x < p.x2 + 6 && Math.abs(w.y - p.y1) < 3) ? [look(p)] : [])));
};
const missing = (s: Sheet): string[] => {
  const key = inKey(s);
  return [...new Set(s.prims.map(look))].filter((x): x is string => !!x && !key.has(x));
};
const sheets = (d: Design) => buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['electrical', 'plumbing', 'hvac'] }).sheets;

describe('keys', () => {
  it('name every line of the plans for wiring, water and air, in every sample home', () => {
    const wrong: string[] = [];
    let lines = 0;
    for (const { id } of SAMPLE_DESIGNS)
      for (const [k, s] of sheets(withHvac(withElectrical(sampleDesign(id)!)))) {
        if (!/^(electrical|plumbing|hvac)-\d/.test(k)) continue;
        lines += inKey(s).size;
        wrong.push(...missing(s).map((x) => `${id} ${k}: ${x}`));
      }
    expect(lines).toBeGreaterThan(50);
    expect(wrong.join("\n")).toBe("");
  }, 240_000);
  it('a line that is left out of the key is noticed', () => {
    const [, s] = [...sheets(withElectrical(sampleDesign('garden-studio')!))].find(([k]) => /^plumbing-\d/.test(k))!;
    expect(missing({ ...s, prims: [...s.prims, { t: 'line', x1: 0, y1: 0, x2: 9, y2: 9, w: 0.3, color: '#123456' }] })).toEqual(['#123456']);
  });
});
