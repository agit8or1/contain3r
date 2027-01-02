/** Kitchens, bathrooms and laundries enlarged, and their walls from inside (cost directive, section 67). */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, designSnapshot, withElectrical } from '@contain3r/engine';
import { drawingFaults, sheetToSvg } from '@contain3r/render2d';
import { buildPlans } from '../src/index.js';
import { insideWalls, wetRooms } from '../src/roomsheets.js';

const made = (d: Design) => buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['wetrooms'] });
const each = SAMPLE_DESIGNS.filter((_, i) => i % 4 === 0).map((s) => s.id);
describe('enlarged rooms', () => {
  const d = withElectrical(sampleDesign('two-bedroom', new Date(0))!);
  const rooms = wetRooms(designSnapshot(d), d);
  it('are the bathroom, and the kitchen of the open room without the sofa', () => {
    expect(rooms.map((r) => r.label)).toEqual(expect.arrayContaining([expect.stringMatching(/Bathroom/), expect.stringMatching(/kitchen$/)]));
    expect(rooms.flatMap((r) => r.pieces).some((e) => /^sofa|^bed/.test(e.type))).toBe(false);
  });
  it('each piece at a wall is on one wall only, with its width and the height of its kind, inside the wall', () => {
    for (const id of each) {
      const x = sampleDesign(id, new Date(0))!;
      for (const w of wetRooms(designSnapshot(x), x)) {
        const seen = insideWalls(x, w).flatMap((q) => q.pieces.map((p) => { expect(p.u0, `${id} ${q.title} ${p.label}`).toBeGreaterThanOrEqual(q.from - 1); expect(p.u1).toBeLessThanOrEqual(q.to + 1); expect(p.u1 - p.u0).toBeGreaterThan(100); return p; }));
        expect(new Set(seen.map((p) => p.id)).size, `${id} ${w.label}`).toBe(seen.length);
        for (const p of seen) expect(p.heightMm).toBe(FURNITURE_DEFS[(x.entities[p.id] as { type: keyof typeof FURNITURE_DEFS }).type].heightMm);
      }
    }
  });
  it('left and right are those of somebody in the room', () => {
    const k = rooms.find((r) => r.label.endsWith('kitchen'))!;
    const north = insideWalls(d, k).find((w) => w.title.endsWith('north'))!;
    const order = [...north.pieces].sort((a, b) => a.u0 - b.u0).map((p) => (d.entities[p.id] as { cx: number }).cx);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
  it('shows what hangs on the wall and the openings in it', () => {
    const walls = rooms.flatMap((r) => insideWalls(d, r));
    expect(walls.some((w) => w.devices.some((x) => x.mark === 'O'))).toBe(true);
    expect(walls.some((w) => w.openings.length)).toBe(true);
  });
  it('no lettering lies on other lettering, at a scale that can be read, in any sample', () => {
    for (const id of each) {
      const x = withElectrical(sampleDesign(id, new Date(0))!);
      const r = made(x);
      for (const [ref, s] of r.sheets) {
        if (!ref.startsWith('wetroom')) continue;
        expect(drawingFaults(`${id} ${ref}`, s)).toEqual([]);
        if (process.env.OUT) writeFileSync(`${process.env.OUT}/${id}-${ref}.svg`, sheetToSvg(s));
      }
    }
  });
});
