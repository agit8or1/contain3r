/** Cuts that go beyond the limits an engineer or maker set for this project (steel-limits.ts); nothing without such limits. */
import { containerDims, formatLength, type ContainerEntity, type Design, type SteelLimit } from '@contain3r/model/v4';
import { containerRect, interiorRect, type WallRect } from '@contain3r/geometry';
import { interiorSize } from './takeoff2/engine.js';
import { designSnapshot } from './snapshot.js';
import { designSteelCuts } from './structure-plan.js';

export interface SteelLimitBreak {
  limit: SteelLimit | 'uncut';
  containerId: string;
  /** the openings and removed walls that do it */
  ids: string[];
  text: string;
}
/** drawn lengths are never exact to less than this */
const EXACT_MM = 1;

export function steelLimitBreaks(d: Design): SteelLimitBreak[] {
  const lim = d.steelLimits;
  if (!lim) return [];
  const walls = new Map<string, { id: string; rect: WallRect }[]>();
  for (const c of designSteelCuts(d)) for (const p of c.pieces) if (p.rect.to - p.rect.from > EXACT_MM && p.rect.h1 - p.rect.h0 > EXACT_MM) walls.set(p.wall, [...(walls.get(p.wall) ?? []), { id: c.ownerId, rect: p.rect }]);
  const marks = designSnapshot(d).marks.containers;
  const len = (mm: number) => formatLength(mm, d.units);
  const out: SteelLimitBreak[] = [];
  const uncut = new Set(lim.uncut ?? []);
  const told = new Set<string>();
  for (const [wall, cuts] of walls) {
    const [id, face] = wall.split('|') as [string, string];
    const c = d.entities[id] as ContainerEntity | undefined;
    if (c?.kind !== 'container') continue;
    const alongX = face[0] === 'y';
    const side = alongX ? (face[1] === '-' ? 'north' : 'south') : face[1] === '-' ? 'west' : 'east';
    const at = `${marks.get(id) ?? id}, ${side} wall`;
    const say = (limit: SteelLimitBreak['limit'], ids: string[], text: string) => out.push({ limit, containerId: id, ids: [...new Set(ids)], text });
    if (uncut.has(id) && !told.has(id)) {
      told.add(id);
      const all = [...walls].filter(([w]) => w.startsWith(`${id}|`)).flatMap(([, xs]) => xs.map((x) => x.id));
      say('uncut', all, `${marks.get(id) ?? id} is to stay uncut, and has ${new Set(all).size} ${new Set(all).size === 1 ? 'opening' : 'openings'}.`);
    }
    const [inner, box] = [interiorRect(c), containerRect(c)];
    const [a, b] = alongX ? [inner.minX, inner.maxX] : [inner.minY, inner.maxY];
    // openings that meet or overlap are one opening
    const runs: { from: number; to: number; ids: string[] }[] = [];
    for (const x of [...cuts].sort((p, q) => p.rect.from - q.rect.from)) {
      const last = runs.at(-1);
      if (last && x.rect.from <= last.to + EXACT_MM) { last.to = Math.max(last.to, x.rect.to); last.ids.push(x.id); }
      else runs.push({ from: x.rect.from, to: x.rect.to, ids: [x.id] });
    }
    if (lim.postMm !== undefined) {
      const near = runs.map((r) => ({ r, mm: Math.max(0, Math.min(r.from - a, b - r.to)) })).filter((x) => x.mm < lim.postMm! - EXACT_MM);
      if (near.length) say('postMm', near.flatMap((x) => x.r.ids), `${at}: ${len(Math.min(...near.map((x) => x.mm)))} of steel beside a corner post, ${len(lim.postMm)} is to stay.`);
    }
    if (lim.topMm !== undefined) {
      const H = interiorSize(c).H;
      const high = cuts.filter((x) => H - x.rect.h1 < lim.topMm! - EXACT_MM);
      if (high.length) say('topMm', high.map((x) => x.id), `${at}: ${len(Math.max(0, H - Math.max(...high.map((x) => x.rect.h1))))} of steel over an opening, ${len(lim.topMm)} is to stay.`);
    }
    if (lim.widestMm !== undefined) {
      const wide = runs.filter((r) => r.to - r.from > lim.widestMm! + EXACT_MM);
      if (wide.length) say('widestMm', wide.flatMap((r) => r.ids), `${at}: an opening of ${len(Math.max(...wide.map((r) => r.to - r.from)))}, ${len(lim.widestMm)} is the most.`);
    }
    const dims = containerDims(c);
    const long = Math.abs((alongX ? box.maxX - box.minX : box.maxY - box.minY) - Math.max(dims.lengthMm, dims.widthMm)) < 2;
    if (lim.wholeMm !== undefined && long) {
      let from = a;
      let whole = 0;
      for (const r of [...runs, { from: b, to: b }]) { whole = Math.max(whole, r.from - from); from = Math.max(from, r.to); }
      if (whole < lim.wholeMm - EXACT_MM) say('wholeMm', runs.flatMap((r) => r.ids), `${at}: the longest whole stretch is ${len(whole)}, ${len(lim.wholeMm)} is to stay.`);
    }
  }
  return out;
}
