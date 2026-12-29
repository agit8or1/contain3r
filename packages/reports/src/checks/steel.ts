/**
 * What a layout takes out of the containers' steel, and a layout that takes out less (directive 2026-12-27,
 * section 6). Measures of the drawing only: a share of steel that is left says nothing about whether the box
 * is safe. No beam, frame or connection is sized here; every opening still needs an engineer's design.
 */
import { formatLength, type ContainerEntity, type Design, type JoinEntity } from '@contain3r/model/v4';
import { containerRect, intersectionArea, joinCut, netCuts } from '@contain3r/geometry';
import { designSteelCuts, interiorSize } from '@contain3r/engine';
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
    let best: { next: Design; list: typeof now; width: number } | null = null;
    for (const width of WIDTHS) {
      if (best || width > length * 0.75) break;
      const room = length - width;
      for (const part of [0.5, 0.25, 0.75]) {
        if (yield `wall ${n + 1} of ${joins.length}`) break walls;
        const offsetMm = Math.round(cut.from - cut.face.from + room * part);
        const next: Design = { ...cur, entities: { ...cur.entities, [j.id]: { ...j, removal: { offsetMm, widthMm: width, sillMm: 0, headMm: Math.min(HEAD_MM, cut.headMm ?? HEAD_MM) } } } };
        const list = findings(next);
        if (newProblems(now, list).length || countChanges(counts, homeCounts(designFacts(next))).length) continue;
        best = { next, list, width };
        break;
      }
    }
    if (!best) continue;
    changes.push(`An opening ${formatLength(best.width, d.units)} wide in place of ${formatLength(length, d.units)} of removed wall`);
    cur = best.next;
    now = best.list;
  }
  return changes.length ? { next: cur, changes, before: steelImpact(d), after: steelImpact(cur) } : null;
}
