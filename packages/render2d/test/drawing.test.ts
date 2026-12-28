import { describe, expect, it } from 'vitest';
import { emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { DRAWING_ATTRIBUTION, PAPER, acrossBoxes, bestSheet, chooseScale, planSheet, sheetToSvg, textBox, textWidthMm, wrapMm, type Prim } from '../src/drawing.js';

function home(): Design {
  const d = emptyDesign();
  const L = d.levels[0]!.id;
  d.name = 'Test <home> & co';
  d.entities.a = { id: 'a', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  d.entities.w = { id: 'w', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: -1176, x2: 0, y2: 1176, thicknessMm: 100 };
  d.entities.o = { id: 'o', levelId: L, kind: 'opening', type: 'door', hostId: 'a', side: 'N', offsetMm: 3000, widthMm: 914.4, heightMm: 2032, sillMm: 0 };
  d.entities.p = { id: 'p', levelId: L, kind: 'opening', type: 'door', hostId: 'w', side: 'N', offsetMm: 1000, widthMm: 812.8, heightMm: 2032, sillMm: 0 };
  d.entities.n = { id: 'n', levelId: L, kind: 'opening', type: 'window', hostId: 'b', side: 'S', offsetMm: 6000, widthMm: 914.4, heightMm: 1219.2, sillMm: 914.4 };
  return d;
}

describe('vector plan sheets', () => {
  it('picks the largest standard scale that fits and maps plan mm to paper mm exactly', () => {
    const d = home();
    const s = planSheet(d, d.levels[0]!.id, { date: '2026-12-12' });
    expect(s.scale.ratio).toBe(48); // 12.2 m × 4.9 m on ANSI B → 1/4" = 1'-0"
    expect(s.scale.label).toBe('1/4" = 1\'-0"');
    // the container outline: 12,192 mm long → exactly 254 mm on paper
    const outline = s.prims.find((p) => p.t === 'poly' && p.w === 0.5 && p.fill === '#ffffff')!;
    if (outline.t !== 'poly') throw new Error();
    const xs = outline.pts.map((q) => q.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(254, 9);
    expect(outline.pts[0]!.x).toBeCloseTo(s.origin.x - 6096 / 48, 9);
  });
  it('dimension strings state the true lengths; the overall dimension spans the bounding box', () => {
    const d = home();
    const s = planSheet(d, d.levels[0]!.id);
    const texts = s.prims.filter((p) => p.t === 'text').map((p) => (p.t === 'text' ? p.text : ''));
    expect(texts).toContain(`40'-0"`);
    expect(texts).toContain(`16'-0"`); // 4,876 mm = 15.997 ft, to the nearest 1/8 in: overall depth of the two boxes
    expect(texts).toContain(`8'-0"`);
  });
  it('labels rooms with net area and size and carries the title block, scale and notices', () => {
    const d = home();
    const { rooms } = detectRooms(d, detectSpaces(d));
    const s = planSheet(d, d.levels[0]!.id, { rooms, sheetNumber: 'A-101', date: '2026-12-12' });
    const svg = sheetToSvg(s);
    expect(svg).toContain('width="431.8mm" height="279.4mm"');
    expect(svg).toContain('Scale 1/4&quot; = 1&#39;-0&quot;');
    expect(svg).toContain('A-101');
    expect(svg).toContain('Test &lt;home&gt; &amp; co'); // escaped
    expect(svg).not.toContain('<home>');
    expect(svg).toContain(DRAWING_ATTRIBUTION.replace('&', '&amp;').slice(0, 30));
    expect(svg).toContain('not a permit approval');
    expect(svg).toContain('sq ft');
    expect(rooms.length).toBe(3);
  });
  it('metric designs use metric scales and paper; large layouts fall back to small scales', () => {
    const d = home();
    d.units = 'metric';
    expect(planSheet(d, d.levels[0]!.id).scale.label).toBe('1:50');
    expect(chooseScale({ minX: 0, minY: 0, maxX: 400_000, maxY: 200_000 }, PAPER.ansiB!.widthMm - 64, 150, 'imperial').ratio).toBe(768);
  });
  it('is deterministic', () => {
    const d = home();
    const a = sheetToSvg(planSheet(d, d.levels[0]!.id, { date: '2026-12-12' }));
    const b = sheetToSvg(planSheet(d, d.levels[0]!.id, { date: '2026-12-12' }));
    expect(a).toBe(b);
  });
  it('draws every element type on an upper level (stairs in all directions, roofs, decks, joins, all door kinds)', () => {
    const d = home();
    const L0 = d.levels[0]!.id;
    const L1 = 'L1';
    d.levels.push({ id: L1, name: 'Level 2' } as (typeof d.levels)[number]);
    d.entities.j = { id: 'j', levelId: L0, kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering' };
    d.entities.u = { id: 'u', levelId: L1, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 90 };
    d.entities.g = { id: 'g', levelId: L1, kind: 'container', spec: 'custom', cx: 9000, cy: 0, rot: 0, lengthMm: 5000, widthMm: 2438, heightMm: 2896 } as never;
    d.entities.dd = { id: 'dd', levelId: L1, kind: 'opening', type: 'doubleDoor', hostId: 'u', side: 'E', offsetMm: 1200, widthMm: 1500, heightMm: 2032, sillMm: 0 };
    d.entities.sd = { id: 'sd', levelId: L1, kind: 'opening', type: 'slidingDoor', hostId: 'u', side: 'W', offsetMm: 3000, widthMm: 1800, heightMm: 2032, sillMm: 0 };
    d.entities.wn = { id: 'wn', levelId: L1, kind: 'opening', type: 'window', hostId: 'g', side: 'S', offsetMm: 2000, widthMm: 900, heightMm: 1200, sillMm: 900 };
    d.entities.wl = { id: 'wl', levelId: L1, kind: 'wall', type: 'interior', x1: 8000, y1: -1176, x2: 8000, y2: 1176, thicknessMm: 100 };
    d.entities.wd = { id: 'wd', levelId: L1, kind: 'opening', type: 'window', hostId: 'wl', side: 'S', offsetMm: 1000, widthMm: 600, heightMm: 900, sillMm: 900 };
    d.entities.fr = { id: 'fr', levelId: L1, kind: 'furniture', type: 'bedQueen', cx: 9500, cy: 0, rot: 90 };
    d.entities.rf = { id: 'rf', levelId: L1, kind: 'outdoor', type: 'roofFlat', cx: 0, cy: 6000, rot: 0, widthMm: 4000, depthMm: 3000 };
    d.entities.dk = { id: 'dk', levelId: L1, kind: 'outdoor', type: 'deck', cx: 6000, cy: 6000, rot: 0, widthMm: 4000, depthMm: 3000 };
    ([0, 90, 180, 270] as const).forEach((rot, i) => {
      d.entities[`s${i}`] = { id: `s${i}`, levelId: L1, kind: 'outdoor', type: 'stairs', cx: -12000 + i * 3000, cy: 9000, rot, widthMm: 914.4, depthMm: 3657.6 };
    });
    const s0 = planSheet(d, L0);
    const s1 = planSheet(d, L1, { ratio: 96 });
    expect(s1.scale.label).toBe('1/8" = 1\'-0"');
    expect(s1.title).toBe('Floor plan — Level 2');
    expect(s1.prims.filter((p) => p.t === 'text' && p.text === 'UP')).toHaveLength(4);
    const svg = sheetToSvg(s1);
    expect(svg).toContain('(overhead)');
    expect(svg).toContain('A-102');
    expect(svg).toContain('stroke="#9ca3af"'); // level-below underlay
    // the wall removal between a and b is drawn dashed on the ground sheet
    expect(s0.prims.some((p) => p.t === 'line' && p.dash?.join() === '2,1.2')).toBe(true);
    // an unknown forced ratio is still honoured
    expect(planSheet(d, L1, { ratio: 75 }).scale.label).toBe('1:75');
    // empty level / empty design
    expect(planSheet(emptyDesign(), emptyDesign().levels[0]!.id, { extents: null }).prims.length).toBeGreaterThan(10);
  });
  it('very wide layouts fall back to an overall dimension only', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    for (let i = 0; i < 50; i++) d.entities[`c${i}`] = { id: `c${i}`, levelId: L, kind: 'container', spec: '10std', cx: i * 4000, cy: (i % 2) * 2438, rot: 0 };
    const s = planSheet(d, L);
    const dims = s.prims.filter((p) => p.t === 'text' && /'-/.test(p.text) && p.size === 1.9);
    expect(dims.length).toBeLessThanOrEqual(6);
  });
  it('openings on the outer walls have a string of their own, from the container corners to the middle of each', () => {
    const d = home();
    const all = (o = {}) => planSheet(d, d.levels[0]!.id, o).prims.flatMap((p) => (p.t === 'text' ? [p.text] : []));
    // door o: facing the north side from outside its middle is 3,000 mm from the north-east corner: 9'-10 1/8" and 30'-1 7/8"
    expect(all()).toEqual(expect.arrayContaining([`9'-10 1/8"`, `30'-1 7/8"`]));
    expect(all({ openingDims: false })).not.toContain(`9'-10 1/8"`);
    // two 8 ft boxes are 16 ft at every precision; the precision still decides the other sizes
    expect(all({ precision: 16 })).toContain(`16'-0"`);
    expect(all({ precision: 16 })).not.toContain(`15'-11 15/16"`);
    expect(all({ precision: 1 })).toContain(`9'-10"`);
  });
  it.each(['pinwheel-eight', 'demonstration-home', 'kitchen-theater-six'])('%s, large lettering: no dimension or room label covers another', (id) => {
    const d = sampleDesign(id)!;
    const { rooms } = detectRooms(d, detectSpaces(d));
    for (const l of d.levels) {
      const s = planSheet(d, l.id, { rooms, letters: 1.6, paper: PAPER.ansiD! });
      const t = s.prims.filter((p): p is Extract<Prim, { t: 'text' }> => p.t === 'text' && (/^\d+'-/.test(p.text) || /sq ft$/.test(p.text)));
      expect(t.length).toBeGreaterThan(5);
      const b = t.map((p) => textBox(p));
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const w = Math.min(b[i]!.maxX, b[j]!.maxX) - Math.max(b[i]!.minX, b[j]!.minX);
        const h = Math.min(b[i]!.maxY, b[j]!.maxY) - Math.max(b[i]!.minY, b[j]!.minY);
        expect(w > 0.1 && h > 0.1, `${t[i]!.text} over ${t[j]!.text}`).toBe(false);
      }
      expect(rooms.filter((r) => r.levelId === l.id && r.areaMm2 > 8e6).length).toBeLessThanOrEqual(t.filter((p) => /sq ft$/.test(p.text)).length);
    }
  });
});

describe('overall sizes over boxes stored in whole millimetres', () => {
  it('seven 8 ft boxes are 56 ft; a real gap stays', () => {
    expect(acrossBoxes(7 * 2438, 7)).toBeCloseTo(56 * 304.8, 6);
    expect(acrossBoxes(2 * 2438, 2)).toBeCloseTo(16 * 304.8, 6);
    // 3 mm short over one box, or 10 mm over seven, is no rounding
    expect(acrossBoxes(12189, 1)).toBe(12189);
    expect(acrossBoxes(7 * 2438 - 10, 7)).toBe(7 * 2438 - 10);
    // a 20 ft box is 19'-10 1/2\", never 20 ft
    expect(acrossBoxes(6058, 1)).toBe(6058);
  });
});

describe('a plan fills its sheet', () => {
  const ft = 304.8;
  const ext = (w: number, h: number) => ({ minX: 0, minY: 0, maxX: w * ft, maxY: h * ft });
  it('a home deeper than it is wide stands upright, at a larger scale', () => {
    const p = bestSheet(ext(40, 56), PAPER.ansiD!, 'imperial', 1.6);
    expect(p.heightMm).toBeGreaterThan(p.widthMm);
    expect(p.label).toContain('upright');
  });
  it('a long one, and one that gains nothing, keep the long side across', () => {
    expect(bestSheet(ext(80, 24), PAPER.ansiD!, 'imperial', 1.6)).toBe(PAPER.ansiD);
    expect(bestSheet(ext(10, 10), PAPER.ansiD!, 'imperial', 1.6)).toBe(PAPER.ansiD);
    expect(bestSheet(null, PAPER.ansiD!, 'imperial')).toBe(PAPER.ansiD);
  });
});

describe('the notice in the title block', () => {
  it('is broken into lines that stay in their column, with every word kept', () => {
    const s = 'Preliminary heating, cooling and ventilation plan. A licensed HVAC contractor must calculate the loads, choose the equipment and design the work.';
    const lines = wrapMm(s, 90, 1.9);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(s);
    for (const l of lines) expect(textWidthMm(l, 1.9, true)).toBeLessThanOrEqual(90);
  });
});

describe('the title block of a sheet with large lettering', () => {
  it('keeps the notice in its column and its lines apart, at the size it is drawn', () => {
    const d = sampleDesign('courtyard-six')!;
    const notice = 'Preliminary plumbing plan. Fixture locations are from the design; pipe sizes are usual sizes, not calculated, and the runs are schematic. Vents, slopes, cleanouts, traps and service connections are not designed here. A licensed plumber must design, size and approve the work.';
    for (const letters of [1, 1.6]) {
      const s = planSheet(d, d.levels[0]!.id, { letters, notice, paper: { ...PAPER.ansiD!, widthMm: 558.8, heightMm: 863.6 } });
      const lines = s.prims.flatMap((p) => (p.t === 'text' && p.text.length > 12 && notice.includes(p.text) ? [p] : []));
      expect(lines.map((l) => l.text).join(' ')).toBe(notice);
      const column = s.widthMm - 10 - 150;
      for (const l of lines) expect(l.x + textWidthMm(l.text, l.size, true), `${letters}`).toBeLessThan(column);
      for (let i = 1; i < lines.length; i++) expect(lines[i]!.y - lines[i - 1]!.y).toBeGreaterThan(lines[i]!.size);
    }
  });
});
