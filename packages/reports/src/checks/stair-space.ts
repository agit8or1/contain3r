/**
 * Room at stairs (directive 2026-12-27, phase 27.3): how high it is over a flight, and how much floor is free at its
 * foot and at its head. Measured from what is drawn; the floor opening of an inside stair is taken to be as long and
 * wide as the flight, as everywhere in this program.
 */
import { inText, OUTDOOR_DEFS, levelElevationsMm, levelHeightsMm, stairRisers, stairUp, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { partsContext } from '@contain3r/render3d';
import type { Facts } from './facts.js';

export interface StairSpace {
  /** least height over the flight, mm; null when nothing is above it */
  headMm: number | null;
  /** what is lowest above it */
  under: string | null;
  /** free floor straight ahead at the foot and at the head, over the whole width, at most LOOK_MM */
  footMm: number;
  topMm: number;
  /** the item that ends it there, when it is not a wall or the edge of the floor */
  footBy: string | null;
  topBy: string | null;
}
/** no need to look further than this for a landing, mm */
export const LOOK_MM = 1524;
const STEP_MM = 10;
/** beams and boards of a deck or balcony as drawn */
const DECK_MM = 150;

/** how deep the floor before the first and after the last step has to stay free to step onto, mm */
export const LANDING_MM = 914;
/** That floor at the foot and at the head of a flight, as wide as it; none past the highest floor. */
export function landings(d: Design, s: OutdoorEntity): { end: 'foot' | 'head'; levelId: string; rect: Rect }[] {
  const i = d.levels.findIndex((l) => l.id === s.levelId);
  if (i < 0 || i >= d.levels.length - 1) return [];
  const r = entityRect(d, s)!;
  const up = stairUp(s.rot);
  const before = (x: number, y: number): Rect => ({
    minX: x > 0 ? r.maxX : x < 0 ? r.minX - LANDING_MM : r.minX,
    maxX: x > 0 ? r.maxX + LANDING_MM : x < 0 ? r.minX : r.maxX,
    minY: y > 0 ? r.maxY : y < 0 ? r.minY - LANDING_MM : r.minY,
    maxY: y > 0 ? r.maxY + LANDING_MM : y < 0 ? r.minY : r.maxY,
  });
  return [
    { end: 'foot', levelId: s.levelId, rect: before(-up.x, -up.y) },
    { end: 'head', levelId: d.levels[i + 1]!.id, rect: before(up.x, up.y) },
  ];
}

const isStair = (e: { kind: string; type?: string }): e is OutdoorEntity => e.kind === 'outdoor' && OUTDOOR_DEFS[(e as OutdoorEntity).type].kind === 'stairs';

export function stairSpace(f: Facts, s: OutdoorEntity): StairSpace | null {
  const d: Design = f.d;
  const i = d.levels.findIndex((l) => l.id === s.levelId);
  if (i < 0 || i >= d.levels.length - 1) return null;
  const inside = s.type === 'stairsInterior';
  const [hs, ev] = [levelHeightsMm(d), levelElevationsMm(d)];
  const rect = entityRect(d, s)!;
  const up = stairUp(s.rot);
  const { risers } = stairRisers(s, hs[i]!);
  const [run, wide] = up.x ? [rect.maxX - rect.minX, rect.maxY - rect.minY] : [rect.maxY - rect.minY, rect.maxX - rect.minX];
  const mid = { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
  /** a place `along` the way up from the foot, `across` from the middle */
  const at = (along: number, across: number): Pt => ({ x: mid.x + up.x * (along - run / 2) + up.y * across, y: mid.y + up.y * (along - run / 2) + up.x * across });
  const es = Object.values(d.entities);
  const ctx = partsContext(d);

  /* what is over the flight; the sloped line touches the edges of the steps */
  const over: { what: string; at: (p: Pt) => number | null }[] = [];
  const plate = (what: string, r: Rect, under: number) => over.push({ what, at: (p) => (containsPt(r, p) ? under : null) });
  for (const e of es) {
    const l = d.levels.findIndex((q) => q.id === e.levelId);
    if (e.id === s.id || l <= i) continue;
    const r = entityRect(d, e);
    if (!r) continue;
    // the floor of the next level is open over an inside stair, and so is the container roof under it
    if (e.kind === 'container' && (!inside || l > i + 1)) plate('a container', r, ev[l]!);
    else if (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' && (!inside || l > i + 1)) plate(`a ${inText(OUTDOOR_DEFS[e.type].label)}`, r, ev[l]! - DECK_MM);
    // a flight above is as high over this one as the steps are apart
    else if (isStair(e)) {
      const u = stairUp(e.rot);
      const long = u.x ? r.maxX - r.minX : r.maxY - r.minY;
      const [cx, cy] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2];
      over.push({ what: 'the next flight', at: (p) => (containsPt(r, p) ? ev[l]! + (((p.x - cx) * u.x + (p.y - cy) * u.y) / long + 0.5) * hs[l]! : null) });
    }
  }
  if (inside)
    over.push({
      what: 'the ceiling',
      at: (p) => {
        const c = ctx.floorAt(d.levels[i + 1]!.id, p.x, p.y);
        return c && ev[i + 1]! + c.ceiling;
      },
    });
  let [headMm, under]: [number | null, string | null] = [null, null];
  const base = ev[i]! + (inside ? (ctx.floorAt(s.levelId, mid.x, mid.y)?.floor ?? 0) : 0);
  for (let n = 0; n < risers; n++)
    for (const k of [-0.45, 0, 0.45]) {
      const p = at((run * n) / risers + 1, wide * k);
      const nose = Math.max(base, ev[i]! + ((n + 1) * hs[i]!) / risers);
      for (const o of over) {
        const h = o.at(p);
        // what is lower than the step is under it, not over it
        if (h !== null && h > nose && (headMm === null || h - nose < headMm)) [headMm, under] = [h - nose, o.what];
      }
    }

  /* floor straight ahead */
  const free = (li: number, from: number, way: 1 | -1) => {
    const L = d.levels[li]!.id;
    const floor = [...f.rooms.filter((r) => r.room.levelId === L).flatMap((r) => r.finished?.rects ?? r.room.rects), ...f.decks.filter((k) => k.levelId === L).map((k) => k.rect)];
    const boxes = es.flatMap((e) => (e.kind === 'container' && e.levelId === L ? [entityRect(d, e)!] : []));
    const things = es.flatMap((e) => (e.id !== s.id && e.levelId === L && (e.kind === 'furniture' || isStair(e)) ? [{ id: e.id, rect: entityRect(d, e)! }] : []));
    const ground = (p: Pt) => (floor.some((q) => containsPt(q, p)) || (li === 0 && !boxes.some((q) => containsPt(q, p))));
    let [least, by]: [number, string | null] = [LOOK_MM, null];
    for (const k of [-0.48, -0.25, 0, 0.25, 0.48]) {
      for (let a = STEP_MM; a < least; a += STEP_MM) {
        const p = at(from + way * a, wide * k);
        const thing = things.find((q) => containsPt(q.rect, p));
        if (!thing && ground(p)) continue;
        [least, by] = [a <= STEP_MM ? 0 : a, thing?.id ?? null];
        break;
      }
    }
    return { least, by };
  };
  const [foot, top] = [free(i, 0, -1), free(i + 1, run, 1)];
  return { headMm: headMm === null ? null : Math.round(headMm), under, footMm: foot.least, topMm: top.least, footBy: foot.by, topBy: top.by };
}
