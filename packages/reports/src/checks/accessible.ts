/**
 * Getting about with a walker or a wheelchair (directive R2 2026-12-27, section 26), looked at only when the
 * owner asks for it. A first look at the drawing with limits of the 2010 ADA Standards: knee space, slopes,
 * hardware, forces, heights of fixtures and what the products really measure are not in it, so nothing here says
 * that a home complies.
 */
import { RAMP, cutOffOutdoors, floorAboveGround, ramps } from './ramps.js';
import { ACCESS_LEVELS, ACCESS_NUMBERS, FURNITURE_DEFS, OPENING_DEFS, accessLimits, clearOf, deviceDef, doorOperation, formatLength, furnitureFront, usedByHand, type OpeningEntity, type AccessNumber, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';
import type { Finding, FindingSource, Measurement } from './findings.js';
import type { Remark } from './surroundings.js';

export interface AccessRemark extends Remark {
  measured?: Measurement;
  source?: FindingSource;
}
export const ADA_URL = 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/';
const AREA = 'Getting about with a walker or wheelchair';
/** a hinged leaf and its stop take this much of the width when the door stands open; the product decides */
const LEAF_MM = 50.8;

/** stays where it is: what is loose can be moved out of the way */
const BUILT_IN = /^(counter|island|sink|stove|fridge|dishwasher|pantry|washer|dryer|stackedLaundry|waterHeater|closet)/;

const apartFrom = (p: Pt, r: Rect) => Math.hypot(Math.max(r.minX - p.x, p.x - r.maxX, 0), Math.max(r.minY - p.y, p.y - r.maxY, 0));

/** clear width through a door that stands open, mm: an estimate from its nominal width and how it opens */
export function clearThrough(type: Parameters<typeof doorOperation>[0], widthMm: number): number {
  const op = doorOperation(type);
  if (!op) return widthMm;
  // one leaf counts: the other one of a pair may be bolted
  if (op === 'double-swing' || op === 'bypass') return widthMm / 2 - LEAF_MM;
  return widthMm - (op === 'bifold' ? 2 : 1) * LEAF_MM;
}

/** the same for a door in the design: from its data sheet when that was entered */
export const clearDoor = (o: OpeningEntity): number => clearOf(o)?.widthMm ?? clearThrough(o.type, o.widthMm);

/** the edges of a floor made of rectangles, without those where two of them meet */
export function edges(floor: readonly Rect[]): Rect[] {
  const out: Rect[] = [];
  for (const r of floor)
    for (const [flat, at, lo, hi] of [[true, r.minY, r.minX, r.maxX], [true, r.maxY, r.minX, r.maxX], [false, r.minX, r.minY, r.maxY], [false, r.maxX, r.minY, r.maxY]] as const) {
      const beyond = at === (flat ? r.minY : r.minX) ? at - 1 : at + 1;
      let parts: [number, number][] = [[lo, hi]];
      for (const q of floor) {
        if (q === r) continue;
        const [a, b, from, to] = flat ? [q.minY, q.maxY, q.minX, q.maxX] : [q.minX, q.maxX, q.minY, q.maxY];
        if (beyond < a || beyond > b) continue;
        parts = parts.flatMap(([s, e]) => ([[s, Math.min(e, from)], [Math.max(s, to), e]] as [number, number][]).filter(([x, y]) => y - x > 0.5));
      }
      for (const [s, e] of parts) out.push(flat ? { minX: s, maxX: e, minY: at, maxY: at } : { minX: at, maxX: at, minY: s, maxY: e });
    }
  return out;
}

/** the largest circle of free floor in a room, mm across, with what stands in it as it is drawn */
export function turningCircle(floor: readonly Rect[], things: readonly Rect[]): { acrossMm: number; at: Pt | null } {
  const walls = [...edges(floor), ...things];
  const room = (p: Pt) => (floor.some((r) => containsPt(r, p)) && !things.some((r) => p.x > r.minX && p.x < r.maxX && p.y > r.minY && p.y < r.maxY) ? Math.min(...walls.map((r) => apartFrom(p, r))) : 0);
  let best = 0;
  let at: Pt | null = null;
  const look = (p: Pt) => {
    const m = room(p);
    if (m > best) [best, at] = [m, p];
  };
  for (const r of floor) for (let x = r.minX; x <= r.maxX; x += 50) for (let y = r.minY; y <= r.maxY; y += 50) look({ x, y });
  for (let step = 25; at && step >= 0.5; step /= 2)
    for (let moved = true; moved; ) {
      const was = best;
      const c: Pt = at;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) look({ x: c.x + dx * step, y: c.y + dy * step });
      moved = best > was + 0.01;
    }
  return { acrossMm: best * 2, at };
}

/** free floor straight before an item, to the first of the things given that stands across from it; Infinity: nothing does */
export function freeBefore(b: Rect, dir: Pt, things: readonly Rect[]): number {
  const gaps = things.map((t) => {
    const across = dir.x ? Math.min(t.maxY, b.maxY) - Math.max(t.minY, b.minY) : Math.min(t.maxX, b.maxX) - Math.max(t.minX, b.minX);
    if (across < 20) return Infinity;
    return dir.x > 0 ? t.minX - b.maxX : dir.x < 0 ? b.minX - t.maxX : dir.y > 0 ? t.minY - b.maxY : b.minY - t.maxY;
  });
  return Math.min(...gaps.filter((g) => g > -20));
}

/** Free floor at a toilet as the standard measures it: from the wall beside it and the wall behind it. */
export function toiletFloor(d: Design, r: RoomFacts, e: FurnitureEntity, wide: number, deep: number): { ok: boolean; wideMm: number; deepMm: number; by: FurnitureEntity[] } {
  const floor = r.finished?.rects ?? [];
  const f = furnitureFront(e.type, e.rot);
  const side = { x: f.y, y: -f.x };
  const inside = (p: Pt) => floor.some((q) => containsPt(q, p));
  const reach = (p: Pt, v: Pt) => { let s = 0; while (s < 4000 && inside({ x: p.x + v.x * (s + 5), y: p.y + v.y * (s + 5) })) s += 5; return s; };
  const c = { x: e.cx, y: e.cy };
  const back = reach(c, { x: -f.x, y: -f.y });
  const front = reach(c, f);
  const others = r.furniture.filter((x) => x !== e);
  const tries = [1, -1].map((s) => {
    const wall = reach(c, { x: side.x * s, y: side.y * s });
    const far = reach(c, { x: -side.x * s, y: -side.y * s });
    // the corner of the two walls, and from there
    const o = { x: c.x + side.x * s * wall - f.x * back, y: c.y + side.y * s * wall - f.y * back };
    const u = { x: o.x - side.x * s * wide + f.x * deep, y: o.y - side.y * s * wide + f.y * deep };
    const box: Rect = { minX: Math.min(o.x, u.x) + 5, maxX: Math.max(o.x, u.x) - 5, minY: Math.min(o.y, u.y) + 5, maxY: Math.max(o.y, u.y) - 5 };
    const by = others.filter((x) => { const q = entityRect(d, x); return !!q && q.minX < box.maxX && q.maxX > box.minX && q.minY < box.maxY && q.maxY > box.minY; });
    const [wideMm, deepMm] = [wall + far, back + front];
    return { ok: !by.length && wideMm + 5 >= wide && deepMm + 5 >= deep, wideMm, deepMm, by };
  });
  return tries.sort((a, b) => Number(b.ok) - Number(a.ok) || a.by.length - b.by.length)[0]!;
}

/** A way in without steps: the ramps drawn, against the height of the floor as entered. */
function wayIn(d: Design, f: Facts, say: (rule: string, text: string, more?: Partial<AccessRemark>) => void, len: (mm: number) => string) {
  if (!f.openings.some((o) => o.outside && o.passage)) return;
  const rise = floorAboveGround(d);
  const drawn = ramps(d, f);
  const src = (section: string): FindingSource => ({ title: `2010 ADA Standards, ${section}`, url: ADA_URL, verified: false, status: 'Read on the source page. Not compared by a person. A private house does not have to follow it' });
  const levelId = d.levels[0]!.id;
  const steps = rise !== null && Math.abs(rise) > RAMP.sillMm;
  if (rise === null)
    say('entry', `${drawn.length ? 'Whether the ramp is long enough is not known' : 'Whether there is a way in without steps is not known'}: enter the elevations of the finished floor and of the ground under Building site. A ramp needs at least 12 in of length for each inch it rises (2010 ADA Standards, 405.2), and a sill may be ½ in high (404.2.5).`, { severity: 'missing' });
  else if (rise < -RAMP.sillMm) say('entry', `By the elevations entered, the floor lies ${len(-rise)} below the ground: a way in without steps is not looked at there.`, { severity: 'missing' });
  else if (steps && !drawn.length)
    say('entry', `The floor is ${len(rise)} above the ground, and no ramp is drawn. ${rise > RAMP.riseMm ? `One run may rise ${len(RAMP.riseMm)} at most (405.6): this takes several runs with level landings between them, or a lift.` : `A ramp needs at least ${len(rise * RAMP.run)} of length for that (2010 ADA Standards, 405.2), and a level landing at both ends.`}`, { severity: 'missing' });
  for (const r of drawn) {
    const [top, last] = [r.runs[0]!.e, r.runs.at(-1)!.e];
    const ids = r.runs.map((q) => q.e.id);
    const more = { ids, levelId };
    if (!r.doors.length) say('ramp-place', 'The top of this ramp leads to no outside door, nor to a deck or porch before one.', { ...more, ids: [top.id] });
    for (const { e } of r.runs) if (e.widthMm + 0.5 < RAMP.widthMm) say('ramp-width', `The ramp is ${len(e.widthMm)} wide; ${len(RAMP.widthMm)} has to be free, between its handrails.`, { ...more, ids: [e.id], source: src('405.5'), measured: { what: 'Width of the ramp', mm: e.widthMm, requiredMm: RAMP.widthMm, shortMm: RAMP.widthMm - e.widthMm, method: 'Across the ramp as drawn' } });
    if (r.doors.length && r.landingMm + 0.5 < RAMP.landingMm)
      say('ramp-landing', r.landingMm ? `The landing at the top of the ramp is ${len(r.landingMm)} long; ${len(RAMP.landingMm)} is asked for, level, to open the door from.` : `The ramp ends right at the door. A level landing ${len(RAMP.landingMm)} long is asked for, to open the door from: put a deck or porch between them.`, { ...more, ids: [top.id], source: src('405.7.3'), measured: { what: 'Landing at the top of the ramp', mm: r.landingMm, requiredMm: RAMP.landingMm, shortMm: RAMP.landingMm - r.landingMm, method: 'From the top of the ramp to the end of the deck or porch, the way the ramp rises' } });
    for (const t of r.tight) say('ramp-landing', `The landing between two runs of the ramp is ${len(t.mm)}; ${len(RAMP.landingMm)} is asked for, where it turns both ways.`, { ...more, ids: [t.id, t.run], source: src('405.7'), measured: { what: 'Landing between two runs', mm: t.mm, requiredMm: RAMP.landingMm, shortMm: RAMP.landingMm - t.mm, method: 'Across the deck between the runs' } });
    if (r.doors.length && r.before.length) say('ramp-foot', `Something stands on the ${len(RAMP.landingMm)} of level ground asked for at the foot of the ramp.`, { ...more, ids: [last.id, ...r.before], source: src('405.7.3') });
    if (rise === null || !steps || rise < 0) continue;
    const need = rise * RAMP.run;
    const runs = Math.ceil(rise / RAMP.riseMm - 1e-9);
    if (runs > r.runs.length) say('ramp-rise', `The floor is ${len(rise)} above the ground, and one run may rise ${len(RAMP.riseMm)} at most: this takes ${runs} runs or more, with level landings between them; ${r.runs.length} ${r.runs.length === 1 ? 'is' : 'are'} drawn.`, { ...more, source: src('405.6') });
    else if (r.goodMm + 0.05 < need) say('ramp-length', `The ramp is ${len(r.goodMm)} long${r.runs.length > 1 ? ' in all its runs, landings not counted,' : ''} and climbs ${len(rise)}: too steep. ${len(need)} is the least for that height.`, { ...more, source: src('405.2'), measured: { what: 'Length of the ramp', mm: r.goodMm, requiredMm: need, shortMm: need - r.goodMm, method: '12 times the height of the floor above the ground, by the elevations entered; a run counts up to 30 ft, for it may rise 30 in at most' } });
  }
  const good = drawn.filter((r) => r.doors.length);
  if (good.length) say('ramp', `For the designer of the ramp: its structure, footings and guards, a surface that is not slippery, no fall sideways, edges a wheel cannot slip over${rise === null || rise > RAMP.railMm ? ', and handrails on both sides above 6 in of rise (405.8)' : ''}. A sill may be ½ in high (404.2.5). The ground is taken as level. The ramp is not in the material list or the estimate.`, { severity: 'professional', ids: good.flatMap((r) => r.runs.map((q) => q.e.id)), levelId, source: src('405') });
}

export function accessRemarks(d: Design, f: Facts): AccessRemark[] {
  if (!d.access) return [];
  const lim = accessLimits(d.access);
  const len = (mm: number) => formatLength(mm, d.units);
  const own = d.access.level === 'custom';
  const source = (k: AccessNumber): FindingSource =>
    own && d.access!.limits?.[k] !== undefined
      ? { title: 'Your own limit', verified: false, status: 'Set by you for this project' }
      : { title: `2010 ADA Standards, ${ACCESS_NUMBERS[k].section}`, url: ADA_URL, verified: false, status: 'Read on the source page. Not compared by a person. A private house does not have to follow it' };
  const out: AccessRemark[] = [];
  const say = (rule: string, text: string, more: Partial<AccessRemark> = {}) => out.push({ rule: `accessible.${rule}`, severity: 'warning', area: AREA, text, ...more });
  const short = (what: string, mm: number, need: number, method: string): Measurement => ({ what, mm, requiredMm: need, shortMm: need - mm, method });
  const at = (r: RoomFacts) => ({ rooms: [r.room.key], levelId: r.room.levelId });

  /* doors: every one that leads into or through the home */
  if (lim.doorMm)
    for (const o of f.openings) {
      if (!o.passage || o.o.hostId === null) continue;
      const mm = clearDoor(o.o);
      if (mm + 0.5 >= lim.doorMm) continue;
      const where = f.rooms.filter((r) => r.openings.includes(o)).map((r) => r.name);
      say('door', `The ${OPENING_DEFS[o.o.type].label.toLowerCase()}${where.length ? ` of ${where.join(' and ')}` : ''} leaves about ${len(mm)} to pass; ${len(lim.doorMm)} is asked for.`, { ids: [o.o.id], levelId: o.o.levelId, source: source('doorMm'), measured: short('Clear width of the open door', mm, lim.doorMm, 'Its width less the leaf and stop: the product decides') });
    }

  /* halls */
  if (lim.hallMm)
    for (const r of f.rooms) for (const [i, h] of r.halls.entries()) {
      if (h.widthMm + 0.5 >= lim.hallMm) continue;
      say('hall', `The hall in ${r.name} is ${len(h.widthMm)} wide at its narrowest; ${len(lim.hallMm)} is asked for.`, { ...at(r), key: `${r.room.key}|${i}`, source: source('hallMm'), measured: short('Narrowest clear width', h.widthMm, lim.hallMm, 'Between finished walls and what stands along them') });
    }

  /* one bathroom, one bedroom and the kitchen: somewhere to turn, and to get beside things */
  const circle = new Map<RoomFacts, number>();
  const turn = (r: RoomFacts) => {
    let mm = circle.get(r);
    if (mm === undefined) circle.set(r, (mm = turningCircle(r.finished?.rects ?? [], r.furniture.map((e) => entityRect(d, e)!)).acrossMm));
    return mm;
  };
  const ground = d.levels[0]!.id;
  const baths = f.rooms.filter((r) => r.furniture.some((e) => e.type === 'toilet'));
  const beds = f.rooms.filter((r) => r.sleeps);
  const kitchens = f.rooms.filter((r) => r.furniture.some((e) => e.type === 'stove' || e.type === 'sink'));
  const best = (rs: readonly RoomFacts[]) => [...rs].sort((a, b) => Number(b.room.levelId === ground) - Number(a.room.levelId === ground) || turn(b) - turn(a))[0];

  if (lim.turnMm) {
    const noTurn = (r: RoomFacts | undefined, one: string) => {
      if (!r || turn(r) + 0.5 >= lim.turnMm) return;
      say('turn', `${one}${r.name}: the largest free circle is ${len(turn(r))} across; ${len(lim.turnMm)} is asked for to turn a wheelchair. Space under a basin or a T-shaped space may do as well: neither is looked at.`, { ...at(r), key: r.room.key, source: source('turnMm'), measured: short('Largest free circle', turn(r), lim.turnMm, 'On the finished floor, with the furniture as drawn') });
    };
    noTurn(best(baths), baths.length > 1 ? 'No bathroom has room to turn. The roomiest, ' : '');
    noTurn(best(beds), beds.length > 1 ? 'No bedroom has room to turn. The roomiest, ' : '');
    for (const r of kitchens) if (r !== best(beds)) noTurn(r, '');
  }

  if (lim.toiletWideMm && lim.toiletDeepMm && baths.length) {
    const all = baths.flatMap((r) => r.furniture.filter((e) => e.type === 'toilet').map((e) => ({ r, e, t: toiletFloor(d, r, e, lim.toiletWideMm, lim.toiletDeepMm) })));
    if (!all.some((x) => x.t.ok)) {
      const x = all.sort((a, b) => a.t.by.length - b.t.by.length || b.t.wideMm - a.t.wideMm)[0]!;
      const why = x.t.by.length ? `in the way: ${[...new Set(x.t.by.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase()))].join(', ')}` : `the room gives ${len(x.t.wideMm)} by ${len(x.t.deepMm)}`;
      say('toilet', `${x.r.name}: no free floor of ${len(lim.toiletWideMm)} from the side wall by ${len(lim.toiletDeepMm)} from the wall behind the toilet, to get onto it from a wheelchair; ${why}.`, { ...at(x.r), ids: [x.e.id, ...x.t.by.map((e) => e.id)], key: x.r.room.key, source: source('toiletWideMm') });
    }
  }

  /* kitchen aisles */
  if (lim.aisleMm)
    for (const r of kitchens) {
      const base = r.furniture.filter((e) => /^(counter|island|sink|stove|fridge|dishwasher)/.test(e.type));
      const sides = new Set(base.filter((e) => !/^island/.test(e.type)).map((e) => { const q = furnitureFront(e.type, e.rot); return `${q.x},${q.y}`; }));
      const u = sides.size > 2;
      const need = u ? lim.aisleUMm : lim.aisleMm;
      const built = r.furniture.filter((e) => BUILT_IN.test(e.type));
      const walls = edges(r.finished?.rects ?? []);
      const tight = base.map((e) => ({ e, mm: freeBefore(entityRect(d, e)!, furnitureFront(e.type, e.rot), [...walls, ...built.filter((x) => x !== e).map((x) => entityRect(d, x)!)]) })).filter((q) => q.mm + 0.5 < need).sort((a, b) => a.mm - b.mm);
      if (tight.length) say('aisle', `${r.name}: ${len(tight[0]!.mm)} free in front of the ${FURNITURE_DEFS[tight[0]!.e.type].label.toLowerCase()}; ${len(need)} is asked for between counters${u ? ' on three sides' : ''}.`, { ...at(r), ids: tight.map((q) => q.e.id), key: r.room.key, source: source(u ? 'aisleUMm' : 'aisleMm'), measured: short('Free in front', tight[0]!.mm, need, 'To the next wall, cabinet or appliance') });
    }

  /* beside a bed */
  if (lim.bedSideMm && beds.length) {
    const beside = (r: RoomFacts) => Math.max(0, ...r.furniture.filter((e) => /^(bed|bunk)/.test(e.type)).map((e) => {
      const q = furnitureFront(e.type, e.rot);
      const things = [...edges(r.finished?.rects ?? []), ...r.furniture.filter((x) => x !== e && x.type !== 'nightstand').map((x) => entityRect(d, x)!)];
      const free = (s: 1 | -1) => freeBefore(entityRect(d, e)!, { x: q.y * s, y: q.x * s }, things);
      return Math.max(free(1), free(-1));
    }));
    const mm = Math.max(...beds.map(beside));
    if (Number.isFinite(mm) && mm + 0.5 < lim.bedSideMm) say('bed', `No bed has ${len(lim.bedSideMm)} of free floor along one side; the most is ${len(mm)}.`, { ids: beds.flatMap((r) => r.furniture.filter((e) => /^(bed|bunk)/.test(e.type)).map((e) => e.id)), source: source('bedSideMm'), measured: short('Free beside the bed', mm, lim.bedSideMm, 'To the next wall or item along the whole bed') });
  }

  /* washing without climbing over a rim, and living on one floor */
  const showers = f.rooms.flatMap((r) => r.furniture.filter((e) => /^shower/.test(e.type)));
  const tubs = f.rooms.flatMap((r) => r.furniture.filter((e) => /^bathtub/.test(e.type)));
  if (!showers.length && tubs.length) say('shower', 'The only place to wash is a bathtub, with a rim to climb over. A shower without a step is easier now or later.', { ids: tubs.map((e) => e.id) });
  if (d.levels.length > 1 && f.rooms.length) {
    const lacks = [...(beds.length && !beds.some((r) => r.room.levelId === ground) ? ['bedroom'] : []), ...(baths.length && !baths.some((r) => r.room.levelId === ground && r.furniture.some((e) => /^(shower|bathtub)/.test(e.type))) ? ['bathroom with a shower or tub'] : []), ...(kitchens.length && !kitchens.some((r) => r.room.levelId === ground) ? ['kitchen'] : [])];
    if (lacks.length) say('one-floor', `No ${lacks.join(' and no ')} on the ground floor: it is reached by stairs only.`, { key: lacks.join('|') });
  }

  /* switches and outlets within reach */
  const plates = f.rooms.flatMap((r) => r.devices.filter((e) => usedByHand(e.type))).sort((a, b) => a.heightMm - b.heightMm || a.id.localeCompare(b.id));
  const low = lim.lowMm ? plates.filter((e) => e.heightMm > 0 && e.heightMm + 0.5 < lim.lowMm) : [];
  const high = lim.highMm ? plates.filter((e) => e.heightMm - 0.5 > lim.highMm).reverse() : [];
  for (const [xs, k, word] of [[low, 'lowMm', 'lower'], [high, 'highMm', 'higher']] as const)
    if (xs.length) say(k === 'lowMm' ? 'reach-low' : 'reach-high', `${xs.length} ${xs.length === 1 ? 'outlet or switch is' : 'outlets and switches are'} ${word} than ${len(lim[k])} above the floor, out of easy reach from a wheelchair (the ${word === 'lower' ? 'lowest' : 'highest'}: ${deviceDef(xs[0]!.type).label.toLowerCase()}, ${len(xs[0]!.heightMm)}).`, { ids: xs.map((e) => e.id), source: source(k) });

  /* what the drawing does not have */
  const info = (rule: string, severity: Remark['severity'], text: string, more: Partial<AccessRemark> = {}) => say(rule, text, { severity, ...more });
  wayIn(d, f, say, len);
  const under = floorAboveGround(d);
  const lower = under === null ? '' : `lies ${len(Math.abs(under))} ${under > 0 ? 'below' : 'above'} the floor`;
  for (const p of cutOffOutdoors(d, f))
    say(
      'outdoor',
      p.why === 'no-door' ? `No door opens onto the ${p.name}: from inside nobody gets there without steps.`
        : p.why === 'down' ? `The ${p.name} ${lower}, and no ramp leads down from a door: nobody on wheels gets there.`
          : `The courtyard ${lower}: nobody on wheels gets out into it. A deck level with the floor, ${len(RAMP.landingMm)} each way or more, before one of its doors does it, or a ramp that ends in it.`,
      { ids: p.ids, levelId: p.levelId, key: p.ids[0]! },
    );
  if (baths.length) info('grab-bars', 'info', `Put solid backing in the walls beside and behind the toilet and in the shower before they are closed, so that grab bars can be added later: their top is 33 to 36 in above the floor (2010 ADA Standards, 609.4). It is not in the material list.`, { rooms: baths.map((r) => r.room.key), key: 'grab-bars' });
  return out;
}

/** the choice in words, for the panel and the plans */
export const accessLabel = (d: Pick<Design, 'access'>) => (d.access ? ACCESS_LEVELS[d.access.level] : null);
export type AccessFinding = Pick<Finding, 'rule' | 'text'>;
