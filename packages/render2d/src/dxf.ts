/**
 * The plans of a home as a DXF drawing (release 12, text) at true size (cost directive, section 74): one unit is one
 * millimetre, x to plan east, y to plan north, every storey at the same place on layers of its own. Each line carries the
 * id of the part it belongs to (extended data of the application CONTAIN3R). Plans only: no heights, dimensions or sheets.
 */
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, containerLabel, resolveDoor, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, furnitureRect, interiorRect, joinCut, openingHost, openingPlacement, type Pt, type Rect } from '@contain3r/geometry';
import { deviceSymbol } from './devices.js';
import { doorSymbol } from './doorsymbol.js';
import { DRAWING_ATTRIBUTION, DRAWING_NOTICE, type RoomLabel } from './drawing.js';

/** counted up when what is in the file changes */
export const DXF_EXPORT_VERSION = 1;
const APP = 'CONTAIN3R';
/** layer names after the storey's number, with their color number and line type */
export const DXF_LAYERS = {
  STEEL: [7, 'CONTINUOUS'],
  NAMES: [8, 'CONTINUOUS'],
  'STEEL-REMOVED': [1, 'DASHED'],
  LINING: [8, 'CONTINUOUS'],
  WALLS: [7, 'CONTINUOUS'],
  OPENINGS: [5, 'CONTINUOUS'],
  FURNITURE: [3, 'CONTINUOUS'],
  ELECTRICAL: [1, 'CONTINUOUS'],
  OUTDOOR: [30, 'CONTINUOUS'],
  ROOMS: [6, 'CONTINUOUS'],
} as const;
type LayerKey = keyof typeof DXF_LAYERS;
/** Plain ASCII on one line: what is outside of it becomes the code CAD programs read, control characters go. */
// eslint-disable-next-line no-control-regex
const plain = (s: string) => [...s.replace(/×/g, 'x').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\^/g, '^ ')].map((c) => (c.charCodeAt(0) < 127 ? c : [...Array(c.length).keys()].map((i) => `\\U+${c.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`).join(''))).join('').slice(0, 240);
const n = (v: number) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) || r === 0 ? '0.0' : Number.isInteger(r) ? `${r}.0` : `${r}`; };

export function plansDxf(d: Design, labels: readonly RoomLabel[] | null, maker = ''): string {
  const out: string[] = [];
  const g = (code: number, v: string | number) => void out.push(String(code), String(v));
  const body: (() => void)[] = [];
  let min = { x: Infinity, y: Infinity }, max = { x: -Infinity, y: -Infinity };
  const seen = (p: Pt) => { min = { x: Math.min(min.x, p.x), y: Math.min(min.y, -p.y) }; max = { x: Math.max(max.x, p.x), y: Math.max(max.y, -p.y) }; };
  const from = (id: string) => { if (id) { g(1001, APP); g(1000, plain(id)); } };
  const line = (layer: string, a: Pt, b: Pt, id: string) => { seen(a); seen(b); body.push(() => { g(0, 'LINE'); g(8, layer); g(10, n(a.x)); g(20, n(-a.y)); g(30, '0.0'); g(11, n(b.x)); g(21, n(-b.y)); g(31, '0.0'); from(id); }); };
  const poly = (layer: string, pts: readonly Pt[], closed: boolean, id: string) => {
    pts.forEach(seen);
    body.push(() => {
      g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, '0.0'); g(20, '0.0'); g(30, '0.0'); g(70, closed ? 1 : 0); from(id);
      for (const p of pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(p.x)); g(20, n(-p.y)); g(30, '0.0'); }
      g(0, 'SEQEND'); g(8, layer);
    });
  };
  const circle = (layer: string, c: Pt, r: number, id: string) => { seen(c); body.push(() => { g(0, 'CIRCLE'); g(8, layer); g(10, n(c.x)); g(20, n(-c.y)); g(30, '0.0'); g(40, n(r)); from(id); }); };
  /** centered on the place */
  const text = (layer: string, p: Pt, high: number, s: string, id: string) => { seen(p); body.push(() => { g(0, 'TEXT'); g(8, layer); g(10, n(p.x)); g(20, n(-p.y)); g(30, '0.0'); g(40, n(high)); g(1, plain(s)); g(72, 1); g(11, n(p.x)); g(21, n(-p.y)); g(31, '0.0'); g(73, 2); from(id); }); };
  const box = (layer: string, r: Rect, id: string) => poly(layer, [{ x: r.minX, y: r.minY }, { x: r.maxX, y: r.minY }, { x: r.maxX, y: r.maxY }, { x: r.minX, y: r.maxY }], true, id);

  const es = Object.values(d.entities).sort((a, b) => a.id.localeCompare(b.id));
  const storey = new Map(d.levels.map((l, i) => [l.id, i + 1]));
  const on = (levelId: string, k: LayerKey) => `L${storey.get(levelId) ?? 0}-${k}`;
  for (const e of es) {
    if (!storey.has(e.levelId)) continue;
    const at = (k: LayerKey) => on(e.levelId, k);
    if (e.kind === 'container') {
      box(at('STEEL'), containerRect(e), e.id);
      box(at('LINING'), interiorRect(e), e.id);
      const r = containerRect(e);
      text(at('NAMES'), { x: (r.minX + r.maxX) / 2, y: r.minY + 300 }, 120, containerLabel(e), e.id);
    } else if (e.kind === 'join') {
      const [a, b] = [d.entities[e.a], d.entities[e.b]];
      const c = a?.kind === 'container' && b?.kind === 'container' ? joinCut(a, b, e) : null;
      if (c) line(at('STEEL-REMOVED'), c.axis === 'x' ? { x: c.at, y: c.from } : { x: c.from, y: c.at }, c.axis === 'x' ? { x: c.at, y: c.to } : { x: c.to, y: c.at }, e.id);
    } else if (e.kind === 'wall') {
      const long = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
      if (long < 1) continue;
      const u = { x: (e.x2 - e.x1) / long, y: (e.y2 - e.y1) / long };
      const h = e.thicknessMm / 2;
      const p = (t: number, s: number): Pt => ({ x: e.x1 + u.x * t - u.y * s, y: e.y1 + u.y * t + u.x * s });
      // the wall is left out where a door or window is
      const gaps = es.filter((o): o is OpeningEntity => o.kind === 'opening' && o.hostId === e.id).flatMap((o) => { const q = openingPlacement(o, e); if (!q) return []; const ts = [q.a, q.b].map((v) => (v.x - e.x1) * u.x + (v.y - e.y1) * u.y); return [[Math.max(0, Math.min(...ts)), Math.min(long, Math.max(...ts))] as const]; }).sort((a, b) => a[0] - b[0]);
      let t = 0;
      for (const [a, b] of [...gaps, [long, long] as const]) { if (a - t > 1) poly(at('WALLS'), [p(t, -h), p(a, -h), p(a, h), p(t, h)], true, e.id); t = Math.max(t, b); }
    } else if (e.kind === 'opening') opening(e, at('OPENINGS'));
    else if (e.kind === 'furniture') { const r = furnitureRect(e); box(at('FURNITURE'), r, e.id); text(at('FURNITURE'), { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 }, 70, FURNITURE_DEFS[e.type].label, e.id); }
    else if (e.kind === 'device') for (const q of deviceSymbol(e)) { if (q.t === 'line') line(at('ELECTRICAL'), q.a, q.b, e.id); else if (q.t === 'circle') circle(at('ELECTRICAL'), q.c, q.r, e.id); else text(at('ELECTRICAL'), q.p, q.h, q.s, e.id); }
    else { const r = entityRect(d, e); if (r) { box(at('OUTDOOR'), r, e.id); text(at('OUTDOOR'), { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 }, 90, OUTDOOR_DEFS[e.type].label, e.id); } }
  }
  for (const r of labels ?? []) if (storey.has(r.levelId)) r.lines.forEach((t, i) => text(on(r.levelId, 'ROOMS'), { x: r.at.x, y: r.at.y + i * 220 }, i ? 110 : 160, t, ''));

  function opening(o: OpeningEntity, layer: string) {
    const host = openingHost(d, o);
    const p = openingPlacement(o, host);
    if (!p) return;
    const wall = host?.kind === 'wall';
    const inward = wall ? p.normal : { x: -p.normal.x, y: -p.normal.y };
    const deep = wall ? host.thicknessMm : host ? liningMm(host.id, p.center, p.normal) : 100;
    const from0 = wall ? -deep / 2 : 0;
    const q = (v: Pt, across: number): Pt => ({ x: v.x + inward.x * across, y: v.y + inward.y * across });
    poly(layer, [q(p.a, from0), q(p.b, from0), q(p.b, from0 + deep), q(p.a, from0 + deep)], true, o.id);
    const door = resolveDoor(o);
    const mid = wall ? 0 : deep / 2;
    const s = door && host ? doorSymbol(door.operation, q(p.a, mid), q(p.b, mid), inward, door.hinge, deep / 2) : null;
    if (s) { for (const v of [...s.solid, ...s.dashed]) poly(layer, v, false, o.id); return; }
    if (OPENING_DEFS[o.type].kind === 'window' || o.type === 'slidingDoor' || !door) { line(layer, q(p.a, mid), q(p.b, mid), o.id); return; }
    const half = { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 };
    for (const [h, t] of door.operation === 'double-swing' ? [[p.a, half], [p.b, half]] as const : [door.hinge === 'end' ? [p.b, p.a] as const : [p.a, p.b] as const]) {
      const w = Math.hypot(t.x - h.x, t.y - h.y);
      const face = from0 + deep;
      // the leaf open at a right angle, and the way its edge goes
      const [c, tip] = [q(h, face), q(h, face + w)];
      line(layer, c, tip, o.id);
      const [a0, a1] = [Math.atan2(t.y - h.y, t.x - h.x), Math.atan2(inward.y, inward.x)];
      const turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      poly(layer, Array.from({ length: 13 }, (_, i) => ({ x: c.x + w * Math.cos(a0 + (turn * i) / 12), y: c.y + w * Math.sin(a0 + (turn * i) / 12) })), false, o.id);
    }
  }
  /** from the outside of the steel to the lining, on the side an opening is in */
  function liningMm(id: string, c: Pt, normal: Pt): number {
    const e = d.entities[id];
    if (e?.kind !== 'container') return 100;
    const i = interiorRect(e);
    return Math.max(1, Math.abs(normal.x) > Math.abs(normal.y) ? (normal.x > 0 ? c.x - i.maxX : i.minX - c.x) : normal.y > 0 ? c.y - i.maxY : i.minY - c.y);
  }

  const some = Number.isFinite(min.x);
  g(999, plain(`${maker || 'Contain3r'} - plans, export version ${DXF_EXPORT_VERSION}, millimetres, design format ${d.schemaVersion}`));
  g(999, plain(DRAWING_NOTICE));
  g(999, plain(DRAWING_ATTRIBUTION));
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4);
  g(9, '$EXTMIN'); g(10, n(some ? min.x : 0)); g(20, n(some ? min.y : 0)); g(30, '0.0');
  g(9, '$EXTMAX'); g(10, n(some ? max.x : 0)); g(20, n(some ? max.y : 0)); g(30, '0.0');
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, '0.0');
  g(0, 'LTYPE'); g(2, 'DASHED'); g(70, 0); g(3, 'Dashed __ __ __'); g(72, 65); g(73, 2); g(40, '300.0'); g(49, '200.0'); g(49, '-100.0');
  g(0, 'ENDTAB');
  const layers = d.levels.flatMap((l) => (Object.keys(DXF_LAYERS) as LayerKey[]).map((k) => [on(l.id, k), ...DXF_LAYERS[k]] as const));
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length + 1);
  g(0, 'LAYER'); g(2, '0'); g(70, 0); g(62, 7); g(6, 'CONTINUOUS');
  for (const [name, color, type] of layers) { g(0, 'LAYER'); g(2, name); g(70, 0); g(62, color); g(6, type); }
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'STYLE'); g(70, 1);
  g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, '0.0'); g(41, '1.0'); g(50, '0.0'); g(71, 0); g(42, '100.0'); g(3, 'txt'); g(4, '');
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'APPID'); g(70, 1); g(0, 'APPID'); g(2, APP); g(70, 0); g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'BLOCKS'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES'); for (const f of body) f(); g(0, 'ENDSEC');
  g(0, 'EOF');
  return `${out.join('\r\n')}\r\n`;
}
