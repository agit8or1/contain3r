/**
 * What a layout takes out of the containers' steel, and a layout that takes out less (directive 2026-12-27,
 * section 6). Measures of the drawing only: a share of steel that is left says nothing about whether the box
 * is safe. No beam, frame or connection is sized here; every opening still needs an engineer's design.
 */
import { formatLength, type ContainerEntity, type Design, type JoinEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, furnitureRect, intersectionArea, joinCut, netCuts, openingHost, openingPlacement, type JoinCut } from '@contain3r/geometry';
import { designSnapshot, designSteelCuts, interiorSize } from '@contain3r/engine';
import { newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { findings } from './findings.js';
import { cover, wallCuts } from './structure.js';

/** an opening from here on is counted as a major one; a planning value for comparing, not a limit */
export const MAJOR_OPENING_MM = 1524;

export interface SteelImpact {
  /** steel wall cut away, each part once, mm² */
  removedMm2: number;
  /** of the steel walls of all containers, 0 to 1 */
  share: number;
  /** openings of at least MAJOR_OPENING_MM, overlapping ones counted as one */
  major: number;
  /** the longest opening in one line, also over the walls of several containers in a row */
  longestMm: number;
  containers: number;
  affected: number;
  /** containers with openings opposite each other in both long walls, and how much of the length that is */
  opposite: { id: string; mm: number }[];
  /** cut containers that carry another container */
  carrying: string[];
}

export function steelImpact(d: Design): SteelImpact {
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const walls = wallCuts(d);
  const all = boxes.reduce((n, c) => {
    const { L, W, H } = interiorSize(c);
    return n + 2 * (L + W) * H;
  }, 0);
  const net = [...netCuts(designSteelCuts(d)).values()].reduce((n, c) => n + c.areaMm2, 0);
  // stretches of every wall, by the line the wall stands in: a shared wall is one line, not two
  const lines = new Map<string, { from: number; to: number }[]>();
  const long = new Map<string, Map<string, { from: number; to: number }[]>>();
  for (const cut of designSteelCuts(d))
    for (const p of cut.pieces) {
      const [id, face] = p.wall.split('|') as [string, string];
      const c = d.entities[id];
      if (c?.kind !== 'container' || p.rect.to - p.rect.from < 1) continue;
      const r = containerRect(c);
      const at = face[0] === 'y' ? (face[1] === '-' ? r.minY : r.maxY) : face[1] === '-' ? r.minX : r.maxX;
      const key = `${c.levelId}|${face[0]}|${Math.round(at / 50)}`;
      lines.set(key, [...(lines.get(key) ?? []), { from: p.rect.from, to: p.rect.to }]);
      const mine = long.get(id) ?? new Map<string, { from: number; to: number }[]>();
      if (walls.some((w) => w.containerId === id && w.long && (face[0] === 'y') === (w.side === 'north' || w.side === 'south'))) mine.set(face, [...(mine.get(face) ?? []), { from: p.rect.from, to: p.rect.to }]);
      long.set(id, mine);
    }
  // across the corner posts between two containers in a row an opening goes on
  const runs = [...lines.values()].flatMap((xs) => cover(xs, 450));
  const opposite = [...long].flatMap(([id, faces]) => {
    const [a, b] = [...faces.values()].map((xs) => cover(xs));
    if (!a || !b) return [];
    const mm = a.reduce((n, x) => n + b.reduce((m, y) => m + Math.max(0, Math.min(x.to, y.to) - Math.max(x.from, y.from)), 0), 0);
    return mm > 1 ? [{ id, mm }] : [];
  });
  const cut = new Set(walls.map((w) => w.containerId));
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  return {
    removedMm2: net,
    share: all ? net / all : 0,
    major: runs.filter((r) => r.to - r.from >= MAJOR_OPENING_MM).length,
    longestMm: Math.max(0, ...runs.map((r) => r.to - r.from)),
    containers: boxes.length,
    affected: cut.size,
    opposite,
    carrying: boxes.filter((c) => cut.has(c.id) && boxes.some((o) => order.get(o.levelId) === order.get(c.levelId)! + 1 && intersectionArea(containerRect(o), containerRect(c)) > 1e4)).map((c) => c.id),
  };
}

export interface SteelMeasure extends SteelImpact {
  /** edges to cut, each once, mm */
  cutLengthMm: number;
  /** cuts in single walls, and the openings they make */
  cuts: number;
  openings: number;
  /** the wall with the largest share of its length cut */
  worst: { mark: string; side: string; share: number } | null;
  /** the cut nearest to a corner post */
  post: { cut: string; container: string; side: string; mm: number } | null;
}
export function steelMeasure(d: Design): SteelMeasure {
  const s = designSnapshot(d);
  const worst = s.walls.reduce<(typeof s.walls)[number] | null>((a, w) => (!a || w.removedPct > a.removedPct ? w : a), null);
  const near = s.structural.flatMap((x) => x.cuts).map((c) => ({ c, mm: Math.min(...c.toPostsMm) })).reduce<{ c: (typeof s.structural)[number]['cuts'][number]; mm: number } | null>((a, x) => (!a || x.mm < a.mm ? x : a), null);
  return {
    ...steelImpact(d),
    cutLengthMm: [...netCuts(designSteelCuts(d)).values()].reduce((n, c) => n + c.cutLenMm, 0),
    cuts: s.steelCuts,
    openings: s.structural.length,
    worst: worst && { mark: worst.containerMark, side: worst.side, share: worst.removedPct / 100 },
    post: near && { cut: near.c.id, container: near.c.containerMark, side: near.c.side, mm: near.mm },
  };
}
/**
 * What the layout is measured against: the same containers and rooms with every wall between two joined containers
 * taken out whole, from post to post and floor to top. Null where no two containers are joined.
 */
export function wholeWalls(d: Design): Design | null {
  const joins = Object.values(d.entities).filter((e): e is JoinEntity => e.kind === 'join');
  if (!joins.length) return null;
  const pairs = new Map(joins.map((j) => [[j.a, j.b].sort().join('|'), j.id]));
  const entities: Design['entities'] = {};
  for (const [id, e] of Object.entries(d.entities)) {
    if (e.kind !== 'join') entities[id] = e;
    else if (pairs.get([e.a, e.b].sort().join('|')) === id) {
      const whole: JoinEntity = { ...e };
      delete whole.removal;
      entities[id] = whole;
    }
  }
  return { ...d, entities };
}

/** openings tried in place of a whole wall, narrowest first; planning values for walking and sight, not structural ones */
const WIDTHS = [1829, 2438, 3658] as const;
const HEAD_MM = 2134;
export interface SteelAlternative {
  next: Design;
  /** what was changed, in words */
  changes: string[];
  before: SteelImpact;
  after: SteelImpact;
}

/** either side of the seam where the floor of a room is looked for, and how far from it a partition may stand */
const BESIDE_MM = 200;
/** steel beside a door leaf and its frame, and the shortest piece of wall worth leaving */
const JAMB_MM = 100;
const PIECE_MM = 600;
/** a steel wall with its lining is at most about this deep from the seam */
const LINING_MM = 150;
/** times a wall is tried with one more place left open */
const TURNS = 4;
const STEP_MM = 50;
/** floor of a room beyond steel that stays, from the seam: less than this is a strip to walk into and no more */
const STRIP_MM = 1067;
/** Where a removed wall has to stay open: one room lies on both sides of it, or a door in a partition beside it leads through. */
function needed(d: Design, levelId: string, cut: JoinCut, open: ReadonlySet<string>): Span[] {
  const at = (t: number, off: number) => (cut.axis === 'x' ? { x: cut.at + off, y: t } : { x: t, y: cut.at + off });
  const rooms = designFacts(d).rooms.filter((r) => r.room.levelId === levelId);
  const of = (t: number, off: number) => rooms.find((r) => r.room.rects.some((q) => containsPt(q, at(t, off))));
  const spans: { from: number; to: number }[] = [];
  for (let t = cut.from; t < cut.to; t += STEP_MM) {
    const a = of(t + STEP_MM / 2, -BESIDE_MM);
    if (a && a === of(t + STEP_MM / 2, BESIDE_MM)) spans.push({ from: t, to: Math.min(cut.to, t + STEP_MM) });
  }
  // the lining of steel that stays takes room of its own: not where these stand
  for (const id of open) {
    const e = d.entities[id];
    if (e?.kind !== 'furniture' || e.levelId !== levelId) continue;
    const r = furnitureRect(e);
    const [near, far, from, to] = cut.axis === 'x' ? [r.minX, r.maxX, r.minY, r.maxY] : [r.minY, r.maxY, r.minX, r.maxX];
    if (near < cut.at + LINING_MM && far > cut.at - LINING_MM) spans.push({ from: from - JAMB_MM, to: to + JAMB_MM });
  }
  for (const o of Object.values(d.entities)) {
    if (o.kind !== 'opening' || o.levelId !== levelId || d.entities[o.hostId ?? '']?.kind !== 'wall') continue;
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) continue;
    const [along, off, across] = cut.axis === 'x' ? [p.center.y, p.center.x - cut.at, p.normal.x] : [p.center.x, p.center.y - cut.at, p.normal.y];
    if (Math.abs(across) < 0.5 || Math.abs(off) > BESIDE_MM) continue;
    spans.push({ from: along - o.widthMm / 2 - JAMB_MM, to: along + o.widthMm / 2 + JAMB_MM });
  }
  return joined(spans, cut);
}
type Span = { from: number; to: number };
/** Spans of a wall in order, joined where less than a piece worth leaving is between them or at an end. */
function joined(spans: readonly Span[], cut: JoinCut): Span[] {
  const out: Span[] = [];
  for (const x of [...spans].sort((a, b) => a.from - b.from)) {
    const y = { from: Math.max(cut.from, x.from), to: Math.min(cut.to, x.to) };
    if (y.to <= y.from) continue;
    const last = out.at(-1);
    if (last && y.from - last.to < PIECE_MM) last.to = Math.max(last.to, y.to);
    else out.push(y);
  }
  // a short piece at either end holds nothing
  if (out[0] && out[0].from - cut.from < PIECE_MM) out[0].from = cut.from;
  const end = out.at(-1);
  if (end && cut.to - end.to < PIECE_MM) end.to = cut.to;
  return out;
}
/** Where steel would cut a strip nobody can use off a room that lies on both sides of it: open there. */
function strips(d: Design, levelId: string, cut: JoinCut): Span[] {
  const at = (t: number, off: number) => (cut.axis === 'x' ? { x: cut.at + off, y: t } : { x: t, y: cut.at + off });
  const rooms = designFacts(d).rooms.filter((r) => r.room.levelId === levelId);
  const inside = (r: (typeof rooms)[number], t: number, off: number) => r.room.rects.some((q) => containsPt(q, at(t, off)));
  const narrow = (t: number) => {
    const room = rooms.find((r) => inside(r, t, BESIDE_MM) && inside(r, t, -BESIDE_MM));
    return room && [1, -1].some((side) => {
      for (let off = BESIDE_MM; off < STRIP_MM; off += STEP_MM) if (!inside(room, t, side * off)) return true;
      return false;
    });
  };
  const out: Span[] = [];
  for (let t = cut.from; t < cut.to; t += STEP_MM) if (narrow(t + STEP_MM / 2)) out.push({ from: t, to: Math.min(cut.to, t + STEP_MM) });
  return joined(out, cut).filter((x) => x.to - x.from >= PIECE_MM);
}
const free = (d: Design, id: string): string => (d.entities[id] ? free(d, `${id}b`) : id);

/**
 * The same home with openings in place of whole removed walls, wherever nothing that works now stops
 * working: no new problem, the same rooms and beds, no floor lost. Says what it looks at; null when no wall
 * can stay. An alternative to compare, since it gives up openness: the owner chooses.
 */
/** Answer true to end with the walls done so far; `early` then says that others were not looked at. */
export function* keepingSteel(d: Design): Generator<string, SteelAlternative | null> {
  let cur = d;
  let now = findings(d);
  const counts = homeCounts(designFacts(d));
  const changes: string[] = [];
  const joins = Object.values(d.entities).filter((e): e is JoinEntity => e.kind === 'join' && !e.locked && e.status !== 'engineer-specified').sort((a, b) => a.id.localeCompare(b.id));
  walls: for (const [n, j] of joins.entries()) {
    if (yield `wall ${n + 1} of ${joins.length}`) break;
    const [a, b] = [d.entities[j.a], d.entities[j.b]];
    if (a?.kind !== 'container' || b?.kind !== 'container') continue;
    const cut = joinCut(a, b, j);
    if (!cut) continue;
    const length = cut.to - cut.from;
    let best: { next: Design; list: typeof now; open: number; many: number } | null = null;
    const opened = (spans: readonly Span[]): Design => {
      const cuts = spans.map((x, i): JoinEntity => ({
        ...j,
        id: i ? free(cur, `${j.id}-${i + 1}`) : j.id,
        removal: { offsetMm: Math.round(x.from - cut.face.from), widthMm: Math.round(x.to - x.from), sillMm: 0, headMm: Math.min(HEAD_MM, cut.headMm ?? HEAD_MM) },
      }));
      return { ...cur, entities: { ...cur.entities, ...Object.fromEntries(cuts.map((e) => [e.id, e])) } };
    };
    const always = strips(cur, j.levelId, cut);
    for (const width of WIDTHS) {
      if (best || width > length * 0.75) break;
      const room = length - width;
      for (const part of [0.5, 0.25, 0.75]) {
        if (yield `wall ${n + 1} of ${joins.length}`) break walls;
        const from = cut.from + room * part;
        const spans = joined([...always, { from, to: from + width }], cut);
        const open = spans.reduce((n, x) => n + x.to - x.from, 0);
        if (open > length * 0.75) continue;
        const next = opened(spans);
        const list = findings(next);
        if (newProblems(now, list).length || countChanges(counts, homeCounts(designFacts(next))).length) continue;
        best = { next, list, open, many: spans.length };
        break;
      }
    }
    if (!best && !j.removal) {
      // a hall with rooms along it: the steel stays behind the partitions, and is open where a room crosses it and at doors
      // what then stands in the way of the steel is named by the checks: open there as well, and look again
      const at = new Set<string>();
      for (let turn = 0; turn < TURNS; turn++) {
        const spans = needed(cur, j.levelId, cut, at);
        const open = spans.reduce((n, x) => n + x.to - x.from, 0);
        if (!open || open > length * 0.75) break;
        if (yield `wall ${n + 1} of ${joins.length}`) break walls;
        const next = opened(spans);
        const list = findings(next);
        const wrong = newProblems(now, list);
        if (!wrong.length && !countChanges(counts, homeCounts(designFacts(next))).length) {
          changes.push(`${formatLength(length - open, d.units)} of a removed wall ${formatLength(length, d.units)} long stays: steel behind the partitions, ${spans.length === 1 ? 'one opening' : `${spans.length} openings`} where a room crosses it or a door stands`);
          cur = next;
          now = list;
          break;
        }
        const more = wrong.flatMap((x) => x.ids).filter((id) => cur.entities[id]?.kind === 'furniture' && !at.has(id));
        if (!more.length) break;
        for (const id of more) at.add(id);
      }
    }
    if (!best) continue;
    changes.push(best.many > 1 ? `${best.many} openings, ${formatLength(best.open, d.units)} together, in place of ${formatLength(length, d.units)} of removed wall` : `An opening ${formatLength(best.open, d.units)} wide in place of ${formatLength(length, d.units)} of removed wall`);
    cur = best.next;
    now = best.list;
  }
  return changes.length ? { next: cur, changes, before: steelImpact(d), after: steelImpact(cur) } : null;
}
