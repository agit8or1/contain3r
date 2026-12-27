/**
 * Checks shared by the sample and wizard tests: furniture clear of walls, stairs, door leaves and
 * other furniture; everything reachable on foot from the walk start (the doors open); no item
 * facing into a wall it stands against.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FURNITURE_DEFS, furnitureDims, placementProblems, type ContainerEntity, type Design, type FurnitureType } from '@contain3r/model/v4';
import { interiorRect } from '@contain3r/geometry';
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

/** Items within 200 mm of a wall on their front axis that face into that nearer wall. */
export function facingWalls(d: Design, sizes: Map<FurnitureType, readonly number[]>): string[] {
  const turned = (t: FurnitureType) => {
    const m = sizes.get(t);
    return m ? furnitureTurned(furnitureDims({ type: t }), m) : false;
  };
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const bad: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'furniture' || !sizes.has(e.type)) continue;
    const box = boxes.find((c) => {
      if (c.levelId !== e.levelId) return false;
      const r = interiorRect(c);
      return e.cx > r.minX && e.cx < r.maxX && e.cy > r.minY && e.cy < r.maxY;
    });
    if (!box) continue;
    const ir = interiorRect(box);
    const r = { minX: ir.minX + 64, maxX: ir.maxX - 64, minY: ir.minY + 64, maxY: ir.maxY - 64 };
    const def = FURNITURE_DEFS[e.type];
    const q = e.rot === 90 || e.rot === 270;
    const hx = (q ? def.depthMm : def.widthMm) / 2;
    const hy = (q ? def.widthMm : def.depthMm) / 2;
    // front at rotation 0 is -y (+x when turned), turning with the item (render3d furnitureModelParts)
    const k = ((e.rot + (turned(e.type) ? 90 : 0)) % 360) as 0 | 90 | 180 | 270;
    const toN = e.cy - hy - r.minY;
    const toS = r.maxY - (e.cy + hy);
    const toW = e.cx - hx - r.minX;
    const toE = r.maxX - (e.cx + hx);
    const [ahead, behind] = k === 0 ? [toN, toS] : k === 90 ? [toE, toW] : k === 180 ? [toS, toN] : [toW, toE];
    if (ahead <= 200 && ahead < behind) bad.push(`${e.id} (rot ${e.rot}) faces a wall ${Math.round(ahead)} mm away`);
  }
  return bad;
}

/** Rooms that make no sense to live in, as text (src/sense.ts). */
export const senseProblems = (d: Design): string[] => homeProblems(d).map(({ text, room: r }) => (r ? `${text}: ${r.levelId} ${r.containerIds.join('+')} (${Math.round(r.areaMm2 / 1e6)} m2)` : text));
