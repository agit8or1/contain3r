/**
 * A way in without steps (directive R2 2026-12-27, section 26): the ramps drawn outdoors, measured against the
 * height of the floor above the ground as entered at the building site, and places where one could go. Planning
 * measures from the 2010 ADA Standards, which a private house does not have to follow. The structure of a ramp,
 * its handrails, its surface and the fall of the ground along it are not looked at.
 */
import { OUTDOOR_DEFS, stairUp, type Design, type OutdoorEntity, type Rotation } from '@contain3r/model/v4';
import { entityRect, type Rect } from '@contain3r/geometry';
import type { Facts, OpeningFacts } from './facts.js';

const IN = 25.4;
export const RAMP = {
  /** length for each unit it rises (405.2: not steeper than 1:12) */
  run: 12,
  /** clear width (405.5) */
  widthMm: 36 * IN,
  /** the most one run may rise (405.6) */
  riseMm: 30 * IN,
  /** level landing at its ends (405.7.3) */
  landingMm: 60 * IN,
  /** a sill may be this high (404.2.5) */
  sillMm: 0.5 * IN,
  /** above this rise it needs handrails on both sides (405.8) */
  railMm: 6 * IN,
} as const;

/** The finished floor above the ground, by the elevations entered; null while one of them is missing. */
export function floorAboveGround(d: Design): number | null {
  const at = (id: 'floorFt' | 'gradeFt') => (typeof d.conditions?.[id]?.value === 'number' ? (d.conditions[id]!.value as number) : null);
  const [floor, grade] = [at('floorFt'), at('gradeFt')];
  return floor === null || grade === null ? null : Math.round((floor - grade) * 3048) / 10;
}

type Dir = { x: number; y: number };
/** a rectangle from the edge of another in a direction, `long` that way and `wide` across, its middle at `mid` across */
function ahead(edge: number, dir: Dir, mid: number, long: number, wide: number): Rect {
  const [a, b] = [edge, edge + (dir.x + dir.y) * long].sort((p, q) => p - q) as [number, number];
  return dir.x ? { minX: a, maxX: b, minY: mid - wide / 2, maxY: mid + wide / 2 } : { minX: mid - wide / 2, maxX: mid + wide / 2, minY: a, maxY: b };
}
const edgeOf = (r: Rect, dir: Dir) => (dir.x > 0 ? r.maxX : dir.x < 0 ? r.minX : dir.y > 0 ? r.maxY : r.minY);
const midOf = (r: Rect, dir: Dir) => (dir.x ? (r.minY + r.maxY) / 2 : (r.minX + r.maxX) / 2);
const across = (r: Rect, dir: Dir): [number, number] => (dir.x ? [r.minY, r.maxY] : [r.minX, r.maxX]);
const meet = (a: Rect, b: Rect) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 5 && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 5;
const holds = (r: Rect, p: Dir, by = 0) => p.x >= r.minX - by && p.x <= r.maxX + by && p.y >= r.minY - by && p.y <= r.maxY + by;
const back = (u: Dir): Dir => ({ x: -u.x || 0, y: -u.y || 0 });

export interface RampFacts {
  e: OutdoorEntity;
  runMm: number;
  widthMm: number;
  /** the outside doors its top leads to, straight or over a landing */
  doors: OpeningFacts[];
  /** level floor at its top in the direction it rises; 0: it ends at the door itself */
  landingMm: number;
  /** what stands on its last piece of ground */
  before: string[];
}

const ground = (d: Design) => d.levels[0]?.id;
const waysIn = (d: Design, f: Facts) => f.openings.filter((o) => o.outside && o.passage && o.o.levelId === ground(d));
/** decks and porches lie level with the floor; a patio lies on the ground */
const landings = (d: Design) =>
  Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && (e.type === 'deck' || e.type === 'porch') && e.levelId === ground(d) ? [{ e, rect: entityRect(d, e)! }] : []));
/** what a ramp cannot go through: all that stands on the ground floor's level, except what lies flat on the ground or hangs above */
const solids = (d: Design) =>
  Object.values(d.entities).flatMap((e) => {
    if (e.levelId !== ground(d) || e.kind === 'opening' || e.kind === 'device' || e.kind === 'join') return [];
    if (e.kind === 'outdoor' && (OUTDOOR_DEFS[e.type].kind === 'roof' || OUTDOOR_DEFS[e.type].site === 'paving' || e.type === 'patio')) return [];
    const r = entityRect(d, e);
    if (!r) return [];
    // the outline of a wall goes on past its ends by half its thickness: at an inner wall that is through the steel
    if (e.kind !== 'wall') return [{ id: e.id, rect: r }];
    const [by, along] = [e.thicknessMm / 2, Math.abs(e.x2 - e.x1) >= Math.abs(e.y2 - e.y1)];
    return [{ id: e.id, rect: along ? { ...r, minX: r.minX + by, maxX: r.maxX - by } : { ...r, minY: r.minY + by, maxY: r.maxY - by } }];
  });

export function ramps(d: Design, f: Facts): RampFacts[] {
  const mine = Object.values(d.entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'ramp' && e.levelId === ground(d));
  if (!mine.length) return [];
  const doors = waysIn(d, f);
  const floors = landings(d);
  const things = solids(d);
  return mine.sort((a, b) => a.id.localeCompare(b.id)).map((e) => {
    const r = entityRect(d, e)!;
    const up = stairUp(e.rot);
    const top = edgeOf(r, up);
    const [lo, hi] = across(r, up);
    const at = floors.filter((q) => {
      const [a, b] = across(q.rect, up);
      return a <= lo + 20 && b >= hi - 20 && meet(q.rect, ahead(top, up, midOf(r, up), 60, hi - lo));
    });
    const over = at.map((q) => ({ mm: Math.abs(edgeOf(q.rect, up) - top), doors: doors.filter((o) => o.beyond && holds(q.rect, o.beyond, 100)) })).sort((a, b) => b.doors.length - a.doors.length || b.mm - a.mm)[0];
    const straight = doors.filter((o) => holds(ahead(top, up, midOf(r, up), 500, hi - lo), o.at));
    const foot = ahead(edgeOf(r, back(up)), back(up), midOf(r, up), RAMP.landingMm, hi - lo);
    return { e, runMm: e.depthMm, widthMm: e.widthMm, doors: over?.doors.length ? over.doors : straight, landingMm: over?.doors.length ? over.mm : 0, before: things.filter((t) => t.id !== e.id && meet(t.rect, foot)).map((t) => t.id) };
  });
}

export interface RampPlace {
  door: OpeningFacts;
  ramp: OutdoorEntity;
  /** a new level landing before the door; null: a deck or porch that is there serves */
  landing: OutdoorEntity | null;
  score: number;
}
const rotUp = (u: Dir): Rotation => (u.y > 0 ? 0 : u.x > 0 ? 90 : u.y < 0 ? 180 : 270);
const outdoor = (id: string, type: 'ramp' | 'deck', levelId: string, r: Rect, rot: Rotation): OutdoorEntity => {
  const [w, h] = [r.maxX - r.minX, r.maxY - r.minY];
  const turned = rot === 90 || rot === 270;
  return { id, levelId, kind: 'outdoor', type, cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, rot, widthMm: turned ? h : w, depthMm: turned ? w : h };
};
/** Places for a ramp of one run up to an outside door, nearest to what is drawn first. Nothing it would stand in, or before another door. */
export function rampPlaces(d: Design, f: Facts): RampPlace[] {
  const rise = floorAboveGround(d);
  const L = ground(d);
  if (rise === null || !L || rise <= RAMP.sillMm || rise > RAMP.riseMm) return [];
  // whole inches, never less than is needed
  const long = Math.ceil((rise * RAMP.run) / IN - 1e-6) * IN;
  const wide = OUTDOOR_DEFS.ramp.widthMm;
  const doors = waysIn(d, f).filter((o) => o.beyond && o.o.hostId !== null);
  const things = solids(d);
  const out: RampPlace[] = [];
  const id = (what: string, door: string) => { let k = `${what}-${door}`; while (d.entities[k]) k += 'x'; return k; };
  for (const [n, door] of doors.entries()) {
    const [dx, dy] = [door.beyond!.x - door.at.x, door.beyond!.y - door.at.y];
    const from: Dir = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    const there = landings(d).filter((q) => holds(q.rect, door.beyond!, 100));
    const host = d.entities[door.o.hostId!];
    const face = host && entityRect(d, host);
    const wider = Math.max(RAMP.landingMm, door.o.widthMm + 300);
    const made = !there.length && face ? [{ id: null as string | null, rect: ahead(edgeOf(face, from), from, from.x ? door.at.y : door.at.x, RAMP.landingMm, wider) }] : [];
    const others = doors.filter((o) => o !== door).map((o) => ({ x: o.beyond!.x, y: o.beyond!.y }));
    for (const land of [...there.map((q) => ({ id: q.e.id as string | null, rect: q.rect })), ...made]) {
      const clear = (r: Rect) => !things.some((t) => t.id !== land.id && meet(t.rect, r)) && !others.some((p) => holds(r, p, 450));
      if (!land.id && !clear(land.rect)) continue;
      for (const out1 of [from, { x: from.y, y: from.x }, back({ x: from.y, y: from.x })]) {
        const up = back(out1);
        const [lo, hi] = across(land.rect, up);
        const deep = Math.abs(edgeOf(land.rect, up) - edgeOf(land.rect, out1));
        if (deep + 0.5 < RAMP.landingMm || hi - lo + 0.5 < wide) continue;
        const door0 = up.x ? door.at.y : door.at.x;
        const middle = Math.min(hi - wide / 2, Math.max(lo + wide / 2, door0));
        const ramp = [middle, lo + wide / 2, hi - wide / 2]
          .map((mid) => ({ mid, rect: ahead(edgeOf(land.rect, out1), out1, mid, long, wide), all: ahead(edgeOf(land.rect, out1), out1, mid, long + RAMP.landingMm, wide) }))
          .find((q) => clear(q.all));
        if (!ramp) continue;
        out.push({
          door,
          ramp: outdoor(id('ramp', door.o.id), 'ramp', L, ramp.rect, rotUp(up)),
          landing: land.id ? null : outdoor(id('landing', door.o.id), 'deck', L, land.rect, 0),
          score: n * 100 + (land.id ? 0 : 2000) + (out1 === from ? 0 : 300) + Math.abs(ramp.mid - door0) / 10,
        });
      }
    }
  }
  return out.sort((a, b) => a.score - b.score || a.ramp.id.localeCompare(b.ramp.id) || a.ramp.rot - b.ramp.rot);
}

/** The same ramp long enough for its rise, its top where it is; null when something is in the way. */
export function longer(d: Design, r: RampFacts, rise: number): OutdoorEntity | null {
  const depthMm = Math.ceil((rise * RAMP.run) / IN - 1e-6) * IN;
  const up = stairUp(r.e.rot);
  const by = (depthMm - r.runMm) / 2;
  const next = { ...r.e, depthMm, cx: r.e.cx - up.x * by, cy: r.e.cy - up.y * by };
  const rect = entityRect(d, next)!;
  const all = ahead(edgeOf(rect, up), back(up), midOf(rect, up), depthMm + RAMP.landingMm, r.widthMm);
  const now = new Set(r.before);
  return solids(d).some((t) => t.id !== r.e.id && !now.has(t.id) && meet(t.rect, all)) || solids(d).some((t) => now.has(t.id) && meet(t.rect, rect)) ? null : next;
}
