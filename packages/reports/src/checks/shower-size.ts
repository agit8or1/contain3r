/**
 * A larger shower (owner request 2026-12-29: “add options to make shower bigger”): for every shower or tub, the larger
 * showers of the catalog that fit where the room is now. Nothing else in the room moves. A size is offered only when the
 * whole home has no new problem with it; a size without a place says so.
 */
import { FURNITURE_DEFS, formatLength, type Design, type FurnitureEntity, type FurnitureType, type HostedOpening, type Rotation } from '@contain3r/model/v4';
import { furnitureRect, intersectionArea, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import { LIGHT, STAND_MM, standingPlaces, swingRect, zonesOf } from '@contain3r/engine';
import { designFacts, type Facts, type RoomFacts } from './facts.js';
import { findings, fixtureLimits, type Finding } from './findings.js';

/** the showers of the catalog, smallest first */
export const SHOWERS = (['shower', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge'] as const satisfies readonly FurnitureType[]);
export type ShowerType = (typeof SHOWERS)[number];
const TUBS: ReadonlySet<FurnitureType> = new Set<FurnitureType>(['bathtub', 'bathtubShower', 'tubFreestanding']);

export interface ShowerChoice {
  type: ShowerType;
  label: string;
  /** the design with it; missing when it has no place */
  next?: Design;
  why?: string;
}
export interface ShowerSizes {
  id: string;
  room: string;
  /** what stands there now */
  now: string;
  /** a bathtub that would make way for a shower */
  tub: boolean;
  choices: ShowerChoice[];
}

const areaOf = (t: FurnitureType) => FURNITURE_DEFS[t].widthMm * FURNITURE_DEFS[t].depthMm;
const area = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const HIT_MM2 = 500;
/** kept free from a wall's face, and the most a shower's back stands away from it */
const GAP_MM = 10;
const BACK_MM = 60;
/** floor kept free on both sides of a door */
const DOORWAY_MM = 700;
/** places looked at with all the checks, for one size */
const TRIES = 4;
const HARD: ReadonlySet<Finding['severity']> = new Set<Finding['severity']>(['critical', 'warning', 'missing']);

export const showerLabel = (t: FurnitureType, units: Design['units']) => {
  const f = FURNITURE_DEFS[t];
  return `${f.label.replace(/,.*$/, '')}, ${formatLength(f.widthMm, units)} × ${formatLength(f.depthMm, units)}`;
};

/** Where a shower of a type can stand in the room, the nearest to where the old one is first. */
function placesFor(f: Facts, r: RoomFacts, e: FurnitureEntity, type: ShowerType): FurnitureEntity[] {
  const floor = r.finished?.rects ?? [];
  const d = f.d;
  const others = r.furniture.filter((x) => x.id !== e.id && !LIGHT.has(x.type));
  const limits = fixtureLimits();
  const solid = others.map((x) => furnitureRect(x));
  const zones = others.flatMap((x) => zonesOf(x, limits.sideMm, limits.frontMm));
  const stands = others.map((x) => standingPlaces(x)).filter((q) => q.length > 0);
  const doors = r.openings.flatMap(({ o, passage }) => {
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) return [];
    const n = passage ? DOORWAY_MM : 200;
    const xs = [p.a.x, p.b.x].flatMap((x) => [x - p.normal.x * n, x + p.normal.x * n]);
    const ys = [p.a.y, p.b.y].flatMap((y) => [y - p.normal.y * n, y + p.normal.y * n]);
    const swing = swingRect(d, o as HostedOpening);
    return [{ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, ...(swing ? [swing] : [])];
  });
  const free = (q: Rect, from: readonly Rect[]) => from.every((x) => intersectionArea(x, q) < HIT_MM2);
  const onFloor = (q: Rect) => area(q) - floor.reduce((sum, p) => sum + intersectionArea(p, q), 0) < HIT_MM2;
  const old = furnitureRect(e);
  const out: { at: FurnitureEntity; far: number }[] = [];
  for (const rot of [0, 90, 180, 270] as Rotation[]) {
    const { widthMm, depthMm } = FURNITURE_DEFS[type];
    const [w, h] = rot % 180 === 0 ? [widthMm, depthMm] : [depthMm, widthMm];
    // against a wall, against what stands beside it, or where the old one was
    const xs = new Set([old.minX, old.maxX - w, ...floor.flatMap((p) => [p.minX + GAP_MM, p.maxX - w - GAP_MM]), ...solid.flatMap((q) => [q.maxX + GAP_MM, q.minX - w - GAP_MM])].map(Math.round));
    const ys = new Set([old.minY, old.maxY - h, ...floor.flatMap((p) => [p.minY + GAP_MM, p.maxY - h - GAP_MM]), ...solid.flatMap((q) => [q.maxY + GAP_MM, q.minY - h - GAP_MM])].map(Math.round));
    for (const x of xs)
      for (const y of ys) {
        const q = { minX: x, maxX: x + w, minY: y, maxY: y + h };
        if (!onFloor(q) || !free(q, solid) || !free(q, zones) || !free(q, doors)) continue;
        if (stands.some((s) => s.every((p) => intersectionArea(p, q) >= HIT_MM2))) continue;
        const at: FurnitureEntity = { ...e, type, rot, cx: x + w / 2, cy: y + h / 2 };
        // one steps in from its front, and its back is a wall
        if (!standingPlaces(at, STAND_MM).some((p) => onFloor(p) && free(p, solid))) continue;
        const back = { 0: { ...q, minY: q.maxY, maxY: q.maxY + BACK_MM }, 90: { ...q, minX: q.minX - BACK_MM, maxX: q.minX }, 180: { ...q, minY: q.minY - BACK_MM, maxY: q.minY }, 270: { ...q, minX: q.maxX, maxX: q.maxX + BACK_MM } }[rot];
        if (onFloor(back)) continue;
        out.push({ at, far: Math.hypot(at.cx - e.cx, at.cy - e.cy) + (rot === e.rot ? 0 : 300) });
      }
  }
  return out.sort((p, q) => p.far - q.far || p.at.cx - q.at.cx || p.at.cy - q.at.cy || p.at.rot - q.at.rot).map((p) => p.at);
}

/** how often each rule finds something that has to be looked at */
function counted(d: Design): Map<string, number> {
  const n = new Map<string, number>();
  for (const x of findings(d)) if (HARD.has(x.severity)) n.set(x.rule, (n.get(x.rule) ?? 0) + 1);
  return n;
}

function* fitting(f: Facts, r: RoomFacts, e: FurnitureEntity, type: ShowerType, before: ReadonlyMap<string, number>): Generator<string, Design | null> {
  for (const at of placesFor(f, r, e, type).slice(0, TRIES)) {
    yield `a shower of ${showerLabel(type, f.d.units).replace(/^.*?, /, '')} in ${r.name}`;
    const next: Design = { ...f.d, entities: { ...f.d.entities, [e.id]: at } };
    if ([...counted(next)].every(([rule, n]) => n <= (before.get(rule) ?? 0))) return next;
  }
  return null;
}

const baths = (f: Facts) => f.rooms.flatMap((r) => (r.kind === 'bathroom' ? r.furniture.filter((e) => TUBS.has(e.type) || (SHOWERS as readonly FurnitureType[]).includes(e.type)).map((e) => ({ r, e })) : []));
const larger = (e: FurnitureEntity) => SHOWERS.filter((t) => areaOf(t) > areaOf(e.type));

/** Every shower and tub of the design with the larger showers there is room for. */
export function* sizingShowers(d: Design): Generator<string, ShowerSizes[]> {
  const f = designFacts(d);
  const before = counted(d);
  const out: ShowerSizes[] = [];
  for (const { r, e } of baths(f)) {
    const choices: ShowerChoice[] = [];
    for (const type of larger(e)) {
      const label = showerLabel(type, d.units);
      const next = e.locked ? null : yield* fitting(f, r, e, type, before);
      choices.push(next ? { type, label, next } : { type, label, why: e.locked ? 'It is locked.' : 'There is no place for it in this room as it is furnished now.' });
    }
    out.push({ id: e.id, room: r.name, now: showerLabel(e.type, d.units), tub: TUBS.has(e.type), choices });
  }
  return out;
}

/** The largest shower that fits in place of every shower; tubs stay. For a home the program made and nobody has seen yet. */
export function* largestShowers(d: Design): Generator<string, { design: Design; changes: string[] }> {
  let design = d;
  const changes: string[] = [];
  const ids = baths(designFacts(d)).filter(({ e }) => !TUBS.has(e.type) && !e.locked).map(({ e }) => e.id);
  const before = ids.length ? counted(d) : new Map<string, number>();
  for (const id of ids) {
    const f = designFacts(design);
    const at = baths(f).find(({ e }) => e.id === id);
    if (!at) continue;
    for (const type of larger(at.e).reverse()) {
      const next = yield* fitting(f, at.r, at.e, type, before);
      if (!next) continue;
      design = next;
      changes.push(`A larger shower in ${at.r.name}: ${showerLabel(type, d.units)}`);
      break;
    }
  }
  return { design, changes };
}
