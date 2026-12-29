/**
 * Retained-mode Canvas 2D plan renderer.
 *
 * - Culling: only entities whose bounds intersect the viewport (queried from the spatial index)
 *   are drawn, so cost follows what is on screen, not the size of the design.
 * - Batching: fills and strokes of the same style are drawn as one path.
 * - Drag layer: while items are dragged, everything else is drawn once into an offscreen
 *   bitmap; each frame blits it and draws only the moving items.
 * - Pure drawing: no event handling or state. The editor passes a RenderState per frame.
 */
import type { PlanOverlay } from './layers.js';
import { spaceUseWord,
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  containerDims,
  containerLabel,
  formatArea,
  formatFtIn,
  formatLength,
  furnitureDims,
  resolveDoor,
  stairUp,
  type ContainerEntity,
  type DeviceEntity,
  type Design,
  type Entity,
  type FurnitureEntity,
  type OpeningEntity,
  type OutdoorEntity,
  type WallEntity,
} from '@contain3r/model/v4';
import {
  boxRect,
  containerRect,
  openingHost,
  openingPlacement,
  joinCut,
  type IndexItem,
  type Pt,
  type Rect,
  type SnapGuide,
  type Room,
  type Space,
  type SpatialIndex,
} from '@contain3r/geometry';
import type { PlanTheme } from './theme.js';
import { DEVICE_R_MM, deviceSymbol } from './devices.js';
import { doorSymbol } from './doorsymbol.js';
import { toScreen, visibleWorld, type View } from './view.js';

export interface RenderState {
  doc: Design;
  index: SpatialIndex;
  levelId: string;
  /** level drawn faintly underneath (normally the one below) */
  underlayLevelId: string | null;
  selection: ReadonlySet<string>;
  hover: string | null;
  /** ids highlighted as errors (e.g. overlaps) */
  errorIds: ReadonlySet<string>;
  /** ids highlighted as engineering-dependent */
  engineeringIds: ReadonlySet<string>;
  guides: readonly SnapGuide[];
  /** placement preview */
  ghost: readonly Entity[] | null;
  /** marquee selection rectangle (world) */
  marquee: Rect | null;
  /** ids being dragged (enables the cached static layer) */
  dragIds: ReadonlySet<string> | null;
  spaces: readonly Space[] | null;
  /** rooms (spaces split by interior walls): labelled with use, net area and size */
  rooms?: readonly Room[] | null;
  /** what is written in each room by its key, as in the build plans: name, finished area, finished size; container names then go small into a corner */
  roomLabels?: ReadonlyMap<string, readonly [string, string, string]> | null;
  showGrid: boolean;
  showDimensions: boolean;
  units: 'imperial' | 'metric';
  /** wall drawing preview (world points) */
  wallPreview?: { x1: number; y1: number; x2: number; y2: number } | null;
  /** how the place of what is being placed or dragged is: outline and words, the floor it needs, where it would be right */
  placing?: { state: 'valid' | 'concern' | 'conflict'; text: string; rects: readonly Rect[]; needs: readonly Rect[]; recommended: Rect | null } | null;
  /** roof drainage arrows (roofing design): from each roof's middle toward the sides it drains to */
  drainage?: readonly { levelId: string; x: number; y: number; side: 'minX' | 'maxX' | 'minY' | 'maxY'; bad: boolean }[] | null;
  /** construction layers (inspector) */
  overlay?: PlanOverlay | null;
}

const DRAIN_DIR = { minX: [-1, 0], maxX: [1, 0], minY: [0, -1], maxY: [0, 1] } as const;
/** drainage arrow length on the plan, mm (a drawing symbol) */
const DRAIN_LEN_MM = 900;

const KIND_ORDER: Record<string, number> = { outdoor: 0, container: 1, join: 2, wall: 3, furniture: 4, opening: 5, device: 6 };

export interface FrameStats {
  drawn: number;
  culled: number;
  ms: number;
  cached: boolean;
}

/** a canvas whose 2D context was lost reads as blank until it is restored */
function lost(c: HTMLCanvasElement | OffscreenCanvas): boolean {
  const ctx = c.getContext('2d') as (CanvasRenderingContext2D & { isContextLost?: () => boolean }) | null;
  return !ctx || (typeof ctx.isContextLost === 'function' && ctx.isContextLost());
}

/** items on a level from which a drag uses the cached layer */
const LAYER_FROM = 600;

export class PlanRenderer {
  readonly ctx: CanvasRenderingContext2D;
  view: View = { scale: 0.05, panX: 0, panY: 0, width: 300, height: 150 };
  dpr = 1;
  theme: PlanTheme;
  stats: FrameStats = { drawn: 0, culled: 0, ms: 0, cached: false };
  private layer: { canvas: HTMLCanvasElement | OffscreenCanvas; key: string } | null = null;
  /** the drag layer's bitmap, kept between drags (one allocation per canvas size, not per drag) */
  private layerCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    theme: PlanTheme,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.theme = theme;
  }

  resize(width: number, height: number, dpr: number) {
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.view = { ...this.view, width, height };
    this.layer = null;
    this.layerCanvas = null;
  }

  /** Forget the drag layer (its bitmap may have been lost with the GPU context). */
  invalidate() {
    this.layer = null;
    this.layerCanvas = null;
  }

  render(s: RenderState): FrameStats {
    const t0 = performance.now();
    const ctx = this.ctx;
    const v = this.view;
    let cached = false;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // Drag layer: everything but the moving items, drawn once per drag. If the bitmap cannot be
    // made or its context was lost (GPU memory pressure, a GPU reset: it then reads as blank,
    // which blanked the whole plan for the rest of the drag), every frame is painted in full.
    // A plan of ordinary size is painted in full every frame: it is as fast, and cannot go blank.
    let layered = false;
    if (s.dragIds && s.dragIds.size && s.index.all(s.levelId).length > LAYER_FROM) {
      try {
        const key = this.layerKey(s);
        if (!this.layer || this.layer.key !== key || lost(this.layer.canvas)) {
          const c = this.paintStatic(s, s.dragIds);
          this.layer = c ? { canvas: c, key } : null;
        }
        if (this.layer) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(this.layer.canvas as CanvasImageSource, 0, 0);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          this.drawEntities(ctx, s, this.collectDragged(s));
          layered = cached = true;
        }
      } catch (e) {
        this.invalidate();
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        console.error('Plan drag layer failed, drawing in full:', e);
      }
    } else this.layer = null;
    if (!layered) this.paintAll(ctx, s, null);
    this.drawOverlay(ctx, s);
    const ms = performance.now() - t0;
    this.stats = { ...this.stats, ms, cached };
    void v;
    return this.stats;
  }

  /** Draw a complete frame into another context (used for exports). */
  paintAll(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, exclude: ReadonlySet<string> | null) {
    const v = this.view;
    ctx.fillStyle = this.theme.background;
    ctx.fillRect(0, 0, v.width, v.height);
    if (s.showGrid) this.drawGrid(ctx, s.units);
    if (s.underlayLevelId) this.drawUnderlay(ctx, s);
    const items = this.visible(s, s.levelId);
    const list = exclude ? items.filter((it) => !exclude.has(it.id) && !this.hostIn(s, it.id, exclude)) : items;
    this.drawEntities(ctx, s, list);
    if (s.rooms) this.drawRoomLabels(ctx, s);
    else if (s.spaces) this.drawSpaceLabels(ctx, s);
  }

  /** The static part of a drag frame, or null when no bitmap can be had (then frames paint in full). */
  private paintStatic(s: RenderState, exclude: ReadonlySet<string>): HTMLCanvasElement | OffscreenCanvas | null {
    const w = this.canvas.width;
    const h = this.canvas.height;
    let c = this.layerCanvas;
    if (!c || c.width !== w || c.height !== h || lost(c)) {
      c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      this.layerCanvas = c;
    }
    const ctx = c.getContext('2d') as CanvasRenderingContext2D | null;
    if (!ctx || lost(c)) {
      this.layerCanvas = null;
      return null;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.paintAll(ctx, s, exclude);
    return c;
  }

  private layerKey(s: RenderState) {
    const v = this.view;
    return [v.scale, v.panX, v.panY, v.width, v.height, this.dpr, s.levelId, s.underlayLevelId, [...(s.dragIds ?? [])].join(','), s.showGrid, this.theme.background].join('|');
  }

  private hostIn(s: RenderState, id: string, set: ReadonlySet<string>) {
    const e = s.doc.entities[id];
    return e?.kind === 'opening' && e.hostId !== null && set.has(e.hostId);
  }

  private collectDragged(s: RenderState): IndexItem[] {
    const out: IndexItem[] = [];
    for (const id of s.dragIds ?? []) {
      const it = s.index.get(id);
      if (it) out.push(it);
    }
    // openings hosted on dragged containers move with them
    const all = new Set(s.dragIds);
    for (const it of this.visible(s, s.levelId)) if (!all.has(it.id) && this.hostIn(s, it.id, all)) out.push(it);
    return out;
  }

  private visible(s: RenderState, levelId: string): IndexItem[] {
    const r = visibleWorld(this.view, 40);
    const items = s.index.search(levelId, r);
    this.stats.drawn = items.length;
    this.stats.culled = Math.max(0, s.index.all(levelId).length - items.length);
    return items;
  }

  /* ------------------------------------------------------------------ grid */

  private drawGrid(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, units: 'imperial' | 'metric') {
    const v = this.view;
    const r = visibleWorld(v);
    const minor = units === 'metric' ? 500 : 304.8;
    const major = units === 'metric' ? 5000 : 3048;
    const lines = (step: number, style: string) => {
      if (step * v.scale < 6) return;
      ctx.beginPath();
      for (let x = Math.floor(r.minX / step) * step; x <= r.maxX; x += step) {
        const sx = Math.round(toScreen(v, x, 0).x) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, v.height);
      }
      for (let y = Math.floor(r.minY / step) * step; y <= r.maxY; y += step) {
        const sy = Math.round(toScreen(v, 0, y).y) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(v.width, sy);
      }
      ctx.strokeStyle = style;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    lines(minor, this.theme.gridMinor);
    lines(major, this.theme.gridMajor);
    if (major * v.scale < 6) lines(major * 10, this.theme.gridMajor);
    const o = toScreen(v, 0, 0);
    ctx.beginPath();
    ctx.moveTo(Math.round(o.x) + 0.5, 0);
    ctx.lineTo(Math.round(o.x) + 0.5, v.height);
    ctx.moveTo(0, Math.round(o.y) + 0.5);
    ctx.lineTo(v.width, Math.round(o.y) + 0.5);
    ctx.strokeStyle = this.theme.axis;
    ctx.stroke();
  }

  private drawUnderlay(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState) {
    const items = s.index.search(s.underlayLevelId!, visibleWorld(this.view, 40));
    ctx.beginPath();
    for (const it of items) {
      if (it.kind !== 'container') continue;
      this.rectPath(ctx, it);
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = this.theme.underlay;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* ------------------------------------------------------------------ entities */

  private rectPath(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, r: Rect) {
    const a = toScreen(this.view, r.minX, r.minY);
    ctx.rect(a.x, a.y, (r.maxX - r.minX) * this.view.scale, (r.maxY - r.minY) * this.view.scale);
  }

  private drawEntities(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, items: IndexItem[]) {
    const sorted = [...items].sort((a, b) => KIND_ORDER[a.kind]! - KIND_ORDER[b.kind]!);
    const conts: ContainerEntity[] = [];
    const rest: Entity[] = [];
    for (const it of sorted) {
      const e = s.doc.entities[it.id];
      if (!e) continue;
      if (e.kind === 'container') conts.push(e);
      else rest.push(e);
    }
    let i = 0;
    for (; i < rest.length && rest[i]!.kind === 'outdoor'; i++) this.drawOutdoor(ctx, s, rest[i] as OutdoorEntity);
    this.drawContainers(ctx, s, conts);
    for (; i < rest.length; i++) {
      const e = rest[i]!;
      if (e.kind === 'wall') this.drawWall(ctx, s, e);
      else if (e.kind === 'furniture') this.drawFurniture(ctx, s, e);
      else if (e.kind === 'opening') this.drawOpening(ctx, s, e);
      else if (e.kind === 'device') this.drawDevice(ctx, s, e);
    }
    this.drawJoins(ctx, s, conts);
  }

  private drawContainers(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, conts: ContainerEntity[]) {
    if (!conts.length) return;
    const t = this.theme;
    const k = this.view.scale;
    const rects = conts.map((c) => [c, containerRect(c)] as const);
    for (const hc of [false, true]) {
      ctx.beginPath();
      for (const [c, r] of rects) if ((c.spec !== 'custom' && CONTAINER_SPECS[c.spec].highCube) === hc) this.rectPath(ctx, r);
      ctx.fillStyle = hc ? t.containerFillHc : t.containerFill;
      ctx.fill();
    }
    // corrugation ribs, when zoomed in enough to see them (one every ~1 ft)
    if (k * 304.8 >= 10) {
      ctx.beginPath();
      for (const [c, r] of rects) {
        const along = c.rot === 0 || c.rot === 180;
        const len = along ? r.maxX - r.minX : r.maxY - r.minY;
        for (let d = 304.8; d < len; d += 609.6) {
          const p = along ? toScreen(this.view, r.minX + d, r.minY) : toScreen(this.view, r.minX, r.minY + d);
          const q = along ? toScreen(this.view, r.minX + d, r.maxY) : toScreen(this.view, r.maxX, r.minY + d);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        }
      }
      ctx.strokeStyle = t.containerRib;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    for (const [, r] of rects) this.rectPath(ctx, r);
    ctx.strokeStyle = t.containerStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // door end (W side in local frame) marked with a thicker line
    if (k * 2438 >= 24) {
      ctx.beginPath();
      for (const [c] of rects) {
        const d = containerDims(c);
        const a = this.local(c, -d.lengthMm / 2, -d.widthMm / 2);
        const b = this.local(c, -d.lengthMm / 2, d.widthMm / 2);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    for (const [c, r] of rects) {
      const sel = s.selection.has(c.id);
      const err = s.errorIds.has(c.id);
      const eng = s.engineeringIds.has(c.id);
      const hov = s.hover === c.id;
      if (sel || err || eng || hov) {
        ctx.beginPath();
        this.rectPath(ctx, r);
        ctx.lineWidth = sel ? 3 : 2;
        ctx.strokeStyle = sel ? t.selection : err ? t.overlap : eng ? t.engineering : t.hover;
        if (err && !sel) {
          ctx.fillStyle = 'rgba(239,68,68,0.18)';
          ctx.fill();
        }
        if (eng && !sel && !err) ctx.setLineDash([8, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // labels
    if (k * 2438 >= 26) {
      ctx.fillStyle = t.containerText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [c, r] of rects) {
        const p = toScreen(this.view, (r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
        const vertical = c.rot === 90 || c.rot === 270;
        const label = containerLabel(c);
        ctx.save();
        if (s.roomLabels) {
          // along the lower long side, from the corner: the middle belongs to the rooms
          const [long, short] = vertical ? [r.maxY - r.minY, r.maxX - r.minX] : [r.maxX - r.minX, r.maxY - r.minY];
          ctx.translate(p.x, p.y);
          if (vertical) ctx.rotate(-Math.PI / 2);
          ctx.globalAlpha = 0.75;
          ctx.textAlign = 'left';
          ctx.font = `500 ${Math.min(10, Math.max(8, k * 300))}px Inter, system-ui, sans-serif`;
          ctx.fillText(label, (-long * k) / 2 + 7, (short * k) / 2 - 9, Math.max(20, long * k - 14));
          ctx.restore();
          continue;
        }
        ctx.translate(p.x, p.y);
        if (vertical) ctx.rotate(-Math.PI / 2);
        ctx.font = `600 ${Math.min(13, Math.max(9, k * 380))}px Inter, system-ui, sans-serif`;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    }
  }

  /** Screen position of a point given in the container's local frame. */
  private local(c: ContainerEntity, x: number, y: number) {
    const q = c.rot;
    const rx = q === 0 ? x : q === 90 ? -y : q === 180 ? -x : y;
    const ry = q === 0 ? y : q === 90 ? x : q === 180 ? -y : -x;
    return toScreen(this.view, c.cx + rx, c.cy + ry);
  }

  private drawJoins(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, conts: ContainerEntity[]) {
    const ids = new Set(conts.map((c) => c.id));
    for (const id in s.doc.entities) {
      const j = s.doc.entities[id]!;
      if (j.kind !== 'join' || j.levelId !== s.levelId || (!ids.has(j.a) && !ids.has(j.b))) continue;
      const a = s.doc.entities[j.a];
      const b = s.doc.entities[j.b];
      if (a?.kind !== 'container' || b?.kind !== 'container') continue;
      const f = joinCut(a, b, j);
      if (!f) continue;
      // a whole-wall removal stops short of the corner posts; a partial one is drawn as cut
      const inset = f.full ? 150 : 0;
      const p = f.axis === 'x' ? toScreen(this.view, f.at, f.from + inset) : toScreen(this.view, f.from + inset, f.at);
      const q = f.axis === 'x' ? toScreen(this.view, f.at, f.to - inset) : toScreen(this.view, f.to - inset, f.at);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.strokeStyle = this.theme.background;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = s.selection.has(j.id) ? this.theme.selection : this.theme.join;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawWall(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, w: WallEntity) {
    const a = toScreen(this.view, w.x1, w.y1);
    const b = toScreen(this.view, w.x2, w.y2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(3, w.thicknessMm * this.view.scale);
    ctx.strokeStyle = s.selection.has(w.id) ? this.theme.selection : s.hover === w.id ? this.theme.hover : this.theme.wall;
    ctx.stroke();
    if (s.selection.has(w.id))
      for (const p of [a, b]) {
        ctx.beginPath();
        // the handles that resize the wall
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = this.theme.selection;
        ctx.stroke();
      }
  }

  private drawFurniture(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, f: FurnitureEntity) {
    const d = furnitureDims(f);
    const r = boxRect(f.cx, f.cy, d.lengthMm, d.widthMm, f.rot);
    ctx.beginPath();
    this.rectPath(ctx, r);
    ctx.fillStyle = FURNITURE_DEFS[f.type].color;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = s.selection.has(f.id) ? 3 : 1;
    ctx.strokeStyle = s.selection.has(f.id) ? this.theme.selection : s.hover === f.id ? this.theme.hover : this.theme.furnitureStroke;
    ctx.stroke();
    const w = (r.maxX - r.minX) * this.view.scale;
    const h = (r.maxY - r.minY) * this.view.scale;
    if (w > 44 && h > 16) {
      const p = toScreen(this.view, f.cx, f.cy);
      ctx.fillStyle = '#0f172a';
      ctx.font = '500 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(FURNITURE_DEFS[f.type].label, p.x, p.y, w - 4);
    }
  }

  private drawDevice(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, e: DeviceEntity) {
    const k = this.view.scale;
    if (k * DEVICE_R_MM < 2 && !s.selection.has(e.id)) return; // too small to read
    const on = s.selection.has(e.id);
    const color = on ? this.theme.selection : s.hover === e.id ? this.theme.hover : this.theme.device;
    const width = on ? 2.5 : 1.3;
    const symbol = deviceSymbol(e);
    // first a thin outline in the colour of the paper: the symbol can be read over a wall or a cabinet of any colour
    ctx.lineJoin = 'round';
    for (const under of [true, false]) {
      ctx.strokeStyle = ctx.fillStyle = under ? this.theme.background : color;
      ctx.lineWidth = under ? width + 2.4 : width;
      ctx.beginPath();
      const words: { s: string; c: Pt; h: number }[] = [];
      for (const p of symbol) {
        if (p.t === 'line') {
          const a = toScreen(this.view, p.a.x, p.a.y);
          const b = toScreen(this.view, p.b.x, p.b.y);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        } else if (p.t === 'circle') {
          const c = toScreen(this.view, p.c.x, p.c.y);
          ctx.moveTo(c.x + p.r * k, c.y);
          ctx.arc(c.x, c.y, p.r * k, 0, Math.PI * 2);
        } else if (p.h * k >= 5) words.push({ s: p.s, c: toScreen(this.view, p.p.x, p.p.y), h: p.h });
      }
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const w of words) {
        ctx.font = `600 ${Math.min(18, w.h * k)}px Inter, system-ui, sans-serif`;
        if (under) ctx.strokeText(w.s, w.c.x, w.c.y);
        else ctx.fillText(w.s, w.c.x, w.c.y);
      }
    }
  }

  private drawOutdoor(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, o: OutdoorEntity) {
    const def = OUTDOOR_DEFS[o.type];
    const r = boxRect(o.cx, o.cy, o.widthMm, o.depthMm, o.rot);
    const t = this.theme;
    if (def.kind === 'site') return this.drawSite(ctx, s, o, r);
    ctx.beginPath();
    this.rectPath(ctx, r);
    ctx.fillStyle = def.kind === 'deck' ? t.deck : def.kind === 'stairs' ? t.stairs : t.roof;
    ctx.fill();
    if (def.kind === 'stairs') {
      // treads across the run (local depth)
      ctx.beginPath();
      const n = 10;
      for (let i = 1; i < n; i++) {
        const along = o.rot === 0 || o.rot === 180;
        if (along) {
          const y = r.minY + ((r.maxY - r.minY) * i) / n;
          const p = toScreen(this.view, r.minX, y);
          const q = toScreen(this.view, r.maxX, y);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        } else {
          const x = r.minX + ((r.maxX - r.minX) * i) / n;
          const p = toScreen(this.view, x, r.minY);
          const q = toScreen(this.view, x, r.maxY);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        }
      }
      ctx.strokeStyle = 'rgba(15,23,42,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // which way it rises
      const up = stairUp(o.rot);
      const [hx, hy] = [(r.maxX - r.minX) * 0.4, (r.maxY - r.minY) * 0.4];
      // beside the name in the middle
      const [ox, oy] = [o.cx + (up.y ? hx * 0.7 : 0), o.cy + (up.x ? hy * 0.7 : 0)];
      const a = toScreen(this.view, ox - up.x * hx, oy - up.y * hy);
      const b = toScreen(this.view, ox + up.x * hx, oy + up.y * hy);
      const head = Math.min(8, Math.hypot(b.x - a.x, b.y - a.y) / 4);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      for (const s of [-1, 1]) {
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - (up.x + up.y * 0.6 * s) * head, b.y - (up.y + up.x * 0.6 * s) * head);
      }
      ctx.strokeStyle = t.text;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.beginPath();
    this.rectPath(ctx, r);
    ctx.setLineDash(def.kind === 'roof' ? [8, 5] : []);
    ctx.lineWidth = s.selection.has(o.id) ? 3 : 1;
    ctx.strokeStyle = s.selection.has(o.id) ? t.selection : s.hover === o.id ? t.hover : t.textMuted;
    ctx.stroke();
    ctx.setLineDash([]);
    const w = (r.maxX - r.minX) * this.view.scale;
    if (w > 50) {
      const p = toScreen(this.view, o.cx, o.cy);
      ctx.fillStyle = t.textMuted;
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.kind === 'roof' ? `${def.label} (overhead)` : def.label, p.x, p.y, w - 6);
    }
  }

  /**
   * Site and landscaping symbols: a canopy circle with its trunk for trees (spokes for palms and
   * conifers), a soft mass for shrubs and hedges, posts along a fence, a toned slab for paving,
   * a ringed point for a post light. Drawing only.
   */
  private drawSite(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, o: OutdoorEntity, r: Rect) {
    const def = OUTDOOR_DEFS[o.type];
    const t = this.theme;
    const k = this.view.scale;
    const a = toScreen(this.view, r.minX, r.minY);
    const w = (r.maxX - r.minX) * k;
    const h = (r.maxY - r.minY) * k;
    const c = { x: a.x + w / 2, y: a.y + h / 2 };
    const sel = s.selection.has(o.id);
    const hov = s.hover === o.id;
    const line = sel ? t.selection : hov ? t.hover : def.color;
    const alpha = (hex: string, al: number) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${al})`;
    };
    ctx.save();
    ctx.lineWidth = sel ? 3 : 1.2;
    ctx.strokeStyle = line;
    switch (def.site) {
      case 'tree':
      case 'shrub': {
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = alpha(def.color, def.site === 'tree' ? 0.22 : 0.38);
        ctx.fill();
        ctx.stroke();
        if (def.site === 'tree') {
          ctx.beginPath();
          if (o.type === 'treeShade') ctx.ellipse(c.x, c.y, Math.max(2, w * 0.04), Math.max(2, h * 0.04), 0, 0, Math.PI * 2);
          else {
            // palm fronds and conifer branches: spokes from the trunk
            const n = o.type === 'treePalm' ? 9 : 12;
            for (let i = 0; i < n; i++) {
              const an = (i / n) * Math.PI * 2;
              ctx.moveTo(c.x, c.y);
              ctx.lineTo(c.x + Math.cos(an) * w * 0.45, c.y + Math.sin(an) * h * 0.45);
            }
          }
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        break;
      }
      case 'hedge':
      case 'bed': {
        ctx.beginPath();
        const rr = Math.min(w, h) * (def.site === 'hedge' ? 0.45 : 0.08);
        ctx.roundRect(a.x, a.y, w, h, rr);
        ctx.fillStyle = alpha(def.color, def.site === 'hedge' ? 0.4 : 0.3);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fence': {
        ctx.beginPath();
        this.rectPath(ctx, r);
        ctx.fillStyle = alpha(def.color === '#f5f5f4' ? '#78716c' : def.color, 0.7);
        ctx.fill();
        ctx.stroke();
        // posts at most every 8 ft
        const along = o.rot === 0 || o.rot === 180;
        const len = o.widthMm;
        const spans = Math.max(1, Math.ceil(len / 2438));
        const ps = Math.max(3, 89 * k);
        ctx.fillStyle = sel ? t.selection : '#44403c';
        for (let i = 0; i <= spans; i++) {
          const u = -len / 2 + (len * i) / spans;
          const p = toScreen(this.view, o.cx + (along ? u : 0), o.cy + (along ? 0 : u));
          ctx.fillRect(p.x - ps / 2, p.y - ps / 2, ps, ps);
        }
        break;
      }
      case 'paving': {
        ctx.beginPath();
        this.rectPath(ctx, r);
        ctx.fillStyle = alpha(def.color, 0.3);
        ctx.fill();
        ctx.setLineDash([6, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case 'ramp': {
        ctx.beginPath();
        this.rectPath(ctx, r);
        ctx.fillStyle = alpha(def.color, 0.35);
        ctx.fill();
        ctx.stroke();
        // the way it rises, from its foot to its top, beside the name
        const up = stairUp(o.rot);
        const [lx, ly] = [(r.maxX - r.minX) * 0.42, (r.maxY - r.minY) * 0.42];
        const [ox, oy] = [o.cx + (up.y ? lx * 0.7 : 0), o.cy + (up.x ? ly * 0.7 : 0)];
        const p = toScreen(this.view, ox - up.x * lx, oy - up.y * ly);
        const q = toScreen(this.view, ox + up.x * lx, oy + up.y * ly);
        const head = Math.min(8, Math.hypot(q.x - p.x, q.y - p.y) / 4);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        for (const s of [-1, 1]) {
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(q.x - (up.x + up.y * 0.6 * s) * head, q.y - (up.y + up.x * 0.6 * s) * head);
        }
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'light': {
        const rad = Math.max(4, Math.min(w, h) / 2);
        ctx.beginPath();
        ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250,204,21,0.55)';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(c.x - rad * 1.4, c.y);
        ctx.lineTo(c.x + rad * 1.4, c.y);
        ctx.moveTo(c.x, c.y - rad * 1.4);
        ctx.lineTo(c.x, c.y + rad * 1.4);
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      }
    }
    if (sel || hov) {
      ctx.beginPath();
      this.rectPath(ctx, r);
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = line;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if ((def.site === 'paving' || def.site === 'bed' || def.site === 'ramp') && w > (def.site === 'ramp' ? 30 : 60) && h > 16) {
      ctx.fillStyle = t.textMuted;
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.label, c.x, c.y, w - 6);
    }
    ctx.restore();
  }

  private drawOpening(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState, o: OpeningEntity) {
    const p = openingPlacement(o, openingHost(s.doc, o));
    if (!p) return;
    const def = OPENING_DEFS[o.type];
    const k = this.view.scale;
    const a = toScreen(this.view, p.a.x, p.a.y);
    const b = toScreen(this.view, p.b.x, p.b.y);
    const band = Math.max(4, 160 * k);
    // gap in the wall + the opening symbol
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = band;
    ctx.strokeStyle = this.theme.background;
    ctx.stroke();
    ctx.lineWidth = Math.max(2, band * 0.45);
    const sel = s.selection.has(o.id);
    ctx.strokeStyle = sel ? this.theme.selection : s.hover === o.id ? this.theme.hover : def.kind === 'door' ? this.theme.door : this.theme.window;
    ctx.stroke();
    if (o.type === 'cutout') {
      // open: a dashed line where the wall was
      ctx.lineWidth = band;
      ctx.strokeStyle = this.theme.background;
      ctx.stroke();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = sel ? this.theme.selection : this.theme.door;
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (def.kind === 'door' && p.widthMm * k > 12) {
      // into the container; on an interior wall, towards the face the user chose
      const n = openingHost(s.doc, o)?.kind === 'wall' ? p.normal : { x: -p.normal.x, y: -p.normal.y };
      ctx.beginPath();
      const door = resolveDoor(o);
      const sym = door && openingHost(s.doc, o) ? doorSymbol(door.operation, p.a, p.b, n, door.hinge, openingHost(s.doc, o)?.kind === 'wall' ? 60 : 150) : null;
      if (sym) {
        // pocket, barn and bifold doors: the leaf solid, the pocket or track dashed
        for (const line of sym.solid) line.forEach((q, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, toScreen(this.view, q.x, q.y).x, toScreen(this.view, q.x, q.y).y));
        ctx.lineWidth = 2;
        ctx.strokeStyle = sel ? this.theme.selection : this.theme.door;
        ctx.stroke();
        ctx.beginPath();
        for (const line of sym.dashed) line.forEach((q, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, toScreen(this.view, q.x, q.y).x, toScreen(this.view, q.x, q.y).y));
        ctx.setLineDash([3, 3]);
      } else if (o.type === 'slidingDoor') {
        // two overlapping panels just inside the wall
        const off = Math.max(3, band * 0.6);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const ox = (b.x - a.x) * 0.08;
        const oy = (b.y - a.y) * 0.08;
        ctx.moveTo(a.x + n.x * off, a.y + n.y * off);
        ctx.lineTo(mx + ox + n.x * off, my + oy + n.y * off);
        ctx.moveTo(mx - ox + n.x * off * 2, my - oy + n.y * off * 2);
        ctx.lineTo(b.x + n.x * off * 2, b.y + n.y * off * 2);
        ctx.setLineDash([]);
      } else {
        // swing arc(s), inward; double doors swing from both jambs
        const leaves: [Pt, Pt][] = door?.operation === 'double-swing' ? [[a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }], [b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]] : door?.hinge === 'end' ? [[b, a]] : [[a, b]];
        for (const [h, t] of leaves) {
          const w = Math.hypot(t.x - h.x, t.y - h.y);
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(h.x + n.x * w, h.y + n.y * w);
          const start = Math.atan2(n.y, n.x);
          const end = Math.atan2(t.y - h.y, t.x - h.x);
          let delta = end - start;
          while (delta > Math.PI) delta -= 2 * Math.PI;
          while (delta < -Math.PI) delta += 2 * Math.PI;
          ctx.arc(h.x, h.y, w, start, end, delta < 0);
        }
        ctx.setLineDash([3, 3]);
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = sel ? this.theme.selection : this.theme.door;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawRoomLabels(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState) {
    const k = this.view.scale;
    if (k * 2438 < 40) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.theme.spaceLabel;
    for (const r of s.rooms ?? []) {
      if (r.levelId !== s.levelId) continue;
      const w = r.widthMm * k;
      const h = r.depthMm * k;
      if (w < 46 || h < 22) continue;
      const lines: string[] = [];
      const given = s.roomLabels?.get(r.key);
      if (given) lines.push(given[0]);
      else if (r.tag.name || r.tag.use !== 'unassigned') lines.push(r.tag.name || spaceUseWord(r.tag.use));
      lines.push(given ? given[1] : formatArea(r.areaMm2, s.units));
      if (given && w > 110 && h > 34) lines.push(given[2]);
      else if (!given && r.rectangular && w > 110 && h > 34) lines.push(`${formatLength(r.widthMm, s.units)} × ${formatLength(r.depthMm, s.units)}`);
      const p = toScreen(this.view, r.labelAt.x, r.labelAt.y);
      const lh = 13;
      const y0 = p.y + (s.roomLabels ? 0 : 15) - ((lines.length - 1) * lh) / 2;
      lines.forEach((t, i) => {
        ctx.font = i === 0 && (given || lines.length === 3) ? '600 11px Inter, system-ui, sans-serif' : '500 10px Inter, system-ui, sans-serif';
        if (s.roomLabels) {
          // readable over furniture and lines
          ctx.lineWidth = 3;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = this.theme.background;
          ctx.strokeText(t, p.x, y0 + i * lh, Math.max(40, w - 8));
        }
        ctx.fillText(t, p.x, y0 + i * lh, Math.max(40, w - 8));
      });
    }
  }

  private drawSpaceLabels(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: RenderState) {
    if (this.view.scale * 2438 < 40) return;
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.theme.spaceLabel;
    for (const sp of s.spaces ?? []) {
      if (sp.levelId !== s.levelId || (sp.tag.use === 'unassigned' && !sp.tag.name)) continue;
      const p = toScreen(this.view, sp.labelAt.x, sp.labelAt.y);
      const name = sp.tag.name || spaceUseWord(sp.tag.use);
      ctx.fillText(name, p.x, p.y + 15);
    }
  }

  /* ------------------------------------------------------------------ overlay */

  /** roof drainage arrows of the active level: blue, red where the water goes somewhere it should not */
  private drawDrainage(ctx: CanvasRenderingContext2D, s: RenderState) {
    ctx.save();
    ctx.lineWidth = 2;
    for (const a of s.drainage!) {
      if (a.levelId !== s.levelId) continue;
      const [dx, dy] = DRAIN_DIR[a.side];
      const p = toScreen(this.view, a.x, a.y);
      const q = toScreen(this.view, a.x + dx * DRAIN_LEN_MM, a.y + dy * DRAIN_LEN_MM);
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 6) continue;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      const head = Math.min(10, len / 2.5);
      ctx.strokeStyle = ctx.fillStyle = a.bad ? '#dc2626' : '#2563eb';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x - ux * head, q.y - uy * head);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(q.x - ux * head - uy * head * 0.5, q.y - uy * head + ux * head * 0.5);
      ctx.lineTo(q.x - ux * head + uy * head * 0.5, q.y - uy * head - ux * head * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** construction layers of the active level; the selected parts outlined */
  private drawLayers(ctx: CanvasRenderingContext2D, s: RenderState) {
    const o = s.overlay!;
    const sel = new Set(o.selected);
    ctx.save();
    const k = this.view.scale;
    for (const p of [...o.parts].sort((a, b) => Number(sel.has(a.id)) - Number(sel.has(b.id)))) {
      if (p.levelId !== s.levelId) continue;
      const on = sel.has(p.id);
      for (const b of p.boxes) {
        const c = toScreen(this.view, b.cx, b.cy);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(b.rot);
        const w = Math.max(2, b.hx * 2 * k);
        const h = Math.max(2, b.hy * 2 * k);
        ctx.globalAlpha = o.opacity;
        ctx.fillStyle = p.color;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        if (on) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = this.theme.selection;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
        }
        ctx.restore();
      }
      // its letter once, in the largest of its places that has room for it
      const big = p.mark ? p.boxes.reduce((a, b) => (Math.min(b.hx, b.hy) > Math.min(a.hx, a.hy) ? b : a), p.boxes[0]!) : null;
      if (big && Math.min(big.hx, big.hy) * 2 * k >= 14) {
        const c = toScreen(this.view, big.cx, big.cy);
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.strokeText(p.mark!, c.x, c.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.mark!, c.x, c.y);
      }
    }
    ctx.restore();
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, s: RenderState) {
    const t = this.theme;
    if (s.overlay) this.drawLayers(ctx, s);
    if (s.drainage?.length) this.drawDrainage(ctx, s);
    if (s.ghost?.length) {
      ctx.globalAlpha = 0.6;
      this.drawEntitiesDirect(ctx, s, s.ghost);
      ctx.globalAlpha = 1;
    }
    if (s.placing) this.drawPlacing(ctx, s.placing);
    if (s.wallPreview) {
      const w = s.wallPreview;
      const a = toScreen(this.view, w.x1, w.y1);
      const b = toScreen(this.view, w.x2, w.y2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = t.selection;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      for (const p of [a, b]) {
        ctx.moveTo(p.x + 5, p.y);
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      }
      ctx.fillStyle = t.selection;
      ctx.fill();
      const mm = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      if (mm > 1) this.dimLabel(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12, formatLength(mm, s.units));
    }
    for (const g of s.guides) {
      const p = g.axis === 'x' ? toScreen(this.view, g.at, g.from) : toScreen(this.view, g.from, g.at);
      const q = g.axis === 'x' ? toScreen(this.view, g.at, g.to) : toScreen(this.view, g.to, g.at);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = t.guide;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (s.marquee) {
      ctx.beginPath();
      this.rectPath(ctx, s.marquee);
      ctx.fillStyle = t.marquee;
      ctx.fill();
      ctx.strokeStyle = t.containerStroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (s.showDimensions && s.selection.size === 1) {
      const id = [...s.selection][0]!;
      const e = s.doc.entities[id];
      if (e?.kind === 'container') this.drawContainerDims(ctx, e, s.units);
    }
  }

  /** Green, yellow or red with a sign and words, never the colour alone; blue is where it would be right. */
  private drawPlacing(ctx: CanvasRenderingContext2D, p: NonNullable<RenderState['placing']>) {
    const t = this.theme;
    const color = { valid: t.placeValid, concern: t.placeConcern, conflict: t.placeConflict }[p.state];
    const outline = (r: Rect, c: string, dash: number[], width: number, fill: number) => {
      const a = toScreen(this.view, r.minX, r.minY);
      const b = toScreen(this.view, r.maxX, r.maxY);
      const box = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)] as const;
      ctx.fillStyle = c;
      ctx.globalAlpha = fill;
      ctx.fillRect(...box);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.strokeRect(...box);
      ctx.setLineDash([]);
      return box;
    };
    ctx.save();
    for (const r of p.needs) outline(r, color, [3, 4], 1, 0.08);
    if (p.recommended) outline(p.recommended, t.placeRecommended, [8, 4], 2.5, 0.22);
    let top: readonly [number, number, number, number] | null = null;
    for (const r of p.rects) {
      const b = outline(r, color, p.state === 'concern' ? [10, 4] : [], p.state === 'conflict' ? 3.5 : 2.5, 0.25);
      if (!top || b[1] < top[1]) top = b;
    }
    if (top) {
      const text = `${{ valid: '✓', concern: '!', conflict: '✕' }[p.state]} ${p.text.replace(/\. (Blue|No place).*$/, '')}`;
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      const w = ctx.measureText(text).width + 14;
      const x = Math.max(4, Math.min(this.view.width - w - 4, top[0] + top[2] / 2 - w / 2));
      const y = top[1] > 30 ? top[1] - 26 : top[1] + top[3] + 6;
      ctx.fillStyle = t.background;
      ctx.fillRect(x, y, w, 20);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, 20);
      ctx.fillStyle = t.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 7, y + 10.5);
    }
    ctx.restore();
  }

  private drawEntitiesDirect(ctx: CanvasRenderingContext2D, s: RenderState, es: readonly Entity[]) {
    const tmp: Design = { ...s.doc, entities: { ...s.doc.entities } };
    for (const e of es) tmp.entities[e.id] = e;
    const st = { ...s, doc: tmp, selection: new Set<string>(), errorIds: new Set<string>(), engineeringIds: new Set<string>(), hover: null };
    const conts = es.filter((e): e is ContainerEntity => e.kind === 'container');
    for (const e of es) if (e.kind === 'outdoor') this.drawOutdoor(ctx, st, e);
    this.drawContainers(ctx, st, conts);
    for (const e of es) {
      if (e.kind === 'wall') this.drawWall(ctx, st, e);
      if (e.kind === 'furniture') this.drawFurniture(ctx, st, e);
      if (e.kind === 'opening') this.drawOpening(ctx, st, e);
      if (e.kind === 'device') this.drawDevice(ctx, st, e);
    }
  }

  private drawContainerDims(ctx: CanvasRenderingContext2D, c: ContainerEntity, units: 'imperial' | 'metric') {
    const r = containerRect(c);
    const t = this.theme;
    const a = toScreen(this.view, r.minX, r.minY);
    const b = toScreen(this.view, r.maxX, r.maxY);
    ctx.strokeStyle = t.dimension;
    ctx.fillStyle = t.dimension;
    ctx.lineWidth = 1;
    const off = 16;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - off);
    ctx.lineTo(b.x, a.y - off);
    ctx.moveTo(a.x, a.y - off - 5);
    ctx.lineTo(a.x, a.y - off + 5);
    ctx.moveTo(b.x, a.y - off - 5);
    ctx.lineTo(b.x, a.y - off + 5);
    ctx.moveTo(b.x + off, a.y);
    ctx.lineTo(b.x + off, b.y);
    ctx.moveTo(b.x + off - 5, a.y);
    ctx.lineTo(b.x + off + 5, a.y);
    ctx.moveTo(b.x + off - 5, b.y);
    ctx.lineTo(b.x + off + 5, b.y);
    ctx.stroke();
    this.dimLabel(ctx, (a.x + b.x) / 2, a.y - off, units === 'metric' ? formatLength(r.maxX - r.minX, units) : formatFtIn(r.maxX - r.minX));
    ctx.save();
    ctx.translate(b.x + off, (a.y + b.y) / 2);
    ctx.rotate(-Math.PI / 2);
    this.dimLabel(ctx, 0, 0, units === 'metric' ? formatLength(r.maxY - r.minY, units) : formatFtIn(r.maxY - r.minY));
    ctx.restore();
  }

  private dimLabel(ctx: CanvasRenderingContext2D, x: number, y: number, text: string) {
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = this.theme.background;
    ctx.fillRect(x - w / 2, y - 8, w, 16);
    ctx.fillStyle = this.theme.dimension;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}
