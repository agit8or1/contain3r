/**
 * A way in without steps (directive R2 2026-12-27, section 26): the ramps drawn outdoors, measured against the
 * height of the floor above the ground as entered at the building site, and places where one could go. Planning
 * measures from the 2010 ADA Standards, which a private house does not have to follow. The structure of a ramp,
 * its handrails, its surface and the fall of the ground along it are not looked at.
 */
import { OUTDOOR_DEFS, type Design, type OutdoorEntity, type Rotation } from '@contain3r/model/v4';
import { across, ahead, back, edgeOf, entityRect, envelope, meet, midOf, rampRuns, type Dir, type RampRun, type Rect } from '@contain3r/geometry';
import type { Facts, OpeningFacts } from './facts.js';

const IN = 25.4;
export const RAMP = {
  /** length for each unit it rises (405.2: not steeper than 1:12) */
  run: 12,
  /** clear width (405.5) */
  widthMm: 36 * IN,
  /** the most one run may rise (405.6) */
  riseMm: 30 * IN,
  /** level landing at its ends (405.7.3), and both ways where it turns (405.7.4) */
  landingMm: 60 * IN,
  /** a sill may be this high (404.2.5) */
  sillMm: 0.5 * IN,
  /** above this rise it needs handrails on both sides (405.8) */
  railMm: 6 * IN,
} as const;
/** a longer run than this rises no more: 30 in at 1 in 12 */
const RUN_MOST_MM = RAMP.riseMm * RAMP.run;
/** proposals have at most this many runs */
export const RUNS_MOST = 2;

/** The finished floor above the ground, by the elevations entered; null while one of them is missing. */
export function floorAboveGround(d: Design): number | null {
  const at = (id: 'floorFt' | 'gradeFt') => (typeof d.conditions?.[id]?.value === 'number' ? (d.conditions[id]!.value as number) : null);
  const [floor, grade] = [at('floorFt'), at('gradeFt')];
  return floor === null || grade === null ? null : Math.round((floor - grade) * 3048) / 10;
}

const holds = (r: Rect, p: Dir, by = 0) => p.x >= r.minX - by && p.x <= r.maxX + by && p.y >= r.minY - by && p.y <= r.maxY + by;

export interface RampFacts {
  /** its runs, the highest first */
  runs: RampRun[];
  /** what its length is good for: a run counts up to 30 ft, as it may rise 30 in at most */
  goodMm: number;
  /** the outside doors its top leads to, straight or over a landing */
  doors: OpeningFacts[];
  /** level floor at its top in the direction it rises; 0: it ends at the door itself */
  landingMm: number;
  /** landings between runs that are too small, with the least they are short of */
  tight: { id: string; run: string; mm: number }[];
  /** what stands on its last piece of ground */
  before: string[];
}

const ground = (d: Design) => d.levels[0]?.id;
const waysIn = (d: Design, f: Facts) => f.openings.filter((o) => o.outside && o.passage && o.o.levelId === ground(d));
/** decks and porches lie level with the floor; a patio lies on the ground, and a landing between two runs lower */
const landings = (d: Design) => {
  const lower = rampRuns(d).landings;
  return Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && (e.type === 'deck' || e.type === 'porch') && e.levelId === ground(d) && !lower.has(e.id) ? [{ e, rect: entityRect(d, e)! }] : []));
};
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
  const { ramps: all } = rampRuns(d);
  if (!all.length) return [];
  const doors = waysIn(d, f);
  const things = solids(d);
  return all.map((runs) => {
    const { rect: r, up, top } = runs[0]!;
    const edge = edgeOf(r, up);
    const [lo, hi] = across(r, up);
    const deck = top && entityRect(d, top)!;
    const over = deck ? doors.filter((o) => o.beyond && holds(deck, o.beyond, 100)) : [];
    const straight = doors.filter((o) => holds(ahead(edge, up, midOf(r, up), 500, hi - lo), o.at));
    const tight = runs.slice(1).flatMap((q, i) => {
      const land = entityRect(d, q.top!)!;
      const long = Math.abs(edgeOf(land, q.up) - edgeOf(q.rect, q.up));
      const [a, b] = across(land, q.up);
      const above = runs[i]!;
      const turns = above.up.x !== q.up.x || above.up.y !== q.up.y;
      const mm = turns ? Math.min(long, b - a) : long;
      return mm + 0.5 < RAMP.landingMm ? [{ id: q.top!.id, run: q.e.id, mm }] : [];
    });
    const last = runs.at(-1)!;
    const foot = ahead(edgeOf(last.rect, back(last.up)), back(last.up), midOf(last.rect, last.up), RAMP.landingMm, last.e.widthMm);
    const own = new Set(runs.map((q) => q.e.id));
    return {
      runs,
      goodMm: runs.reduce((s, q) => s + Math.min(q.e.depthMm, RUN_MOST_MM), 0),
      doors: over.length ? over : straight,
      landingMm: over.length ? Math.abs(edgeOf(deck!, up) - edge) : 0,
      tight,
      before: things.filter((t) => !own.has(t.id) && meet(t.rect, foot)).map((t) => t.id),
    };
  });
}

export interface OutdoorPlace {
  name: string;
  levelId: string;
  ids: string[];
  /** no door: nothing opens onto it; down: it lies lower than the floor, and no ramp leads there; court: so does a courtyard */
  why: 'no-door' | 'down' | 'court';
}
/**
 * Places outdoors that nobody on wheels gets to from inside. Decks, porches and balconies lie level with their
 * floor: a door has to open onto them, or onto one that touches them. Patios and courtyards lie on the ground:
 * without steps only where the floor is level with it, or down a ramp. Nothing is said of those while the
 * elevations are not entered.
 */
export function cutOffOutdoors(d: Design, f: Facts): OutdoorPlace[] {
  const out: OutdoorPlace[] = [];
  const base = ground(d);
  const between = rampRuns(d).landings;
  const down = ramps(d, f).filter((r) => r.doors.length);
  const feet = down.map((r) => { const { rect, up } = r.runs.at(-1)!; return ahead(edgeOf(rect, back(up)), back(up), midOf(rect, up), 300, 300); });
  const level: { rect: Rect; levelId: string; reached: boolean }[] = [];
  for (const l of d.levels) {
    const here = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.levelId === l.id && OUTDOOR_DEFS[e.type].kind === 'deck' && e.type !== 'patio' && e.type !== 'framedFloor' && !between.has(e.id) ? [{ e, rect: entityRect(d, e)! }] : []));
    const doors = f.openings.filter((o) => o.outside && o.passage && o.o.levelId === l.id && o.beyond);
    const reached = new Set(here.filter((q) => doors.some((o) => holds(q.rect, o.beyond!, 100))));
    for (let more = true; more; ) {
      more = false;
      for (const q of here) if (!reached.has(q) && [...reached].some((r) => meet({ minX: r.rect.minX - 50, maxX: r.rect.maxX + 50, minY: r.rect.minY - 50, maxY: r.rect.maxY + 50 }, q.rect))) { reached.add(q); more = true; }
    }
    for (const q of here) {
      level.push({ rect: q.rect, levelId: l.id, reached: reached.has(q) });
      if (!reached.has(q)) out.push({ name: OUTDOOR_DEFS[q.e.type].label.toLowerCase(), levelId: l.id, ids: [q.e.id], why: 'no-door' });
    }
  }
  const rise = floorAboveGround(d);
  if (!base || rise === null || Math.abs(rise) <= RAMP.sillMm) return out;
  if (!down.length) for (const e of Object.values(d.entities)) if (e.kind === 'outdoor' && e.type === 'patio' && e.levelId === base) out.push({ name: OUTDOOR_DEFS.patio.label.toLowerCase(), levelId: base, ids: [e.id], why: 'down' });
  for (const y of envelope(d, base).courtyards) {
    // a deck level with the floor and large enough to turn on is a way out into it
    const deck = level.some((q) => q.reached && q.levelId === base && y.rects.some((r) => Math.min(r.maxX, q.rect.maxX) - Math.max(r.minX, q.rect.minX) >= RAMP.landingMm && Math.min(r.maxY, q.rect.maxY) - Math.max(r.minY, q.rect.minY) >= RAMP.landingMm));
    if (!deck && !feet.some((r) => y.rects.some((q) => meet(r, q)))) out.push({ name: 'courtyard', levelId: base, ids: y.containerIds, why: 'court' });
  }
  return out;
}

export interface RampPlace {
  door: OpeningFacts;
  /** the highest first */
  runs: OutdoorEntity[];
  /** new level landings: before the door, unless a deck or porch that is there serves, and between runs */
  landings: OutdoorEntity[];
  /** the one before the door is new */
  newLanding: boolean;
  score: number;
}
const rotUp = (u: Dir): Rotation => (u.y > 0 ? 0 : u.x > 0 ? 90 : u.y < 0 ? 180 : 270);
const outdoor = (id: string, type: 'ramp' | 'deck', levelId: string, r: Rect, rot: Rotation): OutdoorEntity => {
  const [w, h] = [r.maxX - r.minX, r.maxY - r.minY];
  const turned = rot === 90 || rot === 270;
  return { id, levelId, kind: 'outdoor', type, cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, rot, widthMm: turned ? h : w, depthMm: turned ? w : h };
};
/** between two runs that lie side by side */
const BESIDE_MM = 150;

/**
 * Places for a ramp up to an outside door, nearest to what is drawn first: one straight run, and where none fits or
 * the floor is too high for one, two with a landing between them. Nothing it would stand in, or before another door.
 */
export function rampPlaces(d: Design, f: Facts): RampPlace[] {
  const rise = floorAboveGround(d);
  const L = ground(d);
  if (rise === null || !L || rise <= RAMP.sillMm || rise > RUNS_MOST * RAMP.riseMm) return [];
  // whole inches, never less than is needed
  const long = Math.ceil((rise * RAMP.run) / IN - 1e-6) * IN;
  const wide = OUTDOOR_DEFS.ramp.widthMm;
  const land0 = RAMP.landingMm;
  const doors = waysIn(d, f).filter((o) => o.beyond && o.o.hostId !== null);
  const things = solids(d);
  const id = (what: string, door: string) => { let k = `${what}-${door}`; while (d.entities[k]) k += 'x'; return k; };
  const search = (runs: 1 | 2): RampPlace[] => {
    const out: RampPlace[] = [];
    for (const [n, door] of doors.entries()) {
      const [dx, dy] = [door.beyond!.x - door.at.x, door.beyond!.y - door.at.y];
      const from: Dir = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
      const there = landings(d).filter((q) => holds(q.rect, door.beyond!, 100));
      const host = d.entities[door.o.hostId!];
      const face = host && entityRect(d, host);
      const wider = Math.max(land0, door.o.widthMm + 300);
      const made = !there.length && face ? [{ id: null as string | null, rect: ahead(edgeOf(face, from), from, from.x ? door.at.y : door.at.x, land0, wider) }] : [];
      const others = doors.filter((o) => o !== door).map((o) => ({ x: o.beyond!.x, y: o.beyond!.y }));
      for (const land of [...there.map((q) => ({ id: q.e.id as string | null, rect: q.rect })), ...made]) {
        const clear = (r: Rect) => !things.some((t) => t.id !== land.id && meet(t.rect, r)) && !others.some((p) => holds(r, p, 450));
        if (!land.id && !clear(land.rect)) continue;
        for (const out1 of [from, { x: from.y, y: from.x }, back({ x: from.y, y: from.x })]) {
          const [lo, hi] = across(land.rect, out1);
          const deep = Math.abs(edgeOf(land.rect, back(out1)) - edgeOf(land.rect, out1));
          if (deep + 0.5 < land0 || hi - lo + 0.5 < wide) continue;
          const door0 = out1.x ? door.at.y : door.at.x;
          const middle = Math.min(hi - wide / 2, Math.max(lo + wide / 2, door0));
          const edge = edgeOf(land.rect, out1);
          const give = (rs: OutdoorEntity[], between: OutdoorEntity[], mid: number, more: number) =>
            out.push({
              door,
              runs: rs,
              landings: [...(land.id ? [] : [outdoor(id('landing', door.o.id), 'deck', L, land.rect, 0)]), ...between],
              newLanding: !land.id,
              score: n * 100 + (land.id ? 0 : 2000) + (out1 === from ? 0 : 300) + Math.abs(mid - door0) / 10 + more,
            });
          const mids = [...new Set([middle, lo + wide / 2, hi - wide / 2])];
          if (runs === 1) {
            const mid = mids.find((m) => clear(ahead(edge, out1, m, long + land0, wide)));
            if (mid !== undefined) give([outdoor(id('ramp', door.o.id), 'ramp', L, ahead(edge, out1, mid, long, wide), rotUp(back(out1)))], [], mid, 0);
            continue;
          }
          // two runs: straight on, round a corner to either side, or back beside itself
          const side = { x: Math.abs(out1.y), y: Math.abs(out1.x) };
          for (const [t, turn] of [out1, side, back(side), back(out1), back(out1)].entries()) {
            const u = t > 2;
            const s = t === 4 ? -1 : 1;
            const best = [0.5, 1 / 3, 2 / 3]
              .flatMap((share) => mids.map((mid) => ({ mid, a: Math.ceil((long * share) / IN) * IN })))
              .flatMap(({ mid, a }) => {
                const b = Math.round((long - a) / IN) * IN;
                if (a > RUN_MOST_MM + 0.1 || b > RUN_MOST_MM + 0.1) return [];
                const first = ahead(edge, out1, mid, a, wide);
                const e1 = edgeOf(first, out1);
                const shift = u ? s * (wide + BESIDE_MM) : 0;
                const between = ahead(e1, out1, mid + shift / 2, land0, u ? 2 * wide + BESIDE_MM : land0);
                const e2 = u ? e1 : edgeOf(between, turn);
                const mid2 = u ? mid + shift : midOf(between, turn);
                const second = ahead(e2, turn, mid2, b, wide);
                const all = ahead(e2, turn, mid2, b + land0, wide);
                return clear(first) && clear(between) && clear(all) && ![land.rect, first].some((q) => meet(q, all)) ? [{ mid, first, between, second }] : [];
              })[0];
            if (!best) continue;
            give([outdoor(id('ramp', door.o.id), 'ramp', L, best.first, rotUp(back(out1))), outdoor(id('ramp-2', door.o.id), 'ramp', L, best.second, rotUp(back(turn)))], [outdoor(id('landing-2', door.o.id), 'deck', L, best.between, 0)], best.mid, t === 0 ? 0 : u ? 200 : 100);
          }
        }
      }
    }
    return out.sort((a, b) => a.score - b.score || a.runs[0]!.id.localeCompare(b.runs[0]!.id) || a.runs[0]!.rot - b.runs[0]!.rot);
  };
  const one = rise <= RAMP.riseMm ? search(1) : [];
  return one.length ? one : search(2);
}

/** The lowest run made long enough for the whole climb, its top where it is; null when something is in the way or it would rise too far. */
export function longer(d: Design, r: RampFacts, rise: number): OutdoorEntity | null {
  const last = r.runs.at(-1)!;
  const { e, up } = last;
  const depthMm = Math.ceil((e.depthMm + rise * RAMP.run - r.goodMm) / IN - 1e-6) * IN;
  if (depthMm > RUN_MOST_MM + 0.1) return null;
  const by = (depthMm - e.depthMm) / 2;
  const next = { ...e, depthMm, cx: e.cx - up.x * by, cy: e.cy - up.y * by };
  const rect = entityRect(d, next)!;
  const now = new Set(r.before);
  const all = ahead(edgeOf(rect, up), back(up), midOf(rect, up), depthMm + RAMP.landingMm, e.widthMm);
  const things = solids(d).filter((t) => t.id !== e.id);
  return things.some((t) => meet(t.rect, now.has(t.id) ? rect : all)) ? null : next;
}
