/**
 * Vector drawing sheets (pure, no DOM): a display list in PAPER millimetres, origin top-left,
 * y down. Serialised to SVG here and to vector PDF by the app (jsPDF), so both are identical.
 *
 * A sheet holds one level's floor plan at a standard architectural or metric scale, with an
 * overall and a chained dimension string per axis, room labels (net area and size), a north
 * arrow, a scale bar and a title block that carries the attribution and the planning notice.
 *
 * Scale accuracy: plan coordinates map to paper by exact division by the scale ratio, so a 40'
 * container (12,192 mm) is exactly 254 mm long at 1/4" = 1'-0" (1:48).
 */
import {
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  escapeHtml,
  resolveDoor,
  formatArea,
  formatLength,
  stairRisers,
  type ContainerEntity,
  type DeviceEntity,
  type Design,
  type Entity,
  type OpeningEntity,
} from '@contain3r/model/v4';
import { DEVICE_R_MM, deviceSymbol } from './devices.js';
import { doorSymbol } from './doorsymbol.js';
import { containerRect, entityRect, furnitureRect, interiorRect, openingHost, openingPlacement, joinCut, unionRect, type Pt, type Rect, type Room } from '@contain3r/geometry';

export const DRAWING_ATTRIBUTION = 'Contain3r · originated from the Container Home Layout Tool by Oasis Engineering · © 2025 Oasis Engineering, © 2026 Dewey Straughn (MIT License)';
export const DRAWING_NOTICE = 'PRELIMINARY — planning information only. Not for construction, not engineering, not a permit approval. Verify all dimensions on site; container interiors are typical published sizes.';

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; dash?: number[]; color?: string }
  | { t: 'poly'; pts: Pt[]; closed: boolean; w: number; stroke?: string; fill?: string; dash?: number[] }
  | { t: 'text'; x: number; y: number; text: string; size: number; anchor: 'start' | 'middle' | 'end'; bold?: boolean; rot?: number; color?: string };

export interface PaperSize {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}
/** Landscape sheet sizes (ANSI/ARCH: ASME Y14.1; ISO 216). */
export const PAPER: Record<string, PaperSize> = {
  ansiB: { id: 'ansiB', label: 'ANSI B (17 × 11 in)', widthMm: 431.8, heightMm: 279.4 },
  // twice 17 × 11 in: printed at half size on that, its drawings are to half their scale
  ansiD: { id: 'ansiD', label: 'ANSI D (34 × 22 in)', widthMm: 863.6, heightMm: 558.8 },
  archD: { id: 'archD', label: 'ARCH D (36 × 24 in)', widthMm: 914.4, heightMm: 609.6 },
  a3: { id: 'a3', label: 'A3 (420 × 297 mm)', widthMm: 420, heightMm: 297 },
  a1: { id: 'a1', label: 'A1 (841 × 594 mm)', widthMm: 841, heightMm: 594 },
};

export interface DrawingScale {
  ratio: number;
  label: string;
}
export const IMPERIAL_SCALES: DrawingScale[] = [
  { ratio: 24, label: '1/2" = 1\'-0"' },
  { ratio: 48, label: '1/4" = 1\'-0"' },
  { ratio: 64, label: '3/16" = 1\'-0"' },
  { ratio: 96, label: '1/8" = 1\'-0"' },
  { ratio: 128, label: '3/32" = 1\'-0"' },
  { ratio: 192, label: '1/16" = 1\'-0"' },
  { ratio: 384, label: '1/32" = 1\'-0"' },
  { ratio: 768, label: '1/64" = 1\'-0"' },
];
export const METRIC_SCALES: DrawingScale[] = [20, 50, 100, 200, 500, 1000, 2000].map((r) => ({ ratio: r, label: `1:${r}` }));

export interface SheetOptions {
  paper?: PaperSize;
  /** force a scale ratio (else the largest standard scale that fits) */
  ratio?: number;
  rooms?: readonly Room[];
  sheetNumber?: string;
  date?: string;
  /** plan extents to fit (default: every level, so all sheets share one scale and position) */
  extents?: Rect | null;
  /** name of the drawing (default “Floor plan”) and its planning notice */
  title?: string;
  notice?: string;
  /** leave the furniture out, or draw it without its names */
  furniture?: 'none' | 'outline';
  /** electrical devices of the level are drawn: all, or those that pass */
  devices?: boolean | ((e: DeviceEntity) => boolean);
  /** anything else to draw over the plan: P puts a plan point on the paper, k is paper mm per plan mm */
  overlay?: (P: (x: number, y: number) => Pt, k: number) => Prim[];
}

export interface Sheet {
  widthMm: number;
  heightMm: number;
  scale: DrawingScale;
  /** paper position of plan point (0, 0) and mm-per-paper-mm, for tests */
  origin: Pt;
  title: string;
  prims: Prim[];
}

const MARGIN = 10;
const TITLE_H = 30;
const DIM_SPACE = 22; // paper mm reserved around the plan for dimension strings
const W_HEAVY = 0.5;
const W_MED = 0.35;
const W_LIGHT = 0.18;
const W_FINE = 0.13;

/** Plan extents of every placed item on every level (for a common scale across sheets). */
export function designExtents(d: Design): Rect | null {
  const rs: Rect[] = [];
  for (const id in d.entities) {
    const r = entityRect(d, d.entities[id]!);
    if (r) rs.push(r);
  }
  return unionRect(rs);
}

export function chooseScale(extent: Rect | null, availW: number, availH: number, units: 'imperial' | 'metric', forced?: number): DrawingScale {
  const list = units === 'metric' ? METRIC_SCALES : IMPERIAL_SCALES;
  if (forced) return list.find((s) => s.ratio === forced) ?? { ratio: forced, label: `1:${forced}` };
  if (!extent) return list[1]!;
  const w = extent.maxX - extent.minX;
  const h = extent.maxY - extent.minY;
  return list.find((s) => w / s.ratio <= availW && h / s.ratio <= availH) ?? list[list.length - 1]!;
}

/** Build the floor-plan sheet of one level. */
export function planSheet(d: Design, levelId: string, o: SheetOptions = {}): Sheet {
  const paper = o.paper ?? (d.units === 'metric' ? PAPER.a3! : PAPER.ansiB!);
  const W = paper.widthMm;
  const H = paper.heightMm;
  const level = d.levels.find((l) => l.id === levelId);
  const li = d.levels.findIndex((l) => l.id === levelId);
  const ext = o.extents === undefined ? designExtents(d) : o.extents;
  const areaX = MARGIN + DIM_SPACE;
  const areaY = MARGIN + DIM_SPACE;
  const areaW = W - 2 * MARGIN - 2 * DIM_SPACE;
  const areaH = H - 2 * MARGIN - TITLE_H - 2 * DIM_SPACE - 4;
  const scale = chooseScale(ext, areaW, areaH, d.units, o.ratio);
  const k = 1 / scale.ratio;
  const e = ext ?? { minX: -6000, minY: -6000, maxX: 6000, maxY: 6000 };
  // centre the extents in the drawing area
  const ox = areaX + areaW / 2 - ((e.minX + e.maxX) / 2) * k;
  const oy = areaY + areaH / 2 - ((e.minY + e.maxY) / 2) * k;
  const P = (x: number, y: number): Pt => ({ x: ox + x * k, y: oy + y * k });
  const prims: Prim[] = [];
  const line = (a: Pt, b: Pt, w: number, dash?: number[], color?: string) => prims.push({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w, ...(dash ? { dash } : {}), ...(color ? { color } : {}) });
  const rect = (r: Rect, w: number, fill?: string, stroke = '#000', dash?: number[]) =>
    prims.push({ t: 'poly', pts: [P(r.minX, r.minY), P(r.maxX, r.minY), P(r.maxX, r.maxY), P(r.minX, r.maxY)], closed: true, w, stroke, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
  const text = (p: Pt, s: string, size: number, anchor: 'start' | 'middle' | 'end' = 'middle', bold = false, rot = 0) => prims.push({ t: 'text', x: p.x, y: p.y, text: s, size, anchor, ...(bold ? { bold } : {}), ...(rot ? { rot } : {}) });

  // sheet border
  prims.push({ t: 'poly', pts: [{ x: MARGIN, y: MARGIN }, { x: W - MARGIN, y: MARGIN }, { x: W - MARGIN, y: H - MARGIN }, { x: MARGIN, y: H - MARGIN }], closed: true, w: W_HEAVY, stroke: '#000' });

  const ents = Object.values(d.entities).filter((x) => x.levelId === levelId);
  const by = (kind: Entity['kind']) => ents.filter((x) => x.kind === kind);
  // the level below, as a light dashed underlay
  if (li > 0) for (const c of Object.values(d.entities)) if (c.kind === 'container' && c.levelId === d.levels[li - 1]!.id) rect(containerRect(c), W_FINE, undefined, '#9ca3af', [1.2, 1]);
  // outdoor items (decks, stairs, roofs) first; stairs inside a container after it, or its floor would hide them
  const indoors = (x: Entity) => x.kind === 'outdoor' && x.type === 'stairsInterior';
  const outdoor = (x: Entity, down = false) => {
    if (x.kind !== 'outdoor') return;
    const r = entityRect(d, x)!;
    const def = OUTDOOR_DEFS[x.type];
    if (def.kind === 'site') {
      // landscaping: canopies and post lights as circles (16-gons), the rest as their outline
      if (def.site === 'tree' || def.site === 'shrub' || def.site === 'light') {
        const cx = (r.minX + r.maxX) / 2;
        const cy = (r.minY + r.maxY) / 2;
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2;
          const a1 = ((i + 1) / n) * Math.PI * 2;
          line(P(cx + (Math.cos(a0) * (r.maxX - r.minX)) / 2, cy + (Math.sin(a0) * (r.maxY - r.minY)) / 2), P(cx + (Math.cos(a1) * (r.maxX - r.minX)) / 2, cy + (Math.sin(a1) * (r.maxY - r.minY)) / 2), W_FINE);
        }
        if (def.site === 'tree') text(P(cx, cy), def.label, 1.8);
      } else {
        rect(r, W_FINE, undefined, '#000', def.site === 'paving' ? [2, 1] : undefined);
        if (def.site !== 'fence') text(P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2), def.label, 1.8);
      }
      return;
    }
    if (def.kind === 'roof') {
      rect(r, W_LIGHT, undefined, '#000', [3, 1.5]);
      text(P((r.minX + r.maxX) / 2, r.minY), `${def.label} (overhead)`, 2, 'middle');
      return;
    }
    rect(r, W_LIGHT, def.kind === 'deck' ? '#f5f0e6' : undefined, '#000', down ? [2, 1.2] : undefined);
    if (def.kind === 'stairs') {
      const n = stairRisers(x, 2896).risers;
      const along = x.rot === 0 || x.rot === 180;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (along) line(P(r.minX, r.minY + (r.maxY - r.minY) * t), P(r.maxX, r.minY + (r.maxY - r.minY) * t), W_FINE);
        else line(P(r.minX + (r.maxX - r.minX) * t, r.minY), P(r.minX + (r.maxX - r.minX) * t, r.maxY), W_FINE);
      }
      // direction of travel (up)
      const sgn = x.rot === 180 || x.rot === 270 ? -1 : 1;
      const c = { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 };
      const half = (along ? r.maxY - r.minY : r.maxX - r.minX) * 0.4 * sgn;
      const a = along ? P(c.x, c.y - half) : P(c.x - half, c.y);
      const b = along ? P(c.x, c.y + half) : P(c.x + half, c.y);
      line(a, b, W_LIGHT);
      text(down ? b : a, down ? 'DN' : 'UP', 2, 'middle', true);
    } else text(P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2), def.label, 2.2);
  };
  for (const x of by('outdoor')) if (!indoors(x)) outdoor(x);
  // containers: outer face heavy, inner face light (typical interior)
  for (const c of by('container') as ContainerEntity[]) {
    rect(containerRect(c), W_HEAVY, '#ffffff');
    rect(interiorRect(c), W_LIGHT);
  }
  for (const x of by('outdoor')) if (indoors(x)) outdoor(x);
  // the opening in this floor over an interior stair of the level below, unless a stair here covers it
  if (li > 0)
    for (const x of Object.values(d.entities)) {
      if (!indoors(x) || x.levelId !== d.levels[li - 1]!.id) continue;
      const r = entityRect(d, x)!;
      const covered = by('outdoor').some((o) => {
        const q = indoors(o) ? entityRect(d, o)! : null;
        return q && q.minX < r.maxX && q.maxX > r.minX && q.minY < r.maxY && q.maxY > r.minY;
      });
      if (!covered) outdoor(x, true);
    }
  // wall removals: the shared face drawn dashed (preliminary-engineering)
  for (const j of by('join')) {
    if (j.kind !== 'join') continue;
    const a = d.entities[j.a];
    const b = d.entities[j.b];
    if (a?.kind !== 'container' || b?.kind !== 'container') continue;
    const f = joinCut(a, b, j);
    if (!f) continue;
    const pad = 86; // between the interiors (typical): blank out the doubled walls
    const e = f.full ? 80 : 0; // a whole-wall removal stops at the corner posts
    const r = f.axis === 'x' ? { minX: f.at - pad, maxX: f.at + pad, minY: f.from + e, maxY: f.to - e } : { minX: f.from + e, maxX: f.to - e, minY: f.at - pad, maxY: f.at + pad };
    // a pass-through above the floor stays a wall in plan: only its line is drawn
    if ((f.sillMm ?? 0) <= 2) prims.push({ t: 'poly', pts: [P(r.minX, r.minY), P(r.maxX, r.minY), P(r.maxX, r.maxY), P(r.minX, r.maxY)], closed: true, w: 0, fill: '#ffffff' });
    const s = f.axis === 'x' ? [P(f.at, f.from + e), P(f.at, f.to - e)] : [P(f.from + e, f.at), P(f.to - e, f.at)];
    line(s[0]!, s[1]!, W_LIGHT, [2, 1.2]);
  }
  // interior walls: filled
  for (const w of by('wall')) {
    if (w.kind !== 'wall') continue;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
    const n = { x: (-(w.y2 - w.y1) / len) * (w.thicknessMm / 2), y: ((w.x2 - w.x1) / len) * (w.thicknessMm / 2) };
    prims.push({ t: 'poly', pts: [P(w.x1 + n.x, w.y1 + n.y), P(w.x2 + n.x, w.y2 + n.y), P(w.x2 - n.x, w.y2 - n.y), P(w.x1 - n.x, w.y1 - n.y)], closed: true, w: W_MED, stroke: '#000', fill: '#9ca3af' });
  }
  // furniture: fine outlines with names
  for (const f of by('furniture')) {
    if (f.kind !== 'furniture' || o.furniture === 'none') continue;
    const r = furnitureRect(f);
    rect(r, W_FINE, undefined, '#555');
    if (!o.furniture && (r.maxX - r.minX) * k > 8) text(P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2 + 300), FURNITURE_DEFS[f.type].label, 1.6, 'middle', false);
  }
  // openings
  for (const op of by('opening')) drawOpening(d, op as OpeningEntity, P, prims);
  if (o.devices) for (const e of by('device')) if (e.kind === 'device' && (o.devices === true || o.devices(e))) prims.push(...devicePrims(e, P, k));
  if (o.overlay) prims.push(...o.overlay(P, k));
  // room labels
  for (const r of o.rooms ?? []) {
    if (r.levelId !== levelId || r.widthMm * k < 14 || r.depthMm * k < 8) continue;
    const lines: string[] = [];
    if (r.tag.name || r.tag.use !== 'unassigned') lines.push((r.tag.name || r.tag.use).toUpperCase());
    lines.push(formatArea(r.areaMm2, d.units));
    if (r.rectangular) lines.push(`${formatLength(r.widthMm, d.units)} × ${formatLength(r.depthMm, d.units)}`);
    const c = P(r.labelAt.x, r.labelAt.y);
    lines.forEach((s, i) => text({ x: c.x, y: c.y + (i - (lines.length - 1) / 2) * 3.2 + 1 }, s, i === 0 && lines.length === 3 ? 2.4 : 2.0, 'middle', i === 0 && lines.length === 3));
  }
  // dimensions: chained container edges + overall, along the top (x) and the left (y)
  const conts = by('container') as ContainerEntity[];
  if (conts.length) {
    const rs = conts.map(containerRect);
    const bb = unionRect(rs)!;
    const xs = uniqueSorted(rs.flatMap((r) => [r.minX, r.maxX]));
    const ys = uniqueSorted(rs.flatMap((r) => [r.minY, r.maxY]));
    const top = P(0, bb.minY).y;
    const left = P(bb.minX, 0).x;
    dimChain(prims, xs.length <= 41 ? xs : [bb.minX, bb.maxX], (v) => P(v, 0).x, top - 7, 'x', d.units);
    dimChain(prims, [bb.minX, bb.maxX], (v) => P(v, 0).x, top - 13, 'x', d.units);
    dimChain(prims, ys.length <= 41 ? ys : [bb.minY, bb.maxY], (v) => P(0, v).y, left - 7, 'y', d.units);
    dimChain(prims, [bb.minY, bb.maxY], (v) => P(0, v).y, left - 13, 'y', d.units);
  }
  // north arrow (plan north = up) and scale bar, bottom-left of the drawing area
  const na = { x: MARGIN + 12, y: H - MARGIN - TITLE_H - 16 };
  prims.push({ t: 'poly', pts: [{ x: na.x, y: na.y - 7 }, { x: na.x + 3, y: na.y + 3 }, { x: na.x, y: na.y + 1 }, { x: na.x - 3, y: na.y + 3 }], closed: true, w: W_LIGHT, stroke: '#000', fill: '#000' });
  text({ x: na.x, y: na.y - 9 }, 'N', 3, 'middle', true);
  const unit = d.units === 'metric' ? 1000 : 1524; // 1 m or 5 ft
  const segs = 4;
  const sbx = na.x + 12;
  const sby = na.y + 2;
  for (let i = 0; i < segs; i++) {
    const x0 = sbx + i * unit * k;
    prims.push({ t: 'poly', pts: [{ x: x0, y: sby }, { x: x0 + unit * k, y: sby }, { x: x0 + unit * k, y: sby + 1.5 }, { x: x0, y: sby + 1.5 }], closed: true, w: W_FINE, stroke: '#000', fill: i % 2 ? '#ffffff' : '#000000' });
  }
  text({ x: sbx, y: sby - 1.5 }, '0', 1.8, 'middle');
  text({ x: sbx + segs * unit * k, y: sby - 1.5 }, formatLength(segs * unit, d.units), 1.8, 'middle');
  text({ x: sbx + (segs * unit * k) / 2, y: sby + 5 }, `Scale ${scale.label}`, 2, 'middle');

  const title = `${o.title ?? 'Floor plan'} — ${level?.name ?? ''}`;
  titleBlock(prims, d, paper, { title, scale: scale.label, number: o.sheetNumber ?? `A-${101 + Math.max(0, li)}`, date: o.date, notice: o.notice });
  return { widthMm: W, heightMm: H, scale, origin: { x: ox, y: oy }, title, prims };
}

/** The symbol of a device on paper, never smaller than can be read. */
export function devicePrims(e: DeviceEntity, P: (x: number, y: number) => Pt, k: number, color = '#b91c1c'): Prim[] {
  const grow = Math.max(1, 1.5 / (DEVICE_R_MM * k));
  // enlarged about the point on the wall
  const at = (p: Pt) => P(e.cx + (p.x - e.cx) * grow, e.cy + (p.y - e.cy) * grow);
  return deviceSymbol(e).map((p): Prim => {
    if (p.t === 'line') return { t: 'line', ...xy(at(p.a), at(p.b)), w: W_LIGHT, color };
    if (p.t === 'text') {
      const c = at(p.p);
      const size = Math.max(1.5, p.h * k * grow * 0.9);
      return { t: 'text', x: c.x, y: c.y + size * 0.35, text: p.s, size, anchor: 'middle', bold: true, color };
    }
    const c = at(p.c);
    const r = p.r * k * grow;
    return { t: 'poly', pts: Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos((i / 8) * Math.PI) * r, y: c.y + Math.sin((i / 8) * Math.PI) * r })), closed: true, w: W_LIGHT, stroke: color };
  });
}

export interface TitleBlock {
  title: string;
  /** scale label, or a note such as “not to scale” */
  scale: string;
  number: string;
  date?: string | undefined;
  /** planning notice of a trade's sheet, in place of the general one */
  notice?: string | undefined;
}
/** The border and title block of a sheet. */
export function titleBlock(prims: Prim[], d: Pick<Design, 'name' | 'units'>, paper: PaperSize, t: TitleBlock) {
  const W = paper.widthMm;
  const H = paper.heightMm;
  const line = (a: Pt, b: Pt, w: number) => prims.push({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w });
  const text = (p: Pt, s: string, size: number, anchor: 'start' | 'middle' | 'end' = 'middle', bold = false) => prims.push({ t: 'text', x: p.x, y: p.y, text: s, size, anchor, ...(bold ? { bold } : {}) });
  const tbY = H - MARGIN - TITLE_H;
  line({ x: MARGIN, y: tbY }, { x: W - MARGIN, y: tbY }, W_HEAVY);
  const c1 = W - MARGIN - 150;
  const c2 = W - MARGIN - 60;
  line({ x: c1, y: tbY }, { x: c1, y: H - MARGIN }, W_LIGHT);
  line({ x: c2, y: tbY }, { x: c2, y: H - MARGIN }, W_LIGHT);
  text({ x: MARGIN + 4, y: tbY + 7 }, d.name, 4, 'start', true);
  text({ x: MARGIN + 4, y: tbY + 13 }, t.title, 3, 'start');
  for (const [i, s] of wrap(t.notice ?? DRAWING_NOTICE, Math.floor((c1 - MARGIN - 8) / 1.13)).entries()) text({ x: MARGIN + 4, y: tbY + 19 + i * 2.6 }, s, 1.9, 'start', i === 0);
  text({ x: MARGIN + 4, y: H - MARGIN - 2.5 }, DRAWING_ATTRIBUTION, 1.7, 'start');
  text({ x: c1 + 3, y: tbY + 6 }, `Scale  ${t.scale}`, 2.4, 'start');
  text({ x: c1 + 3, y: tbY + 11 }, `Sheet size  ${paper.label}`, 2, 'start');
  text({ x: c1 + 3, y: tbY + 16 }, `Units  ${d.units === 'metric' ? 'millimetres' : 'feet and inches'}`, 2, 'start');
  text({ x: c1 + 3, y: tbY + 21 }, `Date  ${t.date ?? new Date().toISOString().slice(0, 10)}`, 2, 'start');
  text({ x: c1 + 3, y: tbY + 26 }, 'Containers: ISO 668 external sizes', 1.8, 'start');
  text({ x: c2 + 30, y: tbY + 9 }, 'SHEET', 2, 'middle');
  text({ x: c2 + 30, y: tbY + 20 }, t.number, 7, 'middle', true);
  text({ x: c2 + 30, y: tbY + 26 }, 'Contain3r', 1.8, 'middle');
}
/** An empty sheet with its border and title block, and the area left for drawing (paper mm). */
export function blankSheet(d: Pick<Design, 'name' | 'units'>, t: TitleBlock & { ratio: number }): Sheet & { area: Rect } {
  const paper = d.units === 'metric' ? PAPER.a3! : PAPER.ansiB!;
  const [W, H] = [paper.widthMm, paper.heightMm];
  const prims: Prim[] = [{ t: 'poly', pts: [{ x: MARGIN, y: MARGIN }, { x: W - MARGIN, y: MARGIN }, { x: W - MARGIN, y: H - MARGIN }, { x: MARGIN, y: H - MARGIN }], closed: true, w: W_HEAVY, stroke: '#000' }];
  titleBlock(prims, d, paper, t);
  return { widthMm: W, heightMm: H, scale: { ratio: t.ratio, label: t.scale }, origin: { x: 0, y: 0 }, title: t.title, prims, area: { minX: MARGIN + 6, minY: MARGIN + 6, maxX: W - MARGIN - 6, maxY: H - MARGIN - TITLE_H - 4 } };
}
/** Dimension string on a sheet: ticks at `vals` (plan or height mm), placed on paper by `toPaper`. */
export { dimChain as dimensionString };

function uniqueSorted(v: number[]): number[] {
  const s = [...v].sort((a, b) => a - b);
  const out: number[] = [];
  for (const x of s) if (!out.length || x - out[out.length - 1]! > 0.5) out.push(x);
  return out;
}

function dimChain(prims: Prim[], vals: number[], toPaper: (v: number) => number, at: number, axis: 'x' | 'y', units: 'imperial' | 'metric') {
  if (vals.length < 2) return;
  const ps = vals.map(toPaper);
  const L = (a: Pt, b: Pt, w = W_FINE) => prims.push({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w });
  const pt = (along: number, across: number): Pt => (axis === 'x' ? { x: along, y: across } : { x: across, y: along });
  L(pt(ps[0]!, at), pt(ps[ps.length - 1]!, at));
  ps.forEach((p) => {
    L(pt(p, at - 1.5), pt(p, at + 3)); // extension
    L(pt(p - 0.9, at + 0.9), pt(p + 0.9, at - 0.9), W_LIGHT); // tick
  });
  for (let i = 0; i + 1 < ps.length; i++) {
    const len = Math.abs(ps[i + 1]! - ps[i]!);
    if (len < 6) continue;
    const mid = (ps[i]! + ps[i + 1]!) / 2;
    const p = pt(mid, at - 1.2);
    prims.push({ t: 'text', x: p.x, y: p.y, text: formatLength(vals[i + 1]! - vals[i]!, units), size: 1.9, anchor: 'middle', ...(axis === 'y' ? { rot: -90 } : {}) });
  }
}

function drawOpening(d: Design, o: OpeningEntity, P: (x: number, y: number) => Pt, prims: Prim[]) {
  const host = openingHost(d, o);
  const p = openingPlacement(o, host);
  if (!p) return;
  const def = OPENING_DEFS[o.type];
  // the band to blank: across the host's wall thickness
  let out = 0;
  let inn = 100;
  if (host?.kind === 'wall') {
    out = host.thicknessMm / 2 + 1;
    inn = host.thicknessMm / 2 + 1;
  } else if (host?.kind === 'container') {
    const ir = interiorRect(host);
    const r = containerRect(host);
    inn = Math.abs(p.normal.x) > 0.5 ? (p.normal.x > 0 ? r.maxX - ir.maxX : ir.minX - r.minX) : p.normal.y > 0 ? r.maxY - ir.maxY : ir.minY - r.minY;
    inn += 1;
    out = 1;
  }
  const a = p.a;
  const b = p.b;
  const off = (q: Pt, s: number) => ({ x: q.x + p.normal.x * s, y: q.y + p.normal.y * s });
  prims.push({ t: 'poly', pts: [P(off(a, out).x, off(a, out).y), P(off(b, out).x, off(b, out).y), P(off(b, -inn).x, off(b, -inn).y), P(off(a, -inn).x, off(a, -inn).y)], closed: true, w: 0, fill: '#ffffff' });
  const jamb = (q: Pt) => prims.push({ t: 'line', ...xy(P(off(q, out).x, off(q, out).y), P(off(q, -inn).x, off(q, -inn).y)), w: W_LIGHT });
  jamb(a);
  jamb(b);
  if (def.kind === 'window') {
    for (const s of [out * 0.3 - inn * 0.35, out * 0.3 - inn * 0.65]) prims.push({ t: 'line', ...xy(P(off(a, s).x, off(a, s).y), P(off(b, s).x, off(b, s).y)), w: W_FINE });
    return;
  }
  // a cut-out: the wall line above it, dashed
  if (o.type === 'cutout') {
    for (const s of [out - 1, 1 - inn]) prims.push({ t: 'line', ...xy(P(off(a, s).x, off(a, s).y), P(off(b, s).x, off(b, s).y)), w: W_FINE, dash: [1.2, 0.8] });
    return;
  }
  // doors swing into the container, or towards the chosen face of an interior wall
  const n = host?.kind === 'wall' ? p.normal : { x: -p.normal.x, y: -p.normal.y };
  const base = host?.kind === 'wall' ? 0 : -inn;
  const door = resolveDoor(o);
  // a container door's symbol sits in the middle of the wall's depth
  const mid = (q: Pt): Pt => (host?.kind === 'wall' ? q : { x: q.x + (n.x * inn) / 2, y: q.y + (n.y * inn) / 2 });
  const sym = door && host ? doorSymbol(door.operation, mid(a), mid(b), n, door.hinge, host.kind === 'wall' ? host.thicknessMm / 2 : inn / 2) : null;
  if (sym) {
    for (const line of sym.solid) prims.push({ t: 'poly', pts: line.map((q) => P(q.x, q.y)), closed: false, w: W_LIGHT, stroke: '#000' });
    for (const line of sym.dashed) prims.push({ t: 'poly', pts: line.map((q) => P(q.x, q.y)), closed: false, w: W_FINE, stroke: '#000', dash: [0.8, 0.6] });
    return;
  }
  if (o.type === 'slidingDoor') {
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const s1 = base * 0.5;
    prims.push({ t: 'line', ...xy(P(a.x + n.x * -s1, a.y + n.y * -s1), P(m.x + (b.x - a.x) * 0.08, m.y + (b.y - a.y) * 0.08)), w: W_LIGHT });
    prims.push({ t: 'line', ...xy(P(m.x - (b.x - a.x) * 0.08 + n.x * 30, m.y - (b.y - a.y) * 0.08 + n.y * 30), P(b.x + n.x * 30, b.y + n.y * 30)), w: W_LIGHT });
    return;
  }
  const leaves: [Pt, Pt][] = door?.operation === 'double-swing' ? [[a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }], [b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]] : door?.hinge === 'end' ? [[b, a]] : [[a, b]];
  for (const [h0, t0] of leaves) {
    const h = { x: h0.x + n.x * -base, y: h0.y + n.y * -base };
    const t = { x: t0.x + n.x * -base, y: t0.y + n.y * -base };
    const w = Math.hypot(t.x - h.x, t.y - h.y);
    const open = { x: h.x + n.x * w, y: h.y + n.y * w };
    prims.push({ t: 'line', ...xy(P(h.x, h.y), P(open.x, open.y)), w: W_LIGHT });
    // quarter-circle swing, approximated by a polyline
    const a0 = Math.atan2(n.y, n.x);
    let a1 = Math.atan2(t.y - h.y, t.x - h.x);
    let dlt = a1 - a0;
    while (dlt > Math.PI) dlt -= 2 * Math.PI;
    while (dlt < -Math.PI) dlt += 2 * Math.PI;
    a1 = a0 + dlt;
    const pts: Pt[] = [];
    for (let i = 0; i <= 16; i++) {
      const ang = a0 + ((a1 - a0) * i) / 16;
      pts.push(P(h.x + Math.cos(ang) * w, h.y + Math.sin(ang) * w));
    }
    prims.push({ t: 'poly', pts, closed: false, w: W_FINE, stroke: '#000', dash: [0.8, 0.6] });
  }
}

const xy = (a: Pt, b: Pt) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });

function wrap(s: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of s.split(' ')) {
    if ((cur + ' ' + w).trim().length > max) {
      out.push(cur.trim());
      cur = w;
    } else cur += ' ' + w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const f = (v: number) => (Math.round(v * 1000) / 1000).toString();

/** SVG document (sizes in millimetres; deterministic output). */
export function sheetToSvg(s: Sheet): string {
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${f(s.widthMm)}mm" height="${f(s.heightMm)}mm" viewBox="0 0 ${f(s.widthMm)} ${f(s.heightMm)}" font-family="Helvetica, Arial, sans-serif">`);
  out.push(`<title>${escapeHtml(s.title)}</title>`);
  out.push(`<desc>${escapeHtml(`Scale ${s.scale.label}. ${DRAWING_NOTICE} ${DRAWING_ATTRIBUTION}`)}</desc>`);
  out.push(`<rect width="100%" height="100%" fill="#ffffff"/>`);
  for (const p of s.prims) {
    if (p.t === 'line')
      out.push(`<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" stroke="${p.color ?? '#000'}" stroke-width="${f(p.w)}"${p.dash ? ` stroke-dasharray="${p.dash.map(f).join(' ')}"` : ''} stroke-linecap="square"/>`);
    else if (p.t === 'poly') {
      const pts = p.pts.map((q) => `${f(q.x)},${f(q.y)}`).join(' ');
      const tag = p.closed ? 'polygon' : 'polyline';
      out.push(`<${tag} points="${pts}" fill="${p.fill ?? 'none'}" stroke="${p.w > 0 ? (p.stroke ?? '#000') : 'none'}" stroke-width="${f(p.w)}"${p.dash ? ` stroke-dasharray="${p.dash.map(f).join(' ')}"` : ''} stroke-linejoin="miter"/>`);
    } else {
      const anchor = p.anchor === 'start' ? 'start' : p.anchor === 'end' ? 'end' : 'middle';
      const tr = p.rot ? ` transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"` : '';
      out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${f(p.size)}" text-anchor="${anchor}"${p.bold ? ' font-weight="bold"' : ''} fill="${p.color ?? '#000'}"${tr}>${escapeHtml(p.text)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}

