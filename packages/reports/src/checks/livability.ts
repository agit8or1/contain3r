/**
 * How it is to live in the home (directive R2 2026-12-27, section 21). Advice of this program, never a rule
 * of a building code, and never in the way of an export: each kind is said once, and the owner can put a kind
 * aside for a project (`Design.quietAdvice`). Distances are planning values of this program.
 */
import { behind, forMachines } from '../space/near.js';
import { CABINET, LEAF_MM, reachOf, windowReach } from '../space/operate.js';
import { peopleOf } from '../space/targets.js';
import { FURNITURE_DEFS, OPENING_DEFS, formatArea, formatLength, frontSize, furnitureFront, useDistance, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, intersectionArea, openingHost, openingPlacement, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import type { Facts, OpeningFacts, RoomFacts } from './facts.js';
import { SMALL_BATH, bathroomPlace } from './bathroom-place.js';
import { deadEnds } from './dead-ends.js';
import { LANDING_MM, stairSpace } from './stair-space.js';
import { leaves, sweptMm2 } from './ways.js';
import { floorParts } from './floor-parts.js';
import { indoorWay } from './indoor-way.js';
import { WINDOW_WAY_MM, tooNarrow, windowWays } from './window-way.js';
import type { Remark } from './surroundings.js';

/** as near as this, a door opens onto what stands there */
const ONTO_MM = 1524;
/** what is seen through an open door from a seat */
const SEEN_MM = 3048;
/** more of the floor than this in halls is a lot */
const HALL_SHARE = 0.15;
/** a room with this much floor in corners nobody can use loses something worth having */
const CORNERS_MM2 = 500_000;
/** on foot, from the middle of the bedroom through the doorways */
export const TOILET_FAR_MM = 15_240;
const DINING_FAR_MM = 7925;
/** free counter for a home with more than one bed, and for a small one */
export const WORKTOP_MM = 1219;
export const WORKTOP_SMALL_MM = 610;
/** a full bag or a hot dish is put down within this of the refrigerator */
const PUT_DOWN_MM = 1219;
/** floor of the cook, before the stove and the sink */
const COOK_MM = 762;
/** as near the front door as this, the bins are what a guest meets first */
const BINS_DOOR_MM = 1219;
/** floor of one who prepares food, and room between two of them */
const WORKER_MM = 762;
/** this many people at home and more cook together now and then */
const TOGETHER = 3;
/** a towel bar, and how near the shower or tub it is reached with wet feet */
const TOWEL_MM = 457;
const TOWEL_REACH_MM = 1219;
/** between fixtures: closed up below this, wide enough for a brush from that on */
const TIGHT_MM = 25;
const BRUSH_MM = 102;
/** a machine this near a pillow is heard */
const NOISE_MM = 1524;

/** what stands with its back to something: beds with their head, basins with their pipes */
const BACKED = /^(bed(King|Queen|Full|Twin)|dresser|vanity)/;
/** farther than this from its back there is nothing: a nightstand's depth is still no wall */
const BACK_MM = 305;

/** Beds, dressers and basins with neither a wall nor, but for a basin, a cabinet behind the middle of their back. */
export function withoutBack(f: Facts): { r: RoomFacts; e: FurnitureEntity }[] {
  return f.rooms.flatMap((r) => {
    const floor = r.finished?.rects ?? r.room.rects;
    return r.furniture.filter((e) => {
      if (!BACKED.test(e.type) || !floor.length) return false;
      const { acrossMm, deepMm } = frontSize(e.type);
      const g = furnitureFront(e.type, e.rot);
      const at = (deep: number, side: number): Pt => ({ x: e.cx - g.x * (deepMm / 2 + deep) + g.y * side, y: e.cy - g.y * (deepMm / 2 + deep) + g.x * side });
      const inside = (p: Pt) => floor.some((q) => containsPt(q, p));
      const others = /^vanity/.test(e.type) ? [] : r.furniture.filter((x) => x.id !== e.id && FURNITURE_DEFS[x.type].heightMm > (/^bed/.test(e.type) ? 900 : 450) && !/Chair$|^barStool/.test(x.type)).map((x) => entityRect(f.d, x)!);
      const held = (side: number) => {
        for (let n = 25; n <= BACK_MM; n += 40) { const p = at(n, side); if (!inside(p) || others.some((q) => containsPt(q, p))) return true; }
        return false;
      };
      if ([-0.3, 0, 0.3].some((k) => held(k * acrossMm))) return false;
      // a narrow bed along a wall is held by that wall
      const beside = (s: number) => !inside({ x: e.cx + g.y * s * (acrossMm / 2 + 150), y: e.cy + g.x * s * (acrossMm / 2 + 150) });
      return !(e.type === 'bedTwin' && (beside(1) || beside(-1)));
    }).map((e) => ({ r, e }));
  });
}

/** a cabinet at least this high tips when it is pulled or climbed on, unless something holds it */
const TIPS_MM = 1500;
/** this near a wall it can be fastened to it */
const FASTEN_MM = 150;
/** Tall cabinets with no wall at their back or side. */
export function standingFree(f: Facts): { r: RoomFacts; e: FurnitureEntity }[] {
  return f.rooms.flatMap((r) => {
    const floor = r.finished?.rects ?? r.room.rects;
    const inside = (p: Pt) => floor.some((q) => containsPt(q, p));
    return !floor.length ? [] : r.furniture.filter((e) => {
      if (!/^(bookshelf|closet|wardrobe|pantry)/.test(e.type) || FURNITURE_DEFS[e.type].heightMm < TIPS_MM) return false;
      const b = entityRect(f.d, e)!;
      const g = furnitureFront(e.type, e.rot);
      const [hx, hy] = [(b.maxX - b.minX) / 2 + FASTEN_MM, (b.maxY - b.minY) / 2 + FASTEN_MM];
      return [[-g.x, -g.y], [g.y, g.x], [-g.y, -g.x]].every(([x, y]) => inside({ x: e.cx + x! * hx, y: e.cy + y! * hy }));
    }).map((e) => ({ r, e }));
  });
}

/** a window farther away than this no longer shows in a screen */
const GLARE_MM = 6000;
/** within about 25° of straight ahead */
const GLARE_COS = 0.9;
/** Televisions with a window across from them, and desks with one behind whoever sits there. */
export function inGlare(f: Facts): { r: RoomFacts; e: FurnitureEntity; o: OpeningFacts }[] {
  return f.rooms.flatMap((r) => {
    const glass = r.openings.filter((o) => o.outside && (OPENING_DEFS[o.o.type].kind === 'window' || /^(sliding|french|glass)/i.test(o.o.type)));
    return r.furniture.filter((e) => /^(tvStand|desk)/.test(e.type)).flatMap((e) => {
      const g = furnitureFront(e.type, e.rot);
      const o = glass.find((q) => {
        const [x, y] = [q.at.x - e.cx, q.at.y - e.cy];
        const l = Math.hypot(x, y);
        return l < GLARE_MM && x * g.x + y * g.y > GLARE_COS * l;
      });
      return o ? [{ r, e, o }] : [];
    });
  });
}

export const isAdvice = (rule: string) => rule.startsWith('livable.');

const middle = (r: Rect): Pt => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
const apart = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const gap = (a: Rect, b: Rect) => Math.hypot(Math.max(a.minX - b.maxX, b.minX - a.maxX, 0), Math.max(a.minY - b.maxY, b.minY - a.maxY, 0));
const toRect = (p: Pt, r: Rect) => gap({ minX: p.x, maxX: p.x, minY: p.y, maxY: p.y }, r);
const names = (xs: readonly RoomFacts[]) => [...new Set(xs.map((r) => r.name))].join(', ');
/** the floor before an item, as deep as given and as wide as the item */
function front(e: FurnitureEntity, deep: number): Rect {
  const { acrossMm: w, deepMm: dp } = frontSize(e.type);
  const f = furnitureFront(e.type, e.rot);
  const c = { x: e.cx + (f.x * (dp + deep)) / 2, y: e.cy + (f.y * (dp + deep)) / 2 };
  const [hx, hy] = f.x ? [deep / 2, w / 2] : [w / 2, deep / 2];
  return { minX: c.x - hx, maxX: c.x + hx, minY: c.y - hy, maxY: c.y + hy };
}

/** The longest stretch of wall of a room, within reach of a rectangle, with no opening in it and nothing tall before it. */
function freeWall(f: Facts, r: RoomFacts, near: Rect): number {
  const rects = r.finished?.rects ?? r.room.rects;
  const step = 50;
  const tall = r.furniture.filter((e) => FURNITURE_DEFS[e.type].heightMm > 1100).map((e) => entityRect(f.d, e)!);
  const doors = f.openings.filter((o) => o.a === r.room || o.b === r.room);
  let best = 0;
  for (const q of rects)
    for (const [alongX, at, out] of [[true, q.minY, -1], [true, q.maxY, 1], [false, q.minX, -1], [false, q.maxX, 1]] as const) {
      let run = 0;
      const [from, to] = alongX ? [q.minX, q.maxX] : [q.minY, q.maxY];
      for (let t = from + step / 2; t < to; t += step) {
        const p = (off: number): Pt => (alongX ? { x: t, y: at + out * off } : { x: at + out * off, y: t });
        const ok = !rects.some((z) => containsPt(z, p(30))) && toRect(p(-50), near) <= TOWEL_REACH_MM && !tall.some((z) => toRect(p(-50), z) < 60) && !doors.some((o) => apart(o.at, p(0)) < o.o.widthMm / 2 + 150);
        run = ok ? run + step : 0;
        best = Math.max(best, run);
      }
    }
  return best;
}

/** nobody passes a gap this narrow */
const STEPPING_MM = 150;
export function livabilityRemarks(d: Design, f: Facts): Remark[] {
  const out: Remark[] = [];
  const quiet = new Set(d.quietAdvice ?? []);
  const say = (rule: string, text: string, rooms: readonly RoomFacts[] = [], ids: readonly string[] = []) => {
    if (!quiet.has(`livable.${rule}`)) out.push({ rule: `livable.${rule}`, severity: 'info', area: 'Living in it', text, rooms: rooms.map((r) => r.room.key), ids: [...ids], key: rule, ...(rooms[0] ? { levelId: rooms[0].room.levelId } : {}) });
  };
  const len = (mm: number) => formatLength(mm, d.units);
  // the owner's own targets, or the program's
  const [TRIANGLE_MM, AISLE_MM, CHAIR_MM, SEAT_ROW_MM] = (['triangleMm', 'aisleMm', 'chairMm', 'seatRowMm'] as const).map((k) => useDistance(d, k)) as [number, number, number, number];
  const box = (e: FurnitureEntity) => entityRect(d, e)!;
  const all = f.rooms.flatMap((r) => r.furniture.map((e) => ({ r, e })));
  const of = (t: RegExp) => all.filter((q) => t.test(q.e.type));
  const beds = of(/^(bed|bunk|crib)/);
  const people = peopleOf(d).home;
  const sleeping = f.rooms.filter((r) => r.kind === 'bedroom');
  const cooking = of(/^(stove|sink|fridge)$/);
  if (!cooking.length && !beds.length) return out;

  // doors of private rooms that open onto the table, the stove or the sofa
  const onto = (kind: string, near: RegExp): { r: RoomFacts; o: OpeningFacts }[] =>
    f.rooms.filter((r) => r.kind === kind).flatMap((r) => {
      const doors = r.openings.filter((o) => o.passage && !o.outside);
      const seen = doors.filter((o) => {
        const other = f.rooms.find((x) => x !== r && (x.room === o.a || x.room === o.b));
        if (!other || other.halls.some((h) => h.rects.some((q) => toRect(o.at, q) < 700))) return false;
        return other.furniture.some((e) => near.test(e.type) && toRect(o.at, box(e)) < ONTO_MM);
      });
      return doors.length && seen.length === doors.length ? [{ r, o: seen[0]! }] : [];
    });
  const bath = onto('bathroom', /^(diningTable|stove|counter|sink$|island)/);
  if (bath.length) say('bath-door', `The door of ${names(bath.map((q) => q.r))} opens right beside where people cook or eat. A door around a corner or off a hall is more private.`, bath.map((q) => q.r), bath.map((q) => q.o.o.id));
  // an open bathroom door that shows the toilet to those who sit or eat
  const shows = f.rooms.filter((r) => r.kind === 'bathroom').flatMap((r) => r.openings.flatMap((o) => {
    const other = f.rooms.find((x) => x !== r && (x.room === o.a || x.room === o.b));
    const p = o.passage && !o.outside && other && !other.sleeps && other.kind !== 'bathroom' && o.o.hostId !== null ? openingPlacement(o.o, openingHost(d, o.o)) : null;
    if (!p || !other!.furniture.some((e) => /^(sofa|sectional|loveseat|armchair|diningTable)/.test(e.type) && toRect(o.at, box(e)) < SEEN_MM)) return [];
    // the strip of floor straight through the doorway
    const deep = (s: number): Rect => ({ minX: Math.min(p.a.x, p.b.x, p.a.x + p.normal.x * s), maxX: Math.max(p.a.x, p.b.x, p.a.x + p.normal.x * s), minY: Math.min(p.a.y, p.b.y, p.a.y + p.normal.y * s), maxY: Math.max(p.a.y, p.b.y, p.a.y + p.normal.y * s) });
    const wc = r.furniture.find((e) => /^toilet/.test(e.type) && [deep(SEEN_MM), deep(-SEEN_MM)].some((q) => intersectionArea(q, box(e)) > 0.5 * (box(e).maxX - box(e).minX) * (box(e).maxY - box(e).minY)));
    return wc ? [{ r, wc, o }] : [];
  }));
  if (shows.length) say('toilet-view', `With its door open, ${names(shows.map((q) => q.r))} shows the toilet to people who sit or eat in the next room.`, shows.map((q) => q.r), shows.flatMap((q) => [q.o.o.id, q.wc.id]));
  const room = onto('bedroom', /^(sofa|sectional|tvStand|diningTable|stove)/);
  if (room.length) say('bedroom-door', `The door of ${names(room.map((q) => q.r))} opens right beside where people sit, eat or cook: noise and little privacy.`, room.map((q) => q.r), room.map((q) => q.o.o.id));

  const floor = f.rooms.reduce((n, r) => n + r.areaMm2, 0);
  const halls = f.rooms.flatMap((r) => r.halls).reduce((n, h) => n + h.areaMm2, 0);
  if (floor > 40e6 && halls > floor * HALL_SHARE) say('halls', `${Math.round((100 * halls) / floor)} % of the floor is hall. It has to stay clear for people to pass.`);

  const ends = deadEnds(f);
  if (ends.length) say('dead-end', `Past its last door a hall goes on to nothing: ${ends.map((e) => `${len(e.lengthMm)} long and ${len(e.widthMm)} wide in ${e.r.name}`).join(', ')}. A closet, a seat or a desk would make use of it, or the room beside it could have it.`, [...new Set(ends.map((e) => e.r))]);
  const item = (id: string | null) => all.find((x) => x.e.id === id);
  const steps = Object.values(d.entities).flatMap((s) => {
    const q = s.kind === 'outdoor' && s.type === 'stairsInterior' ? stairSpace(f, s) : null;
    return q ? ([['foot', q.footMm, q.footBy], ['head', q.topMm, q.topBy]] as const).filter(([, mm]) => mm + 0.5 < LANDING_MM).map(([end, mm, by]) => ({ s, end, mm, by: item(by) })) : [];
  });
  if (steps.length)
    say('stair-landing', `Little floor to step onto at the stairs: ${steps.map((q) => `${len(q.mm)} at the ${q.end} of those from ${f.levelName(q.s.levelId)}${q.by ? `, up to the ${FURNITURE_DEFS[q.by.e.type].label.toLowerCase()}` : ''}`).join('; ')}. ${len(LANDING_MM)} straight ahead, as wide as the stairs, is a good measure.`, [...new Set(steps.flatMap((q) => q.by?.r ?? []))], [...new Set(steps.flatMap((q) => [q.s.id, ...(q.by ? [q.by.e.id] : [])]))]);
  const lost = f.rooms.filter((r) => r.cornersMm2 >= CORNERS_MM2);
  if (lost.length) say('corners', `Floor too narrow to stand on or to walk through: ${lost.map((r) => `${formatArea(r.cornersMm2, d.units)} in ${r.name}`).join(', ')}. Moving furniture together or against a wall gives it back.`, lost);

  const toilets = of(/^toilet/);
  const walk = new Map(sleeping.map((r) => [r, Math.min(...toilets.filter((t) => t.r.room.levelId === r.room.levelId).map((t) => indoorWay(f, r, r.room.labelAt, t.r, middle(box(t.e))) ?? Infinity))]));
  const far = toilets.length ? sleeping.filter((r) => walk.get(r)! > TOILET_FAR_MM) : [];
  const without = far.filter((r) => !toilets.some((t) => t.r.room.levelId === r.room.levelId));
  const long = far.filter((r) => !without.includes(r) && walk.get(r) !== Infinity);
  const cut = far.filter((r) => !without.includes(r) && walk.get(r) === Infinity);
  /** where one would fit, floor by floor */
  const another = () => {
    const floors = d.levels.map((l) => far.filter((r) => r.room.levelId === l.id)).filter((x) => x.length);
    const need = `${len(SMALL_BATH.shortMm)} by ${len(SMALL_BATH.longMm)}`;
    return floors.map((rs) => {
      const p = bathroomPlace(d, f, rs, TOILET_FAR_MM);
      const on = floors.length > 1 ? ` on the ${f.levelName(rs[0]!.room.levelId)} floor` : '';
      return p
        ? ` As drawn, a shower room of ${need} fits${on} in the ${p.corner} of ${p.room.name}${p.toPipesMm === null ? '' : `, about ${len(Math.round(p.toPipesMm / 304.8) * 304.8)} from the nearest drain`}.`
        : ` No free corner of ${need} is left${on} for a shower room: furniture would have to move, or a room give up floor.`;
    }).join('');
  };
  if (far.length) say('toilet-far', `${[...(without.length ? [`No toilet on the floor of ${names(without)}`] : []), ...(long.length ? [`The nearest toilet is a walk of ${long.map((r) => `about ${len(Math.round(walk.get(r)! / 304.8) * 304.8)} from ${r.name}`).join(', ')}`] : []), ...(cut.length ? [`From ${names(cut)} no toilet is reached without going outside or through another bedroom`] : [])].join('. ')}. One more bathroom there, or a door to one, would help at night.${another()}`, far);
  const tables = of(/^(diningTable|barStool)/);
  const stoves = of(/^stove$/);
  if (tables.length && stoves.length && !tables.some((t) => stoves.some((s) => s.e.levelId === t.e.levelId && gap(box(s.e), box(t.e)) <= DINING_FAR_MM))) say('dining-far', `The table stands more than ${len(DINING_FAR_MM)} from the stove: every meal is carried there and back.`, [tables[0]!.r], [tables[0]!.e.id]);

  // where things are kept
  const closets = of(/^(closet|dresser|bookshelf|storageShelves)/).filter((q) => q.r.kind !== 'bedroom');
  const missing = [...(stoves.length && !of(/^pantry/).length ? ['food (a pantry cabinet)'] : []), ...(sleeping.length && !closets.some((q) => q.e.type === 'closet') ? ['linen, coats and cleaning things (a closet outside the bedrooms)'] : [])];
  if (missing.length) say('storage', `No place is drawn for ${missing.join(', nor for ')}.${of(/^trashBins$/).length ? '' : ' Plan one for the trash and recycling bins as well.'}`);
  else if (stoves.length && !of(/^trashBins$/).length) say('storage', 'No place is drawn for the trash and recycling bins: beside the kitchen counter, or outside near its door.');

  for (const r of f.rooms) {
    const has = (t: RegExp) => r.furniture.filter((e) => t.test(e.type));
    const [stove, sink, fridge] = [has(/^stove$/)[0], has(/^sink$/)[0], has(/^fridge$/)[0]];
    if (stove && sink) {
      const top = has(/^(counter|island)/).reduce((n, e) => n + frontSize(e.type).acrossMm, 0);
      const need = beds.length > 1 ? WORKTOP_MM : WORKTOP_SMALL_MM;
      if (top < need) say('worktop', `${r.name}: ${top ? `${len(top)} of` : 'no'} counter beside the appliances. ${len(need)} or more is comfortable for this home.`, [r]);
      if (fridge) {
        const [a, b, c] = [stove, sink, fridge].map((e) => middle(front(e, 0))) as [Pt, Pt, Pt];
        const way = apart(a, b) + apart(b, c) + apart(c, a);
        if (way > TRIANGLE_MM) say('kitchen-way', `${r.name}: from sink to stove to refrigerator and back is ${len(way)}. Under ${len(TRIANGLE_MM)} saves steps.`, [r], [stove.id, sink.id, fridge.id]);
      }
    }
    const runs = has(/^(counter|island|stove|sink|fridge|dishwasher)/);
    let aisle: { mm: number; ids: string[] } | null = null;
    for (const [i, a] of runs.entries())
      for (const b of runs.slice(i + 1)) {
        const [p, q] = [furnitureFront(a.type, a.rot), furnitureFront(b.type, b.rot)];
        if (p.x * q.x + p.y * q.y > -0.5 || intersectionArea(front(a, AISLE_MM), box(b)) < 10_000 || intersectionArea(front(b, AISLE_MM), box(a)) < 10_000) continue;
        const mm = gap(box(a), box(b));
        if (mm < AISLE_MM - 5 && mm < (aisle?.mm ?? Infinity)) aisle = { mm, ids: [a.id, b.id] };
      }
    if (aisle) say('kitchen-aisle', `${r.name}: ${len(aisle.mm)} between cabinets that face each other. ${len(AISLE_MM)} or more lets a person stand there with a drawer or an oven open.`, [r], aisle.ids);
    const cooks = [stove, sink].filter((e): e is FurnitureEntity => !!e && !!stove);
    // a way through the home, wider than the edge of the cook's floor it may touch
    const crossed = cooks.filter((e) => r.halls.some((h) => h.rects.reduce((n, q) => n + intersectionArea(q, front(e, COOK_MM)), 0) > 0.35 * frontSize(e.type).acrossMm * COOK_MM));
    if (crossed.length) say('kitchen-traffic', `${r.name}: the way through the home passes right before the ${crossed.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase()).join(' and the ')}.`, [r], crossed.map((e) => e.id));
    // two people at work: one floor each at different pieces of the kitchen, neither standing in the other's
    if (stove && sink && people >= TOGETHER) {
      const posts = has(/^(counter|island|stove|sink)/).flatMap((e) => {
        const { acrossMm: w } = frontSize(e.type);
        const q = front(e, WORKER_MM);
        const alongX = furnitureFront(e.type, e.rot).y !== 0;
        const n = Math.max(1, Math.floor(w / WORKER_MM));
        return Array.from({ length: n }, (_, i): Rect => {
          const c = (alongX ? q.minX : q.minY) + (w * (i + 0.5)) / n;
          return alongX ? { ...q, minX: c - WORKER_MM / 2, maxX: c + WORKER_MM / 2 } : { ...q, minY: c - WORKER_MM / 2, maxY: c + WORKER_MM / 2 };
        }).map((p) => ({ e, p }));
      }).filter((x) => !r.furniture.some((o) => o.id !== x.e.id && !/Chair$|^barStool|^rug/.test(o.type) && intersectionArea(box(o), x.p) > 60_000));
      if (!posts.some((a, i) => posts.slice(i + 1).some((b) => intersectionArea(a.p, b.p) < 60_000))) say('one-cook', `${r.name}: only one person at a time can work at the counter, the stove and the sink.`, [r], [stove.id, sink.id]);
    }
    // without any counter that has been said above
    if (fridge && stove && has(/^(counter|island)/).length && !has(/^(counter|island|diningTable)/).some((e) => gap(box(e), box(fridge)) <= PUT_DOWN_MM)) say('fridge-counter', `${r.name}: no counter within ${len(PUT_DOWN_MM)} of the refrigerator to put things down.`, [r], [fridge.id]);
    const washers = has(/^dishwasher$/);
    const clash = fridge ? washers.filter((e) => intersectionArea(front(e, reachOf(d).flapMm), front(fridge, reachOf(d).fridgeMm)) > 10_000) : [];
    if (clash.length) say('appliance-doors', `${r.name}: the open dishwasher and the open refrigerator meet. Which way the refrigerator door opens depends on the product.`, [r], [clash[0]!.id, fridge!.id]);

    // room to sit down: behind each chair, away from its table
    const solid = [...r.furniture.filter((e) => !/Chair$|^barStool/.test(e.type)).map(box), ...Object.values(d.entities).flatMap((e) => (e.kind === 'wall' && e.levelId === r.room.levelId ? [wallObstacle(e, 0)] : []))];
    const ground = r.finished?.rects ?? r.room.rects;
    const tight = has(/^diningChair$/).filter((e) => {
      const g = furnitureFront(e.type, e.rot);
      const back = front({ ...e, rot: ((e.rot + 180) % 360) as FurnitureEntity['rot'] }, CHAIR_MM);
      const p = { x: e.cx - g.x * (frontSize(e.type).deepMm / 2 + CHAIR_MM), y: e.cy - g.y * (frontSize(e.type).deepMm / 2 + CHAIR_MM) };
      return !ground.some((q) => containsPt(q, p)) || solid.some((q) => intersectionArea(q, back) > 20_000);
    });
    if (tight.length) say('chairs', `${r.name}: less than ${len(CHAIR_MM)} behind ${tight.length === 1 ? 'a dining chair' : `${tight.length} dining chairs`} to sit down and get up.`, [r], tight.map((e) => e.id));
    // the way along a row of theater seats: free floor before each seat, up to the back of the row in front
    const seats = has(/^theaterSeats/);
    const rows = seats.flatMap((e) => {
      const g = furnitureFront(e.type, e.rot);
      const q = box(e);
      const before = seats.filter((x) => {
        const b = box(x);
        const beside = g.x ? Math.min(q.maxY, b.maxY) - Math.max(q.minY, b.minY) : Math.min(q.maxX, b.maxX) - Math.max(q.minX, b.minX);
        return x.id !== e.id && beside > 300 && (x.cx - e.cx) * g.x + (x.cy - e.cy) * g.y > 0;
      }).map((x) => ({ x, mm: gap(q, box(x)) })).sort((a, b) => a.mm - b.mm)[0];
      return before && before.mm < SEAT_ROW_MM ? [{ e, ...before }] : [];
    });
    if (rows.length) say('seat-rows', `${r.name}: ${len(Math.min(...rows.map((q) => q.mm)))} between two rows of seats. ${len(SEAT_ROW_MM)} or more lets people pass those who sit; a seat that lies back needs what its data sheet says.`, [r], [...new Set(rows.flatMap((q) => [q.e.id, q.x.id]))]);
  }

  // the bathroom: a towel within reach, and no gap that cannot be cleaned
  const wet = f.rooms.filter((r) => r.kind === 'bathroom');
  const dry = wet.filter((r) => {
    const washes = r.furniture.filter((e) => /^(shower|bathtub|tub)/i.test(e.type));
    return washes.length && !washes.some((w) => freeWall(f, r, box(w)) >= TOWEL_MM);
  });
  if (dry.length) say('towels', `No free wall for a towel bar of ${len(TOWEL_MM)} within ${len(TOWEL_REACH_MM)} of the shower or tub: ${names(dry)}. A hook on the door or a heated rail over the toilet would do.`, dry);
  const gaps = wet.flatMap((r) => {
    const fixed = r.furniture.filter((e) => /^(toilet|vanity|shower|bathtub|tub|sink)/i.test(e.type));
    // between two fixtures only: what is between a fixture and the wall depends on the finish
    return fixed.flatMap((e, i) => fixed.slice(i + 1).flatMap((o) => {
      const [a, b] = [box(e), box(o)];
      const [x, y] = [Math.max(a.minX - b.maxX, b.minX - a.maxX), Math.max(a.minY - b.maxY, b.minY - a.maxY)];
      const mm = Math.max(x, y);
      return Math.min(x, y) < -150 && mm > TIGHT_MM && mm < BRUSH_MM ? [{ r, mm, ids: [e.id, o.id], name: `${FURNITURE_DEFS[e.type].label.toLowerCase()} and the ${FURNITURE_DEFS[o.type].label.toLowerCase()}` }] : [];
    }));
  });
  if (gaps.length) say('cleaning', `Too narrow to clean, and open to dirt: ${gaps.map((g) => `${len(g.mm)} between the ${g.name} in ${g.r.name}`).join(', ')}. Close it with a filler, or set them ${len(BRUSH_MM)} apart.`, gaps.map((g) => g.r), gaps.flatMap((g) => g.ids));

  // a machine or oven with its door open, and a door of a room that swings into it
  const swings = f.openings.map((o) => ({ o, ls: leaves(d, o.o) })).filter((q) => q.ls.length);
  const met = of(/^(stove|dishwasher|washer|dryer|stackedLaundry)$/).flatMap((q) => {
    const s = swings.find((x) => x.o.o.levelId === q.e.levelId && sweptMm2(x.ls, front(q.e, reachOf(d).flapMm)) > 30_000);
    return s ? [{ ...q, o: s.o.o }] : [];
  });
  if (met.length) say('door-appliance', `A room door swings to where the open door of an appliance is: ${met.map((q) => `${FURNITURE_DEFS[q.e.type].label.toLowerCase()} in ${q.r.name}`).join(', ')}. A door hung on its other side, or a sliding one, stays clear.`, met.map((q) => q.r), met.flatMap((q) => [q.o.id, q.e.id]));

  // the doors and drawers of what things are kept in: a pair of leaves, each half as wide as the cabinet
  const stuck = of(CABINET).flatMap((q) => {
    const open = front(q.e, /^dresser/.test(q.e.type) ? reachOf(d).drawerMm : Math.min(LEAF_MM, frontSize(q.e.type).acrossMm / 2));
    const x = q.r.furniture.find((e) => e.id !== q.e.id && !/Chair$|^barStool|^rug/.test(e.type) && intersectionArea(open, box(e)) > 20_000);
    if (x) return [{ ...q, ids: [q.e.id, x.id], by: `the ${FURNITURE_DEFS[x.type].label.toLowerCase()}` }];
    const s = swings.find((y) => y.o.o.levelId === q.e.levelId && sweptMm2(y.ls, open) > 60_000);
    return s ? [{ ...q, ids: [q.e.id, s.o.o.id], by: 'the door of the room' }] : [];
  });
  if (stuck.length) say('cabinet-doors', `What is kept in cannot be opened all the way: ${stuck.map((q) => `${FURNITURE_DEFS[q.e.type].label.toLowerCase()} in ${q.r.name}, by ${q.by}`).join('; ')}.`, stuck.map((q) => q.r), stuck.flatMap((q) => q.ids));

  const loose = withoutBack(f);
  if (loose.length) say('backs', `Nothing is behind it: ${loose.map((q) => (/^bed/.test(q.e.type) ? `the head of the ${FURNITURE_DEFS[q.e.type].label.toLowerCase()}` : `the back of the ${FURNITURE_DEFS[q.e.type].label.toLowerCase()}`) + ` in ${q.r.name}`).join(', ')}. ${loose.some((q) => /^vanity/.test(q.e.type)) ? 'A basin also needs a wall for its pipes. ' : ''}It belongs against a wall, or a cabinet for a bed or a dresser.`, loose.map((q) => q.r), loose.map((q) => q.e.id));

  const free = standingFree(f);
  if (free.length) say('tall-free', `Tall, and with no wall at its back or side: ${free.map((q) => `the ${FURNITURE_DEFS[q.e.type].label.toLowerCase()} in ${q.r.name}`).join(', ')}. Fasten it to the floor or the ceiling, as its maker says, so that it cannot tip.`, free.map((q) => q.r), free.map((q) => q.e.id));

  const glare = inGlare(f);
  if (glare.length) say('glare', `Daylight shows in the screen: ${[true, false].flatMap((desk) => [...new Set(glare.map((q) => q.r))].map((r) => glare.filter((q) => q.r === r && /^desk/.test(q.e.type) === desk))).filter((l) => l.length).map((l) => `a window or glass door is ${/^desk/.test(l[0]!.e.type) ? (l.length > 1 ? `behind whoever sits at any of ${l.length} desks` : 'behind whoever sits at the desk') : l.length > 1 ? `across from ${l.length} televisions` : 'across from the television'} in ${l[0]!.r.name}`).join('; ')}. A curtain or blind there helps, or a place with the window at its side.`, glare.map((q) => q.r), glare.map((q) => q.e.id));

  // a window is opened by hand: beside the bed or over a counter one reaches it, over a sofa and a table one does not
  const shutIn = windowReach(f).filter((w) => !w.stand && w.ids.length);
  if (shutIn.length) say('window-reach', `Nobody can stand within ${len(reachOf(d).windowMm)} of a window to open it, for what stands before it: ${[...new Set(shutIn.map((w) => `${w.room.name}, behind the ${[...new Set(w.ids.map((id) => FURNITURE_DEFS[(d.entities[id] as FurnitureEntity).type].label.toLowerCase()))].join(' and the ')}`))].join('; ')}. A window that does not open needs no reach.`, shutIn.map((w) => w.room), shutIn.flatMap((w) => [w.o.id, ...w.ids]));

  // the front door: a leaf, not the glass doors to a terrace
  const front1 = f.openings.filter((o) => o.outside && o.passage && o.o.type === 'door');
  const smelt = front1.length === 1 ? of(/^trashBins$/).filter((q) => q.e.levelId === front1[0]!.o.levelId && toRect(front1[0]!.at, box(q.e)) < BINS_DOOR_MM) : [];
  if (smelt.length) say('bins-door', `The trash and recycling bins stand within ${len(BINS_DOOR_MM)} of the front door in ${names(smelt.map((q) => q.r))}. Farther into the kitchen, or outside, they are out of the way of guests.`, smelt.map((q) => q.r), smelt.map((q) => q.e.id));

  const loud = of(/^(washer|dryer|hvac)$/).filter((q) => beds.some((b) => b.e.levelId === q.e.levelId && gap(box(b.e), box(q.e)) < NOISE_MM));
  if (loud.length) say('noise', `A machine stands within ${len(NOISE_MM)} of a bed, in ${names(loud.map((q) => q.r))}: it is heard at night, through a wall as well.`, loud.map((q) => q.r), loud.map((q) => q.e.id));

  const past = f.rooms.filter(forMachines).flatMap((r) => behind(f, r).filter((x) => x.kind === 'bedroom' || x.kind === 'living').map((x) => ({ r, x })));
  if (past.length) say('through-laundry', `${past.map((q) => `${q.x.name} is reached only through ${q.r.name}`).join('; ')}.`, past.flatMap((q) => [q.x, q.r]), past.flatMap((q) => q.x.openings.filter((o) => o.passage && (o.a === q.r.room || o.b === q.r.room)).map((o) => o.o.id)));

  for (const x of floorParts(f)) {
    const says = x.parts.map((p) => names(p)).join('; and ');
    say('split-floor', `The ${f.levelName(x.levelId)} floor is in ${x.parts.length} parts that are not joined there: ${says}. From one to the other one goes down one stair and up another${x.walkMm === null ? '' : `, about ${len(Math.round(x.walkMm / 304.8) * 304.8)}`}. As separate suites that can be what you want.`, x.parts.flat());
  }

  const first = d.levels[0]?.id;
  const ways = f.openings.filter((o) => o.outside && o.passage && o.o.levelId === first);
  const into = ways.map((o) => f.rooms.find((r) => r.room === o.a || r.room === o.b));
  if (f.rooms.length > 1 && ways.length && into.every((r) => r && (r.kind === 'bedroom' || r.kind === 'bathroom'))) say('entry', 'Every door from outside leads into a bedroom or a bathroom: guests walk through it.', into.filter((r) => !!r), ways.map((o) => o.o.id));
  for (const w of windowWays(f)) {
    if (!tooNarrow(w.widthMm)) continue;
    const names = [...new Set(w.items.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase()))];
    say('window-way', `In ${w.room.name} ${w.widthMm < STEPPING_MM ? 'there is no free way' : `the way is only ${len(w.widthMm)} wide`} from the door to a window that opens${names.length ? `. In the way: ${names.join(', ')}` : ''}. Planned for here: ${len(WINDOW_WAY_MM)}.`, [w.room], [w.window.o.id, ...w.items.map((e) => e.id)]);
  }
  return out;
}
