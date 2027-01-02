/**
 * Kitchens, bathrooms and laundries, enlarged, and each of their walls seen from inside the room (cost directive, section
 * 67). Everything is measured from the design: widths and heights of the pieces as they are drawn, doors and windows, and
 * what hangs on the wall. What the design does not have, such as wall cabinets, tile or a mirror, is not drawn.
 */
import { FURNITURE_DEFS, OPENING_DEFS, deviceDef, furnitureFront, inText, type Design, type DeviceEntity, type FurnitureEntity } from '@contain3r/model/v4';
import { entityRect, facing, openingHost, openingPlacement, unionRect, type Pt, type Rect } from '@contain3r/geometry';
import type { SnapRoom, designSnapshot } from '@contain3r/engine';
import { atOne, dimensionString, textWidthMm, type Part, type Prim } from '@contain3r/render2d';
import { INK, line, text } from './sheetparts.js';

const KITCHEN = /^(fridge|refrigerator|range|stove|cooktop|sink$|sinkBar|counter|dishwasher|pantry|island|kitchen|microwave|wallOven|oven)/;
/** round a kitchen in an open room: the floor to stand at it */
const AROUND_MM = 1100;
/** a piece this near to a wall stands at it: room for pipes and skirting */
const AT_WALL_MM = 260;

export interface WetRoom { room: SnapRoom; label: string; rect: Rect; pieces: FurnitureEntity[] }
/** Bathrooms and laundries whole; of a kitchen in an open room the part round what belongs to it. */
export function wetRooms(snap: ReturnType<typeof designSnapshot>, d: Design): WetRoom[] {
  return snap.rooms.flatMap((room): WetRoom[] => {
    const area = room.finished?.bounds;
    if (!area) return [];
    if (room.use === 'bathroom' || room.use === 'laundry') return room.furniture.length ? [{ room, label: `${room.mark} ${room.name}`, rect: area, pieces: room.furniture }] : [];
    const own = room.furniture.filter((e) => KITCHEN.test(e.type));
    if (!own.some((e) => /^(sink|range|stove|cooktop)/.test(e.type))) return [];
    const u = unionRect(own.map((e) => entityRect(d, e)!))!;
    const rect = { minX: Math.max(area.minX, u.minX - AROUND_MM), maxX: Math.min(area.maxX, u.maxX + AROUND_MM), minY: Math.max(area.minY, u.minY - AROUND_MM), maxY: Math.min(area.maxY, u.maxY + AROUND_MM) };
    return [{ room, label: room.use === 'kitchen' ? `${room.mark} ${room.name}` : `${room.mark} ${room.name}, kitchen`, rect, pieces: own }];
  });
}

type Side = 'north' | 'east' | 'south' | 'west';
const OUT: Readonly<Record<Side, Pt>> = { north: { x: 0, y: -1 }, east: { x: 1, y: 0 }, south: { x: 0, y: 1 }, west: { x: -1, y: 0 } };
const SIDES = Object.keys(OUT) as Side[];
/** to the right of somebody who looks at that wall from inside the room */
const along = (s: Side, p: Pt) => p.x * -OUT[s].y + p.y * OUT[s].x;
const toward = (s: Side, p: Pt) => p.x * OUT[s].x + p.y * OUT[s].y;
const span = (f: (p: Pt) => number, r: Rect): [number, number] => { const a = [f({ x: r.minX, y: r.minY }), f({ x: r.maxX, y: r.maxY })]; return [Math.min(...a), Math.max(...a)]; };

export interface InsideWall {
  id: string;
  title: string;
  /** ends of the wall, and finished floor to ceiling */
  from: number;
  to: number;
  ceilingMm: number;
  pieces: { id: string; label: string; u0: number; u1: number; heightMm: number }[];
  openings: { id: string; label: string; door: boolean; u0: number; u1: number; z0: number; z1: number }[];
  devices: { id: string; mark: string; u: number; z: number }[];
}
const mark = (e: DeviceEntity): string => { const g = deviceDef(e.type).group; return g === 'light' ? 'L' : g === 'switch' ? 'S' : g === 'outlet' ? 'O' : 'D'; };

/** The walls of a room that something stands at, each with all that is on it. */
export function insideWalls(d: Design, w: WetRoom): InsideWall[] {
  const rects = w.room.finished!.rects;
  const out: InsideWall[] = [];
  for (const side of SIDES) {
    // the back of a piece is at a wall where the floor of the room ends just behind it
    const byWall = new Map<number, FurnitureEntity[]>();
    for (const e of w.pieces) {
      const front = furnitureFront(e.type, e.rot);
      if (front.x * OUT[side].x + front.y * OUT[side].y > -0.5) continue;
      const r = entityRect(d, e)!;
      const back = span((p) => toward(side, p), r)[1];
      const mid = along(side, { x: e.cx, y: e.cy });
      const ends = rects.filter((q) => { const [a, b] = span((p) => along(side, p), q); return mid > a - 1 && mid < b + 1; }).map((q) => span((p) => toward(side, p), q)[1]);
      const at = Math.min(...ends.filter((x) => x > back - AT_WALL_MM));
      if (!Number.isFinite(at) || at - back > AT_WALL_MM) continue;
      const k = [...byWall.keys()].find((x) => Math.abs(x - at) < 80) ?? at;
      byWall.set(k, [...(byWall.get(k) ?? []), e]);
    }
    for (const [at, pieces] of byWall) {
      const spans = pieces.map((e) => span((p) => along(side, p), entityRect(d, e)!));
      const [lo, hi] = [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))];
      // the wall goes on as far as the floor beside it does, and no farther than the enlarged part
      const wall = rects.filter((q) => Math.abs(span((p) => toward(side, p), q)[1] - at) < 80).map((q) => span((p) => along(side, p), q)).filter(([a, b]) => b > lo - 1 && a < hi + 1);
      const part = span((p) => along(side, p), w.rect);
      const from = Math.max(part[0], Math.min(lo, ...wall.map((s) => s[0])));
      const to = Math.min(part[1], Math.max(hi, ...wall.map((s) => s[1])));
      const near = (p: Pt) => Math.abs(toward(side, p) - at) < 330 && along(side, p) > from - 1 && along(side, p) < to + 1;
      const openings = Object.values(d.entities).flatMap((e) => {
        if (e.kind !== 'opening' || e.levelId !== w.room.levelId) return [];
        const p = openingPlacement(e, openingHost(d, e));
        if (!p || Math.abs(p.normal.x * OUT[side].x + p.normal.y * OUT[side].y) < 0.5 || !near(p.center)) return [];
        const u = along(side, p.center);
        return [{ id: e.id, label: OPENING_DEFS[e.type].label, door: OPENING_DEFS[e.type].kind === 'door', u0: Math.max(from, u - e.widthMm / 2), u1: Math.min(to, u + e.widthMm / 2), z0: e.sillMm, z1: Math.min(w.room.ceilingMm, e.sillMm + e.heightMm) }];
      });
      const devices = Object.values(d.entities).flatMap((e) => {
        if (e.kind !== 'device' || e.levelId !== w.room.levelId || deviceDef(e.type).mount !== 'wall') return [];
        const f = facing(e.rot);
        if (f.x * OUT[side].x + f.y * OUT[side].y > -0.5 || !near({ x: e.cx, y: e.cy })) return [];
        return [{ id: e.id, mark: mark(e), u: along(side, { x: e.cx, y: e.cy }), z: e.heightMm }];
      });
      out.push({
        id: `${w.room.key}|${side}|${Math.round(at)}`, title: `${w.label}, looking ${side}`, from, to, ceilingMm: w.room.ceilingMm,
        pieces: pieces.map((e, i) => ({ id: e.id, label: FURNITURE_DEFS[e.type].label, u0: spans[i]![0], u1: spans[i]![1], heightMm: FURNITURE_DEFS[e.type].heightMm })).sort((a, b) => b.heightMm - a.heightMm || a.u0 - b.u0),
        openings, devices,
      });
    }
  }
  return out;
}

export const ROOM_SHEET_NOTE = 'Seen from inside the room. Widths are those of the pieces in this design, heights the usual ones of their kind: take both from the data sheets of what is bought. O outlet, S switch, L light, D another device; their heights are to the middle. Wall cabinets, hoods, tile, mirrors and grab bars are drawn only when they are in the design.';

const PIECE = '#f3f4f6';
const GLASS = '#dbeafe';
/** One wall from inside: pieces in front, then openings and devices, heights on the left and widths below. */
export function wallPart(d: Design, w: InsideWall): Part {
  return {
    id: w.id,
    draw: atOne((k) => {
      const p: Prim[] = [];
      const X = (u: number) => (u - w.from) * k;
      const Y = (h: number) => (w.ceilingMm - h) * k;
      const block = (u0: number, u1: number, z0: number, z1: number, lw: number, fill?: string, dash?: number[]) => p.push({ t: 'poly', pts: [{ x: X(u0), y: Y(z0) }, { x: X(u1), y: Y(z0) }, { x: X(u1), y: Y(z1) }, { x: X(u0), y: Y(z1) }], closed: true, w: lw, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
      block(w.from, w.to, 0, w.ceilingMm, 0.5, '#ffffff');
      for (const o of w.openings) block(o.u0, o.u1, o.z0, o.z1, 0.3, o.door ? '#ffffff' : GLASS);
      const taken = w.devices.map((x) => ({ x: X(x.u), y: Y(x.z), w: 1.6, h: 1.6 }));
      for (const q of w.pieces) {
        block(q.u0, q.u1, 0, q.heightMm, 0.35, PIECE);
        // the name upright where the piece is too narrow for it
        const [wide, mid] = [X(q.u1) - X(q.u0), (X(q.u0) + X(q.u1)) / 2];
        const words = q.label.split(' ');
        const lines = textWidthMm(q.label, 1.9) < wide - 1.5 ? [q.label] : words.length > 1 && Math.max(...words.map((x) => textWidthMm(x, 1.9))) < wide - 1 ? words : null;
        const high = (Y(0) - Y(q.heightMm));
        if (!lines || lines.length * 2.6 >= high - 1) continue;
        // where it covers no device of the wall and no other name
        const half = (lines.length * 2.6) / 2;
        const across = Math.max(...lines.map((s) => textWidthMm(s, 1.9))) / 2;
        const free = [0.5, 0.35, 0.65, 0.2, 0.8].map((f) => Y(q.heightMm * f)).find((y) => y - half > Y(q.heightMm) && y + half < Y(0) && !taken.some((t) => Math.abs(t.x - mid) < t.w + across && Math.abs(t.y - y) < t.h + half));
        if (free === undefined) continue;
        taken.push({ x: mid, y: free, w: across, h: half });
        lines.forEach((s, i) => p.push(text(mid, free + 0.7 + (i - (lines.length - 1) / 2) * 2.6, s, 1.9)));
      }
      for (const x of w.devices) {
        const [u, z] = [X(x.u), Y(x.z)];
        p.push({ t: 'poly', pts: [{ x: u - 1.4, y: z - 1.4 }, { x: u + 1.4, y: z - 1.4 }, { x: u + 1.4, y: z + 1.4 }, { x: u - 1.4, y: z + 1.4 }], closed: true, w: 0.18, stroke: INK, fill: '#ffffff' }, text(u, z + 0.65, x.mark, 1.8));
      }
      p.push(line(X(w.from) - 4, Y(0), X(w.to) + 4, Y(0), 0.6));
      const stops = [...new Set([w.from, w.to, ...w.pieces.flatMap((q) => [q.u0, q.u1])].map(Math.round))].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1]! > 12);
      dimensionString(p, stops, X, Y(0) + 6, 'x', d.units);
      if (stops.length > 2) dimensionString(p, [stops[0]!, stops.at(-1)!], X, Y(0) + 14, 'x', d.units);
      const tall = [...new Set([0, w.ceilingMm, ...w.pieces.map((q) => q.heightMm)].map(Math.round))].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1]! > 25);
      dimensionString(p, tall, Y, X(w.from) - 7, 'y', d.units);
      if (tall.length > 2) dimensionString(p, [0, Math.round(w.ceilingMm)], Y, X(w.from) - 15, 'y', d.units);
      p.push(text((X(w.from) + X(w.to)) / 2, Y(0) + 20, w.title, 2.4, 'middle', true));
      return p;
    }),
  };
}
export const wallWords = (w: InsideWall): string => [...w.pieces].sort((a, b) => a.u0 - b.u0).map((q, i) => (i ? inText(q.label) : q.label)).join(', ');
