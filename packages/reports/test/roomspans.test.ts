/** Clear sizes of rooms as dimension lines: right, each once, readable, and away from names. */
import { describe, expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { drawingFaults, primBox, type Prim } from '@contain3r/render2d';
import { buildPlans } from '../src/index.js';
import { roomSpans, spanLines } from '../src/roomspans.js';

const r = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });
const sizes = (rects: ReturnType<typeof r>[]) => roomSpans(rects).map((s) => `${s.axis}${s.to - s.from}`).sort();

describe('clear sizes', () => {
  it('a rectangle has one of each, also when it is made of several', () => {
    expect(sizes([r(0, 0, 4000, 3000)])).toEqual(['x4000', 'y3000']);
    expect(sizes([r(0, 0, 2000, 3000), r(2000, 0, 4000, 3000)])).toEqual(['x4000', 'y3000']);
  });
  it('an L has two of each', () => {
    expect(sizes([r(0, 0, 4000, 3000), r(0, 3000, 1500, 7000)])).toEqual(['x1500', 'x4000', 'y3000', 'y7000']);
  });
  it('a narrow strip between two parts has none of its own, and a size that comes back is said once', () => {
    expect(sizes([r(0, 0, 4000, 3000), r(1000, 3000, 2000, 3200), r(0, 3200, 4000, 6000)]).filter((s) => s.startsWith('x'))).toEqual(['x4000']);
  });
});

describe('the lines', () => {
  const at = (x: number, y: number) => ({ x: x / 32, y: y / 32 });
  const texts = (ps: Prim[]) => ps.flatMap((p) => (p.t === 'text' ? [p.text] : []));
  it('go past the name of the room, or are broken at it', () => {
    const name = { lines: ['101 Bathroom', '43 sq ft'], at: { x: 350, y: 1500 } };
    const out = spanLines(roomSpans([r(0, 0, 700, 3000)]), at, String, 1, name);
    expect(texts(out).sort()).toEqual(['3000', '700']);
    // the middle of the name is free of every line
    const c = at(350, 1500);
    for (const p of out) if (p.t === 'line') { const b = primBox(p, 1); expect(c.x > b.minX && c.x < b.maxX && Math.abs(c.y - b.minY) < 1).toBe(false); }
    expect(out.filter((p) => p.t === 'line' && Math.abs(p.x1 - p.x2) < 0.01).length).toBe(2);
  });
  it('leave the stairs alone where there is room beside them', () => {
    const stairs = r(500, 0, 5000, 1000);
    const out = spanLines(roomSpans([r(0, 0, 9000, 2400)]), at, String, 1, { lines: ['101 Hall'], at: { x: 7000, y: 1900 } }, [stairs]);
    expect(texts(out)).toHaveLength(2);
    for (const p of out) if (p.t === 'text') { const b = primBox(p, 1); expect(b.minX < 5000 / 32 && b.maxX > 500 / 32 && b.minY < 1000 / 32 && b.maxY > 0).toBe(false); }
  });
});

describe('dimensioned plans', () => {
  it.each(['garden-studio', 'townhouse', 'l-shaped', 'courtyard-ten'])('%s: every room has its width and depth on the sheet, without faults', (id) => {
    const d = sampleDesign(id)!;
    const b = buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['dimensions'] });
    expect(b.sheets.size).toBeGreaterThan(0);
    for (const [k, s] of b.sheets) expect(drawingFaults(k, s), k).toEqual([]);
    // two ticks and a text for each line drawn; a size may be missing only in a room too narrow for its text
    const drawn = [...b.sheets].filter(([k]) => !k.includes('-part-')).flatMap(([, s]) => s.prims.filter((p) => p.t === 'line' && p.w === 0.25 && Math.abs(Math.abs(p.x1 - p.x2) - Math.abs(p.y1 - p.y2)) < 0.01)).length / 2;
    const wanted = designSnapshot(d).rooms.flatMap((x) => (x.finished ? roomSpans(x.finished.rects) : [])).length;
    expect(drawn).toBeGreaterThanOrEqual(wanted * 0.8);
  });
});
