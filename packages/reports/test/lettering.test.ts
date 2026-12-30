/** Lettering on the drawings: nothing over anything else, nothing off its sheet, on every sheet size. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { PAPER, brokenAtLettering, drawingFaults, planFoot, planSheet, primBox, shifted, type Prim, type Sheet } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';
import { drawnBefore } from './drawn-before.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const sheets = (d: Design, paper?: string) =>
  buildPlans({ project: { name: d.name, revision: 12, appVersion: '1.0.0', build: 'Build 82, 0b94999' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans', 'elevations', 'electrical', 'plumbing', 'hvac'], ...(paper ? { paper } : {}) }).sheets;

describe('lettering on the plans', () => {
  it('on the usual sheets: the courtyard home and samples with their wiring', () => {
    for (const d of [r2, ...['garden-studio', 'courtyard-six'].map((id) => withElectrical(sampleDesign(id)!))]) expect([...sheets(d)].flatMap(([k, s]) => drawingFaults(k, s)), d.name).toEqual([]);
  });
  it.each(Object.keys(PAPER))('on %s', (id) => {
    const all = [...sheets(r2, id)];
    const plan = all.find(([k]) => k === 'plan-0')![1];
    expect([plan.widthMm, plan.heightMm].sort((a, b) => a - b)).toEqual([PAPER[id]!.widthMm, PAPER[id]!.heightMm].sort((a, b) => a - b));
    expect(all.flatMap(([k, s]) => drawingFaults(k, s))).toEqual([]);
  });
  it('a long key wraps beside the scale bar, inside its width', () => {
    const key = ['Refrigerant line set', 'Condensate drain', 'Supply duct', 'Return duct', 'Exhaust duct'].map((label) => ({ label, w: 0.5 }));
    const prims = planFoot('imperial', { ratio: 48, label: '1/4" = 1\'-0"' }, 1 / 48, 170, key).map((p) => shifted(p, 20, 200));
    expect(Math.max(...prims.map((p) => primBox(p, 1).maxX))).toBeLessThanOrEqual(190);
    expect(new Set(prims.flatMap((p) => (p.t === 'text' && key.some((x) => x.label === p.text) ? [p.y] : []))).size).toBeGreaterThan(1);
    expect(drawingFaults('key', { widthMm: 300, heightMm: 260, prims, origin: { x: 0, y: 0 }, title: '', scale: { ratio: 1, label: '' } } as unknown as Sheet)).toEqual([]);
  });
});

describe('lines are broken where lettering stands', () => {
  const word = { t: 'text', x: 50, y: 20, text: '16', size: 2, anchor: 'middle' } as const;
  const length = (ps: readonly Prim[]) => ps.reduce((n, p) => n + (p.t === 'line' ? Math.hypot(p.x2 - p.x1, p.y2 - p.y1) : p.t === 'poly' ? p.pts.reduce((m, q, i) => m + (i ? Math.hypot(q.x - p.pts[i - 1]!.x, q.y - p.pts[i - 1]!.y) : 0), 0) : 0), 0);
  it('a cable: in two pieces, its dashes in step, nothing under the number', () => {
    const cable: Prim = { t: 'poly', pts: [{ x: 10, y: 5 }, { x: 10, y: 19.5 }, { x: 90, y: 19.5 }], closed: false, w: 0.18, dash: [1.2, 0.8] };
    const out = brokenAtLettering([cable, word]);
    expect(out).toHaveLength(3);
    const [a, b] = out as Extract<Prim, { t: 'poly' }>[];
    expect(a!.pts[0]).toEqual({ x: 10, y: 5 });
    expect(b!.pts.at(-1)).toEqual({ x: 90, y: 19.5 });
    expect(b!.phase).toBeCloseTo((14.5 + b!.pts[0]!.x - 10) % 2, 6);
    expect(length([cable]) - length(out)).toBeGreaterThan(1.5);
    expect(length([cable]) - length(out)).toBeLessThan(4);
    expect(brokenAtLettering(out)).toEqual(out);
  });
  it('a wall, a symbol, and a line that would be gone stay whole', () => {
    const wall: Prim = { t: 'line', x1: 10, y1: 19.5, x2: 90, y2: 19.5, w: 0.5 };
    const symbol: Prim = { ...wall, w: 0.18, color: '#b91c1c' };
    const stub: Prim = { ...wall, w: 0.18, x1: 49.5, x2: 50.5 };
    expect(brokenAtLettering([wall, symbol, stub, word])).toEqual([wall, symbol, stub, word]);
    // a dashed run under a word goes on from both its sides
    expect(brokenAtLettering([{ ...stub, dash: [1.2, 0.8] }, word])).toEqual([word]);
  });
  it('a sheet with a line through a word is reported', () => {
    const s = (prims: Prim[]) => ({ widthMm: 200, heightMm: 100, prims, origin: { x: 0, y: 0 }, title: '', scale: { ratio: 1, label: '' } }) as Sheet;
    const l: Prim = { t: 'line', x1: 20, y1: 19.5, x2: 90, y2: 19.5, w: 0.13 };
    expect(drawingFaults('x', s([l, word]))).toEqual(['x: a line runs through “16”']);
    expect(drawingFaults('x', s(brokenAtLettering([l, word])))).toEqual([]);
    // a line under the white circle of a tag is not seen; one drawn over it is
    const at = primBox(word, 1);
    const disc: Prim = { t: 'poly', closed: true, w: 0.18, fill: '#ffffff', pts: [{ x: at.minX - 1, y: at.minY - 1 }, { x: at.maxX + 1, y: at.minY - 1 }, { x: at.maxX + 1, y: at.maxY + 1 }, { x: at.minX - 1, y: at.maxY + 1 }] };
    expect(drawingFaults('x', s([l, disc, word]))).toEqual([]);
    expect(drawingFaults('x', s([disc, l, word]))).toHaveLength(1);
  });
});

it('a piece too small for its name has the name beside it, on free floor, with a line to it', () => {
  const d = drawnBefore('l-shaped-long-wings');
  const plan = [...sheets(d)].find(([k]) => k === 'plan-0')![1];
  const leaders = plan.prims.flatMap((p, i) => (p.t === 'line' && p.color === '#555' && p.w === 0.13 && plan.prims[i + 2]?.t === 'text' ? [{ p, name: plan.prims[i + 2] as Extract<Prim, { t: 'text' }> }] : []));
  expect(leaders.map((l) => l.name.text.replace(/ P\d+$/, ''))).toEqual(expect.arrayContaining(['Dishwasher', 'Trash and Recycling Bins']));
  const pieces = plan.prims.flatMap((p) => (p.t === 'poly' && p.closed && p.stroke === '#555' ? [primBox(p, 1)] : []));
  for (const { p, name } of leaders) {
    const b = primBox(name, 1);
    // the line ends in a piece, and the name stands on none
    expect(pieces.some((q) => p.x2 > q.minX && p.x2 < q.maxX && p.y2 > q.minY && p.y2 < q.maxY), name.text).toBe(true);
    expect(pieces.some((q) => q.minX < b.maxX && q.maxX > b.minX && q.minY < b.maxY && q.maxY > b.minY), name.text).toBe(false);
  }
});

it('dimensions keep clear of the marks outside the walls, in metric and in feet, in every sample with its systems', () => {
  const wrong: string[] = [];
  for (const { id } of SAMPLE_DESIGNS) for (const units of ['metric', 'imperial'] as const) {
    const d = withHvac(withElectrical({ ...sampleDesign(id)!, units }));
    wrong.push(...[...sheets(d)].flatMap(([k, s]) => drawingFaults(k, s)).map((f) => `${id} ${units} ${f}`));
  }
  expect(wrong).toEqual([]);
}, 600_000);

it('the name of a deck gives way to the dimensions over it: nothing touches it, and the strings keep their distance', () => {
  for (const storeys of [1, 2]) {
    const d = wizardDesign({ layout: 'line', storeys, bedrooms: storeys + 1, bathrooms: storeys }, new Date(0));
    const s = planSheet(d, d.levels[0]!.id);
    expect(drawingFaults('plan', s)).toEqual([]);
    const deck = Object.values(d.entities).find((e) => e.kind === 'outdoor' && e.type.startsWith('deck'))!;
    expect(deck).toBeTruthy();
    const name = s.prims.find((p) => p.t === 'text' && p.text === 'Deck')!;
    const b = primBox(name, 1);
    const area = primBox(s.prims.find((p) => p.t === 'poly' && p.fill === '#f5f0e6')!, 1);
    expect(b.minX > area.minX && b.maxX < area.maxX && b.minY > area.minY && b.maxY < area.maxY).toBe(true);
    for (const p of s.prims) if (p.t === 'text' && p !== name) {
      const q = primBox(p, 1);
      expect(q.minX < b.maxX && q.maxX > b.minX && q.minY < b.maxY && q.maxY > b.minY, p.text).toBe(false);
    }
    // the long level lines above the building: the strings of dimensions there
    const rows = [...new Set(s.prims.flatMap((p) => (p.t === 'line' && p.w === 0.13 && p.y1 === p.y2 && Math.abs(p.x2 - p.x1) > 8 && p.y1 < area.maxY - 1 ? [Math.round(p.y1 * 100) / 100] : [])))].sort((x, y) => x - y);
    expect(rows).toHaveLength(3);
    for (const [i, y] of rows.entries()) if (i) expect(y - rows[i - 1]!).toBeGreaterThan(5);
  }
});
