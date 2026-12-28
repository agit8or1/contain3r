/**
 * Furniture for the large rooms a generator left nearly empty, mostly where the stairs arrive (directive
 * 2026-12-27, phases 4 and 5). Whole groups are placed with their back to a wall, clear of stairs, doors
 * and windows, and one is kept only when the full check of the home finds nothing new. Only for homes the
 * program makes: finishHome calls it. A room the owner asked to be left open is not touched.
 */
import {
  FURNITURE_DEFS,
  containerLabel,
  furnitureFront,
  inFrontOf,
  type Design,
  type FurnitureEntity,
  type FurnitureType,
  type OpeningEntity,
  type Rotation,
} from '@contain3r/model/v4';
import { entityRect, expand, intersectionArea, unionRect, type Rect } from '@contain3r/geometry';
import { newProblems } from './correct.js';
import { designFacts, type RoomFacts } from './facts.js';
import { findings } from './findings.js';

/** from the wall to the back of the group; `side`: middle of the item, along the wall; `turned`: it faces the wall */
interface Place {
  type: FurnitureType;
  from: number;
  side: number;
  turned?: boolean;
}
const GAP = 60;
const depth = (t: FurnitureType) => size(t, 0).deep;
const seating: Place[] = [
  { type: 'sofa', from: GAP, side: 0 },
  { type: 'coffeeTable', from: GAP + depth('sofa') + 400, side: 0 },
  { type: 'armchair', from: GAP + depth('sofa') + depth('coffeeTable') + 800, side: -600, turned: true },
  { type: 'armchair', from: GAP + depth('sofa') + depth('coffeeTable') + 800, side: 600, turned: true },
];
const small: Place[] = seating.slice(1, 2).map((p) => ({ ...p, from: GAP + depth('loveseat') + 400 }));
small.unshift({ type: 'loveseat', from: GAP, side: 0 });
const work: Place[] = [
  { type: 'desk', from: GAP, side: 0 },
  { type: 'officeChair', from: GAP + depth('desk') + 50, side: 0, turned: true },
];
const reading: Place[] = [
  { type: 'loveseat', from: GAP, side: 0 },
  { type: 'bookshelf', from: GAP, side: 1450 },
];
const shelves: Place[] = [
  { type: 'bookshelf', from: GAP, side: -470 },
  { type: 'bookshelf', from: GAP, side: 470 },
];
/** the rule that says a room is nearly empty counts these */
const counted = (t: FurnitureType) => !/Chair$/.test(t);
const TURNS: readonly Rotation[] = [0, 90, 180, 270];
const WAY = 900;
const STEP = 300;
const TRIES = 8;

function size(t: FurnitureType, rot: Rotation): { deep: number; wide: number } {
  const { widthMm: w, depthMm: h } = FURNITURE_DEFS[t];
  const [x, y] = rot % 180 ? [h, w] : [w, h];
  return furnitureFront(t, rot).x ? { deep: x, wide: y } : { deep: y, wide: x };
}
const overlap = (a: Rect, b: Rect) => intersectionArea(a, b) > 1;

function openingWays(d: Design, r: RoomFacts): Rect[] {
  return r.openings.flatMap(({ o, at, passage }) => {
    if (!passage && o.type !== 'cutout') return [];
    const box = entityRect(d, o) ?? { minX: at.x, maxX: at.x, minY: at.y, maxY: at.y };
    const half = Math.max(o.widthMm / 2, (box.maxX - box.minX) / 2, (box.maxY - box.minY) / 2);
    return [
      {
        minX: at.x - Math.max(half, WAY),
        maxX: at.x + Math.max(half, WAY),
        minY: at.y - Math.max(half, WAY),
        maxY: at.y + Math.max(half, WAY),
      },
    ];
  });
}

/** every place for a group in a room, the one with the most room round it first */
function places(d: Design, r: RoomFacts, group: readonly Place[], name: string): FurnitureEntity[][] {
  const floor = r.finished?.rects ?? [];
  if (!floor.length) return [];
  const levels = d.levels.map((l) => l.id);
  const level = r.room.levelId;
  const below = levels[levels.indexOf(level) - 1];
  const es = Object.values(d.entities);
  const stairs = es.flatMap((e) =>
    e.kind === 'outdoor' && e.type === 'stairsInterior' && (e.levelId === level || e.levelId === below)
      ? [expand(entityRect(d, e)!, WAY)]
      : [],
  );
  const taken = [...stairs, ...openingWays(d, r), ...r.furniture.map((f) => expand(entityRect(d, f)!, WAY))];
  const openings = r.openings.map((x) => x.o).filter((o): o is OpeningEntity & { hostId: string } => o.hostId !== null);
  const inside = (q: Rect) =>
    (q.maxX - q.minX) * (q.maxY - q.minY) - floor.reduce((t, p) => t + intersectionArea(p, q), 0) < 1;
  const b = unionRect(floor)!;
  const out: { es: FurnitureEntity[]; room: number }[] = [];
  for (const dir of [
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: 1, y: 0 },
    { x: -1, y: 0 },
  ]) {
    const rotOf = (t: FurnitureType, s: number) =>
      TURNS.find((q) => furnitureFront(t, q).x === dir.x * s && furnitureFront(t, q).y === dir.y * s)!;
    const walls = [
      ...new Set(floor.map((k) => (dir.x > 0 ? k.minX : dir.x < 0 ? k.maxX : dir.y > 0 ? k.minY : k.maxY))),
    ];
    const [lo, hi] = dir.x ? [b.minY, b.maxY] : [b.minX, b.maxX];
    for (const wall of walls)
      for (let t = lo; t <= hi; t += STEP) {
        const items = group.map((g, n): FurnitureEntity => {
          const rot = rotOf(g.type, g.turned ? -1 : 1);
          const { deep } = size(g.type, rot);
          const along = g.from + deep / 2;
          const c = dir.x ? { cx: wall + dir.x * along, cy: t + g.side } : { cx: t + g.side, cy: wall + dir.y * along };
          return {
            id: `${name}-${n + 1}`,
            levelId: level,
            kind: 'furniture',
            type: g.type,
            cx: Math.round(c.cx),
            cy: Math.round(c.cy),
            rot,
          };
        });
        const rects = items.map((e) => entityRect(d, e)!);
        const block = unionRect(rects)!;
        // its back is to a wall, not to open floor
        const behind = dir.x
          ? {
              minX: wall - (dir.x > 0 ? 40 : 0),
              maxX: wall + (dir.x > 0 ? 0 : 40),
              minY: rects[0]!.minY,
              maxY: rects[0]!.maxY,
            }
          : {
              minX: rects[0]!.minX,
              maxX: rects[0]!.maxX,
              minY: wall - (dir.y > 0 ? 40 : 0),
              maxY: wall + (dir.y > 0 ? 0 : 40),
            };
        if (!inside(block) || floor.some((p) => overlap(p, behind)) || taken.some((q) => overlap(q, block))) continue;
        if (openings.some((o) => inFrontOf(d, o, items, 0, true).length)) continue;
        const gap = (q: Rect) =>
          Math.max(q.minX - block.maxX, block.minX - q.maxX, q.minY - block.maxY, block.minY - q.maxY);
        out.push({ es: items, room: Math.min(3000, ...taken.map(gap)) });
      }
  }
  return out.sort((p, q) => q.room - p.room).map((p) => p.es);
}

export function furnishEmptyRooms(d: Design): Design {
  let design = d;
  let before = findings(design);
  const empty = before.filter((x) => x.rule === 'rooms.large-and-nearly-empty');
  if (!empty.length) return d;
  let made = 0;
  for (const key of new Set(empty.flatMap((x) => x.rooms.map((r) => r.key)))) {
    const room = () => designFacts(design).rooms.find((r) => r.room.key === key);
    const first = room();
    // “Open room, left empty” of the wizard: the owner asked for that
    if (
      first?.room.containerIds.some((id) => {
        const c = design.entities[id];
        return c?.kind === 'container' && /open room/i.test(containerLabel(c));
      })
    )
      continue;
    const seats = room()?.furniture.some((f) => /^(sofa|loveseat|sectional)/.test(f.type));
    for (const group of [...(seats ? [] : [seating, small]), work, reading, shelves, reading, shelves]) {
      const r = room();
      if (!r || r.room.tag.locked || r.furniture.filter((f) => counted(f.type)).length >= Math.floor(r.room.areaMm2 / 14e6)) break;
      if (group === small && r.furniture.some((f) => f.type === 'sofa')) continue;
      const all = places(design, r, group, `furnish-${++made}`);
      // the best place, and a spread of the others
      const step = Math.max(1, Math.floor(all.length / TRIES));
      for (const items of all.filter((_, n) => n % step === 0).slice(0, TRIES)) {
        const next: Design = {
          ...design,
          entities: { ...design.entities, ...Object.fromEntries(items.map((e) => [e.id, e])) },
        };
        const after = findings(next);
        if (newProblems(before, after).length) continue;
        [design, before] = [next, after];
        break;
      }
    }
  }
  return design;
}
