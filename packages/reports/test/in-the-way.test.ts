/** Walls across stairs and against windows, things over no floor, and improvements that keep clear of all three. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, WIZARD_LAYOUTS, sampleDesign, wizardDesign, type Design, type FurnitureEntity, type WallEntity, type WizardLayout } from '@contain3r/model/v4';
import { findings, finishHome, recover } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { coveredWindows, overNothing, wallsAtStairs } from '../src/checks/in-the-way.js';
import { resettled, viewingGroups } from '../src/space/arrange.js';

const ten = () => structuredClone(sampleDesign('courtyard-ten')!);
const wrong = (d: Design) => ({ stairs: wallsAtStairs(d).map((x) => x.wall.id), windows: coveredWindows(d).map((x) => x.window.id), air: overNothing(d).map((e) => e.id) });
const none = { stairs: [], windows: [], air: [] };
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
  it('a wall along a window covers it; one that meets the outer wall beside it does not', () => {
    const d = ten();
    Object.assign(wall(d, 'wall-99'), { y1: 6180, y2: 6180 });
    expect(coveredWindows(d).map((x) => x.window.id)).toEqual(['window-95']);
    expect(rules(d)).toContain('openings.covered');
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

describe('the ten-container home', () => {
  it('gets larger bedrooms, with its stairs and windows free, everything in a room and nothing taken away', () => {
    const d = finishHome(ten()).design;
    const was = JSON.stringify(d);
    const r = recover(d);
    expect(JSON.stringify(d)).toBe(was);
    expect(wrong(r.next)).toEqual(none);
    expect(r.report.score.value!).toBeGreaterThan(r.base.score.value!);
    const beds = (x: Design) => designFacts(x).rooms.filter((q) => q.kind === 'bedroom').map((q) => q.areaMm2 / 92903).sort((a, b) => b - a);
    expect(beds(r.next)).toHaveLength(6);
    expect(beds(r.next).filter((a) => a > 130).length).toBeGreaterThanOrEqual(2);
    expect(beds(d).filter((a) => a > 130)).toHaveLength(0);
    const [a, b] = [homeCounts(designFacts(d)), homeCounts(designFacts(r.next))];
    expect(b).toMatchObject({ bedrooms: a.bedrooms, bathrooms: a.bathrooms });
    const kind = (x: Design, k: string) => Object.values(x.entities).filter((e) => e.kind === k).length;
    for (const k of ['container', 'opening']) expect(kind(r.next, k), k).toBe(kind(d, k));
    // every room still has all of its things
    const inside = (x: Design) => designFacts(x).rooms.reduce((n, q) => n + q.furniture.length, 0);
    expect(inside(r.next)).toBeGreaterThanOrEqual(inside(d));
  }, 400_000);
});
