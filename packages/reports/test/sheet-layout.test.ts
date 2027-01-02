/** Every home on its sheets (directive 2026-12-28): large enough to read, no wasted paper, nothing enlarged for nothing. */
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_DESIGNS, WIZARD_LAYOUTS, sampleDesign, wizardDesign, type Design, type WizardLayout } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2 } from '@contain3r/engine';
import { drawingFaults, primBox, type Sheet } from '@contain3r/render2d';
import { buildPlans, finishHome, picturePages } from '../src/index.js';

const make = (d: Design, paper?: string) => buildPlans({ project: { name: d.name, revision: 1, appVersion: '1.0.0' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(paper ? { paper } : {}) });
/** how much of the width and of the height inside the frame the drawing takes */
function taken(s: Sheet) {
  const b = s.prims.slice(1).map((p) => primBox(p, 1)).filter((q) => q.maxY < s.heightMm - 40.5);
  const over = (lo: number[], hi: number[], room: number) => (Math.max(...hi) - Math.min(...lo)) / room;
  return { wide: over(b.map((q) => q.minX), b.map((q) => q.maxX), s.widthMm - 20), high: over(b.map((q) => q.minY), b.map((q) => q.maxY), s.heightMm - 50) };
}
const use = (s: Sheet) => Math.max(taken(s).wide, taken(s).high);
function look(d: Design, paper?: string) {
  const { sheets, doc } = make(d, paper);
  for (const [k, s] of sheets) {
    if (!paper) expect(drawingFaults(k, s), k).toEqual([]);
    expect(use(s), `${k} fills its sheet`).toBeGreaterThan(0.6);
    // points on the paper
    expect(Math.min(...s.prims.flatMap((p) => (p.t === 'text' ? [(p.size * 72) / 25.4] : []))), `${k} can be read`).toBeGreaterThanOrEqual(sheets.has(`${k}-part-0`) || sheets.has(`${k}-part-1`) ? 4.2 : 5);
    const parent = /^(.*)-part-\d+$/.exec(k)?.[1];
    if (parent) expect(sheets.get(parent)!.scale.ratio / s.scale.ratio, `${k} against ${parent}`).toBeGreaterThanOrEqual(1.5);
  }
  // a plan that cannot be read easily has its enlarged parts, and only such a plan
  for (const [k, s] of sheets) if (/^(plan|electrical|plumbing|hvac)-\d+$/.test(k)) expect([...sheets.keys()].some((x) => x.startsWith(`${k}-part-`)), k).toBe(s.scale.ratio > 50);
  // floors of a trade that would go on one sheet as they are, are on one
  for (const [k, s] of sheets) {
    const m = /^(plan|electrical|plumbing|hvac)-(\d+)$/.exec(k);
    const next = m && sheets.get(`${m[1]}-${Number(m[2]) + 1}`);
    if (!next || next.scale.ratio !== s.scale.ratio || next.widthMm !== s.widthMm || next.heightMm !== s.heightMm) continue;
    const [a, b] = [taken(s), taken(next)];
    expect(Math.min(a.high + b.high, a.wide + b.wide), `${k} and the next one`).toBeGreaterThan(0.85);
  }
  // every sheet is named in the text once
  const refs = doc.sections.flatMap((s) => s.figures ?? []).map((f) => f.ref).filter((r) => sheets.has(r));
  expect(refs.sort()).toEqual([...sheets.keys()].sort());
  return sheets;
}

// the largest homes take two minutes when the computer has other work
vi.setConfig({ testTimeout: 300_000 });
/** each home is finished once: the search for a better use of the floor takes a while in the largest */
const homes = new Map<string, Design>();
const home = (id: string): Design => homes.get(id) ?? homes.set(id, finishHome(sampleDesign(id)!).design).get(id)!;

describe('every home on its sheets', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s', (id) => {
    look(home(id));
  });
  it.each((Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).map((l) => [l] as const))('wizard layout %s, metric, two storeys', (layout) => {
    look({ ...finishHome(wizardDesign({ layout, storeys: 2, bedrooms: 3, bathrooms: 2 })).design, units: 'metric' });
  });
  it.each(['courtyard-ten', 'pinwheel-eight', 'guest-house'])('%s on 17 × 11: enlarged parts, each at least half as large again', (id) => {
    const sheets = look(home(id), 'ansiB');
    if (id !== 'guest-house') expect([...sheets.keys()].some((k) => /-part-/.test(k))).toBe(true);
  });
  it('the ten-container courtyard home: few sheets, at scales that can be read', () => {
    const sheets = make(home('courtyard-ten')).sheets;
    // 48 sheets before 2026-12-28, some enlarged plans smaller than the plans they belonged to
    // 19 since 2026-12-30: with the main suite and more baths the electrical plan has no room left for its key, which gets a sheet
    // 21 since 2027-01-02: one drawing of every place where a service passes the steel, for each of the two floors
    expect(sheets.size).toBeLessThanOrEqual(21);
    expect([...sheets.keys()].filter((k) => /-part-/.test(k))).toEqual([]);
    for (const k of ['plan-0', 'plan-1', 'electrical-0', 'plumbing-0', 'hvac-0']) expect(sheets.get(k)!.scale.ratio, k).toBeLessThanOrEqual(32);
  });
});

describe('pages of pictures', () => {
  it('the first alone and large, the others together, in order, apart and undistorted', () => {
    for (let n = 1; n <= 12; n++) {
      const shapes = Array.from({ length: n }, (_, i) => 0.7 + ((i * 7) % 10) / 6);
      const pages = picturePages(shapes, 1150, 700, 14, 18);
      expect(pages.flat().map((p) => p.i)).toEqual(shapes.map((_, i) => i));
      if (n > 2) expect(pages[0]).toHaveLength(1);
      for (const put of pages) {
        for (const p of put) {
          expect(p.w / p.h).toBeCloseTo(shapes[p.i]!, 5);
          expect(p.x >= -0.01 && p.y >= 17.9 && p.x + p.w <= 1150.01 && p.y + p.h <= 700.01).toBe(true);
        }
        put.forEach((a, i) => put.slice(i + 1).forEach((b) => expect(a.x + a.w <= b.x + 0.01 || a.y + a.h <= b.y + 0.01).toBe(true)));
        const wide = Math.max(...put.map((p) => p.x + p.w)) - Math.min(...put.map((p) => p.x));
        const high = Math.max(...put.map((p) => p.y + p.h)) - Math.min(...put.map((p) => p.y));
        expect(Math.max(wide / 1150, high / 700)).toBeGreaterThan(0.75);
      }
    }
  });
});
