/** Pipes of an upper floor share the ceiling below with beams, ducts and the hole of a stair (directive 2026-12-27, section 8). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, type Design } from '@contain3r/model/v4';
import { containerRect, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { plumbingPlan } from '@contain3r/engine';
import { conflicts } from '../src/checks/conflicts.js';

const through = (pts: readonly Pt[], r: Rect) => pts.some((b, i) => i > 0 && Math.max(b.x, pts[i - 1]!.x) > r.minX && Math.min(b.x, pts[i - 1]!.x) < r.maxX && Math.max(b.y, pts[i - 1]!.y) > r.minY && Math.min(b.y, pts[i - 1]!.y) < r.maxY);
const kinds = (d: Design) => conflicts(d).map((c) => c.kind);

describe('pipes between the floors', () => {
  it('go around the opening over a stair in every sample', () => {
    let stairs = 0;
    for (const x of SAMPLE_DESIGNS) {
      const d = sampleDesign(x.id)!;
      for (const e of Object.values(d.entities)) {
        if (e.kind !== 'outdoor' || e.type !== 'stairsInterior') continue;
        const upper = d.levels[d.levels.findIndex((l) => l.id === e.levelId) + 1]?.id;
        const runs = plumbingPlan(d).runs.filter((r) => r.levelId === upper);
        if (runs.length) stairs++;
        expect([x.id, runs.filter((r) => through(r.pts, entityRect(d, e)!)).length]).toEqual([x.id, 0]);
        // nor squeezed into the steel wall beside it
        const boxes = Object.values(d.entities).flatMap((c) => (c.kind === 'container' && (c.levelId === upper || c.levelId === e.levelId) ? [containerRect(c)] : []));
        expect([x.id, runs.flatMap((r) => r.pts).filter((p) => !boxes.some((q) => p.x >= q.minX && p.x <= q.maxX && p.y >= q.minY && p.y <= q.maxY))]).toEqual([x.id, []]);
      }
      expect(kinds(d), x.id).not.toContain('Pipes and stair opening');
    }
    expect(stairs).toBeGreaterThan(3);
  });
  it('through it only when the stair takes the whole width, and then it is said', () => {
    const home = (depth: number) => {
      const b = new SampleBuilder('Stair across', ['Ground', 'Upper'], new Date(0));
      b.box('a', 0, '40hc', 0, 0, 'A');
      b.box('u', 1, '40hc', 0, 0, 'U');
      b.furn('a', 'toilet', 0, 300, 300, true);
      b.furn('u', 'toilet', 0, 300, 300, true);
      b.furn('u', 'vanity', 0, 10500, 300, true);
      b.outdoor(b.d.levels[0]!.id, 'stairsInterior', { minX: -1000, maxX: 1000, minY: -1219, maxY: -1219 + depth });
      return b.d;
    };
    expect(conflicts(home(2438)).find((c) => c.kind === 'Pipes and stair opening')?.severity).toBe('warning');
    expect(kinds(home(900))).not.toContain('Pipes and stair opening');
  });
  it('over a beam: named with the wall that was removed, and gone when nothing upstairs needs water', () => {
    const d = sampleDesign('demonstration-home')!;
    const [c] = conflicts(d).filter((x) => x.kind === 'Pipes and beam line');
    expect(c).toMatchObject({ severity: 'note', levelId: d.levels[0]!.id, text: expect.stringMatching(/a drain and water pipes of the Upper floor cross S1, .*The drain hangs up to 0'-7" below the frame/) });
    const dry = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && e.levelId !== d.levels[0]!.id))) };
    expect(kinds(dry)).not.toContain('Pipes and beam line');
  });
});
