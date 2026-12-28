/**
 * Can a large thing be carried from outdoors to where it stands (directive R2 2026-12-27, section 22)? It is
 * moved as a stiff box over the plan, turning as it goes, between the walls, linings and frames that are drawn.
 * Leaves of hinged doors count as lifted off, loose furniture as moved aside. Pure; plan geometry of one floor:
 * out to the open ground, or on an upper floor to the head of a flight. The flight itself is looked at elsewhere;
 * slopes and lifting over things are not, and are said not to be.
 */
import { OUTDOOR_DEFS, doorOperation, frontSize, furnitureFront, levelElevationsMm, type Design } from '@contain3r/model/v4';
import { containerRect, entityRect, type Rect } from '@contain3r/geometry';
import { allDoors } from './sense.js';
import { buildCollisionWorld, onBox, type Collider } from './walk.js';

/** one way of carrying a thing: its outline on the floor and its height, with room for hands not counted */
export interface Carry {
  longMm: number;
  shortMm: number;
  tallMm: number;
}
/** what may be taken as not there yet: nothing; built-in furniture; the walls inside as well */
export type Stage = 'finished' | 'before-fittings' | 'before-walls';
/** yes: it passes, with room for the grid (about 90 mm). tight: too close to tell from the drawing. no: not in one piece this way */
export type Fit = 'yes' | 'tight' | 'no';

/** fine enough to tell a 30 in thing from a 36 in door with its casing */
const CELL = 25;
const TURNS = 24;
const STEP = Math.PI / TURNS;
/** carried this far above the finished floor, over sills and thresholds */
const LIFT_MM = 25;
/** built in, or fixed to pipes: not moved aside for a delivery */
const BUILT_IN = /^(counter|island|sink|vanity|toilet|shower|bathtub|tub|closet|pantry|sauna)/i;
const SOLID = new Set(['container', 'frame', 'lining', 'trim', 'window', 'wall', 'stair', 'furniture', 'door']);

interface Raster {
  w: number;
  h: number;
  x0: number;
  z0: number;
  /** 1: something is there */
  bits: Uint8Array;
  /** distance to the nearest thing, cells (never more than it is) */
  far: Float32Array;
}
export interface Deliveries {
  fit(target: Rect & { id: string }, carry: Carry, stage: Stage): Fit;
}

/** The head of a flight that comes up to a floor: the middle of its last edge, the way it rises, its size, and its outline. */
export interface FlightHead {
  at: { x: number; y: number };
  up: { x: number; y: number };
  runMm: number;
  wideMm: number;
  rect: Rect;
}
/** The deliveries of one floor: out to the ground outside it, or to the head of a flight, with the long side in line with it. */
export function deliveries(d: Design, levelId: string, to?: FlightHead): Deliveries {
  const world = buildCollisionWorld(d, { openDoors: allDoors(d) });
  // the floor things stand on, with its finish
  const stands = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && e.levelId === levelId ? world.colliders(e.id).map((c) => c.y0) : []));
  const z = stands.length ? Math.max(...stands) : (levelElevationsMm(d)[d.levels.findIndex((l) => l.id === levelId)] ?? 0);
  // above the ground there is floor only in containers and on decks; the flight comes up through an opening
  const floor = !to ? [] : Object.values(d.entities).flatMap((e) => (e.levelId !== levelId ? [] : e.kind === 'container' ? [containerRect(e)] : e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' ? [entityRect(d, e)!] : []));
  const boxes = [...Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === levelId ? [containerRect(e)] : [])), ...floor, ...(to ? [to.rect] : [])];
  const margin = 3000;
  const area: Rect = { minX: Math.min(...boxes.map((r) => r.minX)) - margin, maxX: Math.max(...boxes.map((r) => r.maxX)) + margin, minY: Math.min(...boxes.map((r) => r.minY)) - margin, maxY: Math.max(...boxes.map((r) => r.maxY)) + margin };
  const solids: { c: Collider; kind: 'shell' | 'wall' | 'fitting' }[] = [];
  for (const id of world.entityIds()) {
    const e = d.entities[id]!;
    if (e.kind === 'furniture' && !BUILT_IN.test(e.type)) continue;
    if (e.kind === 'outdoor' && e.type !== 'stairsInterior') continue;
    const inWall = e.kind === 'wall' || (e.kind === 'opening' && !!e.hostId && d.entities[e.hostId]?.kind === 'wall');
    const hinged = e.kind === 'opening' && ['swing', 'double-swing'].includes(doorOperation(e.type) ?? '');
    for (const c of world.colliders(id)) if (SOLID.has(c.bucket) && !(hinged && c.bucket === 'door')) solids.push({ c, kind: e.kind === 'furniture' ? 'fitting' : inWall ? 'wall' : 'shell' });
  }

  const inside = (r: Rect, x: number, y: number, by = 0) => x >= r.minX - by && x <= r.maxX + by && y >= r.minY - by && y <= r.maxY + by;

  const rasters = new Map<string, Raster>();
  const raster = (tallMm: number, stage: Stage, strict: boolean, own: string | null): Raster => {
    const key = `${tallMm}|${stage}|${strict}|${own ?? ''}`;
    const had = rasters.get(key);
    if (had) return had;
    const w = Math.ceil((area.maxX - area.minX) / CELL);
    const h = Math.ceil((area.maxY - area.minY) / CELL);
    const bits = new Uint8Array(w * h);
    for (const { c, kind } of solids) {
      if (c.entityId === own || (kind === 'fitting' && stage !== 'finished') || (kind === 'wall' && stage === 'before-walls')) continue;
      if (c.y0 >= z + LIFT_MM + tallMm || c.y1 <= z + LIFT_MM) continue;
      // strict: any cell it touches; else only cells whose middle it covers
      const r = strict ? CELL * 0.71 : 1;
      for (let j = Math.max(0, Math.floor((c.minZ - r - area.minY) / CELL)); j < Math.min(h, Math.ceil((c.maxZ + r - area.minY) / CELL)); j++)
        for (let i = Math.max(0, Math.floor((c.minX - r - area.minX) / CELL)); i < Math.min(w, Math.ceil((c.maxX + r - area.minX) / CELL)); i++) if (!bits[j * w + i] && onBox(c, area.minX + (i + 0.5) * CELL, area.minY + (j + 0.5) * CELL, r)) bits[j * w + i] = 1;
    }
    if (to)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const [x, y] = [area.minX + (i + 0.5) * CELL, area.minY + (j + 0.5) * CELL];
          // strict: nothing is held over the opening; else it may be, on its way to the first step
          if (!floor.some((r) => inside(r, x, y, 30)) || (strict && inside(to.rect, x, y))) bits[j * w + i] = 1;
        }
    // chamfer distance, made short enough never to overstate
    const far = new Float32Array(w * h).fill(1e6);
    for (let k = 0; k < far.length; k++) if (bits[k]) far[k] = 0;
    const relax = (k: number, i: number, j: number, di: number, dj: number, cost: number) => {
      if (i + di < 0 || i + di >= w || j + dj < 0 || j + dj >= h) return;
      const v = far[k + dj * w + di]! + cost;
      if (v < far[k]!) far[k] = v;
    };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; relax(k, i, j, -1, 0, 1); relax(k, i, j, 0, -1, 1); relax(k, i, j, -1, -1, Math.SQRT2); relax(k, i, j, 1, -1, Math.SQRT2); }
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; relax(k, i, j, 1, 0, 1); relax(k, i, j, 0, 1, 1); relax(k, i, j, 1, 1, Math.SQRT2); relax(k, i, j, -1, 1, Math.SQRT2); }
    for (let k = 0; k < far.length; k++) far[k] = far[k]! / 1.083 - 1;
    const out = { w, h, x0: area.minX, z0: area.minY, bits, far };
    rasters.set(key, out);
    return out;
  };

  /** steps to open ground for a round thing as wide as the box is narrow; -1: not even that gets out */
  const ways = new Map<Raster, Map<string, Int32Array>>();
  /** the cells its middle has to come to at the head of the flight. strict: all of it is past the last edge; else it is about to tip over it */
  const heads = (r: Raster, long: number, short: number, strict: boolean): number[] => {
    if (!to) return [];
    const aside = (to.wideMm - short) / 2;
    const [from, till] = strict ? [long / 2 + CELL, long / 2 + 3 * CELL] : [-Math.min(long, to.runMm) / 2, long / 2 + 3 * CELL];
    const out: number[] = [];
    for (let k = 0; k < r.w * r.h; k++) {
      const [x, y] = [r.x0 + ((k % r.w) + 0.5) * CELL - to.at.x, r.z0 + (Math.floor(k / r.w) + 0.5) * CELL - to.at.y];
      const [on, off] = [x * to.up.x + y * to.up.y, Math.abs(x * to.up.y - y * to.up.x)];
      if (on >= from && on <= till && off <= aside + (strict ? 0 : CELL)) out.push(k);
    }
    return out;
  };
  const wayOut = (r: Raster, long: number, short: number, strict: boolean): Int32Array => {
    const byWidth = ways.get(r) ?? ways.set(r, new Map()).get(r)!;
    const key = to ? `${long}|${short}` : `${short}`;
    const had = byWidth.get(key);
    if (had) return had;
    const { w, h, far } = r;
    const least = short / 2 / CELL - 1.5;
    const steps = new Int32Array(w * h).fill(-1);
    const queue = new Int32Array(w * h);
    let [head, tail] = [0, 0];
    const add = (k: number, n: number) => { if (steps[k] === -1 && far[k]! >= least) { steps[k] = n; queue[tail++] = k; } };
    if (to) for (const k of heads(r, long, short, strict)) add(k, 0);
    else add(0, 0);
    while (head < tail) {
      const k = queue[head++]!;
      const i = k % w;
      const n = steps[k]! + 1;
      if (i > 0) add(k - 1, n);
      if (i < w - 1) add(k + 1, n);
      if (k >= w) add(k - w, n);
      if (k < w * (h - 1)) add(k + w, n);
    }
    byWidth.set(key, steps);
    return steps;
  };
  /** From where it stands to open ground: a way out is a way in. The turn and place nearest the way out is tried first. */
  // places joined to one another share their answer: like things are asked about one after another
  const known: { key: string; seen: Uint8Array; out: boolean }[] = [];
  const leaves = (key: string, r: Raster, long: number, short: number, starts: readonly number[], strict: boolean): boolean => {
    const { w, h, bits, far } = r;
    const out = wayOut(r, long, short, strict);
    const [hl, hs] = [long / 2 / CELL, short / 2 / CELL];
    const around = Math.hypot(hl, hs);
    // the rim, points no further apart than a cell, for every half turn: nothing gets inside but over the rim
    const shapes = Array.from({ length: 2 * TURNS }, (_, t) => {
      const a = (t * STEP) / 2;
      const [nu, nv] = [Math.max(1, Math.ceil(2 * hl)), Math.max(1, Math.ceil(2 * hs))];
      const rim: [number, number][] = [[0, 0]];
      for (let u = 0; u <= nu; u++) rim.push([-hl + (2 * hl * u) / nu, -hs], [-hl + (2 * hl * u) / nu, hs]);
      for (let v = 1; v < nv; v++) rim.push([-hl, -hs + (2 * hs * v) / nv], [hl, -hs + (2 * hs * v) / nv]);
      return rim.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as const);
    });
    const free = (i: number, j: number, t: number) => {
      const f = far[j * w + i]!;
      if (f >= around) return true;
      if (f < hs - 1.5) return false;
      for (const [x, y] of shapes[t]!) {
        const [a, b] = [Math.floor(i + 0.5 + x), Math.floor(j + 0.5 + y)];
        if (a >= 0 && a < w && b >= 0 && b < h && bits[b * w + a]) return false;
      }
      return true;
    };
    const begin: number[] = [];
    for (const c of starts) if (out[c]! >= 0) for (let t = 0; t < TURNS; t++) if (free(c % w, Math.floor(c / w), 2 * t)) begin.push(c * TURNS + t);
    if (!begin.length) return false;
    const same = known.filter((q) => q.key === key);
    if (begin.some((k) => same.some((q) => q.out && q.seen[k]))) return true;
    if (begin.every((k) => same.some((q) => !q.out && q.seen[k]))) return false;
    const seen = new Uint8Array(w * h * TURNS);
    const done = (out: boolean) => {
      known.push({ key, seen, out });
      if (known.length > 4) known.shift();
      return out;
    };
    const lists: number[][] = [];
    let low = 0;
    const push = (c: number, t: number) => {
      const k = c * TURNS + t;
      if (seen[k] || out[c]! < 0) return;
      seen[k] = 1;
      (lists[out[c]!] ??= []).push(k);
      low = Math.min(low, out[c]!);
    };
    for (const k of begin) push(Math.floor(k / TURNS), k % TURNS);
    for (low = 0; low < lists.length; ) {
      const k = lists[low]?.pop();
      if (k === undefined) {
        low++;
        continue;
      }
      const t = k % TURNS;
      const c = (k - t) / TURNS;
      const i = c % w;
      const j = (c - i) / w;
      // outside the outline of the home, with room to turn
      if (to ? out[c] === 0 && t === (to.up.x ? 0 : TURNS / 2) : out[c]! < 10) return done(true);
      if (i > 0 && !seen[k - TURNS] && free(i - 1, j, 2 * t)) push(c - 1, t);
      if (i < w - 1 && !seen[k + TURNS] && free(i + 1, j, 2 * t)) push(c + 1, t);
      if (j > 0 && !seen[k - w * TURNS] && free(i, j - 1, 2 * t)) push(c - w, t);
      if (j < h - 1 && !seen[k + w * TURNS] && free(i, j + 1, 2 * t)) push(c + w, t);
      for (const s of [1, -1]) {
        const u = (t + s + TURNS) % TURNS;
        if (!seen[c * TURNS + u] && free(i, j, (2 * t + s + 2 * TURNS) % (2 * TURNS)) && free(i, j, 2 * u)) push(c, u);
      }
    }
    return done(false);
  };
  const can = (target: Rect & { id: string }, carry: Carry, stage: Stage, strict: boolean) => {
    // a built-in thing is not in its own way
    const own = BUILT_IN.test(String((d.entities[target.id] as { type?: string } | undefined)?.type ?? '')) ? target.id : null;
    const r = raster(carry.tallMm, stage, strict, own);
    const [ci, cj] = [Math.floor(((target.minX + target.maxX) / 2 - r.x0) / CELL), Math.floor(((target.minY + target.maxY) / 2 - r.z0) / CELL)];
    // from its place, or as near as leaves only setting it down
    const near = Math.round(400 / CELL);
    const starts: number[] = [];
    for (let j = Math.max(0, cj - near); j <= Math.min(r.h - 1, cj + near); j++) for (let i = Math.max(0, ci - near); i <= Math.min(r.w - 1, ci + near); i++) starts.push(j * r.w + i);
    // or slid forward out of its place between others
    const e = d.entities[target.id];
    if (e?.kind === 'furniture') {
      const f = furnitureFront(e.type, e.rot);
      for (let n = near; n <= (frontSize(e.type).deepMm + 100) / CELL; n++) for (let m = -2; m <= 2; m++) { const [i, j] = [ci + Math.round(f.x * n + f.y * m), cj + Math.round(f.y * n + f.x * m)]; if (i >= 0 && i < r.w && j >= 0 && j < r.h) starts.push(j * r.w + i); }
    }
    // the lenient pass takes the thing a cell smaller: what still does not fit then does not fit
    const less = strict ? 0 : CELL;
    return leaves(`${carry.tallMm}|${stage}|${strict}|${own ?? ''}|${carry.longMm}|${carry.shortMm}`, r, carry.longMm - less, carry.shortMm - less, starts, strict);
  };
  return { fit: (target, carry, stage) => (can(target, carry, stage, true) ? 'yes' : can(target, carry, stage, false) ? 'tight' : 'no') };
}
