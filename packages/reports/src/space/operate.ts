/**
 * The floor things need to be used (owner's directive 2026-12-29, section 15), apart from the floor they stand on:
 * where one stands before them, how far their drawers, doors and flaps come out, where chairs are pulled back, how a
 * door swings, and where one stands to open a window. Two of these areas may lie over each other: nobody uses
 * everything at once. The distances are planning values of this program, or the owner's own (`Design.useDistances`); a
 * product's own sizes come first.
 */
import { FURNITURE_DEFS, OPENING_DEFS, frontSize, furnitureFront, type Design, type FurnitureEntity, type OpeningEntity } from '@contain3r/model/v4';
import { entityRect, intersectionArea, openingHost, openingPlacement, unionArea, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { LIGHT, SERVICE_MM } from '@contain3r/engine';
import { leaves } from '../checks/ways.js';
import type { Facts, OpeningFacts, RoomFacts } from '../checks/facts.js';
import { needsOf } from './fit.js';

/** an open dishwasher, oven or washer, and the door of a refrigerator */
const FLAP_MM = 610;
const FRIDGE_DOOR_MM = 800;
/** things with doors or drawers in front, how far a leaf of a wide one comes out at most, and an open drawer */
export const CABINET = /^(closet|pantry|dresser|vanity\w*)$/;
export const LEAF_MM = 610;
const DRAWER_MM = 406;
/**
 * What has no comfort value to enter, and still is used from in front: before a toilet; to step out of a shower or tub
 * and dry off; before shelves and a filing drawer; a safe with its door open; at a counter; behind a bar stool.
 */
const PLAIN: readonly { of: RegExp; what: Operation; mm: number }[] = [
  { of: /^toilet/, what: 'seat', mm: 533 },
  { of: /^(shower|bathtub|tubFreestanding|sauna)/, what: 'wash', mm: 610 },
  { of: /^(bookshelf|storageShelves|counter|sink)/, what: 'stand', mm: 610 },
  { of: /^filingCab/, what: 'drawers', mm: 610 },
  { of: /^gunSafe/, what: 'doors', mm: 610 },
];
const STOOL_MM = 457;
/**
 * What needs no floor of its own to be used: it is reached from the bed, the sofa or the table beside it, is looked
 * at, hangs on the wall, or is moved.
 */
export const NEEDS_NO_FLOOR = /^(nightstand|coffeeTable|sideTable|tvStand|theaterScreen|diningChair|officeChair|trashBins|rug|plant|lamp)/;
/** a person who opens a window stands on this, and reaches over things no deeper than a counter */
const STAND_MM = 450;
const WINDOW_REACH_MM = 660;
/** how far things come out and one reaches, in this design */
export const reachOf = (d: Design) => ({ flapMm: d.useDistances?.applianceMm ?? FLAP_MM, fridgeMm: d.useDistances?.fridgeMm ?? FRIDGE_DOOR_MM, drawerMm: d.useDistances?.drawerMm ?? DRAWER_MM, windowMm: d.useDistances?.windowMm ?? WINDOW_REACH_MM });
/** as far to the side of a window as an arm goes */
const ASIDE_MM = 300;

export const OPERATIONS = {
  stand: { label: 'Room to stand before it', about: 'People stand here to use it.' },
  drawers: { label: 'Open drawers', about: 'As far as the drawers come out.' },
  doors: { label: 'Open cabinet doors', about: 'As far as its doors come out.' },
  appliance: { label: 'Open appliance', about: 'As far as its door or flap comes out.' },
  chairs: { label: 'Room for the chairs', about: 'Chairs are pulled back here, and people sit down and get up.' },
  seat: { label: 'Room to sit down', about: 'People come and go here, with their feet before the seat.' },
  bed: { label: 'Room to get into bed', about: 'At the sides and the foot of the bed.' },
  wash: { label: 'Room to step out', about: 'One steps out of the shower or tub here and dries off.' },
  service: { label: 'Room for service', about: 'Equipment is looked after and one day replaced from here; the manual of the product says how much it needs.' },
  swing: { label: 'Door swing', about: 'The leaf of the door moves over this floor.' },
  window: { label: 'Reach to the window', about: 'One stands here to open the window.' },
} as const;
export type Operation = keyof typeof OPERATIONS;
export interface OperatingArea {
  /** the item, door or window it belongs to */
  id: string;
  what: Operation;
  levelId: string;
  room: RoomFacts;
  /** as needed, also where something is in the way */
  rects: Rect[];
  /** things and walls in it */
  blockedMm2: number;
}

const SEAT = /^(sofa|loveseat|sectional|armchair|recliner|theaterSeats)$/;
const TABLE = /^(diningTable\w*|desk)$/;
const FLAPS = /^(stove|dishwasher|washer|dryer)$/;
const SERVICED = /^(waterHeater|hvac)$/;

const size = (r: Rect) => Math.max(0, r.maxX - r.minX) * Math.max(0, r.maxY - r.minY);
/** the strip along one side of a rectangle */
const strip = (r: Rect, dx: number, dy: number, deep: number): Rect => ({
  minX: dx > 0 ? r.maxX : dx < 0 ? r.minX - deep : r.minX,
  maxX: dx > 0 ? r.maxX + deep : dx < 0 ? r.minX : r.maxX,
  minY: dy > 0 ? r.maxY : dy < 0 ? r.minY - deep : r.minY,
  maxY: dy > 0 ? r.maxY + deep : dy < 0 ? r.minY : r.maxY,
});

function wantedBy(d: Design, e: FurnitureEntity, r: Rect): { what: Operation; rects: Rect[]; oneOf?: boolean }[] {
  const g = furnitureFront(e.type, e.rot);
  const front = (deep: number) => [strip(r, g.x, g.y, deep)];
  const need = needsOf(d, e.type);
  const reach = reachOf(d);
  const good = need?.front[1] ?? SERVICE_MM;
  const flap = e.type === 'fridge' ? reach.fridgeMm : FLAPS.test(e.type) ? reach.flapMm : null;
  if (/^bed/.test(e.type) && need?.side) {
    const sides = [strip(r, -g.y, g.x, need.side[1]), strip(r, g.y, -g.x, need.side[1])];
    return [{ what: 'bed', rects: sides, oneOf: need.sides !== 2 }, { what: 'bed', rects: front(good) }];
  }
  if (TABLE.test(e.type)) return [{ what: 'chairs', rects: need?.round ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => strip(r, x!, y!, need.round![1])) : front(good) }];
  if (SEAT.test(e.type)) return [{ what: 'seat', rects: front(d.useDistances?.seatMm ?? need?.front[0] ?? 457) }];
  if (SERVICED.test(e.type)) return [{ what: 'service', rects: front(SERVICE_MM) }];
  const plain = need || CABINET.test(e.type) ? undefined : PLAIN.find((p) => p.of.test(e.type));
  if (plain) return [{ what: plain.what, rects: front(plain.mm) }];
  // a stool is pulled back from the counter it faces
  if (/^barStool/.test(e.type)) return [{ what: 'chairs', rects: [strip(r, -g.x, -g.y, STOOL_MM)] }];
  return [
    ...(flap ? [{ what: 'appliance' as const, rects: front(flap) }] : []),
    ...(CABINET.test(e.type) ? [e.type === 'dresser' ? { what: 'drawers' as const, rects: front(reach.drawerMm) } : { what: 'doors' as const, rects: front(Math.min(LEAF_MM, frontSize(e.type).acrossMm / 2)) }] : []),
    ...(need ? [{ what: 'stand' as const, rects: front(good) }] : []),
  ];
}

interface Ground {
  floor: readonly Rect[];
  solids: { id: string; r: Rect; heightMm: number }[];
}
function groundOf(f: Facts, r: RoomFacts): Ground {
  return {
    floor: r.finished?.rects ?? r.room.rects,
    solids: [
      ...r.furniture.filter((e) => !LIGHT.has(e.type) && !/^rug/.test(e.type)).map((e) => ({ id: e.id, r: entityRect(f.d, e)!, heightMm: FURNITURE_DEFS[e.type].heightMm })),
      ...Object.values(f.d.entities).flatMap((e) => (e.kind === 'wall' && e.levelId === r.room.levelId ? [{ id: e.id, r: wallObstacle(e, 0), heightMm: Infinity }] : [])),
    ],
  };
}
/** what of a rectangle is no free floor */
function taken(g: Ground, q: Rect, id: string): number {
  const inside = g.floor.flatMap((p) => { const c = { minX: Math.max(p.minX, q.minX), maxX: Math.min(p.maxX, q.maxX), minY: Math.max(p.minY, q.minY), maxY: Math.min(p.maxY, q.maxY) }; return c.maxX > c.minX && c.maxY > c.minY ? [c] : []; });
  const under = g.solids.filter((s) => s.id !== id).flatMap((s) => inside.flatMap((p) => { const c = { minX: Math.max(p.minX, s.r.minX), maxX: Math.min(p.maxX, s.r.maxX), minY: Math.max(p.minY, s.r.minY), maxY: Math.min(p.maxY, s.r.maxY) }; return c.maxX > c.minX && c.maxY > c.minY ? [c] : []; }));
  return Math.max(0, size(q) - unionArea(inside) + (under.length ? unionArea(under) : 0));
}

export interface WindowReach {
  o: OpeningEntity;
  room: RoomFacts;
  /** the nearest place to stand from which it can be opened; null: none */
  stand: Rect | null;
  /** what stands before it */
  ids: string[];
}
/** For each window, whether one can stand near enough to open it: beside a bed, or before a counter. */
export function windowReach(f: Facts): WindowReach[] {
  const grounds = new Map<RoomFacts, Ground>();
  const seen = (o: OpeningFacts): WindowReach[] => {
    if (OPENING_DEFS[o.o.type].kind !== 'window') return [];
    const room = f.rooms.find((r) => r.room === (o.a ?? o.b));
    const p = room && openingPlacement(o.o, openingHost(f.d, o.o));
    if (!room || !p) return [];
    const g = grounds.get(room) ?? grounds.set(room, groundOf(f, room)).get(room)!;
    // into the room, from the face of the finished wall
    const inward: Pt = o.a ? p.normal : { x: -p.normal.x, y: -p.normal.y };
    const along = p.dir;
    const spot = (t: number, deep: number): Rect => {
      const c = { x: p.center.x + along.x * t + inward.x * (deep + STAND_MM / 2), y: p.center.y + along.y * t + inward.y * (deep + STAND_MM / 2) };
      return { minX: c.x - STAND_MM / 2, maxX: c.x + STAND_MM / 2, minY: c.y - STAND_MM / 2, maxY: c.y + STAND_MM / 2 };
    };
    // the inside face: where the floor of the room begins
    let face = 0;
    while (face < 600 && !g.floor.some((q) => { const c = { x: p.center.x + inward.x * (face + 5), y: p.center.y + inward.y * (face + 5) }; return c.x >= q.minX && c.x <= q.maxX && c.y >= q.minY && c.y <= q.maxY; })) face += 10;
    const most = o.o.widthMm / 2 + ASIDE_MM;
    const steps = [0];
    for (let t = 100; t <= most; t += 100) steps.push(t, -t);
    for (let deep = 0; deep <= reachOf(f.d).windowMm; deep += 60) for (const t of steps) {
      const q = spot(t, face + deep);
      if (taken(g, q, '') < 3000) return [{ o: o.o, room, stand: q, ids: [] }];
    }
    const before = spot(0, face);
    const wide: Rect = along.x ? { ...before, minX: p.center.x - most, maxX: p.center.x + most } : { ...before, minY: p.center.y - most, maxY: p.center.y + most };
    return [{ o: o.o, room, stand: null, ids: g.solids.filter((s) => f.d.entities[s.id]?.kind === 'furniture' && intersectionArea(s.r, wide) > 10_000).map((s) => s.id) }];
  };
  return f.openings.flatMap(seen);
}

/** Everything in the home that needs floor to be used, one area for each kind of use of each thing. */
export function operatingAreas(f: Facts): OperatingArea[] {
  const out: OperatingArea[] = [];
  const grounds = new Map(f.rooms.map((r) => [r, groundOf(f, r)]));
  const add = (id: string, what: Operation, room: RoomFacts, rects: Rect[]) => {
    const g = grounds.get(room)!;
    out.push({ id, what, levelId: room.room.levelId, room, rects, blockedMm2: rects.reduce((n, q) => n + taken(g, q, id), 0) });
  };
  for (const r of f.rooms) for (const e of r.furniture) {
    const g = grounds.get(r)!;
    for (const w of wantedBy(f.d, e, entityRect(f.d, e)!)) add(e.id, w.what, r, w.oneOf ? [[...w.rects].sort((a, b) => taken(g, a, e.id) - taken(g, b, e.id))[0]!] : w.rects);
  }
  for (const o of f.openings) for (const l of leaves(f.d, o.o)) {
    // of the full circle round the hinge, the quarter the leaf moves over
    const m = { x: (l.box.minX + l.box.maxX) / 2, y: (l.box.minY + l.box.maxY) / 2 };
    const quarter = [{ ...l.box, maxX: m.x, maxY: m.y }, { ...l.box, minX: m.x, maxY: m.y }, { ...l.box, maxX: m.x, minY: m.y }, { ...l.box, minX: m.x, minY: m.y }].find((q) => l.on({ x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 }));
    const room = quarter && f.rooms.find((r) => r.room.levelId === o.o.levelId && r.room.rects.some((q) => intersectionArea(q, quarter) > size(quarter) / 2));
    if (quarter && room) add(o.o.id, 'swing', room, [quarter]);
  }
  for (const w of windowReach(f)) if (w.stand) add(w.o.id, 'window', w.room, [w.stand]);
  return out;
}

/** Free floor that is kept free to use things, each part of it once, mm². */
export function operatingFloor(f: Facts, areas: readonly OperatingArea[], levelId: string | null = null): number {
  return f.rooms.reduce((n, r) => {
    if (levelId !== null && r.room.levelId !== levelId) return n;
    const floor = r.finished?.rects ?? r.room.rects;
    const clip = (q: Rect) => floor.flatMap((p) => { const c = { minX: Math.max(p.minX, q.minX), maxX: Math.min(p.maxX, q.maxX), minY: Math.max(p.minY, q.minY), maxY: Math.min(p.maxY, q.maxY) }; return c.maxX > c.minX && c.maxY > c.minY ? [c] : []; });
    const used = areas.filter((a) => a.room === r).flatMap((a) => a.rects.flatMap(clip));
    if (!used.length) return n;
    const things = r.furniture.flatMap((e) => clip(entityRect(f.d, e)!));
    // the union of both, less the things: free floor only
    return n + unionArea([...used, ...things]) - (things.length ? unionArea(things) : 0);
  }, 0);
}
