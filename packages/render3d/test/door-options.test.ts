/**
 * Door types and options (owner request 2026-12-18): pocket doors slide into the wall, barn doors
 * hang on the swing face and slide along it, bifold panels fold out of the swing face, French
 * doors are a glazed pair, and every door takes its colour, style and hinge side from its options.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type DoorOptions, type Entity, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { openingPlacement } from '@contain3r/geometry';
import { BARN_OVERLAP_MM, BARN_STANDOFF_MM, JAMB_MM, LEAF_MM, POCKET_EXPOSED_MM, doorLeafFinish, entityParts, openingLayout, openingVisualParts, partsContext, type Part } from '../src/index.js';

// a straight wall along +x (normal +y on side N), 4 m long, 120 mm thick
const wall: WallEntity = { id: 'w', levelId: 'g', kind: 'wall', type: 'interior', x1: 0, y1: 0, x2: 4000, y2: 0, thicknessMm: 120 } as WallEntity;
const door = (type: OpeningEntity['type'], widthMm: number, opts?: DoorOptions): OpeningEntity =>
  ({ id: 'o', levelId: 'g', kind: 'opening', type, hostId: 'w', side: 'N', offsetMm: 2000, widthMm, heightMm: 2032, sillMm: 0, ...(opts ? { door: opts } : {}) }) as unknown as OpeningEntity;
function design(...es: Entity[]): Design {
  const d = emptyDesign('door-options');
  d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
  for (const e of es) d.entities[e.id] = e;
  return d;
}
const at = (o: OpeningEntity, t: number) => {
  const d = design(wall, o);
  return entityParts(d, d.entities.o!, 2896, partsContext(d, { openDoors: new Set(t >= 1 ? ['o'] : []), doorAmount: () => t })) as Part[];
};
const leafParts = (o: OpeningEntity, t: number) => at(o, t).filter((p) => p.bucket === 'door');
const layout = (o: OpeningEntity, t = 0) => {
  const d = design(wall, o);
  return openingLayout(o, openingPlacement(o, wall)!, wall, 2896, partsContext(d, { doorAmount: () => t }));
};

describe('door options in 3D', () => {
  it('a swing door hinged at the end mirrors the leaf to the other jamb', () => {
    const s = layout(door('door', 914.4));
    const e = layout(door('door', 914.4, { hinge: 'end' }));
    expect(s.leaves).toEqual([{ hingeA: -914.4 / 2 + JAMB_MM, towards: 1, width: 914.4 - 2 * JAMB_MM }]);
    expect(e.leaves).toEqual([{ hingeA: 914.4 / 2 - JAMB_MM, towards: -1, width: 914.4 - 2 * JAMB_MM }]);
    // open: each leaf stands across the wall at its own hinge (world x = 2000 ± …)
    const [ls] = leafParts(door('door', 914.4), 1);
    const [le] = leafParts(door('door', 914.4, { hinge: 'end' }), 1);
    expect(ls!.cx).toBeCloseTo(2000 - 914.4 / 2 + JAMB_MM + LEAF_MM / 2, 6);
    expect(le!.cx).toBeCloseTo(2000 + 914.4 / 2 - JAMB_MM - LEAF_MM / 2, 6);
  });

  it('leaves take the chosen colour', () => {
    const [l] = leafParts(door('door', 914.4, { color: '#1e3a5f' }), 0);
    expect(l!.color).toBe(0x1e3a5f);
    // unset: the type's default (oak brown, as before door options)
    expect(leafParts(door('door', 914.4), 0)[0]!.color).toBe(0x92400e);
  });

  it('a pocket door covers the clear opening shut, and slides into the wall on its side', () => {
    const clear = 762 - 2 * JAMB_MM;
    const shut = leafParts(door('pocketDoor', 762), 0);
    expect(shut).toHaveLength(1);
    expect(shut[0]!.sx).toBeCloseTo(clear, 6);
    expect(shut[0]!.cx).toBeCloseTo(2000, 6);
    expect(shut[0]!.cz).toBeCloseTo(0, 6); // the wall's middle
    const open = leafParts(door('pocketDoor', 762), 1)[0]!;
    expect(open.cx).toBeCloseTo(2000 - (clear - POCKET_EXPOSED_MM), 6);
    const openEnd = leafParts(door('pocketDoor', 762, { hinge: 'end' }), 1)[0]!;
    expect(openEnd.cx).toBeCloseTo(2000 + (clear - POCKET_EXPOSED_MM), 6);
    // half way: half the travel
    expect(leafParts(door('pocketDoor', 762), 0.5)[0]!.cx).toBeCloseTo(2000 - (clear - POCKET_EXPOSED_MM) / 2, 6);
  });

  it('a barn door hangs on the swing face past the jambs and slides clear of the opening', () => {
    const w = 914.4;
    const clear = w - 2 * JAMB_MM;
    const shut = leafParts(door('barnDoor', w), 0)[0]!;
    expect(shut.sx).toBeCloseTo(clear + 2 * BARN_OVERLAP_MM, 6);
    // side N of a wall along +x is the face left of x1 → x2 on screen (+y down): −y, 60 mm out
    expect(shut.cz).toBeCloseTo(-(60 + BARN_STANDOFF_MM + LEAF_MM / 2), 6);
    const open = leafParts(door('barnDoor', w), 1)[0]!;
    // fully open, its trailing edge is at the start jamb: the clear opening is free
    expect(open.cx + open.sx / 2).toBeCloseTo(2000 - w / 2 + JAMB_MM, 6);
    // the track and hangers are drawn (realistic detail)
    const d = design(wall, door('barnDoor', w));
    const o = d.entities.o as OpeningEntity;
    const vis = openingVisualParts(o, openingPlacement(o, wall)!, wall, 2896, partsContext(d));
    const track = vis.filter((p) => p.bucket === 'trim' && p.sx > 2 * clear);
    expect(track).toHaveLength(1);
  });

  it('bifold panels: two up to 36 in, four above; they fold out of the swing face and stay joined', () => {
    expect(leafParts(door('bifoldDoor', 914.4), 0)).toHaveLength(2);
    const four = (t: number) => leafParts(door('bifoldDoor', 1219.2), t);
    expect(four(0)).toHaveLength(4);
    // shut: all in the wall's middle, end to end across the clear opening
    for (const p of four(0)) expect(p.cz).toBeCloseTo(0, 6);
    // open: every panel's centre is out on the swing side (side N: −y), within one panel width
    const pw = (1219.2 - 2 * JAMB_MM) / 4;
    for (const p of four(1)) {
      expect(p.cz).toBeLessThan(0);
      expect(p.cz).toBeGreaterThan(-pw);
    }
    // the pair's outer panel ends back on the wall line: its far end is at y = 0
    const [p1, p2] = four(0.6);
    const ang = -p2!.rotY;
    const far = { x: p2!.cx + (Math.cos(ang) * (pw - 4)) / 2, y: p2!.cz + (Math.sin(ang) * (pw - 4)) / 2 };
    const farB = { x: p2!.cx - (Math.cos(ang) * (pw - 4)) / 2, y: p2!.cz - (Math.sin(ang) * (pw - 4)) / 2 };
    expect(Math.min(Math.abs(far.y), Math.abs(farB.y))).toBeLessThan(2);
    expect(p1!.cz).toBeLessThan(0);
  });

  it('French doors are a glazed pair: stiles and rails round a pane on each leaf', () => {
    const parts = at(door('frenchDoor', 1524), 0);
    expect(parts.filter((p) => p.bucket === 'window')).toHaveLength(2);
    expect(parts.filter((p) => p.bucket === 'door')).toHaveLength(8);
    // opening them turns the glass with the leaves
    const open = at(door('frenchDoor', 1524), 1).filter((p) => p.bucket === 'window');
    for (const g of open) expect(Math.abs(g.cz)).toBeGreaterThan(300);
  });

  it('a half-glass leaf has glass only in its upper half', () => {
    const g = at(door('door', 914.4, { style: 'half-glass' }), 0).filter((p) => p.bucket === 'window');
    expect(g).toHaveLength(1);
    expect(g[0]!.y0).toBeGreaterThan(900);
  });

  it('realistic finish: stained leaves are timber, painted and factory finished leaves the chosen colour', () => {
    expect(doorLeafFinish(door('door', 914.4))).toEqual({ id: 'timber-interior' });
    expect(doorLeafFinish(door('door', 914.4, { finish: 'painted', color: '#7f1d1d' }))).toEqual({ id: 'paint-white', color: '#7f1d1d' });
    expect(doorLeafFinish(door('pocketDoor', 762))).toEqual({ id: 'paint-white', color: '#f5f5f0' });
    expect(doorLeafFinish({ kind: 'opening', type: 'window' })).toBeUndefined();
  });

  it('every door type and style builds parts that stay finite at every amount', () => {
    for (const type of ['door', 'doubleDoor', 'frenchDoor', 'slidingDoor', 'pocketDoor', 'barnDoor', 'bifoldDoor'] as const)
      for (const style of ['flush', 'two-panel', 'shaker', 'six-panel', 'louvered', 'plank', 'half-glass', 'full-glass'] as const)
        for (const t of [0, 0.3, 1]) {
          const o = door(type, 1219.2, { style });
          const d = design(wall, o);
          const ctx = partsContext(d, { openDoors: new Set(t >= 1 ? ['o'] : []), doorAmount: () => t });
          const all = [...entityParts(d, o, 2896, ctx), ...openingVisualParts(o, openingPlacement(o, wall)!, wall, 2896, ctx)] as Part[];
          for (const p of all) for (const v of [p.cx, p.cz, p.y0, p.sx, p.sy, p.sz, p.rotY]) expect(Number.isFinite(v)).toBe(true);
        }
  });
});
