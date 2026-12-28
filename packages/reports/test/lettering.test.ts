/** Lettering on the drawings: nothing over anything else, nothing off its sheet, on every sheet size. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { PAPER, drawingFaults, planFoot, primBox, shifted, type Sheet } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';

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
    const prims = planFoot('imperial', { ratio: 48, label: '1/4" = 1\'-0"' }, 1 / 48, 260, key).map((p) => shifted(p, 20, 200));
    expect(Math.max(...prims.map((p) => primBox(p, 1).maxX))).toBeLessThanOrEqual(280);
    expect(new Set(prims.flatMap((p) => (p.t === 'text' && key.some((x) => x.label === p.text) ? [p.y] : []))).size).toBeGreaterThan(1);
    expect(drawingFaults('key', { widthMm: 300, heightMm: 260, prims, origin: { x: 0, y: 0 }, title: '', scale: { ratio: 1, label: '' } } as unknown as Sheet)).toEqual([]);
  });
});

it('dimensions keep clear of the marks outside the walls, in metric and in feet, in every sample with its systems', () => {
  const wrong: string[] = [];
  for (const { id } of SAMPLE_DESIGNS) for (const units of ['metric', 'imperial'] as const) {
    const d = withHvac(withElectrical({ ...sampleDesign(id)!, units }));
    wrong.push(...[...sheets(d)].flatMap(([k, s]) => drawingFaults(k, s)).map((f) => `${id} ${units} ${f}`));
  }
  expect(wrong).toEqual([]);
}, 240_000);
