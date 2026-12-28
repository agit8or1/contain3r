/** Dimensions keep clear of the lines around them (directive 2026-12-27, section 12: lettering against linework). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { crosses, dimensionString, planSheet, textBox, type Prim } from '../src/drawing.js';

/** numbers with a line through them that is not covered before they are written */
const struck = (prims: readonly Prim[]) =>
  prims.flatMap((t, i) => {
    if (t.t !== 'text' || !/^\d+'-|^\d+ mm$/.test(t.text)) return [];
    // digits stand on the line of writing: nothing of them is below it
    const box = textBox(t);
    const b = t.rot ? { ...box, maxX: box.maxX - t.size * 0.2 } : { ...box, maxY: box.maxY - t.size * 0.2 };
    const mask = prims.slice(0, i).findLastIndex((q) => q.t === 'poly' && q.fill === '#ffffff' && q.stroke === '#ffffff' && crosses({ t: 'line', x1: b.minX, y1: (b.minY + b.maxY) / 2, x2: b.maxX, y2: (b.minY + b.maxY) / 2, w: 0 }, { minX: q.pts[0]!.x, maxX: q.pts[2]!.x, minY: q.pts[0]!.y, maxY: q.pts[2]!.y }));
    return prims.some((q, k) => k > mask && q !== t && crosses(q, b)) ? [t.text] : [];
  });

describe('dimension strings', () => {
  it.each(['x', 'y'] as const)('a number wider than its gap has no extension line through it (%s)', (axis) => {
    const prims: Prim[] = [];
    dimensionString(prims, [0, 2000, 2500, 4500], (v) => v / 50, 50, axis, 'imperial');
    expect(prims.filter((p) => p.t === 'text')).toHaveLength(3);
    expect(struck(prims)).toEqual([]);
  });
  it('on the floor plans of samples and wizard homes', () => {
    const homes: Design[] = [...SAMPLE_DESIGNS.map((s) => sampleDesign(s.id)!), ...[3, 5, 8].map((bedrooms) => wizardDesign({ bedrooms, bathrooms: 3 }, new Date(0)))];
    for (const d of homes) for (const l of d.levels) expect([d.name, l.name, struck(planSheet(d, l.id, { date: '2026-12-28' }).prims)]).toEqual([d.name, l.name, []]);
  }, 60_000);
});
