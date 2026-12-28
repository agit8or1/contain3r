/**
 * How the floor of one room is used (directive 2026-12-27, phase 5): activity zones around what stands in
 * it, halls, open floor, corners too narrow to use, and the floor under things. No wall is invented: the
 * parts of an open room are told apart by what stands there and by how wide the floor is.
 *
 * Exact: the room is cut along the real edges of its outline and of everything in it, never on a grid,
 * and the parts add up to the room.
 */
import { intersectionArea } from './analysis.js';
import type { Rect } from './footprint.js';

/** standing room that belongs to a thing: a planning figure, not a rule */
export const ZONE_REACH_MM = 900;
/** narrower than this is no passage (the same as narrowestMm) */
export const NO_PASSAGE_MM = 450;
/** floor up to the inside width of a container can be a hall, when it is at least twice as long as wide */
export const HALL_MAX_MM = 2400;
const HALL_MIN_AREA = 1.5e6;

export interface FloorItem<G extends string> {
  rect: Rect;
  /** what it is for; null: it only takes up floor (a planter) */
  use: G | null;
}
export interface FloorPart {
  rects: Rect[];
  areaMm2: number;
  bounds: Rect;
}
export interface FloorHall extends FloorPart {
  /** narrowest clear width in it, to walls and to things */
  widthMm: number;
  lengthMm: number;
}
export interface FloorUse<G extends string> {
  /** free floor and the things on it, by what it is for; one part for each place */
  zones: (FloorPart & { use: G })[];
  halls: FloorHall[];
  /** free floor that belongs to nothing and is no hall */
  openMm2: number;
  /** free floor less than NO_PASSAGE_MM wide that belongs to nothing */
  cornersMm2: number;
  /** where openMm2 and cornersMm2 are, one part for each place, the largest first */
  open: FloorPart[];
  corners: FloorPart[];
  /** floor under things that belong to no zone; zones, halls, openMm2, cornersMm2 and this add up to the room */
  otherMm2: number;
  /** floor under things, those in zones included */
  underMm2: number;
}

export function floorUse<G extends string>(room: readonly Rect[], items: readonly FloorItem<G>[], withHalls = true): FloorUse<G> {
  const lo = { x: Math.min(...room.map((r) => r.minX)), y: Math.min(...room.map((r) => r.minY)) };
  const hi = { x: Math.max(...room.map((r) => r.maxX)), y: Math.max(...room.map((r) => r.maxY)) };
  const things = items.filter((i) => room.some((r) => intersectionArea(r, i.rect) > 0));
  const wide = (r: Rect): Rect => ({ minX: r.minX - ZONE_REACH_MM, maxX: r.maxX + ZONE_REACH_MM, minY: r.minY - ZONE_REACH_MM, maxY: r.maxY + ZONE_REACH_MM });
  const edges = [...room, ...things.flatMap((i) => (i.use ? [i.rect, wide(i.rect)] : [i.rect]))];
  const cuts = (a: number, b: number, vs: number[]) => [...new Set(vs.filter((v) => v >= a && v <= b))].sort((p, q) => p - q);
  const xs = cuts(lo.x, hi.x, edges.flatMap((r) => [r.minX, r.maxX]));
  const ys = cuts(lo.y, hi.y, edges.flatMap((r) => [r.minY, r.maxY]));
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const at = (i: number, j: number) => i * ny + j;
  const mid = (i: number, j: number) => ({ x: (xs[i]! + xs[i + 1]!) / 2, y: (ys[j]! + ys[j + 1]!) / 2 });
  const cell = (i: number, j: number): Rect => ({ minX: xs[i]!, maxX: xs[i + 1]!, minY: ys[j]!, maxY: ys[j + 1]! });
  const n = Math.max(0, nx * ny);
  const floor = new Uint8Array(n); // 1 free, 2 under a thing
  // every edge is a cut, so a rectangle is a range of cells
  const [ix, iy] = [new Map(xs.map((v, i) => [v, i])), new Map(ys.map((v, i) => [v, i]))];
  const range = (r: Rect) => [r.minX <= lo.x ? 0 : (ix.get(r.minX) ?? nx), r.maxX >= hi.x ? nx : (ix.get(r.maxX) ?? 0), r.minY <= lo.y ? 0 : (iy.get(r.minY) ?? ny), r.maxY >= hi.y ? ny : (iy.get(r.maxY) ?? 0)] as const;
  const each = (r: Rect, f: (k: number, i: number, j: number) => void) => {
    const [a, b, c, e] = range(r);
    for (let i = a; i < b; i++) for (let j = c; j < e; j++) f(at(i, j), i, j);
  };
  for (const r of room) each(r, (k) => (floor[k] = 1));
  for (const t of things) each(t.rect, (k) => floor[k] && (floor[k] = 2));
  const next = (i: number, j: number) => ([[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const).filter(([a, b]) => a >= 0 && b >= 0 && a < nx && b < ny);

  /* zones: the floor in reach of a thing, connected to it inside the room; the nearest thing has it */
  const owner = new Int32Array(n).fill(-1);
  const near = new Float64Array(n).fill(Infinity);
  const seen = new Int32Array(n).fill(-1);
  things.forEach((t, k) => {
    if (!t.use) return;
    const [a, b, c, e] = range(wide(t.rect));
    const todo: number[] = [];
    const go = (i: number, j: number) => {
      const q = at(i, j);
      if (i < a || j < c || i >= b || j >= e || seen[q] === k || !floor[q]) return;
      seen[q] = k;
      todo.push(i, j);
    };
    each(t.rect, (_, i, j) => go(i, j));
    while (todo.length) {
      const y = todo.pop()!;
      const x = todo.pop()!;
      const p = mid(x, y);
      const gap = Math.hypot(Math.max(0, t.rect.minX - p.x, p.x - t.rect.maxX), Math.max(0, t.rect.minY - p.y, p.y - t.rect.maxY));
      const q = at(x, y);
      if (gap < near[q]!) [near[q], owner[q]] = [gap, k];
      go(x - 1, y);
      go(x + 1, y);
      go(x, y - 1);
      go(x, y + 1);
    }
  });

  /* the free lengths along x and y through a cell */
  const isFree = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && floor[at(i, j)] === 1;
  const runs = (i: number, j: number) => {
    let [a, b, c, e] = [i, i + 1, j, j + 1];
    while (isFree(a - 1, j)) a--;
    while (isFree(b, j)) b++;
    while (isFree(i, c - 1)) c--;
    while (isFree(i, e)) e++;
    return [xs[b]! - xs[a]!, ys[e]! - ys[c]!] as const;
  };
  const OPEN = 1;
  const HALL = 2;
  const CORNER = 3;
  const kind = new Uint8Array(n);
  const narrow = new Float64Array(n);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      if (floor[at(i, j)] !== 1 || owner[at(i, j)] !== -1) continue;
      const [w, h] = runs(i, j);
      const [short, long] = [Math.min(w, h), Math.max(w, h)];
      narrow[at(i, j)] = short;
      kind[at(i, j)] = short < NO_PASSAGE_MM ? CORNER : withHalls && short <= HALL_MAX_MM && long >= 2 * short ? HALL : OPEN;
    }

  const parts = (same: (k: number, first: number) => boolean, start: (k: number) => boolean) => {
    const seen = new Uint8Array(n);
    const out: [number, number][][] = [];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        if (seen[at(i, j)] || !start(at(i, j))) continue;
        const first = at(i, j);
        const found: [number, number][] = [[i, j]];
        seen[first] = 1;
        for (let q = 0; q < found.length; q++) for (const [a, b] of next(...found[q]!)) if (!seen[at(a, b)] && same(at(a, b), first)) {
              seen[at(a, b)] = 1;
              found.push([a, b]);
            }
        out.push(found);
      }
    return out;
  };
  const measure = (cells: readonly (readonly [number, number])[]): FloorPart => {
    // cells above each other joined into strips
    const rects: Rect[] = [];
    for (const [i, j] of [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      const last = rects.at(-1);
      const c = cell(i, j);
      if (last && last.minX === c.minX && last.maxY === c.minY) last.maxY = c.maxY;
      else rects.push(c);
    }
    return { rects, areaMm2: rects.reduce((t, r) => t + (r.maxX - r.minX) * (r.maxY - r.minY), 0), bounds: { minX: Math.min(...rects.map((r) => r.minX)), maxX: Math.max(...rects.map((r) => r.maxX)), minY: Math.min(...rects.map((r) => r.minY)), maxY: Math.max(...rects.map((r) => r.maxY)) } };
  };
  const long = (b: Rect) => Math.max(b.maxX - b.minX, b.maxY - b.minY);

  // where halls meet, the floor is as wide as long: it belongs to them when it is no larger than a hall is wide
  for (const p of parts((k) => kind[k] === OPEN, (k) => kind[k] === OPEN)) {
    const touches = new Set(p.flatMap(([i, j]) => next(i, j).filter(([a, b]) => kind[at(a, b)] === HALL).map(([a, b]) => at(a, b))));
    if (touches.size && long(measure(p).bounds) <= HALL_MAX_MM) for (const [i, j] of p) kind[at(i, j)] = HALL;
  }
  const halls: FloorHall[] = [];
  for (const p of parts((k) => kind[k] === HALL, (k) => kind[k] === HALL)) {
    const m = measure(p);
    const width = Math.min(...p.map(([i, j]) => narrow[at(i, j)]!));
    if (m.areaMm2 < HALL_MIN_AREA || long(m.bounds) < 2 * width) for (const [i, j] of p) kind[at(i, j)] = OPEN;
    else halls.push({ ...m, widthMm: width, lengthMm: long(m.bounds) });
  }
  const use = (k: number) => things[owner[k]!]?.use ?? null;
  const zones = parts((k, first) => use(k) !== null && use(k) === use(first), (k) => use(k) !== null).map((p) => ({ ...measure(p), use: use(at(...p[0]!))! }));
  const area = (f: (k: number) => boolean) => {
    let t = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (f(at(i, j))) t += (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!);
    return t;
  };
  const places = (what: number) => parts((k) => kind[k] === what, (k) => kind[k] === what).map(measure).sort((a, b) => b.areaMm2 - a.areaMm2);
  return { zones, open: places(OPEN), corners: places(CORNER), halls: halls.sort((a, b) => b.areaMm2 - a.areaMm2), openMm2: area((k) => kind[k] === OPEN), cornersMm2: area((k) => kind[k] === CORNER), otherMm2: area((k) => floor[k] === 2 && owner[k] === -1), underMm2: area((k) => floor[k] === 2) };
}
