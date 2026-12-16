/**
 * Hollow container shells, wall cutouts, joins and stair openings. Dimensions are checked by hand
 * against the spec table (40' high cube: 12192 × 2438 × 2896 external, 12032 × 2352 × 2698
 * typical interior).
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type ContainerEntity, type Design, type Entity } from '@contain3r/model/v4';
import {
  CEILING_LINING_MM,
  LINING_MM,
  ROOF_PANEL_MM,
  containerShell,
  entityParts,
  partsContext,
  shellDims,
  solidSegments,
  subtractRects,
  type Part,
} from '../src/index.js';

const box = (id: string, cx: number, cy: number, spec: ContainerEntity['spec'] = '40hc', levelId = 'g', rot: ContainerEntity['rot'] = 0): ContainerEntity => ({ id, levelId, kind: 'container', spec, cx, cy, rot });

function design(...es: Entity[]): Design {
  const d = emptyDesign('shell');
  d.levels = [
    { id: 'g', name: 'Ground' },
    { id: 'up', name: 'Upper' },
  ] as Design['levels'];
  for (const e of es) d.entities[e.id] = e;
  return d;
}

/** Is the point (plan x, y; height h above the base) inside any of the parts of these buckets? */
function solidAt(parts: readonly Part[], x: number, y: number, h: number, buckets?: readonly string[]): boolean {
  return parts.some((p) => {
    if (buckets && !buckets.includes(p.bucket)) return false;
    const c = Math.cos(p.rotY);
    const s = Math.sin(p.rotY);
    const dx = x - p.cx;
    const dy = y - p.cz;
    // inverse of rotY (local x = plan (cos(-rotY), sin(-rotY)))
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    return Math.abs(lx) <= p.sx / 2 && Math.abs(ly) <= p.sz / 2 && h >= p.y0 && h <= p.y0 + p.sy;
  });
}
const partsOf = (d: Design, id: string, open: string[] = []) => entityParts(d, d.entities[id]!, 2896, partsContext(d, { openDoors: new Set(open) })) as Part[];

describe('container shell dimensions', () => {
  it("40' HC: floor top 2896 − 50 − 2698 = 148 mm, clear room 12032 − 128 = 11904 × 2352 − 128 = 2224 mm", () => {
    const s = shellDims(box('a', 0, 0));
    expect(s.floorTopMm).toBe(148);
    expect(s.interiorTopMm).toBe(2896 - ROOF_PANEL_MM);
    expect(s.ceilingMm - s.floorTopMm).toBe(2698 - CEILING_LINING_MM); // clear height 2658
    expect(s.clear.maxX - s.clear.minX).toBe(12032 - 2 * LINING_MM);
    expect(s.clear.maxY - s.clear.minY).toBe(2352 - 2 * LINING_MM);
    // rotated 90°: the long side runs along plan y
    const r = shellDims(box('b', 0, 0, '40hc', 'g', 90));
    expect(r.clear.maxY - r.clear.minY).toBe(11904);
  });
  it("20' standard: 2591 − 50 − 2393 = 148 mm floor", () => {
    expect(shellDims(box('a', 0, 0, '20std')).floorTopMm).toBe(148);
  });
});

describe('hollow containers', () => {
  const d = design(box('a', 0, 0));
  const p = partsOf(d, 'a');
  it('the room is empty between floor and ceiling; walls, floor and ceiling are solid', () => {
    expect(solidAt(p, 0, 0, 1500)).toBe(false); // the middle of the room
    expect(solidAt(p, 5000, 1000, 2000)).toBe(false);
    expect(solidAt(p, 0, 0, 100, ['floor'])).toBe(true); // floor
    expect(solidAt(p, 0, 0, 2830, ['ceiling'])).toBe(true); // ceiling lining 2806–2846
    expect(solidAt(p, 0, 0, 2870, ['roof'])).toBe(true); // roof panel (its own bucket, so roofs can be hidden)
    expect(solidAt(p, 0, -1219 + 10, 1500, ['container'])).toBe(false); // the 20 mm corrugation recess
    expect(solidAt(p, 0, -1219 + 30, 1500, ['container'])).toBe(true); // steel
    expect(solidAt(p, 0, -1176 + 30, 1500, ['lining'])).toBe(true); // lining inside the steel (interior face at y = −1176)
    expect(solidAt(p, -6096 + 75, -1219 + 75, 1500, ['frame'])).toBe(true); // corner post
  });
  it('simple detail leaves out rails and castings but keeps posts', () => {
    const full = containerShell(box('a', 0, 0), { openingHoles: {}, partners: [], stairsUp: [], stairsFromBelow: [], detail: 'full' });
    const simple = containerShell(box('a', 0, 0), { openingHoles: {}, partners: [], stairsUp: [], stairsFromBelow: [], detail: 'simple' });
    expect(full.filter((b) => b.piece === 'casting')).toHaveLength(8);
    expect(simple.filter((b) => b.piece === 'casting')).toHaveLength(0);
    expect(simple.filter((b) => b.piece === 'frame')).toHaveLength(4);
    expect(simple.length).toBeLessThan(full.length);
  });
});

describe('openings cut real holes', () => {
  // a door on the N face (plan minY at rot 0), centred 3000 mm from the NW corner (x = −3096)
  const door: Entity = { id: 'dr', levelId: 'g', kind: 'opening', type: 'door', hostId: 'a', side: 'N', offsetMm: 3000, widthMm: 914, heightMm: 2032, sillMm: 0 };
  const win: Entity = { id: 'wn', levelId: 'g', kind: 'opening', type: 'window', hostId: 'a', side: 'S', offsetMm: 3000, widthMm: 900, heightMm: 1200, sillMm: 900 };
  const d = design(box('a', 0, 0), door, win);
  const shell = partsOf(d, 'a');
  it('the wall is open in the door and solid beside it', () => {
    expect(solidAt(shell, -3096, -1190, 1000, ['container', 'lining'])).toBe(false);
    expect(solidAt(shell, -3096 + 700, -1190, 1000, ['container'])).toBe(true);
    // above the door head (148 + 2032 = 2180) the wall is solid again
    expect(solidAt(shell, -3096, -1190, 2300, ['container'])).toBe(true);
  });
  it('a window leaves the wall below its sill (148 + 900) and above its head', () => {
    // S face runs E→W: offset 3000 from the SE corner → x = 6096 − 3000 = 3096
    expect(solidAt(shell, 3096, 1190, 600, ['container'])).toBe(true);
    expect(solidAt(shell, 3096, 1190, 1500, ['container'])).toBe(false);
    expect(solidAt(shell, 3096, 1190, 2400, ['container'])).toBe(true);
    const w = partsOf(d, 'wn');
    expect(w.filter((x) => x.bucket === 'window')).toHaveLength(1); // glass
    expect(solidAt(w, 3096, 1165, 1500, ['window'])).toBe(true); // the pane closes the hole
  });
  it('a closed door fills the opening; an open one stands across the wall inside the room', () => {
    const closed = partsOf(d, 'dr');
    const open = partsOf(d, 'dr', ['dr']);
    const leafC = closed.find((x) => x.bucket === 'door')!;
    const leafO = open.find((x) => x.bucket === 'door')!;
    expect(solidAt([leafC], -3096, leafC.cz, 1000)).toBe(true);
    expect(solidAt([leafO], -3096, leafC.cz, 1000)).toBe(false); // the doorway is clear
    expect(leafO.cz).toBeGreaterThan(-1176); // swung into the container (towards +y)
    expect(leafO.sz).toBeCloseTo(914 - 2 * 40, 6); // the leaf's width now runs across the wall
  });
  it('deleting the opening rebuilds the wall', () => {
    const d2 = design(box('a', 0, 0));
    expect(solidAt(partsOf(d2, 'a'), -3096, -1190, 1000, ['container'])).toBe(true);
  });
});

describe('joined containers', () => {
  // two 40' HC side by side along their long faces: a at y = 0, b at y = 2438
  const a = box('a', 0, 0);
  const b = box('b', 0, 2438);
  const joined = design(a, b, { id: 'j', levelId: 'g', kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering' });
  const apart = design(a, b);
  it('a join removes the shared wall on both containers', () => {
    const pa = partsOf(joined, 'a');
    const pb = partsOf(joined, 'b');
    expect(solidAt(pa, 0, 1219 - 30, 1500)).toBe(false); // a's maxY wall
    expect(solidAt(pb, 0, 1219 + 30, 1500)).toBe(false); // b's minY wall
    expect(solidAt(partsOf(apart, 'a'), 0, 1219 - 30, 1500)).toBe(true); // no join: separate rooms
    expect(solidAt(partsOf(apart, 'b'), 0, 1219 + 30, 1500)).toBe(true);
  });
  it('the floors connect across the removed walls (bottom rail under the opening)', () => {
    const pa = partsOf(joined, 'a');
    expect(solidAt(pa, 0, 1219 - 30, 140)).toBe(true);
    expect(solidAt(pa, 0, 1219 - 30, 170)).toBe(false); // nothing above the 160 mm rail
  });
  it('corner posts stay at the ends of the removed wall', () => {
    expect(solidAt(partsOf(joined, 'a'), -6096 + 75, 1219 - 75, 1500, ['frame'])).toBe(true);
  });
  it('a join between boxes that do not touch cuts nothing', () => {
    const far = design(a, box('c', 0, 5000), { id: 'j', levelId: 'g', kind: 'join', a: 'a', b: 'c', status: 'preliminary-engineering' });
    expect(solidAt(partsOf(far, 'a'), 0, 1219 - 30, 1500)).toBe(true);
  });
});

describe('interior stairs connect the levels', () => {
  // a 4 m flight in box a (ground) running along plan x (rot 90); box b sits on top of a
  const a = box('a', 0, 0);
  const b = box('b', 0, 0, '40hc', 'up');
  const st: Entity = { id: 's', levelId: 'g', kind: 'outdoor', type: 'stairsInterior', cx: 2000, cy: 0, rot: 90, widthMm: 900, depthMm: 4000, risers: 16 };
  const d = design(a, b, st);
  it('the ceiling and roof of the lower box and the floor of the upper box are open above the flight', () => {
    expect(solidAt(partsOf(d, 'a'), 2000, 0, 2830)).toBe(false);
    expect(solidAt(partsOf(d, 'b'), 2000, 0, 100)).toBe(false);
    // beside the flight they are closed
    expect(solidAt(partsOf(d, 'a'), -3000, 0, 2830)).toBe(true);
    expect(solidAt(partsOf(d, 'b'), -3000, 0, 100)).toBe(true);
  });
  it('the flight starts on the container floor and rises one floor-to-floor height', () => {
    const p = partsOf(d, 's');
    expect(p).toHaveLength(16);
    expect(Math.min(...p.map((x) => x.y0))).toBe(148);
    expect(Math.max(...p.map((x) => x.y0 + x.sy))).toBe(148 + 2896); // = the upper floor top
  });
});

describe('segment helpers', () => {
  it('solid segments cover the strip minus the holes exactly (overlapping holes)', () => {
    const holes = [
      { a: 1000, b: 2000, y0: 0, y1: 2000 },
      { a: 1500, b: 3000, y0: 1000, y1: 1500 },
      { a: 4000, b: 5000, y0: 500, y1: 2600 },
    ];
    const segs = solidSegments(0, 6000, 0, 2500, holes);
    const area = segs.reduce((s, x) => s + (x.b - x.a) * (x.y1 - x.y0), 0);
    // strip 6000 × 2500 = 15,000,000; holes: 1000 × 2000 + (1000 × 500 of the second outside the
    // first: x 2000–3000) + 1000 × 2000 (clipped to 2500) = 2,000,000 + 500,000 + 2,000,000
    expect(area).toBe(15_000_000 - 4_500_000);
    // no overlap between segments
    for (const s1 of segs)
      for (const s2 of segs)
        if (s1 !== s2) expect(Math.min(s1.b, s2.b) - Math.max(s1.a, s2.a) <= 0 || Math.min(s1.y1, s2.y1) - Math.max(s1.y0, s2.y0) <= 0).toBe(true);
  });
  it('subtracting rects keeps the area', () => {
    const r = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    const parts = subtractRects(r, [{ minX: 2, minY: 2, maxX: 5, maxY: 12 }]);
    expect(parts.reduce((s, p) => s + (p.maxX - p.minX) * (p.maxY - p.minY), 0)).toBe(100 - 3 * 8);
  });
});
