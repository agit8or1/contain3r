/** Drawings on sheets by what is drawn on them (directive 2026-12-28, sheet layout). */
import { describe, expect, it } from 'vitest';
import { IMPERIAL_SCALES, PAPER, composeSheets, keyPlan, packRects, planParts, primBox, type Part, type Prim } from '../src/index.js';

const box = (w: number, h: number): Part => ({ id: `${w}x${h}`, draw: (k): Prim[] => [{ t: 'poly', pts: [{ x: 0, y: 0 }, { x: w * k, y: 0 }, { x: w * k, y: h * k }, { x: 0, y: h * k }], closed: true, w: 0.2 }] });
const lay = (parts: Part[], o: Partial<Parameters<typeof composeSheets>[0]> = {}) =>
  composeSheets({ design: { name: 'x', units: 'imperial' }, parts, papers: [PAPER.ansiD!, PAPER.ansiB!], scales: IMPERIAL_SCALES, readable: 48, title: () => 'T', number: (n) => `A-${101 + n}`, date: '2026-12-28', ...o });
const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6;

describe('packing', () => {
  it('keeps rectangles apart and on the page, and fills an earlier page first', () => {
    const rects = Array.from({ length: 40 }, (_, i) => ({ w: 20 + ((i * 37) % 60), h: 15 + ((i * 53) % 45) }));
    const pages = packRects(rects, 200, 150, 5)!;
    expect(pages.flat().map((p) => p.i).sort((a, b) => a - b)).toEqual(rects.map((_, i) => i));
    for (const put of pages) {
      for (const p of put) expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= 200 + 1e-6 && p.y + p.h <= 150 + 1e-6).toBe(true);
      put.forEach((a, i) => put.slice(i + 1).forEach((b) => expect(apart(a, b)).toBe(true)));
    }
    expect(packRects([{ w: 201, h: 10 }], 200, 150, 5)).toBeNull();
  });
});

describe('sheets', () => {
  it('turn the paper to the drawing, at the largest scale that fits', () => {
    const [tall] = lay([box(12_000, 22_000)]).sheets;
    expect(tall!.heightMm).toBeGreaterThan(tall!.widthMm);
    const [flat] = lay([box(22_000, 12_000)]).sheets;
    expect(flat!.widthMm).toBeGreaterThan(flat!.heightMm);
    expect(tall!.scale.ratio).toBe(flat!.scale.ratio);
    const larger = IMPERIAL_SCALES[IMPERIAL_SCALES.findIndex((s) => s.ratio === tall!.scale.ratio) - 1]!;
    expect(() => lay([box(12_000, 22_000)], { scales: [larger] })).toThrow(/fit on no sheet/);
  });
  it('hold several drawings, each whole, once, and inside the frame', () => {
    const r = lay(Array.from({ length: 9 }, (_, i) => ({ ...box(9000, 3000), id: String(i) })));
    expect(r.on.size).toBe(9);
    for (const s of r.sheets) for (const p of s.prims) {
      const b = primBox(p, 1);
      expect(b.minX >= -0.01 && b.minY >= -0.01 && b.maxX <= s.widthMm + 0.01 && b.maxY <= s.heightMm + 0.01).toBe(true);
    }
    // the drawings are drawn at the scale the sheet names
    const wide = r.sheets[0]!.prims.flatMap((p) => (p.t === 'poly' && p.w === 0.2 && p.pts.length === 4 ? [primBox(p, 1)] : [])).map((b) => b.maxX - b.minX).filter((w) => Math.abs(w - 9000 / r.sheets[0]!.scale.ratio) < 0.3);
    expect(wide.length).toBeGreaterThan(0);
  });
  it('take no smaller scale than can be read to save a sheet', () => {
    const r = lay(Array.from({ length: 30 }, (_, i) => ({ ...box(9000, 3000), id: String(i) })), { papers: [PAPER.ansiB!] });
    expect(r.sheets[0]!.scale.ratio).toBeLessThanOrEqual(48);
    expect(r.sheets.length).toBeGreaterThan(1);
  });
});

describe('parts of a floor', () => {
  const none = { x: [], y: [] };
  it('two wings with a court between them are two parts, and the court is in neither', () => {
    const ps = planParts([{ minX: 0, minY: 0, maxX: 12_000, maxY: 5000 }, { minX: 0, minY: 17_000, maxX: 12_000, maxY: 22_000 }], 15_000, 9000, none);
    expect(ps.map((p) => p.rect.maxY - p.rect.minY)).toEqual([5000, 5000]);
    expect(ps.flatMap((p) => p.next)).toEqual([]);
  });
  it('a long wing is cut clear of doors, and each part names the one it goes on in', () => {
    const ps = planParts([{ minX: 0, minY: 0, maxX: 24_000, maxY: 2400 }], 13_500, 9000, { x: [12_000], y: [] });
    expect(ps).toHaveLength(2);
    const cut = ps[0]!.rect.maxX;
    expect(ps[1]!.rect.minX).toBe(cut);
    expect(Math.abs(cut - 12_000)).toBeGreaterThan(100);
    expect(ps[0]!.next).toEqual([{ side: 'right', part: 1 }]);
    expect(ps[1]!.next).toEqual([{ side: 'left', part: 0 }]);
  });
  it('the key plan names this part, and no two numbers stand on each other', () => {
    const things = Array.from({ length: 20 }, (_, i) => ({ minX: i * 2400, maxX: (i + 1) * 2400, minY: 0, maxY: 6000 }));
    const names = keyPlan(things, things.map((rect, i) => ({ rect, label: String(i + 1), here: i === 7 })), 40, 20).flatMap((p) => (p.t === 'text' ? [p] : []));
    expect(names.map((p) => p.text)).toContain('8');
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x)).toBeGreaterThan(1.5)));
  });
});
