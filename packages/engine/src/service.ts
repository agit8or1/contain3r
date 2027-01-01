/**
 * Room to service equipment (directive 2026-12-27, section 23): the free floor planned in front of water
 * heaters, air handlers and outdoor units. One definition for the layouts, which look for such a place,
 * and for the checks, which say where there is none.
 */
import { FURNITURE_DEFS, OUTDOOR_DEFS, deviceDef, frontSize, furnitureFront, type ContainerEntity, type Design, type Entity } from '@contain3r/model/v4';
import { containerRect, entityRect, facing, intersectionArea, type Pt, type Rect } from '@contain3r/geometry';
import { LIGHT } from './standing.js';

/** free floor planned in front of equipment, mm: a planning value of this program (30 in); the product's manual decides */
export const SERVICE_MM = 762;
const SERVICED: ReadonlySet<string> = new Set(['waterHeater', 'hvac']);
/** and the machines of a laundry, which are loaded, mended and replaced from the front */
export const SERVICED_TOO: ReadonlySet<string> = new Set([...SERVICED, 'washer', 'dryer']);

export interface ServiceZone {
  id: string;
  label: string;
  levelId: string;
  zone: Rect;
  /** what stands in it */
  by: string[];
}
const inFront = (c: Pt, f: Pt, across: number, from: number, deep: number): Rect => {
  const m = { x: c.x + f.x * (from + deep / 2), y: c.y + f.y * (from + deep / 2) };
  const [hx, hy] = f.x ? [deep / 2, across / 2] : [across / 2, deep / 2];
  return { minX: m.x - hx, maxX: m.x + hx, minY: m.y - hy, maxY: m.y + hy };
};
/** What cannot be stood in on a level: walls, and items that are not pulled away with one hand. */
const standing = (es: readonly Entity[], d: Design, levelId: string, not: string) =>
  es.flatMap((e): { id: string; r: Rect }[] => {
      if (e.levelId !== levelId || e.id === not) return [];
      if (e.kind === 'wall') {
        const t = e.thicknessMm / 2;
        const [x, y] = Math.abs(e.x2 - e.x1) > Math.abs(e.y2 - e.y1) ? [0, t] : [t, 0];
        return [{ id: e.id, r: { minX: Math.min(e.x1, e.x2) - x, maxX: Math.max(e.x1, e.x2) + x, minY: Math.min(e.y1, e.y2) - y, maxY: Math.max(e.y1, e.y2) + y } }];
      }
      return e.kind === 'furniture' && !LIGHT.has(e.type) ? [{ id: e.id, r: entityRect(d, e)! }] : [];
    });
/** The free floor in front of a wall-hung heater at a point of a wall. */
export const heaterZone = (p: Pt, rot: 0 | 90 | 180 | 270): Rect => inFront(p, facing(rot), 600, 0, SERVICE_MM);
/** Whether nothing stands in a zone of a level: for asking about many zones of one design. */
export const zoneTest = (d: Design, levelId: string): ((zone: Rect) => boolean) => {
  const there = standing(Object.values(d.entities), d, levelId, '');
  return (zone) => !there.some((s) => intersectionArea(s.r, zone) > 2e4);
};
/** Whether one walks from an item to a point without leaving its container, or through a wall that was removed. */
const indoors = (d: Design, e: { levelId: string; cx: number; cy: number }, p: Pt): boolean => {
  const has = (r: Rect, x: number, y: number) => x > r.minX + 40 && x < r.maxX - 40 && y > r.minY + 40 && y < r.maxY - 40;
  const boxes = Object.values(d.entities).filter((c): c is ContainerEntity => c.kind === 'container' && c.levelId === e.levelId);
  const own = boxes.find((c) => has(containerRect(c), e.cx, e.cy));
  const there = boxes.find((c) => has(containerRect(c), p.x, p.y));
  return !!there && (there === own || Object.values(d.entities).some((j) => j.kind === 'join' && ((j.a === own?.id && j.b === there.id) || (j.b === own?.id && j.a === there.id))));
};
/** The free floor each water heater, air handler and outdoor unit is planned with, and what stands in it. */
export function serviceZones(d: Design, kinds: ReadonlySet<string> = SERVICED): ServiceZone[] {
  const es = Object.values(d.entities);
  const solid = (levelId: string, not: string) => standing(es, d, levelId, not);
  const out: ServiceZone[] = [];
  for (const e of es) {
    if (e.kind === 'furniture' && kinds.has(e.type)) {
      const { acrossMm, deepMm } = frontSize(e.type);
      const front = furnitureFront(e.type, e.rot);
      const things = solid(e.levelId, e.id);
      const at = (f: Pt, side: boolean) => {
        const zone = inFront({ x: e.cx, y: e.cy }, f, side ? deepMm : acrossMm, (side ? acrossMm : deepMm) / 2, SERVICE_MM);
        return { zone, by: things.filter((s) => intersectionArea(s.r, zone) > 2e4).map((s) => s.id), inside: indoors(d, e, { x: (zone.minX + zone.maxX) / 2 + (f.x * SERVICE_MM) / 2, y: (zone.minY + zone.maxY) / 2 + (f.y * SERVICE_MM) / 2 }) };
      };
      const first = at(front, false);
      // a tank is round: any side with free floor will do
      const other = e.type === 'waterHeater' && (first.by.length || !first.inside) ? [{ x: -front.y, y: front.x }, { x: front.y, y: -front.x }, { x: -front.x, y: -front.y }].map((f, n) => at(f, n < 2)).find((q) => q.inside && !q.by.length) : undefined;
      const { zone, by } = other ?? first;
      out.push({ id: e.id, label: FURNITURE_DEFS[e.type].label, levelId: e.levelId, zone, by });
    } else if (e.kind === 'device' && e.type === 'tanklessHeater') {
      const zone = heaterZone({ x: e.cx, y: e.cy }, e.rot);
      out.push({ id: e.id, label: deviceDef(e.type).label, levelId: e.levelId, zone, by: solid(e.levelId, e.id).filter((s) => intersectionArea(s.r, zone) > 2e4).map((s) => s.id) });
    } else if (e.kind === 'device' && e.type === 'heatPump') {
      const f = facing(e.rot);
      const zone = inFront({ x: e.cx, y: e.cy }, f, 900, 170, SERVICE_MM);
      const near = es.flatMap((x) => {
        if (x.levelId !== e.levelId || x.id === e.id) return [];
        if (x.kind === 'container') return intersectionArea(containerRect(x), zone) > 2e4 ? [x.id] : [];
        if (x.kind !== 'outdoor' || OUTDOOR_DEFS[x.type].kind !== 'site' || !['fence', 'shrub', 'tree'].includes(OUTDOOR_DEFS[x.type].site ?? '')) return [];
        return intersectionArea(entityRect(d, x)!, zone) > 2e4 ? [x.id] : [];
      });
      out.push({ id: e.id, label: deviceDef(e.type).label, levelId: e.levelId, zone, by: near });
    }
  }
  return out;
}
