/**
 * Checks shared by the sample and wizard tests: furniture clear of walls, stairs, door leaves and
 * other furniture; everything reachable on foot from the walk start (the doors open); no item
 * facing into a wall it stands against.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FURNITURE_DEFS, furnitureDims, placementProblems, type Design, type FurnitureType } from '@contain3r/model/v4';
import { wallRuns } from '@contain3r/geometry';
import { furnitureTurned, homeProblems, normaliseModel, proceduralFurniture } from '../src/index.js';

export { bedsWithoutWindow, furnitureClashes, reachable, unreachable } from '../src/index.js';

/** Furniture in front of a window or in a doorway (owner request 2026-12-22). */
export function inTheWay(d: Design): string[] {
  return placementProblems(d).map((p) => `${p.furnitureId} covers ${p.coversMm} mm of ${p.openingId}`);
}

/** Model size [x, height, depth] of each furniture type as drawn: vendored GLB, else procedural. */
export function modelSizes(): Map<FurnitureType, readonly number[]> {
  const man = JSON.parse(readFileSync(resolve(__dirname, '../../../apps/web/assets/models/manifest.json'), 'utf8')) as {
    models: Record<string, { sizeMm: [number, number, number] }>;
  };
  const out = new Map<FurnitureType, readonly number[]>();
  for (const t of Object.keys(FURNITURE_DEFS) as FurnitureType[]) {
    const g = man.models[t];
    if (g) out.set(t, [g.sizeMm[0], g.sizeMm[2], g.sizeMm[1]]); // manifest: [x, depth, height]
    else {
      const p = proceduralFurniture(t);
      if (p) out.set(t, normaliseModel(p).sizeMm);
    }
  }
  return out;
}

/**
 * Items within 200 mm of a wall on their front axis that face into that nearer wall. The walls are the surfaces the rooms
 * really have: kept steel and stud walls, not the open seam between two joined containers a room goes through.
 */
export function facingWalls(d: Design, sizes: Map<FurnitureType, readonly number[]>): string[] {
  const turned = (t: FurnitureType) => {
    const m = sizes.get(t);
    return m ? furnitureTurned(furnitureDims({ type: t }), m) : false;
  };
  const LINING = 64;
  const runs = new Map(d.levels.map((l) => [l.id, wallRuns(d, l.id)]));
  const bad: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'furniture' || !sizes.has(e.type)) continue;
    const def = FURNITURE_DEFS[e.type];
    const q = e.rot === 90 || e.rot === 270;
    const hx = (q ? def.depthMm : def.widthMm) / 2;
    const hy = (q ? def.widthMm : def.depthMm) / 2;
    /** from the item to the nearest surface that way, across its middle */
    const free = (way: number) => {
      const horiz = way % 180 === 0;
      const sign = way === 90 || way === 180 ? 1 : -1;
      const [along, across, half] = horiz ? [e.cx, e.cy, hy] : [e.cy, e.cx, hx];
      const gaps = runs.get(e.levelId)!.flatMap((r) => {
        if (r.horiz !== horiz || r.rot !== (way + 180) % 360 || along < r.from || along > r.to || (r.at - across) * sign <= 0) return [];
        return [(r.at - across) * sign - half - (d.entities[r.hostId]?.kind === 'container' ? LINING : 0)];
      });
      return Math.min(Infinity, ...gaps);
    };
    // front at rotation 0 is -y (+x when turned), turning with the item (render3d furnitureModelParts)
    const k = (e.rot + (turned(e.type) ? 90 : 0)) % 360;
    const [ahead, behind] = [free(k), free((k + 180) % 360)];
    if (ahead <= 200 && ahead < behind) bad.push(`${e.id} (rot ${e.rot}) faces a wall ${Math.round(ahead)} mm away`);
  }
  return bad;
}

/** Rooms that make no sense to live in, as text (src/sense.ts). */
export const senseProblems = (d: Design): string[] => homeProblems(d).map(({ text, room: r }) => (r ? `${text}: ${r.levelId} ${r.containerIds.join('+')} (${Math.round(r.areaMm2 / 1e6)} m2)` : text));
