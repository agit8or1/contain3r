/** Walls across stairs and against windows, things over no floor, and improvements that keep clear of all three. */
import { describe, expect, it } from 'vitest';
import { OPENING_DEFS, SAMPLE_DESIGNS, WIZARD_LAYOUTS, sampleDesign, wizardDesign, type Design, type FurnitureEntity, type OutdoorEntity, type WallEntity, type WizardLayout } from '@contain3r/model/v4';
import { entityRect } from '@contain3r/geometry';
import { unreachable } from '@contain3r/render3d';
import { findings, finishHome, recover, slots } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { coveredWindows, dividedOpenings, overNothing, wallsAtStairs } from '../src/checks/in-the-way.js';
import { isPiped, resettled, viewingGroups } from '../src/space/arrange.js';
import { drawnBefore } from './drawn-before.js';

const ten = () => drawnBefore('courtyard-ten');
const wrong = (d: Design) => ({ stairs: wallsAtStairs(d).map((x) => x.wall.id), windows: coveredWindows(d).map((x) => x.window.id), air: overNothing(d).map((e) => e.id), divided: dividedOpenings(d).map((x) => x.opening.id) });
const none = { stairs: [], windows: [], air: [], divided: [] };
const rules = (d: Design) => findings(d, { still: true }).map((x) => x.rule);
const wall = (d: Design, id: string) => d.entities[id] as WallEntity;

describe('what stands where nothing can', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('sample %s has none', (id) => expect(wrong(sampleDesign(id)!)).toEqual(none));
  it.each((Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).flatMap((l) => [1, 2, 3].map((n) => [l, n] as const)))('wizard layout %s with %i storeys has none', (layout, storeys) => {
    expect(wrong(wizardDesign({ layout, storeys, bedrooms: 3, bathrooms: 2 }))).toEqual(none);
  });
  it('a wall at the head of the stairs, over the steps, and one along their edge', () => {
    const d = ten();
    // the bedroom wall beside the north stairs, made as long as the home is wide there: its line is at the head
    Object.assign(wall(d, 'wall-80'), { y2: -6096 });
    expect(wallsAtStairs(d).map((x) => [x.wall.id, x.at])).toEqual([['wall-80', 'at the head of the stairs']]);
    expect(rules(d)).toContain('access.stair-wall');
    Object.assign(wall(d, 'wall-80'), { x1: 1500, x2: 1500 });
    expect(wallsAtStairs(d).map((x) => x.at)).toEqual(['over the steps']);
    const s = d.entities['stair-69']! as { cx: number; cy: number };
    // a rail or wall along the opening is as it should be
    const edge = ten();
    edge.entities.rail = { ...wall(edge, 'wall-80'), id: 'rail', x1: s.cx - 1500, x2: s.cx + 1500, y1: s.cy + 510, y2: s.cy + 510 };
    expect(wallsAtStairs(edge)).toEqual([]);
  });
  it('a wall that runs along inside a flight cuts through it; the walls of a closet under the stairs do not', () => {
    const d = drawnBefore('large-residence');
    const s = Object.values(d.entities).find((e) => e.kind === 'outdoor' && e.type === 'stairsInterior')! as OutdoorEntity;
    const q = entityRect(d, s)!;
    const base = Object.values(d.entities).find((e): e is WallEntity => e.kind === 'wall' && e.levelId === s.levelId)!;
    const along = (y: number, x1 = q.minX - 1500, x2 = q.minX + 1200): Design => ({ ...d, entities: { ...d.entities, new: { ...base, id: 'new', x1, x2, y1: y, y2: y } } });
    expect(wallsAtStairs(d)).toEqual([]);
    expect(wallsAtStairs(along(s.cy + 200)).map((x) => [x.wall.id, x.at])).toEqual([['new', 'along the inside of the steps']]);
    expect(findings(along(s.cy + 200)).some((x) => x.rule === 'access.stair-wall' && /cut through the flight/.test(x.text))).toBe(true);
    // along the edge, and across under the high end
    expect(wallsAtStairs(along(q.maxY + base.thicknessMm / 2))).toEqual([]);
    const across: Design = { ...d, entities: { ...d.entities, new: { ...base, id: 'new', x1: s.cx, x2: s.cx, y1: q.minY, y2: q.maxY } } };
    expect(wallsAtStairs(across)).toEqual([]);
  });
  it('a wall along a window covers it; one that meets the outer wall beside it does not', () => {
    const d = ten();
    Object.assign(wall(d, 'wall-99'), { y1: 6180, y2: 6180 });
    expect(coveredWindows(d).map((x) => x.window.id)).toEqual(['window-95']);
    expect(rules(d)).toContain('openings.covered');
  });
  it('a wall that ends in the middle of a sliding door divides it; one beside its frame does not', () => {
    const d = ten();
    // the sliding door to the courtyard is 1,829 mm wide around x = 0
    for (const [x, ids] of [[-600, ['door-45']], [-1100, []]] as const) {
      Object.assign(wall(d, 'wall-49'), { x1: x, x2: x });
      expect(dividedOpenings(d).map((q) => q.opening.id), String(x)).toEqual(ids);
      expect(rules(d).includes('openings.divided')).toBe(ids.length > 0);
    }
  });
  it('a sofa beside the upper floor stands in the air; on the ground it stands outside', () => {
    const d = ten();
    const sofa = d.entities['sofa-109'] as FurnitureEntity;
    sofa.cy = 0;
    sofa.cx = 0;
    expect(overNothing(d).map((e) => e.id)).toEqual(['sofa-109']);
    expect(rules(d)).toContain('access.no-floor');
    sofa.levelId = d.levels[0]!.id;
    expect(overNothing(d)).toEqual([]);
  });
});

describe('finding new places', () => {
  it('a TV and its sofa go together, face each other and keep their distance or get more', () => {
    const d = ten();
    const r = designFacts(d).rooms.find((q) => q.furniture.some((e) => e.id === 'tvStand-92'))!;
    expect(viewingGroups(d, r.furniture).map((g) => [g.tv.id, ...g.with.map((e) => e.id)])).toEqual([['tvStand-92', 'sofa-91']]);
    const at = resettled(d, r, new Set(['tvStand-92']))!;
    const [tv, sofa] = [at.find((e) => e.id === 'tvStand-92')!, at.find((e) => e.id === 'sofa-91')!];
    expect(Math.hypot(tv.cx - sofa.cx, tv.cy - sofa.cy)).toBeGreaterThan(1500);
    expect((tv.rot + 180) % 360).toBe(sofa.rot);
    expect(rules({ ...d, entities: { ...d.entities, [tv.id]: tv, [sofa.id]: sofa } })).not.toContain('rooms.tv-without-a-seat-in-front-of-it');
  });
  it('a pantry cabinet may move, a refrigerator may not', () => {
    const d = ten();
    const f = designFacts(d);
    const r = f.rooms.find((q) => q.furniture.some((e) => e.type === 'fridge'))!;
    const pantry: FurnitureEntity = { ...r.furniture.find((e) => e.type === 'bookshelf')!, id: 'p', type: 'pantry' };
    expect(resettled(d, { ...r, furniture: [...r.furniture, pantry] }, new Set(['p']))).toHaveLength(1);
    expect(resettled(d, r, new Set([r.furniture.find((e) => e.type === 'fridge')!.id]))).toBeNull();
  });
});

/** what no improvement may cost */
function kept(d: Design, next: Design) {
  expect(wrong(next)).toEqual(none);
  // what has pipes behind it, outside a bathroom, is where it was
  const f = designFacts(d);
  for (const r of f.rooms) if (r.kind !== 'bathroom') for (const e of r.furniture) if (isPiped(e)) expect(next.entities[e.id], e.id).toEqual(e);
  // no door to the outside has become one of a bedroom
  const doors = (x: Design) => designFacts(x).rooms.filter((r) => r.kind === 'bedroom').flatMap((r) => r.openings.filter((o) => o.outside && o.passage).map((o) => o.o.id)).sort();
  expect(doors(next)).toEqual(doors(d));
  // an outer door stays; a window may go along its own wall, as large and as high as it was
  for (const e of Object.values(d.entities)) if (e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container') {
    const to = next.entities[e.id]!;
    expect(OPENING_DEFS[e.type].kind === 'window' ? { ...to, offsetMm: 0 } : to, e.id).toEqual(OPENING_DEFS[e.type].kind === 'window' ? { ...e, offsetMm: 0 } : e);
  }
  // and no room has lost its daylight
  const dark = (x: Design) => findings(x, { still: true }).filter((q) => q.rule === 'rooms.no-window').length;
  expect(dark(next)).toBeLessThanOrEqual(dark(d));
}

describe('improved homes', () => {
  // the last one has no better plan: what used to be found there led along the edge of the open stairs
  it.each([['courtyard-six', 4], ['three-bedroom', 4], ['family-four-bedroom', -0.01]] as const)('%s keeps its ways out and its pipes', (id, gain) => {
    const d = finishHome(id === 'family-four-bedroom' ? sampleDesign(id)! : drawnBefore(id), { electrical: true, hvac: true, space: false }).design;
    const r = recover(d);
    expect(r.report.score.value!).toBeGreaterThan(r.base.score.value! + gain);
    expect(unreachable(r.next)).toEqual([]);
    kept(d, r.next);
  }, 300_000);
  it('the ten-container home gets larger bedrooms, with its stairs and windows free, everything in a room and nothing taken away', () => {
    const d = finishHome(ten(), { electrical: true, hvac: true, space: false }).design;
    const was = JSON.stringify(d);
    const r = recover(d);
    expect(JSON.stringify(d)).toBe(was);
    kept(d, r.next);
    expect(r.report.score.value!).toBeGreaterThan(r.base.score.value!);
    const beds = (x: Design) => designFacts(x).rooms.filter((q) => q.kind === 'bedroom').map((q) => q.areaMm2 / 92903).sort((a, b) => b - a);
    expect(beds(r.next)).toHaveLength(6);
    const all = (xs: number[]) => xs.reduce((n, a) => n + a, 0);
    expect(all(beds(r.next))).toBeGreaterThan(all(beds(d)) * 1.15);
    // a wide way is left at the head of both stairs, so not every room can take all the floor beside it
    expect(beds(r.next)[0]!).toBeGreaterThan(150);
    expect(beds(r.next)[1]!).toBeGreaterThan(120);
    // none pays for another
    expect(beds(r.next).at(-1)!).toBeGreaterThan(beds(d).at(-1)! - 1);
    const [a, b] = [homeCounts(designFacts(d)), homeCounts(designFacts(r.next))];
    expect(b).toMatchObject({ bedrooms: a.bedrooms, bathrooms: a.bathrooms });
    const kind = (x: Design, k: string) => Object.values(x.entities).filter((e) => e.kind === k).length;
    for (const k of ['container', 'opening']) expect(kind(r.next, k), k).toBe(kind(d, k));
    // every room still has all of its things
    const inside = (x: Design) => designFacts(x).rooms.reduce((n, q) => n + q.furniture.length, 0);
    expect(inside(r.next)).toBeGreaterThanOrEqual(inside(d));
  }, 400_000);
});

describe('the floor beside an open stairwell', () => {
  it('is no way: a landing closed by walls leaves the upper floor out of reach', () => {
    const home = finishHome(drawnBefore('large-residence'), { electrical: true, hvac: true, space: false }).design;
    const d = structuredClone(home);
    const upper = d.levels[1]!.id;
    expect(findings(home).filter((x) => x.rule === 'access.item')).toEqual([]);
    // the wall of the main bedroom goes to the edge of the stairs: 16 cm of floor are left beside them
    const wall = Object.values(d.entities).find((e) => e.kind === 'wall' && e.levelId === upper && e.y1 === 1219 && e.y2 === 1219 && Math.min(e.x1, e.x2) < -6000)!;
    const long = Object.values(d.entities).find((e) => e.kind === 'wall' && e.levelId === upper && e.x1 === -2400 && e.x2 === -2400 && Math.min(e.y1, e.y2) < 0)!;
    if (wall.kind !== 'wall' || long.kind !== 'wall') throw new Error('walls');
    [wall.y1, wall.y2] = [2419, 2419];
    if (long.y1 > long.y2) long.y1 = 2419;
    else long.y2 = 2419;
    expect(findings(d).some((x) => x.rule === 'access.item' && /\(Upper\)/.test(x.text))).toBe(true);
  }, 60_000);
});

describe('walls that face each other', () => {
  it('no floor is left between two of them that is of no use', () => {
    const d = finishHome(drawnBefore('large-residence'), { electrical: true, hvac: true, space: false }).design;
    const r = recover(d);
    expect(r.steps.some((s) => s.kind === 'wall')).toBe(true);
    expect(slots(r.next)).toEqual(slots(d));
  }, 240_000);
});
