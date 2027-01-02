/**
 * Whether electrical devices are where they can be built and used (directive 2026-12-27, phase 9): not in
 * a door or window, not in the pocket of a pocket door, not behind something that never moves, and
 * wholly on the wall or ceiling that carries them. Geometry only; no code edition is applied.
 */
import { FURNITURE_DEFS, deviceDef, type Design, type DeviceEntity, type DeviceType, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { containerRect, containsPt, facing, furnitureRect, openingHost, openingPlacement, pocketCavity, wallObstacle, wallRuns, type Rect } from '@contain3r/geometry';

export type PlaceFault = 'opening' | 'pocket' | 'hidden' | 'surface';
export interface DevicePlace {
  device: DeviceEntity;
  fault: PlaceFault;
  /** the door, window or item in the way */
  by: string | null;
}
/** items that stay where they are built in: what is behind them cannot be reached */
const FIXED = new Set<FurnitureType>(['closet', 'pantry', 'fridge', 'counter', 'counterMedium', 'counterSmall', 'sink', 'dishwasher', 'stove', 'vanity', 'vanityDouble', 'vanitySmall', 'vanityWall', 'bathtubShower', 'sinkLaundry', 'sinkUtility', 'sinkBar', 'shower', 'bathtub', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge', 'tubFreestanding', 'sauna', 'theaterScreen', 'gunSafe', 'storageShelves', 'waterHeater', 'hvac'] as FurnitureType[]);
/** connections that belong behind the item they serve */
const SERVES: Readonly<Partial<Record<DeviceType, readonly string[]>>> = {
  outletAppliance: ['fridge', 'dishwasher', 'washer', 'counter', 'counterMedium', 'counterSmall', 'sink'],
  outletRange: ['stove'],
  outletDryer: ['dryer'],
  connection240: ['waterHeater', 'hvac', 'sauna'],
  outlet: ['theaterScreen'],
  network: ['theaterScreen'],
};
const OUTDOOR = new Set<DeviceType>(['lightOutdoor', 'outletOutdoor']);

type Placed = Pick<DeviceEntity, 'type' | 'cx' | 'cy' | 'rot' | 'heightMm'>;
export type PlaceTest = (e: Placed) => { fault: PlaceFault; by: string | null } | null;

/** A test for places on one level: what is wrong with a device there, or null. Devices themselves are not looked at. */
export function placeTest(d: Pick<Design, 'entities'>, levelId: string): PlaceTest {
  const es = Object.values(d.entities);
  const openings = es.flatMap((o) => {
    const p = o.kind === 'opening' && o.levelId === levelId && o.hostId !== null ? openingPlacement(o, openingHost(d, o)) : null;
    return o.kind === 'opening' && p ? [{ o, p, pocket: pocketCavity(d, o)?.rect ?? null }] : [];
  });
  const items = es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === levelId && FIXED.has(e.type)).map((e) => ({ e, r: furnitureRect(e) }));
  const runs = wallRuns(d, levelId);
  const boxes = es.flatMap((e) => (e.kind === 'container' && e.levelId === levelId ? [containerRect(e)] : []));
  const walls = es.flatMap((e) => (e.kind === 'wall' && e.levelId === levelId ? [wallObstacle(e, 0)] : []));
  return (e) => {
    const def = deviceDef(e.type);
    const at = { x: e.cx, y: e.cy };
    if (def.mount === 'ceiling') return boxes.some((r) => containsPt(r, at)) && !walls.some((w) => containsPt(w, at)) ? null : { fault: 'surface', by: null };
    const [half, up] = [def.size[0] / 2, def.size[1] / 2];
    const face = facing(e.rot);
    const outdoor = OUTDOOR.has(e.type);
    for (const { o, p, pocket } of openings) {
      if (Math.abs(face.x * p.normal.x + face.y * p.normal.y) < 0.5) continue;
      const along = Math.abs((e.cx - p.center.x) * p.dir.x + (e.cy - p.center.y) * p.dir.y);
      const across = Math.abs((e.cx - p.center.x) * p.normal.x + (e.cy - p.center.y) * p.normal.y);
      if (across < 200 && along < o.widthMm / 2 + half - 1 && e.heightMm + up > o.sillMm + 1 && e.heightMm - up < o.sillMm + o.heightMm - 1) return { fault: 'opening', by: o.id };
      if (pocket && !outdoor && containsPt(pocket, at)) return { fault: 'pocket', by: o.id };
    }
    // in the counter, not in a wall
    if (e.type === 'outletFloor') return null;
    const front = { x: e.cx + face.x * 100, y: e.cy + face.y * 100 };
    if (!outdoor) {
      const hid = items.find(({ e: f, r }) => containsPt(r, front) && FURNITURE_DEFS[f.type].heightMm > e.heightMm - up && !SERVES[e.type]?.includes(f.type));
      if (hid) return { fault: 'hidden', by: hid.e.id };
      if (runs.some((w) => w.rot === e.rot && Math.abs((w.horiz ? e.cy : e.cx) - w.at) < 150 && (w.horiz ? e.cx : e.cy) - half >= w.from - 1 && (w.horiz ? e.cx : e.cy) + half <= w.to + 1)) return null;
    }
    // on the outside of a container: a light, an outlet, or the panel of a home without a clear wall inside
    const on = (r: Rect) => [r.minX, r.maxX].some((x) => face.x && Math.abs(x - e.cx) < 150 && e.cy - half >= r.minY && e.cy + half <= r.maxY) || [r.minY, r.maxY].some((y) => face.y && Math.abs(y - e.cy) < 150 && e.cx - half >= r.minX && e.cx + half <= r.maxX);
    // all of its width: another container beside it may begin within it
    const fronts = [-half, 0, half].map((t) => ({ x: front.x + face.y * t, y: front.y + face.x * t }));
    return !boxes.some((r) => fronts.some((p) => containsPt(r, p))) && boxes.some(on) ? null : { fault: 'surface', by: null };
  };
}

/** The devices that are in a wrong place, each with the first reason found. Heating and cooling units are not looked at. */
export function devicePlaces(d: Design): DevicePlace[] {
  const devices = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && deviceDef(e.type).group !== 'hvac');
  return d.levels.flatMap((l) => {
    const here = devices.filter((e) => e.levelId === l.id);
    if (!here.length) return [];
    const test = placeTest(d, l.id);
    return here.flatMap((device) => {
      const f = test(device);
      return f ? [{ device, ...f }] : [];
    });
  });
}
