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
  deviceDef,
  formatArea,
  formatDimension,
  formatLength,
  stairRisers,
  stairUp,
  type ContainerEntity,
  type DeviceEntity,
  type Design,
  type DrawingPrecision,
  chainToleranceMm,
  drawingPrecision,
  parseLength,
  type Entity,
  type OpeningEntity,
} from '@contain3r/model/v4';
import { DEVICE_R_MM, deviceSymbol } from './devices.js';
import { doorSymbol } from './doorsymbol.js';
import { containerRect, entityRect, furnitureRect, interiorRect, openingHost, openingPlacement, joinCut, unionRect, type Pt, type Rect, type Room } from '@contain3r/geometry';

export const DRAWING_ATTRIBUTION = 'Contain3r · originated from the Container Home Layout Tool by Oasis Engineering · © 2025 Oasis Engineering, © 2026 Dewey Straughn (MIT License)';
export const DRAWING_NOTICE = 'PRELIMINARY — planning information only. Not for construction, not engineering, not a permit approval. Verify all dimensions on site; container interiors are typical published sizes.';

/** What a printed dimension stands for: it is compared with this when the sheet is looked over. */
export interface DimOf {
  mm: number;
  /** all parts of its string, exact, as measured in the design */
  string: readonly number[];
  /** what may differ because boxes are stored in whole millimetres */
  slackMm: number;
  units: 'imperial' | 'metric';
  precision: DrawingPrecision;
}

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; dash?: number[]; phase?: number; color?: string }
  | { t: 'poly'; pts: Pt[]; closed: boolean; w: number; stroke?: string; fill?: string; dash?: number[]; phase?: number }
  | { t: 'text'; x: number; y: number; text: string; size: number; anchor: 'start' | 'middle' | 'end'; bold?: boolean; rot?: number; color?: string; dim?: DimOf };

// `phase`: paper mm of the dash pattern already used up where the line begins, so pieces of one line stay in step
export interface PaperSize {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}
/** Sheet sizes, long side across; `upright` turns one (ANSI/ARCH: ASME Y14.1; ISO 216). */
export const PAPER: Record<string, PaperSize> = {
  letter: { id: 'letter', label: 'Letter (11 × 8 1/2 in)', widthMm: 279.4, heightMm: 215.9 },
  legal: { id: 'legal', label: 'Legal (14 × 8 1/2 in)', widthMm: 355.6, heightMm: 215.9 },
  ansiB: { id: 'ansiB', label: 'ANSI B (17 × 11 in)', widthMm: 431.8, heightMm: 279.4 },
  // twice 17 × 11 in: printed at half size on that, its drawings are to half their scale
  ansiD: { id: 'ansiD', label: 'ANSI D (34 × 22 in)', widthMm: 863.6, heightMm: 558.8 },
  archC: { id: 'archC', label: 'ARCH C (24 × 18 in)', widthMm: 609.6, heightMm: 457.2 },
  archD: { id: 'archD', label: 'ARCH D (36 × 24 in)', widthMm: 914.4, heightMm: 609.6 },
  archE: { id: 'archE', label: 'ARCH E (48 × 36 in)', widthMm: 1219.2, heightMm: 914.4 },
  a4: { id: 'a4', label: 'A4 (297 × 210 mm)', widthMm: 297, heightMm: 210 },
  a3: { id: 'a3', label: 'A3 (420 × 297 mm)', widthMm: 420, heightMm: 297 },
  a2: { id: 'a2', label: 'A2 (594 × 420 mm)', widthMm: 594, heightMm: 420 },
  a1: { id: 'a1', label: 'A1 (841 × 594 mm)', widthMm: 841, heightMm: 594 },
  a0: { id: 'a0', label: 'A0 (1189 × 841 mm)', widthMm: 1189, heightMm: 841 },
};

export interface DrawingScale {
  ratio: number;
  label: string;
}
export const IMPERIAL_SCALES: DrawingScale[] = [
  { ratio: 12, label: '1" = 1\'-0"' },
  { ratio: 16, label: '3/4" = 1\'-0"' },
  { ratio: 24, label: '1/2" = 1\'-0"' },
  { ratio: 32, label: '3/8" = 1\'-0"' },
  { ratio: 48, label: '1/4" = 1\'-0"' },
  { ratio: 64, label: '3/16" = 1\'-0"' },
  { ratio: 96, label: '1/8" = 1\'-0"' },
  { ratio: 128, label: '3/32" = 1\'-0"' },
  { ratio: 192, label: '1/16" = 1\'-0"' },
  { ratio: 384, label: '1/32" = 1\'-0"' },
  { ratio: 768, label: '1/64" = 1\'-0"' },
];
export const METRIC_SCALES: DrawingScale[] = [10, 20, 25, 50, 75, 100, 200, 500, 1000, 2000].map((r) => ({ ratio: r, label: `1:${r}` }));

/** What is written in a room: its lines, most important first, and the floor they may stand on. */
export interface RoomLabel {
  levelId: string;
  /** name, area, size; the last ones are left out where they do not fit */
  lines: readonly string[];
  /** short mark for a room too small for its name */
  mark?: string;
  /** plan mm */
  rects: readonly Rect[];
  at: Pt;
}

export interface SheetOptions {
  paper?: PaperSize;
  /** force a scale ratio (else the largest standard scale that fits) */
  ratio?: number;
  rooms?: readonly Room[];
  /** labels from the design snapshot, in place of `rooms` */
  labels?: readonly RoomLabel[];
  /** size of the lettering: over 1 on large sheets, so it still reads on a print at half size */
  letters?: number;
  /** fraction of an inch dimensions are printed to */
  precision?: DrawingPrecision;
  /** paper mm kept clear around the building for marks, before the first string of dimensions */
  clear?: number;
  /** where doors and windows sit along the outer walls, as a string of dimensions of its own */
  openingDims?: boolean;
  sheetNumber?: string;
  date?: string;
  /** plan extents to fit (default: every level, so all sheets share one scale and position) */
  extents?: Rect | null;
  /** name of the drawing (default “Floor plan”) and its planning notice */
  title?: string;
  notice?: string;
  /** trees, paths, fences and lights of the site are drawn (default); on technical sheets they are left out */
  site?: boolean;
  /** leave the furniture out, or draw it without its names */
  furniture?: 'none' | 'outline';
  /** written behind the name of a piece, such as its mark in a schedule */
  pieceMark?: (id: string) => string | undefined;
  /** electrical devices of the level are drawn: all, or those that pass */
  devices?: boolean | ((e: DeviceEntity) => boolean);
  /** a short mark beside each device, such as its circuit; the symbols then keep apart from each other */
  deviceMarks?: (e: DeviceEntity) => string | undefined;
  /** draw this part of the plan only, cut off at its edges: an enlarged detail */
  part?: { rect: Rect; matches: readonly { side: 'left' | 'right' | 'top' | 'bottom'; label: string }[] };
  /** the drawing alone, without border, title block, north arrow and scale bar: composeSheets puts it on a sheet */
  bare?: boolean;
  /** marks outside everything drawn so far, such as those of the sections: `box` is what the drawing takes up */
  outside?: (P: (x: number, y: number) => Pt, box: Rect) => Prim[];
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
  /** “A-101”, as in its title block */
  number?: string;
  prims: Prim[];
}

const MARGIN = 10;
const TITLE_H = 30;
const DIM_SPACE = 24; // paper mm reserved around the plan for dimension strings, at lettering size 1
const DIM_TEXT = 1.9;
/** estimated size of a line of text on paper: Arimo's digits are 0.556 em wide, its capitals up to 0.72 */
export const textWidthMm = (s: string, size: number, bold = false): number => [...s].reduce((w, c) => w + (/[A-Z&@%]/.test(c) ? 0.69 : /[mwMW]/.test(c) ? 0.85 : /[ '’.,:;|iljtfI/-]/.test(c) ? 0.31 : 0.556), 0) * size * (bold ? 1.06 : 1);
/** what of the floor below is shown beyond the edge of a floor, plan mm */
const UNDER_MM = 600;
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

/** What a plan of the building has to fit: everything but the trees, paths, fences and lights round it. */
export function buildingExtents(d: Design): Rect | null {
  return designExtents({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !isSite(e))) });
}
export const isSite = (e: Entity): boolean => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'site';
/** paper mm left for the plan itself, inside the border, the title block and the dimension strings */
const drawingRoom = (paper: PaperSize, letters: number) => ({ w: paper.widthMm - 2 * MARGIN - 2 * DIM_SPACE * letters, h: paper.heightMm - 2 * MARGIN - TITLE_H - 2 * DIM_SPACE * letters - 4 });
/** The same sheet with its short side across. */
export const upright = (p: PaperSize): PaperSize => ({ ...p, id: `${p.id}-upright`, label: `${p.label}, upright`, widthMm: Math.min(p.widthMm, p.heightMm), heightMm: Math.max(p.widthMm, p.heightMm) });
/** What lies inside the border of a sheet and above its title block. */
export const sheetRoom = (p: PaperSize): Rect => ({ minX: MARGIN, minY: MARGIN, maxX: p.widthMm - MARGIN, maxY: p.heightMm - MARGIN - TITLE_H });
/** How much larger lettering is on a sheet that is usually printed at half its size; what is printed as it is needs less, but not under 5 points unless the paper is only letter size. */
export const lettersFor = (p: PaperSize): number => (Math.min(p.widthMm, p.heightMm) >= 550 ? 1.6 : Math.min(p.widthMm, p.heightMm) >= 400 ? 1.25 : Math.min(p.widthMm, p.heightMm) >= 270 ? 1.2 : 1);
/** The way round in which a plan comes out at the larger standard scale; the long side across when it makes no difference. */
export function bestSheet(ext: Rect | null, paper: PaperSize, units: 'imperial' | 'metric', letters = 1): PaperSize {
  const ratio = (p: PaperSize) => {
    const { w, h } = drawingRoom(p, letters);
    return chooseScale(ext, w, h, units).ratio;
  };
  const up = upright(paper);
  return ext && ratio(up) < ratio(paper) ? up : paper;
}

/** Build the floor-plan sheet of one level. */
export function planSheet(d: Design, levelId: string, o: SheetOptions = {}): Sheet {
  const paper = o.paper ?? (d.units === 'metric' ? PAPER.a3! : PAPER.ansiB!);
  const W = paper.widthMm;
  const H = paper.heightMm;
  const level = d.levels.find((l) => l.id === levelId);
  const li = d.levels.findIndex((l) => l.id === levelId);
  const ext = o.part ? o.part.rect : o.extents === undefined ? designExtents(d) : o.extents;
  const L = o.letters ?? 1;
  const space = DIM_SPACE * L;
  const areaX = MARGIN + space;
  const areaY = MARGIN + space;
  const { w: areaW, h: areaH } = drawingRoom(paper, L);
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
  if (!o.bare) prims.push({ t: 'poly', pts: [{ x: MARGIN, y: MARGIN }, { x: W - MARGIN, y: MARGIN }, { x: W - MARGIN, y: H - MARGIN }, { x: MARGIN, y: H - MARGIN }], closed: true, w: W_HEAVY, stroke: '#000' });

  const ents = Object.values(d.entities).filter((x) => x.levelId === levelId && (o.site !== false || !isSite(x)));
  const by = (kind: Entity['kind']) => ents.filter((x) => x.kind === kind);
  // the level below, as a light dashed underlay: as much of it as lies under and round this floor
  if (li > 0) {
    const [a, b] = [P(e.minX - UNDER_MM, e.minY - UNDER_MM), P(e.maxX + UNDER_MM, e.maxY + UNDER_MM)];
    const near = { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
    for (const c of Object.values(d.entities))
      if (c.kind === 'container' && c.levelId === d.levels[li - 1]!.id) {
        const from = prims.length;
        rect(containerRect(c), W_FINE, undefined, '#9ca3af', [1.2, 1]);
        if (o.extents || o.part) prims.push(...prims.splice(from).flatMap((p) => clipPrim(p, near)));
      }
  }
  // outdoor items (decks, stairs, roofs) first; stairs inside a container after it, or its floor would hide them
  const indoors = (x: Entity) => x.kind === 'outdoor' && x.type === 'stairsInterior';
  // the names of decks: they give way to the dimensions
  const deckNames: { p: Extract<Prim, { t: 'text' }>; r: Rect }[] = [];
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
        if (def.site === 'ramp') {
          // its slope is not written: the height it climbs is entered, not drawn
          const up = stairUp(x.rot);
          const [cx, cy] = [(r.minX + r.maxX) / 2 + (up.y ? (r.maxX - r.minX) * 0.3 : 0), (r.minY + r.maxY) / 2 + (up.x ? (r.maxY - r.minY) * 0.3 : 0)];
          const half = x.depthMm * 0.4;
          const top = P(cx + up.x * half, cy + up.y * half);
          line(P(cx - up.x * half, cy - up.y * half), top, W_LIGHT);
          text(top, 'UP', 2, 'middle', true);
        }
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
    } else {
      text(P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2), def.label, 2.2);
      deckNames.push({ p: prims.at(-1) as Extract<Prim, { t: 'text' }>, r: paperBox(P, r) });
    }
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
  // furniture: fine outlines, with the names that fit in them
  const solid: Rect[] = [];
  const unnamed: { name: string; r: Rect }[] = [];
  for (const f of by('furniture')) {
    if (f.kind !== 'furniture' || o.furniture === 'none') continue;
    const r = furnitureRect(f);
    rect(r, W_FINE, undefined, '#555');
    solid.push(paperBox(P, r));
    if (o.furniture) continue;
    const mark = o.pieceMark?.(f.id);
    const label = `${FURNITURE_DEFS[f.type].label}${mark ? ` ${mark}` : ''}`;
    for (const size of [1.6, 1.25]) {
      let name = fitted(label, paperBox(P, r), size, L);
      // a long name that only fits in small letters: its short form in the usual ones
      const short = size < 1.6 && name.length ? SHORT_NAMES[f.type] : undefined;
      const said = short ? fitted(`${short}${mark ? ` ${mark}` : ''}`, paperBox(P, r), 1.6, L) : [];
      if (said.length) name = said;
      prims.push(...name);
      if (name.length) break;
      if (size === 1.25) unnamed.push({ name: label, r: paperBox(P, r) });
    }
  }
  // openings
  for (const op of by('opening')) drawOpening(d, op as OpeningEntity, P, prims);
  if (o.devices) {
    const shown = by('device').flatMap((e) => (e.kind === 'device' && (o.devices === true || (typeof o.devices === 'function' && o.devices(e))) ? [e] : []));
    if (!o.deviceMarks) for (const e of shown) prims.push(...devicePrims(e, P, k, L));
    else prims.push(...markedDevices(shown, o.deviceMarks, P, k, L, prims));
  }
  if (o.overlay) prims.push(...o.overlay(P, k));
  // room labels: where they cover neither other lettering nor, if it can be helped, furniture
  const labels = o.labels ?? (o.rooms ?? []).map((r): RoomLabel => ({
    levelId: r.levelId,
    lines: [...(r.tag.name || r.tag.use !== 'unassigned' ? [r.tag.name || r.tag.use] : []), formatArea(r.areaMm2, d.units), ...(r.rectangular ? [`${formatDimension(r.widthMm, d.units, o.precision)} × ${formatDimension(r.depthMm, d.units, o.precision)}`] : [])],
    rects: r.rects,
    at: r.labelAt,
  }));
  for (const l of o.part ? labels.flatMap((x) => labelIn(x, o.part!.rect)) : labels) if (l.levelId === levelId) prims.push(...placeLabel(l, prims, solid, P, k, L));
  // what is too small for its name has it beside it, with a line to the piece
  const floor = by('container').flatMap((c) => (c.kind === 'container' ? [paperBox(P, interiorRect(c))] : []));
  for (const u of unnamed) prims.push(...nameBeside(u.name, u.r, prims, solid, o.part ? [paperBox(P, o.part.rect)] : floor, L));
  if (o.part) {
    const r = paperBox(P, o.part.rect);
    const border = o.bare ? null : prims.shift()!;
    // where no other part goes on, the marks outside the walls stay
    const on = new Set(o.part.matches.map((m) => m.side));
    const out = 14;
    const cut = { minX: r.minX - (on.has('left') ? 0 : out), maxX: r.maxX + (on.has('right') ? 0 : out), minY: r.minY - (on.has('top') ? 0 : out), maxY: r.maxY + (on.has('bottom') ? 0 : out) };
    const kept = prims.flatMap((p) => clipPrim(p, cut, L));
    prims.length = 0;
    prims.push(...(border ? [border] : []), ...kept, ...matchLines(r, o.part.matches));
  }
  // dimensions, from the building outwards: doors and windows, container edges, overall
  const conts = by('container') as ContainerEntity[];
  /** `loose`: names that are moved afterwards where a dimension stands on them */
  const dimensions = (loose: ReadonlySet<Prim>) => {
    const rs = conts.map(containerRect);
    const bb = unionRect(rs)!;
    const gap = 2 * (1.2 + DIM_TEXT * L) + 0.4;
    const first = gap + (o.clear ?? 0);
    let onto = prims;
    /**
     * Draws strings that much farther out until their numbers and ticks clear the marks outside the walls, as far as the
     * sheet has room. `moved`: how far out the string inside them went already. Says how far these went.
     */
    const clearly = (rows: number, draw: (more: number, over: boolean) => void, other = false, moved = 0): number => {
      const most = Math.max(0, space - first - moved - gap * rows - DIM_TEXT * L - 2);
      const marks = prims.flatMap((q) => (q.t === 'text' && !loose.has(q) ? [textBox(q, L)] : []));
      // a long line is broken at lettering; a tick is too short for that
      const hits = (q: Prim) =>
        q.t === 'text' ? ((b) => marks.some((m) => m.minX < b.maxX && m.maxX > b.minX && m.minY < b.maxY && m.maxY > b.minY))(textBox(q, L)) : q.t === 'line' && Math.hypot(q.x2 - q.x1, q.y2 - q.y1) < 6 && marks.some((m) => crosses(q, m));
      let best: Prim[] | null = null;
      let went = 0;
      // farther out, then on the other side of the building
      const tries = [false, ...(other ? [true] : [])].flatMap((over) => Array.from({ length: Math.floor(most) + 1 }, (_, more) => ({ more, over })));
      for (const { more, over } of tries) {
        onto = [...prims];
        draw(more, over);
        const made = onto.slice(prims.length);
        best ??= made;
        if (made.some(hits)) continue;
        best = made;
        went = more;
        break;
      }
      onto = prims;
      prims.push(...(best ?? []));
      return went;
    };
    const chain = (vals: number[], axis: 'x' | 'y', at: number, out: 1 | -1, boxes = 0) => dimChain(onto, vals, (v) => (axis === 'x' ? P(v, 0).x : P(0, v).y), at, axis, d.units, { letters: L, precision: o.precision, out, boxes });
    for (const [axis, lo, hi] of [['x', bb.minX, bb.maxX], ['y', bb.minY, bb.maxY]] as const) {
      const face = (r: Rect, low: boolean) => (axis === 'x' ? (low ? r.minY : r.maxY) : low ? r.minX : r.maxX);
      let row = 0;
      let far = 0;
      // the strings outside the one of the doors and windows keep their distance from it
      const moved = { low: 0, high: 0 };
      for (const low of [true, false]) {
        const edge = face(bb, low);
        const at = axis === 'x' ? P(0, edge).y : P(edge, 0).x;
        const mids = o.openingDims === false ? [] : by('opening').flatMap((e) => {
          const host = openingHost(d, e as OpeningEntity);
          const p = openingPlacement(e as OpeningEntity, host);
          const n = p ? (axis === 'x' ? p.normal.y : p.normal.x) : 0;
          const [on, along] = p ? (axis === 'x' ? [p.center.y, p.center.x] : [p.center.x, p.center.y]) : [0, 0];
          return p && host?.kind === 'container' && Math.abs(n) > 0.5 && Math.abs(on - edge) < 60 ? [along] : [];
        });
        if (!mids.length) continue;
        const corners = rs.filter((r) => Math.abs(face(r, low) - edge) < 1).flatMap((r) => (axis === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY]));
        moved[low ? 'low' : 'high'] = clearly(low ? 2 : 1, (more) => chain(uniqueSorted([...mids, ...corners]), axis, at + (low ? -first - more : first + more), low ? -1 : 1));
        if (low) row = 1;
        else far = 1;
      }
      const at = axis === 'x' ? P(0, bb.minY).y : P(bb.minX, 0).x;
      const edges = uniqueSorted(rs.flatMap((r) => (axis === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY])));
      // one box long: its edges are the overall size, written once
      const end = axis === 'x' ? P(0, bb.maxY).y : P(bb.maxX, 0).x;
      clearly(row + 1, (more, over) => {
        let n = over ? far : row;
        const to = () => (over ? end + first + moved.high + more + gap * n : at - first - moved.low - more - gap * n);
        const out = over ? 1 : -1;
        if (edges.length > 2 && edges.length <= 41) {
          chain(edges, axis, to(), out);
          n++;
        }
        chain([lo, hi], axis, to(), out, edges.length - 1);
      }, true, moved.low);
    }
  };
  if (conts.length && !o.part) {
    const bare = [...prims];
    const boxes = conts.map((c) => paperBox(P, containerRect(c)));
    dimensions(new Set(deckNames.map((n) => n.p)));
    let places = deckNames.map((n) => ({ n, to: clearOf(n.p, n.r, prims, boxes, L) }));
    // a deck without a free place for its name: the dimensions keep clear of that one
    if (places.some((q) => !q.to)) {
      prims.length = 0;
      prims.push(...bare);
      dimensions(new Set(places.flatMap((q) => (q.to ? [q.n.p] : []))));
      places = places.map(({ n, to }) => ({ n, to: to && clearOf(n.p, n.r, prims, boxes, L) }));
    }
    for (const { n, to } of places) if (to) prims[prims.indexOf(n.p)] = to;
  }
  if (o.outside) prims.push(...o.outside(P, unionRect(prims.slice(o.bare ? 0 : 1).map((p) => primBox(p, L)))!));
  const lettered = () => brokenAtLettering(L === 1 ? prims : prims.map((p) => (p.t === 'text' ? { ...p, size: p.size * L } : p)));
  if (o.bare) return { widthMm: W, heightMm: H, scale, origin: { x: ox, y: oy }, title: o.title ?? 'Floor plan', prims: lettered() };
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
  const number = o.sheetNumber ?? `A-${101 + Math.max(0, li)}`;
  titleBlock(prims, d, paper, { letters: L, title, scale: scale.label, number, date: o.date, notice: o.notice, precision: o.precision });
  return { widthMm: W, heightMm: H, scale, origin: { x: ox, y: oy }, title, number, prims: lettered() };
}

/** What a piece is called on a plan where its whole name would be too small to read. */
const SHORT_NAMES: Readonly<Partial<Record<string, string>>> = { trashBins: 'Bins' };

/** The symbol of a device on paper, never smaller than can be read. */
export function devicePrims(e: DeviceEntity, P: (x: number, y: number) => Pt, k: number, letters = 1, color = '#b91c1c'): Prim[] {
  const grow = Math.max(1, 1.5 / (DEVICE_R_MM * k));
  // enlarged about the point on the wall
  const at = (p: Pt) => P(e.cx + (p.x - e.cx) * grow, e.cy + (p.y - e.cy) * grow);
  return deviceSymbol(e).map((p): Prim => {
    if (p.t === 'line') return { t: 'line', ...xy(at(p.a), at(p.b)), w: W_LIGHT, color };
    if (p.t === 'text') {
      const c = at(p.p);
      // the sheet's lettering size is applied afterwards: a symbol has its own already
      const size = Math.max(1.5, (p.h * k * grow * 0.9) / letters);
      return { t: 'text', x: c.x, y: c.y + size * letters * 0.35, text: p.s, size, anchor: 'middle', bold: true, color };
    }
    const c = at(p.c);
    const r = p.r * k * grow;
    return { t: 'poly', pts: Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos((i / 8) * Math.PI) * r, y: c.y + Math.sin((i / 8) * Math.PI) * r })), closed: true, w: W_LIGHT, stroke: color };
  });
}

/** What of a drawn part lies in a rectangle of the paper: lines and outlines cut at its edges, lettering whole, in the part its middle is in. */
export function clipPrim(p: Prim, r: Rect, letters = 1): Prim[] {
  if (p.t === 'text') {
    const b = textBox(p, letters);
    const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    if (c.x < r.minX || c.x >= r.maxX || c.y < r.minY || c.y >= r.maxY) return [];
    // it belongs to this part: long lettering is moved in where it would stick out, a mark stays in its circle
    if (b.maxX - b.minX < 10 && b.maxY - b.minY < 10) return [p];
    const dx = Math.max(0, r.minX + 0.5 - b.minX) - Math.max(0, b.maxX + 0.5 - r.maxX);
    const dy = Math.max(0, r.minY + 0.5 - b.minY) - Math.max(0, b.maxY + 0.5 - r.maxY);
    return b.maxX - b.minX > r.maxX - r.minX ? [] : [dx || dy ? shifted(p, dx, dy) : p];
  }
  const cutLine = (a: Pt, b: Pt): [Pt, Pt] | null => {
    let [t0, t1] = [0, 1];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    for (const [q, d] of [[a.x - r.minX, -dx], [r.maxX - a.x, dx], [a.y - r.minY, -dy], [r.maxY - a.y, dy]] as const) {
      if (Math.abs(d) < 1e-9) { if (q < 0) return null; continue; }
      const t = q / d;
      if (d < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    return t1 - t0 < 1e-9 ? null : [{ x: a.x + dx * t0, y: a.y + dy * t0 }, { x: a.x + dx * t1, y: a.y + dy * t1 }];
  };
  if (p.t === 'line') {
    const c = cutLine({ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 });
    return c ? [{ ...p, x1: c[0].x, y1: c[0].y, x2: c[1].x, y2: c[1].y }] : [];
  }
  const b = boxOf(p.pts);
  if (b.minX >= r.minX && b.maxX <= r.maxX && b.minY >= r.minY && b.maxY <= r.maxY) return [p];
  // the circle of a mark or a symbol is drawn whole, by the part its middle is in
  if (p.closed && p.pts.length >= 12 && b.maxX - b.minX < 10 && b.maxY - b.minY < 10) {
    const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    return c.x >= r.minX && c.x < r.maxX && c.y >= r.minY && c.y < r.maxY ? [p] : [];
  }
  if (b.maxX <= r.minX || b.minX >= r.maxX || b.maxY <= r.minY || b.minY >= r.maxY) return [];
  const out: Prim[] = [];
  if (p.fill && p.closed) {
    let pts: Pt[] = p.pts.map((q) => ({ x: q.x, y: q.y }));
    for (const [k, at, more] of [['x', r.minX, true], ['x', r.maxX, false], ['y', r.minY, true], ['y', r.maxY, false]] as const) {
      const inside = (q: Pt) => (more ? q[k] >= at : q[k] <= at);
      pts = pts.flatMap((q, i) => {
        const before = pts[(i + pts.length - 1) % pts.length]!;
        const t = (at - before[k]) / (q[k] - before[k]);
        const edge = { x: before.x + (q.x - before.x) * t, y: before.y + (q.y - before.y) * t };
        return inside(q) ? (inside(before) ? [q] : [edge, q]) : inside(before) ? [edge] : [];
      });
      if (!pts.length) break;
    }
    // its surface is cut; its outline is drawn below, without a line along the cut
    if (pts.length > 2) out.push({ t: 'poly', pts, closed: true, w: 0, fill: p.fill });
  }
  if (p.w > 0) {
    const n = p.closed ? p.pts.length : p.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const c = cutLine(p.pts[i]!, p.pts[(i + 1) % p.pts.length]!);
      if (c) out.push({ t: 'line', x1: c[0].x, y1: c[0].y, x2: c[1].x, y2: c[1].y, w: p.w, ...(p.dash ? { dash: p.dash } : {}), ...(p.stroke ? { color: p.stroke } : {}) });
    }
  }
  return out;
}
/** The label of a room in a part of the plan: in what of the room is there, unless that is a sliver. */
function labelIn(l: RoomLabel, r: Rect): RoomLabel[] {
  const rects = l.rects.map((q) => ({ minX: Math.max(q.minX, r.minX), maxX: Math.min(q.maxX, r.maxX), minY: Math.max(q.minY, r.minY), maxY: Math.min(q.maxY, r.maxY) })).filter((q) => q.maxX > q.minX && q.maxY > q.minY);
  const area = (q: Rect) => (q.maxX - q.minX) * (q.maxY - q.minY);
  const here = rects.reduce((n, q) => n + area(q), 0);
  if (!here || (here < 2e6 && here < l.rects.reduce((n, q) => n + area(q), 0) * 0.5)) return [];
  const inside = rects.some((q) => l.at.x > q.minX && l.at.x < q.maxX && l.at.y > q.minY + 500 && l.at.y < q.maxY - 500);
  const big = rects.reduce((a, b) => (area(b) > area(a) ? b : a));
  return [{ ...l, rects, at: inside ? l.at : { x: (big.minX + big.maxX) / 2, y: (big.minY + big.maxY) / 2 } }];
}
/** Where a detail goes on, on which sheet: a heavy broken line with its label outside it. */
function matchLines(r: Rect, ms: readonly { side: 'left' | 'right' | 'top' | 'bottom'; label: string }[]): Prim[] {
  return ms.flatMap(({ side, label }): Prim[] => {
    const v = side === 'left' || side === 'right';
    const at = { left: r.minX, right: r.maxX, top: r.minY, bottom: r.maxY }[side];
    const [mx, my] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2];
    return [
      v ? { t: 'line', x1: at, y1: r.minY - 3, x2: at, y2: r.maxY + 3, w: 0.6, dash: [8, 2, 2, 2] } : { t: 'line', x1: r.minX - 3, y1: at, x2: r.maxX + 3, y2: at, w: 0.6, dash: [8, 2, 2, 2] },
      v ? { t: 'text', x: at + (side === 'left' ? -3 : 6), y: my, text: label, size: 2.4, anchor: 'middle', bold: true, rot: -90 } : { t: 'text', x: mx, y: at + (side === 'top' ? -3 : 6), text: label, size: 2.4, anchor: 'middle', bold: true },
    ];
  });
}
/** A piece of a floor plan drawn larger, and what it borders on. */
export interface PlanPart {
  rect: Rect;
  /** the parts that go on at its edges */
  next: { side: 'left' | 'right' | 'top' | 'bottom'; part: number }[];
}
/**
 * What stands on a floor in pieces of at most w × h plan mm. Wings that do not touch are pieces of their own; a
 * wing that is too large is cut, away from the places in `avoid`, such as doors and walls. Every piece is as large
 * as what stands in it: a courtyard or an empty corner is in none. A cut through nothing gives no match line.
 */
export function planParts(things: readonly Rect[], w: number, h: number, avoid: { x: readonly number[]; y: readonly number[] }): PlanPart[] {
  const wings: Rect[][] = [];
  for (const r of things) {
    const touch = (q: Rect) => q.minX <= r.maxX + TOUCH && q.maxX >= r.minX - TOUCH && q.minY <= r.maxY + TOUCH && q.maxY >= r.minY - TOUCH;
    const on = wings.filter((g) => g.some(touch));
    for (const g of on) wings.splice(wings.indexOf(g), 1);
    wings.push([r, ...on.flat()]);
  }
  const cuts = (lo: number, hi: number, room: number, near: readonly number[]): number[] => {
    const n = Math.ceil((hi - lo) / room - 1e-6);
    const out = [lo];
    for (let i = 1; i < n; i++) {
      const even = lo + ((hi - lo) * i) / n;
      // no piece gets larger than there is room for
      const slack = Math.max(0, (room - (hi - lo) / n) / 2);
      const tries = Array.from({ length: 21 }, (_, k) => even + ((k - 10) / 10) * slack);
      // the place near the even cut that is furthest from anything one would not cut
      const free = (x: number) => Math.min(600, ...near.map((q) => Math.abs(q - x)));
      out.push(tries.reduce((a, b) => (free(b) > free(a) + 1 || (Math.abs(free(b) - free(a)) <= 1 && Math.abs(b - even) < Math.abs(a - even)) ? b : a)));
    }
    return [...out, hi];
  };
  const cells = wings
    .map((g) => ({ g, b: unionRect(g)! }))
    .sort((p, q) => p.b.minY - q.b.minY || p.b.minX - q.b.minX)
    .flatMap(({ g, b }, wing) => {
      const [xs, ys] = [cuts(b.minX, b.maxX, w, avoid.x), cuts(b.minY, b.maxY, h, avoid.y)];
      return ys.slice(1).flatMap((y1, row) =>
        xs.slice(1).flatMap((x1, col) => {
          const here = g.map((q) => ({ minX: Math.max(q.minX, xs[col]!), maxX: Math.min(q.maxX, x1), minY: Math.max(q.minY, ys[row]!), maxY: Math.min(q.maxY, y1) })).filter((q) => q.maxX - q.minX > 1 && q.maxY - q.minY > 1);
          return here.length ? [{ wing, here, rect: unionRect(here)! }] : [];
        }),
      );
    });
  const over = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
  return cells.map((c) => ({
    rect: c.rect,
    next: cells.flatMap((q, part): PlanPart['next'] => {
      if (q === c || q.wing !== c.wing) return [];
      const meets = (f: (a: Rect, b: Rect) => boolean) => c.here.some((a) => q.here.some((b) => f(a, b)));
      if (meets((a, b) => Math.abs(a.maxX - b.minX) < 1 && over(a.minY, a.maxY, b.minY, b.maxY)) && c.rect.maxX <= q.rect.minX + 1) return [{ side: 'right', part }];
      if (meets((a, b) => Math.abs(a.minX - b.maxX) < 1 && over(a.minY, a.maxY, b.minY, b.maxY)) && c.rect.minX >= q.rect.maxX - 1) return [{ side: 'left', part }];
      if (meets((a, b) => Math.abs(a.maxY - b.minY) < 1 && over(a.minX, a.maxX, b.minX, b.maxX)) && c.rect.maxY <= q.rect.minY + 1) return [{ side: 'bottom', part }];
      if (meets((a, b) => Math.abs(a.minY - b.maxY) < 1 && over(a.minX, a.maxX, b.minX, b.maxX)) && c.rect.minY >= q.rect.maxY - 1) return [{ side: 'top', part }];
      return [];
    }),
  }));
}
/** wings this close are one */
const TOUCH = 60;

const grown = (r: Rect, by: number): Rect => ({ minX: r.minX - by, maxX: r.maxX + by, minY: r.minY - by, maxY: r.maxY + by });
export const primBox = (p: Prim, letters: number): Rect => (p.t === 'text' ? textBox(p, letters) : p.t === 'line' ? boxOf([{ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }]) : boxOf(p.pts));
export const shifted = (p: Prim, dx: number, dy: number): Prim =>
  p.t === 'text' ? { ...p, x: p.x + dx, y: p.y + dy } : p.t === 'line' ? { ...p, x1: p.x1 + dx, y1: p.y1 + dy, x2: p.x2 + dx, y2: p.y2 + dy } : { ...p, pts: p.pts.map((q) => ({ x: q.x + dx, y: q.y + dy })) };
/** paper mm a symbol may leave its place, so that it still reads as being there */
const SHIFT_MM = 9;
/**
 * Device symbols that keep apart, each with its mark beside it. On a wall a symbol only slides along
 * the wall; one on the ceiling gives way to those on the walls. A mark takes the first place round
 * its symbol where it covers nothing: in front of it, beside it, and never on the wall behind it.
 */
function markedDevices(devices: readonly DeviceEntity[], mark: (e: DeviceEntity) => string | undefined, P: (x: number, y: number) => Pt, k: number, letters: number, under: readonly Prim[]): Prim[] {
  const GAP = 0.5;
  const items = [...devices].sort((a, b) => (a.id < b.id ? -1 : 1)).map((e) => {
    const prims = devicePrims(e, P, k, letters);
    const bs = prims.map((p) => primBox(p, letters));
    const wall = deviceDef(e.type).mount === 'wall';
    return { e, prims, box: { minX: Math.min(...bs.map((b) => b.minX)), maxX: Math.max(...bs.map((b) => b.maxX)), minY: Math.min(...bs.map((b) => b.minY)), maxY: Math.max(...bs.map((b) => b.maxY)) }, wall, slide: (wall ? (e.rot === 90 || e.rot === 270 ? 'y' : 'x') : null) as 'x' | 'y' | null, dx: 0, dy: 0 };
  });
  type Item = (typeof items)[number];
  const now = (i: Item): Rect => ({ minX: i.box.minX + i.dx, maxX: i.box.maxX + i.dx, minY: i.box.minY + i.dy, maxY: i.box.maxY + i.dy });
  const move = (i: Item, axis: 'x' | 'y', by: number) => {
    if (axis === 'x') i.dx = Math.max(-SHIFT_MM, Math.min(SHIFT_MM, i.dx + by));
    else i.dy = Math.max(-SHIFT_MM, Math.min(SHIFT_MM, i.dy + by));
  };
  for (let round = 0, again = true; again && round < 60; round++) {
    again = false;
    for (let n = 1; n < items.length; n++)
      for (let m = 0; m < n; m++) {
        const [a, b] = [items[m]!, items[n]!];
        const [p, q] = [now(a), now(b)];
        const over = { x: Math.min(p.maxX, q.maxX) - Math.max(p.minX, q.minX) + GAP, y: Math.min(p.maxY, q.maxY) - Math.max(p.minY, q.minY) + GAP };
        if (over.x <= 0.01 || over.y <= 0.01) continue;
        again = true;
        const both = a.wall === b.wall;
        const axis = both ? (a.slide && a.slide === b.slide ? a.slide : over.x <= over.y ? 'x' : 'y') : over.x <= over.y ? 'x' : 'y';
        const way = (axis === 'x' ? p.minX + p.maxX - q.minX - q.maxX : p.minY + p.maxY - q.minY - q.maxY) > 0 ? 1 : -1;
        const free = (i: Item) => i.slide === null || i.slide === axis;
        // on walls that meet each slides along its own
        const [fa, fb] = both ? [free(a), free(b)] : [!a.wall, !b.wall];
        if (fa) move(a, axis, (way * over[axis]) / (fb ? 2 : 1));
        if (fb) move(b, axis, (-way * over[axis]) / (fa ? 2 : 1));
      }
  }
  // a door leaf hardly longer than the letters over it cannot be broken for them: the letters slide off it
  const leaves = under.filter((p) => p.t === 'line' && !p.dash && p.w <= W_LIGHT && Math.hypot(p.x2 - p.x1, p.y2 - p.y1) < 8 * letters);
  for (const i of items) {
    const words = i.prims.flatMap((p) => (p.t === 'text' ? [textBox(p, letters)] : []));
    const struck = (dx: number, dy: number) => words.some((b) => leaves.some((l) => crosses(l, { minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy })));
    if (!words.length || !struck(i.dx, i.dy)) continue;
    const free = (dx: number, dy: number) => !struck(dx, dy) && !items.some((o) => o !== i && overlap(now(o), { minX: i.box.minX + dx, maxX: i.box.maxX + dx, minY: i.box.minY + dy, maxY: i.box.maxY + dy }) > 0);
    const to = Array.from({ length: SHIFT_MM * 4 }, (_, n) => ((n >> 1) + 1) * (n % 2 ? -0.5 : 0.5)).flatMap((by) => [...(i.slide === 'y' ? [] : [[i.dx + by, i.dy] as const]), ...(i.slide === 'x' ? [] : [[i.dx, i.dy + by] as const])]).find(([x, y]) => free(x, y));
    if (to) [i.dx, i.dy] = to;
  }
  const out: Prim[] = items.flatMap((i) => i.prims.map((p) => shifted(p, i.dx, i.dy)));
  const taken = [...items.map(now), ...under.flatMap((p) => (p.t === 'text' ? [textBox(p, letters)] : []))];
  const size = 1.5;
  for (const i of items) {
    const s = mark(i.e);
    if (!s) continue;
    const r = now(i);
    const c = { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 };
    const [w, h] = [textWidthMm(s, size * letters) / 2 + 0.4, size * letters * 0.47];
    const [N, S, W, E] = [[c.x, r.minY - h - 0.3], [c.x, r.maxY + h + 0.3], [r.minX - w, c.y], [r.maxX + w, c.y]] as const;
    const [NE, SE, NW, SW] = [[r.maxX + w, r.minY + h], [r.maxX + w, r.maxY - h], [r.minX - w, r.minY + h], [r.minX - w, r.maxY - h]] as const;
    // the wall is behind the symbol: below it when it faces north
    const spots = !i.wall ? [E, SE, W, SW, S, N, NE, NW] : i.e.rot === 0 ? [N, E, W, NE, NW] : i.e.rot === 180 ? [S, E, W, SE, SW] : i.e.rot === 90 ? [E, N, S, NE, SE] : [W, N, S, NW, SW];
    const at = (p: readonly [number, number]): Rect => ({ minX: p[0] - w, maxX: p[0] + w, minY: p[1] - h, maxY: p[1] + h });
    const cost = (p: readonly [number, number]) => taken.reduce((t, q) => t + overlap(grown(at(p), -0.05), q), 0);
    // beside its symbol; where all of that is taken, the nearest free place a little farther out, with a line to the symbol
    const near = spots.reduce((x, y) => (cost(y) < cost(x) - 0.01 ? y : x));
    const ring = cost(near) < 0.05 ? [] : [1.5, 3, 4.5, 6].flatMap((far) => Array.from({ length: 16 }, (_, n) => [c.x + Math.cos((n * Math.PI) / 8) * (far * letters + w + (r.maxX - r.minX) / 2), c.y + Math.sin((n * Math.PI) / 8) * (far * letters + h + (r.maxY - r.minY) / 2)] as const));
    const beyond = ring.find((p) => cost(p) < 0.01);
    const best = beyond ?? near;
    if (beyond) {
      const [b, e] = [at(beyond), { x: Math.max(r.minX, Math.min(r.maxX, beyond[0])), y: Math.max(r.minY, Math.min(r.maxY, beyond[1])) }];
      out.push({ t: 'line', x1: Math.max(b.minX, Math.min(b.maxX, e.x)), y1: Math.max(b.minY, Math.min(b.maxY, e.y)), x2: e.x, y2: e.y, w: W_FINE, color: '#1d4ed8' });
    }
    taken.push(at(best));
    out.push({ t: 'text', x: best[0], y: best[1] + size * letters * 0.27, text: s, size, anchor: 'middle', color: '#1d4ed8' });
  }
  return out;
}

/** what stands under the sheet number until stampMaker puts the version there */
const DRAWING_MAKER = 'Contain3r';
/** “Contain3r v1.0.0 (Build 78, 0b94999)”: which version made a drawing or document */
export const makerLabel = (p: { appVersion: string; build?: string | undefined }) => `${DRAWING_MAKER} v${p.appVersion}${p.build ? ` (${p.build})` : ''}`;
/** The sheet with the version that made it in its title block, so a loose print can be traced. */
export const stampMaker = <S extends Sheet>(s: S, maker: string, revision?: number): S => {
  const [mid, last] = titleColumns(s.widthMm);
  const fitted = (p: Extract<Prim, { t: 'text' }>, text: string, room: number) => ({ ...p, text, size: p.size * Math.min(1, (room * 0.94) / textWidthMm(text, p.size)) });
  return {
    ...s,
    prims: s.prims.map((p) =>
      p.t !== 'text' ? p : p.text === DRAWING_MAKER ? fitted(p, maker, s.widthMm - MARGIN - last) : revision !== undefined && /^Date {2}\d{4}-\d\d-\d\d$/.test(p.text) ? fitted(p, `${p.text}   Revision ${revision}`, last - mid - 5) : p,
    ),
  };
};
export interface KeyItem { label: string; w?: number; color?: string; dash?: number[] | undefined }
/**
 * The foot of a sheet of plans, at lettering size 1 from its upper left corner: north, a scale bar, and the key to
 * the lines, in as many rows as the width asks for. `k`: paper mm per plan mm before the lettering is made larger.
 */
export function planFoot(units: 'imperial' | 'metric', scale: DrawingScale, k: number, widthMm: number, key: readonly KeyItem[] = []): Prim[] {
  const out: Prim[] = [
    { t: 'poly', pts: [{ x: 3, y: 3.5 }, { x: 6, y: 13.5 }, { x: 3, y: 11.5 }, { x: 0, y: 13.5 }], closed: true, w: W_LIGHT, stroke: '#000', fill: '#000' },
    { t: 'text', x: 3, y: 2.6, text: 'N', size: 3, anchor: 'middle', bold: true },
  ];
  // 1 m or 5 ft, halved until four of them are no wider than a third of the sheet
  let unit = units === 'metric' ? 1000 : 1524;
  while (4 * unit * k > widthMm / 3) unit /= units === 'metric' ? 2 : 5;
  const x0 = 13;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [x0 + i * unit * k, x0 + (i + 1) * unit * k];
    out.push({ t: 'poly', pts: [{ x: a, y: 9 }, { x: b, y: 9 }, { x: b, y: 10.5 }, { x: a, y: 10.5 }], closed: true, w: W_FINE, stroke: '#000', fill: i % 2 ? '#ffffff' : '#000000' });
  }
  const end = x0 + 4 * unit * k;
  out.push({ t: 'text', x: x0, y: 7.5, text: '0', size: 1.8, anchor: 'middle' }, { t: 'text', x: end, y: 7.5, text: formatLength(4 * unit, units), size: 1.8, anchor: 'middle' }, { t: 'text', x: x0, y: 14, text: `Scale ${scale.label}`, size: 2, anchor: 'start' });
  const from = Math.max(end + 9, x0 + textWidthMm(`Scale ${scale.label}`, 2) + 6);
  let [x, y] = [from, 5];
  for (const i of key) {
    const need = (i.w ? 14 : 0) + textWidthMm(i.label, 1.8) + 7;
    if (x + need > widthMm && x > from) [x, y] = [from, y + 3.6];
    if (i.w) out.push({ t: 'line', x1: x, y1: y, x2: x + 12, y2: y, w: i.w, ...(i.color ? { color: i.color } : {}), ...(i.dash ? { dash: i.dash } : {}) });
    out.push({ t: 'text', x: x + (i.w ? 14 : 0), y: y + 0.65, text: i.label, size: 1.8, anchor: 'start' });
    x += need;
  }
  return out;
}
/** A small plan of a floor that shows where the parts of a sheet are: shaded, each with its number. */
export function keyPlan(things: readonly Rect[], parts: readonly { rect: Rect; label: string; here: boolean }[], widthMm: number, heightMm: number): Prim[] {
  const all = unionRect([...things])!;
  const k = Math.min(widthMm / (all.maxX - all.minX), heightMm / (all.maxY - all.minY));
  const [ox, oy] = [(widthMm - (all.maxX - all.minX) * k) / 2, (heightMm - (all.maxY - all.minY) * k) / 2];
  const at = (r: Rect) => ({ minX: ox + (r.minX - all.minX) * k, maxX: ox + (r.maxX - all.minX) * k, minY: oy + (r.minY - all.minY) * k, maxY: oy + (r.maxY - all.minY) * k });
  const shape = (r: Rect, w: number, fill?: string, dash?: number[]): Prim => { const q = at(r); return { t: 'poly', pts: [{ x: q.minX, y: q.minY }, { x: q.maxX, y: q.minY }, { x: q.maxX, y: q.maxY }, { x: q.minX, y: q.maxY }], closed: true, w, stroke: '#000', ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) }; };
  // the parts of this sheet first; of the others those that have room for their number
  const named: (typeof parts)[number][] = [];
  const middle = (p: (typeof parts)[number]) => { const q = at(p.rect); return { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 }; };
  for (const p of [...parts].sort((a, b) => Number(b.here) - Number(a.here)))
    if (named.every((q) => Math.abs(middle(q).x - middle(p).x) > 1.6 * Math.max(p.label.length, q.label.length) || Math.abs(middle(q).y - middle(p).y) > 2.6)) named.push(p);
  return [
    ...things.map((r) => shape(r, W_FINE, '#ffffff')),
    ...parts.filter((p) => p.here).flatMap((p) => things.flatMap((r) => { const q = { minX: Math.max(r.minX, p.rect.minX), maxX: Math.min(r.maxX, p.rect.maxX), minY: Math.max(r.minY, p.rect.minY), maxY: Math.min(r.maxY, p.rect.maxY) }; return q.maxX - q.minX > 1 && q.maxY - q.minY > 1 ? [shape(q, W_FINE, '#c7d2fe')] : []; })),
    ...parts.map((p) => shape(p.rect, p.here ? W_MED : W_FINE, undefined, p.here ? undefined : [1, 0.8])),
    ...named.map((p): Prim => { const q = at(p.rect); return { t: 'text', x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 + 0.8, text: p.label, size: 2.2, anchor: 'middle', bold: p.here }; }),
  ];
}

export interface TitleBlock {
  /** the lettering is drawn this much larger than laid out (planSheet's `letters`) */
  letters?: number;
  title: string;
  /** scale label, or a note such as “not to scale” */
  scale: string;
  number: string;
  date?: string | undefined;
  /** planning notice of a trade's sheet, in place of the general one */
  notice?: string | undefined;
  /** the fraction of an inch its dimensions are written to */
  precision?: DrawingPrecision | undefined;
}
/** Where the middle and the last column of a title block begin. */
const titleColumns = (W: number): [number, number] => {
  const inner = W - 2 * MARGIN;
  return [W - MARGIN - Math.min(150, inner * 0.46), W - MARGIN - Math.min(60, inner * 0.2)];
};
/** The border and title block of a sheet. */
export function titleBlock(prims: Prim[], d: Pick<Design, 'name' | 'units'>, paper: PaperSize, t: TitleBlock) {
  const W = paper.widthMm;
  const H = paper.heightMm;
  const line = (a: Pt, b: Pt, w: number) => prims.push({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w });
  const text = (p: Pt, s: string, size: number, anchor: 'start' | 'middle' | 'end' = 'middle', bold = false) => prims.push({ t: 'text', x: p.x, y: p.y, text: s, size, anchor, ...(bold ? { bold } : {}) });
  const tbY = H - MARGIN - TITLE_H;
  line({ x: MARGIN, y: tbY }, { x: W - MARGIN, y: tbY }, W_HEAVY);
  // on a narrow sheet the columns narrow with it, and lettering that would leave its column gets smaller
  const [c1, c2] = titleColumns(W);
  const L = t.letters ?? 1;
  const fit = (s: string, size: number, mm: number, bold = false) => size * Math.min(1, (mm * 0.94) / Math.max(1e-6, textWidthMm(s, size * L, bold)));
  const left = c1 - MARGIN - 7;
  line({ x: c1, y: tbY }, { x: c1, y: H - MARGIN }, W_LIGHT);
  line({ x: c2, y: tbY }, { x: c2, y: H - MARGIN }, W_LIGHT);
  text({ x: MARGIN + 4, y: tbY + 7 }, d.name, fit(d.name, 4, left, true), 'start', true);
  text({ x: MARGIN + 4, y: tbY + 13 }, t.title, fit(t.title, 3, left), 'start');
  for (const [i, s] of wrapMm(t.notice ?? DRAWING_NOTICE, (c1 - MARGIN - 8) * 0.95, 1.9 * (t.letters ?? 1)).entries()) text({ x: MARGIN + 4, y: tbY + 18 + i * 1.3 * 1.9 * (t.letters ?? 1) }, s, 1.9, 'start', i === 0);
  text({ x: MARGIN + 4, y: H - MARGIN - 2.5 }, DRAWING_ATTRIBUTION, fit(DRAWING_ATTRIBUTION, 1.7, left * 1.04), 'start');
  const mid = c2 - c1 - 5;
  text({ x: c1 + 3, y: tbY + 6 }, `Scale  ${t.scale}`, fit(`Scale  ${t.scale}`, 2.4, mid), 'start');
  text({ x: c1 + 3, y: tbY + 11 }, `Sheet size  ${paper.label}`, fit(`Sheet size  ${paper.label}`, 2, mid), 'start');
  text({ x: c1 + 3, y: tbY + 16 }, `Units  ${d.units === 'metric' ? 'millimetres' : `feet and inches, each to ${(t.precision ?? drawingPrecision()) === 1 ? '1' : `1/${t.precision ?? drawingPrecision()}`}"`}`, 2, 'start');
  text({ x: c1 + 3, y: tbY + 21 }, `Date  ${t.date ?? new Date().toISOString().slice(0, 10)}`, 2, 'start');
  text({ x: c1 + 3, y: tbY + 26 }, 'Containers: ISO 668 external sizes', fit('Containers: ISO 668 external sizes', 1.8, mid), 'start');
  const c3 = (c2 + W - MARGIN) / 2;
  text({ x: c3, y: tbY + 9 }, 'SHEET', 2, 'middle');
  text({ x: c3, y: tbY + 20 }, t.number, fit(t.number, 7, W - MARGIN - c2 - 4, true), 'middle', true);
  text({ x: c3, y: tbY + 26 }, DRAWING_MAKER, 1.8, 'middle');
}
/** Lines no wider than `mm` on paper, measured as bold. The widths are estimates: a little is kept free for what they miss. */
export function wrapMm(s: string, mm: number, size: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (line && textWidthMm(next, size, true) > mm * 0.96) {
      out.push(line);
      line = w;
    } else line = next;
  }
  return line ? [...out, line] : out;
}
/** An empty sheet with its border and title block, and the area left for drawing (paper mm). */
export function blankSheet(d: Pick<Design, 'name' | 'units'>, t: TitleBlock & { ratio: number }): Sheet & { area: Rect } {
  const paper = d.units === 'metric' ? PAPER.a3! : PAPER.ansiB!;
  const [W, H] = [paper.widthMm, paper.heightMm];
  const prims: Prim[] = [{ t: 'poly', pts: [{ x: MARGIN, y: MARGIN }, { x: W - MARGIN, y: MARGIN }, { x: W - MARGIN, y: H - MARGIN }, { x: MARGIN, y: H - MARGIN }], closed: true, w: W_HEAVY, stroke: '#000' }];
  titleBlock(prims, d, paper, t);
  return { widthMm: W, heightMm: H, scale: { ratio: t.ratio, label: t.scale }, origin: { x: 0, y: 0 }, title: t.title, number: t.number, prims, area: { minX: MARGIN + 6, minY: MARGIN + 6, maxX: W - MARGIN - 6, maxY: H - MARGIN - TITLE_H - 4 } };
}
/** What lies inside the border of a sheet and above its title block, for drawings that bring their own margins. */
export const chooseFrame = (p: PaperSize, letters: number): Rect => ({ minX: MARGIN + 4 * letters, minY: MARGIN + 4 * letters, maxX: p.widthMm - MARGIN - 4 * letters, maxY: p.heightMm - MARGIN - TITLE_H - 3 * letters });
/** An empty sheet of any size, its lettering larger on a large one: border and title block. */
export function frameSheet(d: Pick<Design, 'name' | 'units'>, paper: PaperSize, letters: number, scale: DrawingScale, t: Omit<TitleBlock, 'scale' | 'letters'>): Sheet {
  const [W, H] = [paper.widthMm, paper.heightMm];
  const prims: Prim[] = [];
  titleBlock(prims, d, paper, { ...t, scale: scale.label, letters });
  return {
    widthMm: W, heightMm: H, scale, origin: { x: 0, y: 0 }, title: t.title, number: t.number,
    prims: [{ t: 'poly', pts: [{ x: MARGIN, y: MARGIN }, { x: W - MARGIN, y: MARGIN }, { x: W - MARGIN, y: H - MARGIN }, { x: MARGIN, y: H - MARGIN }], closed: true, w: W_HEAVY, stroke: '#000' }, ...prims.map((p) => (p.t === 'text' ? { ...p, size: p.size * letters } : p))],
  };
}
/** Dimension string on a sheet: ticks at `vals` (plan or height mm), placed on paper by `toPaper`. */
export { dimChain as dimensionString };

function uniqueSorted(v: number[]): number[] {
  const s = [...v].sort((a, b) => a - b);
  const out: number[] = [];
  for (const x of s) if (!out.length || x - out[out.length - 1]! > 0.5) out.push(x);
  return out;
}

export interface DimStyle {
  letters?: number;
  precision?: DrawingPrecision | undefined;
  /** which side of the line is away from the building: -1 up or left (default), 1 down or right */
  out?: 1 | -1;
  /** an overall size over this many box edges: see acrossBoxes */
  boxes?: number;
}
/**
 * A box is stored in whole millimetres: 2438 for 8 ft, which is 2438.4. Seven side by side come to 2.8 mm
 * less than 56 ft, and that is no real difference. An overall size within that rounding of a whole foot is
 * that foot; anything further off is printed as it is.
 */
export function acrossBoxes(mm: number, boxes: number): number {
  const whole = Math.round(mm / 304.8) * 304.8;
  return Math.abs(mm - whole) <= 0.4 * boxes + 0.01 ? whole : mm;
}
/**
 * A string of dimensions. Text that is wider than its gap goes beyond the end of the string, or on the
 * other side of the line; where even that would run into its neighbour it is left out, not printed over it.
 */
function dimChain(prims: Prim[], vals: number[], toPaper: (v: number) => number, at: number, axis: 'x' | 'y', units: 'imperial' | 'metric', o: DimStyle = {}) {
  if (vals.length < 2) return;
  const ps = vals.map(toPaper);
  const out = o.out ?? -1;
  const size = DIM_TEXT * (o.letters ?? 1);
  const L = (a: Pt, b: Pt, w = W_FINE) => prims.push({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, w });
  const pt = (along: number, across: number): Pt => (axis === 'x' ? { x: along, y: across } : { x: across, y: along });
  L(pt(ps[0]!, at), pt(ps[ps.length - 1]!, at));
  // baseline of lettering before or after the line: letters rise towards smaller y (x when turned)
  const base = (side: 1 | -1) => (side < 0 ? at - 1.2 : at + 1.2 + size * 0.74);
  const seq = ps.map((_, i) => i).slice(0, -1).sort((a, b) => ps[a]! - ps[b]!);
  const gaps = seq.map((i) => ({ i, a: Math.min(ps[i]!, ps[i + 1]!), b: Math.max(ps[i]!, ps[i + 1]!) })).filter((g) => g.b - g.a >= 1);
  const used: Record<1 | -1, number> = { 1: -Infinity, [-1]: -Infinity };
  const drawn = [...prims];
  const words: Extract<Prim, { t: 'text' }>[] = [];
  const string = vals.slice(1).map((v, i) => Math.abs(v - vals[i]!));
  /** stretches with lettering, by side: an extension line stops short of it */
  const lettered: { side: 1 | -1; a: number; b: number }[] = [];
  for (const [n, { i, a, b }] of gaps.entries()) {
    const mm = Math.abs(vals[i + 1]! - vals[i]!);
    const s = formatDimension(o.boxes && units !== 'metric' ? acrossBoxes(mm, o.boxes) : mm, units, o.precision);
    const w = textWidthMm(s, size);
    const fits = w + 0.8 <= b - a;
    const end = !fits && gaps.length > 1 ? (n === 0 ? -1 : n === gaps.length - 1 ? 1 : 0) : 0;
    const mid = end < 0 ? a - w / 2 - 1.6 : end > 0 ? b + w / 2 + 1.6 : (a + b) / 2;
    const side = fits || end ? out : ((-out) as 1 | -1);
    if (mid - w / 2 < used[side] + 0.6) continue;
    used[side] = mid + w / 2;
    const p = pt(mid, base(side));
    lettered.push({ side, a: mid - w / 2 - 0.3, b: mid + w / 2 + 0.3 });
    words.push({ t: 'text', x: p.x, y: p.y, text: s, size: DIM_TEXT, anchor: 'middle', ...(axis === 'y' ? { rot: -90 } : {}), dim: { mm, string, slackMm: o.boxes && units !== 'metric' ? 0.4 * o.boxes + 0.01 : 0, units, precision: o.precision ?? drawingPrecision() } });
  }
  ps.forEach((p) => {
    const reach = (side: 1 | -1, full: number) => at + side * (lettered.some((q) => q.side === side && p > q.a && p < q.b) ? 0.7 : full);
    L(pt(p, reach(out, 1.5)), pt(p, reach(-out as 1 | -1, 3))); // extension
    L(pt(p - 0.9, at + 0.9), pt(p + 0.9, at - 0.9), W_LIGHT); // tick
  });
  for (const t of words) {
    // a deck or a path that runs out under the string is broken where the number stands
    const b = textBox(t, o.letters ?? 1);
    if (drawn.some((q) => crosses(q, b))) prims.push({ t: 'poly', pts: [{ x: b.minX - 0.3, y: b.minY - 0.2 }, { x: b.maxX + 0.3, y: b.minY - 0.2 }, { x: b.maxX + 0.3, y: b.maxY + 0.2 }, { x: b.minX - 0.3, y: b.maxY + 0.2 }], closed: true, w: 0.01, stroke: '#ffffff', fill: '#ffffff' });
    prims.push(t);
  }
}
/** What may be broken for lettering: cables, pipes, ducts, swings, treads, outlines of furniture. Walls, the building, fills and the red symbols stay whole. */
const breakable = (p: Prim): boolean =>
  p.t === 'line' ? (p.color !== SYMBOL || !!p.dash) && (p.w <= W_LIGHT || !!p.dash) : p.t === 'poly' && p.w > 0 && !p.fill && (p.stroke !== SYMBOL || !!p.dash) && p.stroke !== '#ffffff' && (!p.closed ? p.w <= W_LIGHT || !!p.dash : p.stroke === '#555' && p.w <= W_FINE);
/** solid lines of this colour are symbols of devices; hot water has the same red, dashed */
const SYMBOL = '#b91c1c';
/**
 * The drawing with its thin lines broken where lettering stands, as a draughtsman leaves them out: a number with a
 * cable through it cannot be read. A solid line that would be left out nearly whole is kept as it is.
 */
export function brokenAtLettering(prims: readonly Prim[], margin = 0.25): Prim[] {
  const boxes = prims.flatMap((p) => {
    if (p.t !== 'text' || !p.text.trim()) return [];
    const b = textBox(p);
    return [{ minX: b.minX - margin, maxX: b.maxX + margin, minY: b.minY - margin * 0.4, maxY: b.maxY - p.size * 0.1 + Math.min(0, margin) }];
  });
  if (!boxes.length) return [...prims];
  // cables that share a way are cut into the same pieces: each is drawn once, or their dashes would fill up
  const once = new Set<string>();
  const first = (q: Prim) => {
    if (q.t === 'text' || !q.dash) return true;
    const ps = q.t === 'line' ? [{ x: q.x1, y: q.y1 }, { x: q.x2, y: q.y2 }] : q.pts;
    const id = `${ps.map((z) => `${z.x.toFixed(2)},${z.y.toFixed(2)}`).sort().join(' ')} ${q.w} ${q.dash.join()} ${q.t === 'line' ? q.color : q.stroke}`;
    return !once.has(id) && !!once.add(id);
  };
  return prims.flatMap((p): Prim[] => {
    if (p.t === 'text' || !breakable(p)) return [p];
    const pts: Pt[] = p.t === 'line' ? [{ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }] : p.closed ? [...p.pts, p.pts[0]!] : p.pts;
    const all = boxOf(pts);
    const near = boxes.filter((b) => b.minX < all.maxX + 0.01 && b.maxX > all.minX - 0.01 && b.minY < all.maxY + 0.01 && b.maxY > all.minY - 0.01);
    if (!near.some((b) => crosses(p, b))) return [p];
    const runs: { pts: Pt[]; from: number }[] = [];
    let run: Pt[] = [];
    let from = 0;
    let [whole, left] = [0, 0];
    const end = () => {
      // a stub too short to be seen as a line is left out
      if (run.length > 1 && run.reduce((n, q, i) => n + (i ? Math.hypot(q.x - run[i - 1]!.x, q.y - run[i - 1]!.y) : 0), 0) > 0.6) runs.push({ pts: run, from });
      run = [];
    };
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const before = whole;
      whole += len;
      // what of this stretch is under lettering, from 0 to 1 along it
      const gaps = near.flatMap((r) => { const w = within(a, b, r); return w ? [w] : []; }).sort((x, y) => x[0] - y[0]);
      const on = (t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let t = 0;
      const keep = (to: number) => {
        if ((to - t) * len < 0.05) return;
        if (!run.length) {
          run.push(on(t));
          from = before + t * len;
        }
        run.push(on(to));
        left += (to - t) * len;
      };
      for (const [start, to] of gaps) {
        if (start > t) keep(start);
        end();
        t = Math.max(t, to);
      }
      if (t < 1) keep(1);
    }
    end();
    // a dashed run all under a word goes on from both its sides; a door leaf would be missed
    if (left < whole * 0.15 || !runs.length) return p.dash ? [] : [p];
    const phase = (at: number) => (p.dash ? { phase: ((p.phase ?? 0) + at) % p.dash.reduce((n, q) => n + q, 0) } : {});
    if (p.t === 'line') return runs.map((r) => ({ ...p, x1: r.pts[0]!.x, y1: r.pts[0]!.y, x2: r.pts.at(-1)!.x, y2: r.pts.at(-1)!.y, ...phase(r.from) })).filter(first);
    return runs.map((r) => ({ ...p, pts: r.pts, closed: false, ...phase(r.from) })).filter(first);
  });
}
/** from where to where a stretch lies in a box, 0 to 1 along it */
function within(p: Pt, r: Pt, b: Rect): [number, number] | null {
  let [lo, hi] = [0, 1];
  for (const [from, by, min, max] of [[p.x, r.x - p.x, b.minX, b.maxX], [p.y, r.y - p.y, b.minY, b.maxY]] as const) {
    if (Math.abs(by) < 1e-9) {
      if (from <= min || from >= max) return null;
      continue;
    }
    const [s, e] = [(min - from) / by, (max - from) / by].sort((x, y) => x - y) as [number, number];
    [lo, hi] = [Math.max(lo, s), Math.min(hi, e)];
  }
  return hi - lo > 1e-6 ? [lo, hi] : null;
}
/** whether a line of a drawing runs through a box */
export function crosses(q: Prim, b: Rect): boolean {
  const through = (p: Pt, r: Pt) => within(p, r, b) !== null;
  if (q.t === 'line') return through({ x: q.x1, y: q.y1 }, { x: q.x2, y: q.y2 });
  return q.t === 'poly' && q.pts.some((p, i) => (i > 0 || q.closed) && through(q.pts.at(i - 1)!, p));
}

/* ------------------------------------------------------------------ lettering that fits */

const paperBox = (P: (x: number, y: number) => Pt, r: Rect): Rect => {
  const [a, b] = [P(r.minX, r.minY), P(r.maxX, r.maxY)];
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
};
const boxOf = (ps: readonly Pt[]): Rect => ({ minX: Math.min(...ps.map((p) => p.x)), maxX: Math.max(...ps.map((p) => p.x)), minY: Math.min(...ps.map((p) => p.y)), maxY: Math.max(...ps.map((p) => p.y)) });
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
/** The box a line of text covers on the sheet; `letters` is applied to its size afterwards. */
export function textBox(p: Extract<Prim, { t: 'text' }>, letters = 1): Rect {
  const size = p.size * letters;
  const w = textWidthMm(p.text, size, p.bold);
  const [a, b] = p.anchor === 'start' ? [0, w] : p.anchor === 'end' ? [-w, 0] : [-w / 2, w / 2];
  const [up, down] = [size * 0.74, size * 0.2];
  return p.rot ? { minX: p.x - up, maxX: p.x + down, minY: p.y - b, maxY: p.y - a } : { minX: p.x + a, maxX: p.x + b, minY: p.y - up, maxY: p.y + down };
}
/** A name inside a box: on one line, turned, on two lines, or not at all. */
function fitted(s: string, r: Rect, size: number, letters: number): Prim[] {
  const real = size * letters;
  const [w, h] = [r.maxX - r.minX - 0.8, r.maxY - r.minY - 0.6];
  const c = { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 };
  const t = (text: string, x: number, y: number, rot = 0): Prim => ({ t: 'text', x, y, text, size, anchor: 'middle', ...(rot ? { rot } : {}) });
  const need = textWidthMm(s, real);
  if (need <= w && real <= h) return [t(s, c.x, c.y + real * 0.35)];
  if (need <= h && real <= w) return [t(s, c.x + real * 0.35, c.y, -90)];
  const words = s.split(' ');
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const [n, across] = [Math.max(...two.map((x) => textWidthMm(x, real))), real * 2.3];
    if (n <= w && across <= h) return two.map((x, j) => t(x, c.x, c.y + real * (j ? 1.4 : 0.15) - real * 0.4));
    if (n <= h && across <= w) return two.map((x, j) => t(x, c.x + real * (j ? 1.4 : 0.15) - real * 0.4, c.y, -90));
  }
  return [];
}
/** A name in a rectangle, as near its place as it stands clear of other lettering, ticks and containers, and best on no line at all; null when there is no such place. */
function clearOf(p: Extract<Prim, { t: 'text' }>, r: Rect, drawn: readonly Prim[], solid: readonly Rect[], letters: number): Prim | null {
  const own = grown(textBox(p, letters), 0.4);
  const near = drawn.filter((q) => q !== p && (overlap(grown(primBox(q, letters), 0.01), r) > 0 || crosses(q, r)));
  const short = (q: Prim) => q.t === 'line' && Math.hypot(q.x2 - q.x1, q.y2 - q.y1) < 6;
  const hard = [...solid, ...near.flatMap((q) => (q.t === 'text' ? [textBox(q, letters)] : []))];
  const ticks = near.filter(short);
  const lines = near.filter((q) => q.t !== 'text' && !short(q));
  // from its place outwards, at most forty places each way
  const steps = (lo: number, hi: number) => {
    const by = Math.max(0.5, Math.max(-lo, hi) / 40);
    return hi < lo ? [] : [lo, hi, ...Array.from({ length: 81 }, (_, i) => (i - 40) * by)].filter((v) => v >= lo && v <= hi).sort((a, b) => Math.abs(a) - Math.abs(b));
  };
  let best: { cost: number; p: Prim } | null = null;
  const across = steps(r.minX - own.minX, r.maxX - own.maxX);
  for (const dy of steps(r.minY - own.minY, r.maxY - own.maxY))
    for (const dx of across) {
      const b = { minX: own.minX + dx, maxX: own.maxX + dx, minY: own.minY + dy, maxY: own.maxY + dy };
      const far = Math.hypot(dx, dy);
      if (best && far >= best.cost) break;
      if (hard.some((q) => overlap(q, b) > 0) || ticks.some((q) => crosses(q, b))) continue;
      const cost = far + 20 * lines.filter((q) => crosses(q, b)).length;
      if (!best || cost < best.cost) best = { cost, p: shifted(p, dx, dy) };
    }
  return best?.p ?? null;
}
/** A name too long for its piece: on free floor near it, with a leader line; nothing when there is no free floor within reach. */
function nameBeside(s: string, r: Rect, drawn: readonly Prim[], solid: readonly Rect[], floor: readonly Rect[], letters: number): Prim[] {
  const size = 1.25;
  const [w, h] = [textWidthMm(s, size * letters), size * letters];
  const reach = 14 * letters;
  const c = { x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 };
  const around = { minX: r.minX - reach - w, maxX: r.maxX + reach + w, minY: r.minY - reach, maxY: r.maxY + reach };
  const near = drawn.filter((p) => overlap(primBox(p, letters), around) > 0 || crosses(p, around));
  const words = near.flatMap((p) => (p.t === 'text' ? [textBox(p, letters)] : []));
  const lines = near.filter((p) => p.t !== 'text');
  let best: { far: number; prims: Prim[] } | null = null;
  for (let y = around.minY; y <= around.maxY; y += h * 0.6)
    for (let x = around.minX + w / 2; x <= around.maxX - w / 2; x += h) {
      const b = { minX: x - w / 2 - 0.4, maxX: x + w / 2 + 0.4, minY: y - h * 0.8, maxY: y + h * 0.35 };
      if (solid.some((q) => overlap(q, b) > 0) || !floor.some((q) => b.minX > q.minX && b.maxX < q.maxX && b.minY > q.minY && b.maxY < q.maxY)) continue;
      if (words.some((q) => overlap(q, b) > 0)) continue;
      // from the nearest edge of the name to just inside the piece
      const from = { x: Math.max(b.minX, Math.min(b.maxX, c.x)), y: Math.max(b.minY, Math.min(b.maxY, c.y)) };
      const edge = { x: Math.max(r.minX + 1, Math.min(r.maxX - 1, from.x)), y: Math.max(r.minY + 1, Math.min(r.maxY - 1, from.y)) };
      const long = Math.hypot(edge.x - from.x, edge.y - from.y);
      // beside its own piece, not under the next one, with a line long enough to be seen
      const far = Math.abs(long - 2.5) + Math.min(Math.abs(x - c.x), Math.abs(y - c.y)) * 0.6;
      if (long > reach || (best && far >= (best as { far: number }).far)) continue;
      if (lines.some((q) => crosses(q, b))) continue;
      const leader: Prim = { t: 'line', x1: from.x, y1: from.y, x2: edge.x, y2: edge.y, w: W_FINE, color: '#555' };
      if (words.some((q) => crosses(leader, q)) || solid.some((q) => !(q.minX === r.minX && q.minY === r.minY) && crosses(leader, q))) continue;
      const dot: Prim = { t: 'line', x1: edge.x - 0.05, y1: edge.y, x2: edge.x + 0.05, y2: edge.y, w: 0.5, color: '#555' };
      best = { far, prims: [leader, dot, { t: 'text', x, y, text: s, size, anchor: 'middle' }] };
    }
  return best?.prims ?? [];
}
/** A room's label at the clearest place in it, with as many of its lines as fit. */
function placeLabel(l: RoomLabel, drawn: readonly Prim[], solid: readonly Rect[], P: (x: number, y: number) => Pt, k: number, letters: number): Prim[] {
  if (!l.rects.length) return [];
  const floors = l.rects.map((r) => paperBox(P, r));
  // lettering and small round marks may not be covered at all, door swings and furniture if there is no better place
  const texts = drawn.flatMap((p) => (p.t === 'text' ? [textBox(p, letters)] : p.t === 'poly' && p.closed && p.pts.length > 8 ? [boxOf(p.pts)] : []));
  const soft = [...solid, ...drawn.flatMap((p) => (p.t === 'poly' && !p.closed && p.pts.length > 8 ? [boxOf(p.pts)] : []))];
  const at = P(l.at.x, l.at.y);
  const inside = (r: Rect) => floors.reduce((t, f) => t + overlap(f, r), 0) >= (r.maxX - r.minX) * (r.maxY - r.minY) * 0.995;
  const tries: { lines: readonly string[]; size: number }[] = [];
  for (let n = l.lines.length; n > 0; n--) for (const size of n === l.lines.length || n === 1 ? [2, 1.7] : [2]) tries.push({ lines: l.lines.slice(0, n), size });
  if (l.mark) tries.push({ lines: [l.mark], size: 1.7 });
  let chosen: { cost: number; prims: Prim[] } | null = null;
  for (const t of tries) {
    const sizes = t.lines.map((_, i) => (i === 0 && l.lines.length > 1 ? t.size * 1.2 : t.size));
    const w = Math.max(...t.lines.map((s, i) => textWidthMm(s, sizes[i]! * letters, i === 0)));
    const h = sizes.reduce((x, y) => x + y * letters * 1.35, 0);
    let best: { c: Pt; score: number } | null = null;
    const look = (c: Pt) => {
      const r = { minX: c.x - w / 2 - 0.5, maxX: c.x + w / 2 + 0.5, minY: c.y - h / 2 - 0.3, maxY: c.y + h / 2 + 0.3 };
      if (!inside(r)) return;
      const score = texts.reduce((x, q) => x + overlap(q, r) * 20, 0) + soft.reduce((x, q) => x + overlap(q, r), 0) + Math.hypot(c.x - at.x, c.y - at.y) * 0.02;
      if (!best || score < best.score) best = { c, score };
    };
    look(at);
    const step = Math.max(1.5, 250 * k);
    const f = unionRect(floors)!;
    for (let x = f.minX + w / 2 + 0.6; x <= f.maxX - w / 2 - 0.5; x += step) for (let y = f.minY + h / 2 + 0.4; y <= f.maxY - h / 2 - 0.3; y += step) look({ x, y });
    const b = best as { c: Pt; score: number } | null;
    if (!b) continue;
    const hit = texts.reduce((x, q) => x + overlap(q, { minX: b.c.x - w / 2, maxX: b.c.x + w / 2, minY: b.c.y - h / 2, maxY: b.c.y + h / 2 }), 0) > 0.05;
    if (hit) continue;
    const over = soft.reduce((x, q) => x + overlap(q, { minX: b.c.x - w / 2, maxX: b.c.x + w / 2, minY: b.c.y - h / 2, maxY: b.c.y + h / 2 }), 0) / (w * h);
    const cost = over + 0.06 * (l.lines.length - t.lines.length) + (t.size < 2 ? 0.03 : 0) + (t.lines[0] === l.mark ? 0.5 : 0);
    if (!chosen || cost < (chosen as { cost: number }).cost) chosen = { cost, prims: write(b.c, t.lines, sizes, h, letters) };
    if (over < 0.01) break;
  }
  return (chosen as { prims: Prim[] } | null)?.prims ?? [];
}
function write(c: Pt, lines: readonly string[], sizes: readonly number[], h: number, letters: number): Prim[] {
  let y = c.y - h / 2;
  return lines.map((s, i): Prim => {
    const size = sizes[i]!;
    y += size * letters * 1.35;
    return { t: 'text', x: c.x, y: y - size * letters * 0.35, text: s, size, anchor: 'middle', ...(i === 0 && lines.length > 1 ? { bold: true } : {}) };
  });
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
      out.push(`<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" stroke="${p.color ?? '#000'}" stroke-width="${f(p.w)}"${p.dash ? ` stroke-dasharray="${p.dash.map(f).join(' ')}"${p.phase ? ` stroke-dashoffset="${f(p.phase)}"` : ''}` : ''} stroke-linecap="square"/>`);
    else if (p.t === 'poly') {
      const pts = p.pts.map((q) => `${f(q.x)},${f(q.y)}`).join(' ');
      const tag = p.closed ? 'polygon' : 'polyline';
      out.push(`<${tag} points="${pts}" fill="${p.fill ?? 'none'}" stroke="${p.w > 0 ? (p.stroke ?? '#000') : 'none'}" stroke-width="${f(p.w)}"${p.dash ? ` stroke-dasharray="${p.dash.map(f).join(' ')}"${p.phase ? ` stroke-dashoffset="${f(p.phase)}"` : ''}` : ''} stroke-linejoin="miter"/>`);
    } else {
      const anchor = p.anchor === 'start' ? 'start' : p.anchor === 'end' ? 'end' : 'middle';
      const tr = p.rot ? ` transform="rotate(${f(p.rot)} ${f(p.x)} ${f(p.y)})"` : '';
      out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${f(p.size)}" text-anchor="${anchor}"${p.bold ? ' font-weight="bold"' : ''} fill="${p.color ?? '#000'}"${tr}>${escapeHtml(p.text)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}

/**
 * Dimensions that do not say what was measured: a number farther from its length than rounding explains, or a string
 * whose printed parts come to more or less than its true total by more than half a step for each of them.
 */
export function dimensionFaults(ref: string, prims: readonly Prim[]): string[] {
  const out: string[] = [];
  const strings = new Map<readonly number[], { said: number; words: string[]; dim: DimOf }>();
  for (const p of prims) {
    if (p.t !== 'text' || !p.dim) continue;
    const { dim } = p;
    const said = dim.units === 'metric' ? Number(p.text) : parseLength(p.text);
    const step = dim.units === 'metric' ? 1 : 25.4 / dim.precision;
    if (said === null || !(Math.abs(said - dim.mm) <= step / 2 + dim.slackMm + 0.01)) {
      out.push(`${ref}: “${p.text}” is written on a length of ${dim.mm.toFixed(1)} mm`);
      continue;
    }
    const had = strings.get(dim.string) ?? { said: 0, words: [], dim };
    had.said += said;
    had.words.push(p.text);
    strings.set(dim.string, had);
  }
  for (const [string, { said, words, dim }] of strings) {
    // a part too short for its number, or left out where it is crowded: the rest says nothing about the total
    if (words.length < 2 || words.length !== string.length) continue;
    const total = string.reduce((a, b) => a + b, 0);
    if (Math.abs(said - total) > chainToleranceMm(string.length, dim.units, dim.precision) + dim.slackMm * string.length) out.push(`${ref}: ${words.join(' + ')} do not come to ${total.toFixed(1)} mm`);
  }
  return out;
}

/** What is wrong with the lettering of a sheet: words over words, words off the paper. The same test looks at every sheet size. */
export function drawingFaults(ref: string, s: Sheet): string[] {
  const out: string[] = [];
  const t = s.prims.flatMap((p) => (p.t === 'text' && p.text.trim() ? [{ s: p.text, b: textBox(p) }] : []));
  t.forEach((a, i) => {
    if (a.b.minX < 10 || a.b.maxX > s.widthMm - 10 || a.b.minY < 10 || a.b.maxY > s.heightMm - 10) out.push(`${ref}: “${a.s}” leaves the sheet`);
    for (const c of t.slice(0, i)) {
      const w = Math.min(a.b.maxX, c.b.maxX) - Math.max(a.b.minX, c.b.minX);
      const h = Math.min(a.b.maxY, c.b.maxY) - Math.max(a.b.minY, c.b.minY);
      const small = Math.min(...[a.b, c.b].map((q) => (q.maxX - q.minX) * (q.maxY - q.minY)));
      if (w > 0 && h > 0 && w * h > small * 0.15) out.push(`${ref}: “${a.s}” over “${c.s}”`);
    }
  });
  // what a filled mark drawn later covers behind the lettering, such as the circle of a tag, is not seen
  const hidden = (line: Prim, b: { minX: number; minY: number; maxX: number; maxY: number }) =>
    s.prims.slice(s.prims.indexOf(line) + 1).some((q) => q.t === 'poly' && q.closed && !!q.fill && q.fill !== 'none' && [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]].every(([x, y]) => q.pts.reduce((on, c, i) => {
      const e = q.pts[(i + q.pts.length - 1) % q.pts.length]!;
      return c.y > y! !== e.y > y! && x! < ((e.x - c.x) * (y! - c.y)) / (e.y - c.y) + c.x ? !on : on;
    }, false)));
  // no thin line runs through lettering: it is broken there
  const whole = new Set(s.prims);
  const through = brokenAtLettering(s.prims, -0.2);
  if (through.some((p) => !whole.has(p))) {
    const kept = new Set(through);
    for (const p of s.prims) {
      if (kept.has(p)) continue;
      const over = t.find((a) => !hidden(p, a.b) && crosses(p, { minX: a.b.minX + 0.2, maxX: a.b.maxX - 0.2, minY: a.b.minY + 0.1, maxY: a.b.maxY - 0.35 }));
      if (over) out.push(`${ref}: a line runs through “${over.s}”`);
    }
  }
  out.push(...dimensionFaults(ref, s.prims));
  // a mark of the plan is not drawn into the title block
  const ring = s.prims.flatMap((p) => (p.t === 'text' && /^[AB]$/.test(p.text) ? [textBox(p)] : []));
  if (/^plan-/.test(ref)) for (const b of ring) if (b.maxY > s.heightMm - 40) out.push(`${ref}: a section mark is in the title block`);
  return out;
}
