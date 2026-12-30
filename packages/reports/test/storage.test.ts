/** Where things are kept (space-planning directive 2026-12-28, section 13), and kitchens one can work in (section 14). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { furnitureRect } from '@contain3r/geometry';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { newProblems } from '../src/checks/correct.js';
import { livabilityRemarks } from '../src/checks/livability.js';
import { storageItems, storagePlan } from '../src/checks/storage.js';
import { drawnBefore } from './drawn-before.js';

const without = (d: Design, t: RegExp): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && t.test(e.type)))) });
const put = (d: Design, id: string, by: Partial<FurnitureEntity>): Design => ({ ...d, entities: { ...d.entities, [id]: { ...d.entities[id]!, ...by } as FurnitureEntity } });
const item = (d: Design, t: string) => Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === t)!;
const planned = sampleDesign('courtyard-six-three')!;

describe('storage', () => {
  it('finds nothing missing in the planned home, and what is gone when it is taken away', () => {
    const p = storagePlan(planned);
    expect(p.missing).toEqual([]);
    expect(p.places).toEqual([]);
    expect(p.volumeMm3).toBeGreaterThan(p.areaMm2 * 1000);
    expect(storagePlan(without(planned, /^pantry/)).missing).toEqual(['food']);
  });
  it('what it offers can all be added together without a new problem', () => {
    for (const id of ['courtyard-six', 'l-shaped-long-wings', 'demonstration-home']) {
      // as it was before places to keep things were drawn in it
      const now0 = sampleDesign(id)!;
      const d: Design = { ...now0, entities: Object.fromEntries(Object.entries(now0.entities).filter(([k]) => !k.startsWith('kept-'))) };
      const p = storagePlan(d);
      expect(p.places.length, id).toBeGreaterThan(0);
      const next = { ...d, entities: { ...d.entities, ...Object.fromEntries(p.places.map((x) => [x.item.id, x.item])) } };
      expect(newProblems(findings(d), findings(next)).map((x) => x.text), id).toEqual([]);
      const now = storagePlan(next);
      expect(now.areaMm2).toBeGreaterThan(p.areaMm2);
      expect(now.missing.length).toBeLessThan(p.missing.length);
    }
  }, 60_000);
  it('a pantry fits in the courtyard home', () => {
    expect(storagePlan(drawnBefore('courtyard-six')).places.map((x) => x.use)).toContain('food');
  }, 60_000);
  it('does not count a closet nobody can stand before', () => {
    const c = item(planned, 'closet');
    const blocked = { ...planned, entities: { ...planned.entities, block: { ...item(planned, 'bookshelf') ?? c, id: 'block', type: 'closet', levelId: c.levelId, rot: c.rot, cx: c.cx + 640, cy: c.cy } as FurnitureEntity } };
    const x = storageItems(designFacts(blocked)).find((q) => q.id === c.id)!;
    expect(x.reached).toBe(false);
    expect(storagePlan(blocked).remarks.join(' ')).toMatch(/nobody can stand before it/);
  });
});

describe('what is inside, and what stays outside', () => {
  it('rails, shelves and drawers of what can be reached', () => {
    const p = storagePlan(planned);
    const closets = p.items.filter((x) => x.type === 'closet' && x.reached);
    expect(closets.length).toBeGreaterThan(0);
    expect(p.inside.railMm).toBeCloseTo(closets.reduce((n, x) => n + x.railMm, 0));
    expect(closets.every((x) => x.railMm > 900 && !x.drawers)).toBe(true);
    expect(storagePlan(without(planned, /^closet/)).inside.railMm).toBe(0);
  }, 60_000);
  it('a room for tools and seasonal things, or that there is none', () => {
    expect(storagePlan(sampleDesign('one-bedroom')!).remarks.join(' ')).toMatch(/Nothing is drawn for tools/);
    expect(storagePlan(sampleDesign('workshop-cabin')!).remarks.join(' ')).toMatch(/Tools, bicycles.*Workshop.*door of its own/);
  }, 60_000);
});

describe('bathroom', () => {
  const said = (d: Design, rule: string) => livabilityRemarks(d, designFacts(d)).find((x) => x.rule === `livable.${rule}`);
  const home = sampleDesign('one-bedroom')!;
  it('a gap between two fixtures no brush gets into', () => {
    expect(said(home, 'cleaning')).toBeUndefined();
    const [wc, basin] = [item(home, 'toilet'), item(home, 'vanitySmall')];
    // side by side along the same wall, 3 in apart
    const dir = Math.sign(basin.cx - wc.cx) || 1;
    const half = (e: FurnitureEntity) => { const q = furnitureRect(e); return (q.maxX - q.minX) / 2; };
    const near = put(home, basin.id, { cx: wc.cx + dir * (half(wc) + half(basin) + 76) });
    expect(said(near, 'cleaning')?.text).toMatch(/between the/);
  });
  it('no wall left for a towel beside the shower', () => {
    expect(said(home, 'towels')).toBeUndefined();
    const s = item(home, 'shower');
    const q = furnitureRect(s);
    // tall cabinets all round it
    const ring = [[q.minX - 700, s.cy], [q.maxX + 700, s.cy], [s.cx, q.minY - 700], [s.cx, q.maxY + 700], [q.minX - 700, q.minY - 700], [q.maxX + 700, q.minY - 700], [q.minX - 700, q.maxY + 700], [q.maxX + 700, q.maxY + 700]];
    const full = { ...home, entities: { ...home.entities, ...Object.fromEntries(ring.flatMap(([x, y], i) => [0, 90].map((rot) => [`tall-${i}-${rot}`, { id: `tall-${i}-${rot}`, kind: 'furniture', type: 'pantry', levelId: s.levelId, cx: x, cy: y, rot }]))) } } as Design;
    expect(said(full, 'towels')?.text).toMatch(/towel bar/);
  });
});

describe('kitchen', () => {
  it('one person at a time where the floor before the kitchen is shared, two where it is not', () => {
    expect(said(planned, 'one-cook')).toBeUndefined();
    // the counter gone, and sink and stove across a corner from each other
    const bare = without(planned, /^(counter|island)/);
    const [stove, sink] = [item(bare, 'stove'), item(bare, 'sink')];
    const corner = put(bare, sink.id, { rot: ((stove.rot + 90) % 360) as FurnitureEntity['rot'], cx: stove.cx + 720, cy: stove.cy + 720 });
    expect(said(corner, 'one-cook')?.text).toMatch(/one person at a time/);
  });
  const said = (d: Design, rule: string) => livabilityRemarks(d, designFacts(d)).find((x) => x.rule === `livable.${rule}`);
  it('an island too near the stove', () => {
    const d = sampleDesign('demonstration-home')!;
    expect(said(d, 'kitchen-aisle')).toBeUndefined();
    const near = said(put(d, item(d, 'island').id, { cy: item(d, 'island').cy - 489 }), 'kitchen-aisle')!;
    expect(near.text).toContain(`1'-10 3/4" between cabinets`);
  });
  it('nothing beside the refrigerator to put things down', () => {
    const fridge = item(planned, 'fridge');
    expect(said(planned, 'fridge-counter')).toBeUndefined();
    expect(said(put(planned, fridge.id, { cx: fridge.cx + 6000 }), 'fridge-counter')).toBeDefined();
  });
  it('a way through the home right before the stove', () => {
    const f = designFacts(planned);
    const stove = item(planned, 'stove');
    const hall = f.rooms.flatMap((r) => r.halls)[0]!;
    const across = { minX: stove.cx - 1500, maxX: stove.cx + 1500, minY: stove.cy + 300, maxY: stove.cy + 1300 };
    const rooms = f.rooms.map((r) => (r.furniture.includes(stove) ? { ...r, halls: [{ ...hall, rects: [across] }] } : r));
    expect(said(planned, 'kitchen-traffic')).toBeUndefined();
    expect(livabilityRemarks(planned, { ...f, rooms }).find((x) => x.rule === 'livable.kitchen-traffic')!.text).toMatch(/right before the .*(stove|range)/i);
  });
});
it('a toilet in view of the sofa through its open door', () => {
  const d = sampleDesign('two-bedroom')!;
  const f = designFacts(d);
  const bath = f.rooms.find((r) => r.kind === 'bathroom')!;
  const door = bath.openings.find((o) => o.passage)!;
  const wc = bath.furniture.find((e) => /^toilet/.test(e.type))!;
  const seat = item(d, 'sofa');
  const view = (x: Design) => livabilityRemarks(x, designFacts(x)).find((q) => q.rule === 'livable.toilet-view');
  expect(view(d)).toBeUndefined();
  // straight behind the door, and a seat on the other side of it
  const inward = Math.sign(bath.room.labelAt.x - door.at.x) || 1;
  const moved = put(put(d, wc.id, { cx: door.at.x + inward * 1200, cy: door.at.y }), seat.id, { cx: door.at.x - inward * 2000, cy: door.at.y });
  expect(view(moved)!.ids).toEqual([door.o.id, wc.id]);
});
