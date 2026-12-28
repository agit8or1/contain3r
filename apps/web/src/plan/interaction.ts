/**
 * Pointer interaction for the 2D plan. Framework-free; owns the PlanRenderer.
 *
 * Gestures
 * - select tool: click selects (Shift toggles), drag moves the selection with object/grid
 *   snapping (one undo step per drag), dragging an opening slides it along walls, dragging a
 *   selected wall's end handle reshapes it, dragging on empty space draws a marquee.
 * - pan: middle button, Space + drag, or one finger on empty space; pinch or wheel to zoom.
 * - place tool: a ghost follows the pointer with snapping; click places it.
 * - wall tool: press, drag and release, or click to start and click to finish. Orthogonal by default, Shift = 15° steps, Ctrl+Shift =
 *   any angle. Ends snap to other walls (ends and lines), container corners and inner/outer faces.
 * - cut tool: drag along any wall; the section dragged over is cut out of it on release.
 */
import { OPENING_DEFS, formatLength, newId, type Design, type Entity, type OpeningEntity, type Side, type WallEntity } from '@contain3r/model/v4';
import { containerSides, entityRect, nearestWall, ortho, polar, snapMove, snapTargets, snapWallPoint, type Pt, type Rect, type SnapGuide } from '@contain3r/geometry';
import { addEntities, cutWallSection, type CutResult, expandGroups, makeWall, moveRecipe, placeOpeningRecipe, reclampOpenings, withContents } from '@contain3r/editor-core';
import { DARK, LIGHT, PlanRenderer, fitRect, hitTest, itemsInRect, toScreen, toWorld, wallEndAt, zoomAt, overlayAt, type View } from '@contain3r/render2d';
import { drainageArrows } from '@contain3r/engine';
import type { Draft } from 'immer';
import type { Editor } from '../editor';
import { gridStepMm, positionTemplate, snapLevels } from '../placement';
import { LivePlace } from '../placing';

type Gesture =
  | { t: 'none' }
  | { t: 'pan'; id: number; sx: number; sy: number; panX: number; panY: number }
  | { t: 'pinch'; d0: number; scale0: number; mid: Pt }
  | { t: 'press'; id: number; sx: number; sy: number; world: Pt; hit: string | null; shift: boolean }
  | { t: 'move'; id: number; world0: Pt; /** the items dragged, and those with what stands inside dragged containers */ ids: string[]; carried: string[]; rects: Rect[]; applied: Pt; snapIds: Set<string> }
  | { t: 'opening'; id: number; openingId: string }
  | { t: 'wallEnd'; id: number; wallId: string; end: 1 | 2; /** ends of other walls at the same corner: they move along */ joined: { id: string; end: 1 | 2 }[] }
  /** the wall tool with the button down: released away from the start, it draws the wall */
  | { t: 'wallDraw'; id: number; sx: number; sy: number }
  /** the cut tool: a section of the wall under the press, from where it was pressed */
  | { t: 'cut'; id: number; hostId: string; side: Side; from: number; to: number }
  | { t: 'marquee'; id: number; a: Pt; b: Pt; shift: boolean };

const DRAG_THRESHOLD_PX = 4;
const SNAP_PX = 10;
/** wall ends this close share a corner */
const CORNER_MM = 60;

export interface LiveStats {
  cursor: Pt | null;
  zoomPct: number;
  frameMs: number;
  drawn: number;
}

export class PlanInteraction {
  readonly renderer: PlanRenderer;
  private gesture: Gesture = { t: 'none' };
  private pointers = new Map<number, { x: number; y: number; type: string }>();
  private guides: readonly SnapGuide[] = [];
  private hover: string | null = null;
  private ghost: Entity[] | null = null;
  private readonly place: LivePlace;
  private marquee: Rect | null = null;
  private wallStart: Pt | null = null;
  private wallPreview: { x1: number; y1: number; x2: number; y2: number } | null = null;
  private dragIds: Set<string> | null = null;
  private raf = 0;
  private spaceDown = false;
  private shiftDown = false;
  live: LiveStats = { cursor: null, zoomPct: 100, frameMs: 0, drawn: 0 };
  onLive: (s: LiveStats) => void = () => {};
  private baseScale = 0.05;
  private disposers: (() => void)[] = [];

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly editor: Editor,
  ) {
    this.place = new LivePlace(editor, () => this.schedule());
    this.renderer = new PlanRenderer(canvas, editor.ui.settings.theme === 'light' ? LIGHT : DARK);
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, ev: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(ev, fn as EventListener, opts);
      this.disposers.push(() => el.removeEventListener(ev, fn as EventListener, opts));
    };
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(canvas, 'pointermove', (e) => this.move(e));
    on(canvas, 'pointerup', (e) => this.up(e));
    on(canvas, 'pointercancel', (e) => this.up(e, true));
    on(canvas, 'pointerleave', () => {
      this.live.cursor = null;
      this.onLive(this.live);
      if (this.editor.ui.tool.kind === 'place' && !this.editor.ui.tool.viaDrag) {
        this.ghost = null;
        this.place.end();
        this.schedule();
      }
    });
    on(canvas, 'wheel', (e) => this.wheel(e), { passive: false });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    // a lost and restored 2D context comes back blank: forget the drag layer and paint again;
    // the browser may also drop canvas contents while the tab is hidden
    const repaint = () => {
      this.renderer.invalidate();
      this.schedule();
    };
    on(canvas, 'contextrestored' as keyof HTMLElementEventMap, repaint);
    on(canvas, 'contextlost' as keyof HTMLElementEventMap, repaint);
    on(window, 'pageshow' as keyof HTMLElementEventMap, repaint);
    const onVisible = () => document.visibilityState === 'visible' && repaint();
    document.addEventListener('visibilitychange', onVisible);
    this.disposers.push(() => document.removeEventListener('visibilitychange', onVisible));
    on(window, 'keydown', (e) => {
      if (e.key === ' ' && e.target === canvas) e.preventDefault();
      if (e.key === ' ') this.spaceDown = true;
      if (e.key === 'Shift') this.shiftDown = true;
    });
    on(window, 'keyup', (e) => {
      if (e.key === ' ') this.spaceDown = false;
      if (e.key === 'Shift') this.shiftDown = false;
    });
    editor.requestRender = () => this.schedule();
  }

  dispose() {
    this.place.end();
    for (const d of this.disposers) d();
    cancelAnimationFrame(this.raf);
    this.editor.requestRender = () => {};
  }

  /* ------------------------------------------------------------ view */

  get view(): View {
    return this.renderer.view;
  }
  setView(v: View) {
    this.renderer.view = v;
    this.live.zoomPct = Math.round((v.scale / this.baseScale) * 100);
    this.onLive(this.live);
    this.schedule();
  }
  resize(w: number, h: number, dpr: number) {
    this.renderer.resize(w, h, dpr);
    this.schedule();
  }
  fit() {
    const ids = this.editor.index.all(this.editor.store.activeLevelId);
    let r: Rect | null = null;
    for (const it of ids) r = r ? { minX: Math.min(r.minX, it.minX), minY: Math.min(r.minY, it.minY), maxX: Math.max(r.maxX, it.maxX), maxY: Math.max(r.maxY, it.maxY) } : { ...it };
    const v = fitRect(this.view, r);
    this.baseScale = Math.max(0.01, Math.min(0.15, v.scale));
    this.setView(v);
  }
  zoomBy(f: number) {
    this.setView(zoomAt(this.view, this.view.width / 2, this.view.height / 2, f));
  }
  setTheme(t: 'dark' | 'light') {
    this.renderer.theme = t === 'light' ? LIGHT : DARK;
    this.schedule();
  }
  /** World point at the centre of the canvas (for keyboard placement). */
  center(): Pt {
    return toWorld(this.view, this.view.width / 2, this.view.height / 2);
  }

  /* ------------------------------------------------------------ rendering */

  schedule() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  /** Draw synchronously (used by tests and exports). */
  draw() {
    const ed = this.editor;
    const st = ed.store;
    const s = ed.ui.settings;
    const stats = this.renderer.render({
      doc: st.doc,
      index: ed.index,
      levelId: st.activeLevelId,
      underlayLevelId: s.showUnderlay ? ed.levelBelow() : null,
      selection: st.selection,
      hover: this.hover,
      errorIds: ed.derived.errorIds,
      engineeringIds: ed.derived.engineeringIds,
      guides: this.guides,
      ghost: this.ghost,
      marquee: this.marquee,
      dragIds: this.dragIds,
      spaces: ed.derived.spaces,
      rooms: ed.derived.rooms,
      roomLabels: ed.derived.roomLabels,
      showGrid: s.grid,
      showDimensions: s.showDimensions,
      units: st.doc.units,
      wallPreview: this.wallPreview,
      placing: this.place.view,
      overlay: ed.ui.overlay,
      drainage: st.doc.roofing ? this.drainageOf(st.doc) : null,
    });
    this.live.frameMs = stats.ms;
    this.live.drawn = stats.drawn;
  }

  /* ------------------------------------------------------------ helpers */

  private drainCache: { doc: Design; arrows: ReturnType<typeof drainageArrows> } | null = null;
  /** the roofing design's drainage arrows, once per design state */
  private drainageOf(doc: Design) {
    if (this.drainCache?.doc !== doc) this.drainCache = { doc, arrows: drainageArrows(doc) };
    return this.drainCache.arrows;
  }

  private local(e: PointerEvent | WheelEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private world(e: PointerEvent | WheelEvent): Pt {
    const p = this.local(e);
    return toWorld(this.view, p.x, p.y);
  }
  /** how close to a wall's end handle a press takes it */
  private handlePx(e: PointerEvent) {
    return e.pointerType === 'touch' ? 22 : 12;
  }
  private tolMm() {
    return SNAP_PX / this.view.scale;
  }
  private snapOpts() {
    return { tolerance: this.tolMm(), grid: gridStepMm(this.editor), objectSnap: this.editor.ui.settings.snapObjects };
  }
  private levels() {
    return snapLevels(this.editor);
  }

  /* ------------------------------------------------------------ pointer events */

  private down(e: PointerEvent) {
    this.canvas.focus({ preventScroll: true });
    const p = this.local(e);
    this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
    this.canvas.setPointerCapture?.(e.pointerId);
    this.shiftDown = e.shiftKey;
    if (this.pointers.size === 2) {
      // second finger: abandon whatever the first started and pinch
      this.abort();
      const [a, b] = [...this.pointers.values()];
      this.gesture = { t: 'pinch', d0: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale0: this.view.scale, mid: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 } };
      return;
    }
    if (e.button === 1 || (e.button === 0 && this.spaceDown)) return this.startPan(e, p);
    if (e.button !== 0) return;
    const ed = this.editor;
    const w = toWorld(this.view, p.x, p.y);
    const tool = ed.ui.tool;
    if (tool.kind === 'place') return this.placeAt(w, e.shiftKey, e.altKey);
    if (tool.kind === 'wall') {
      this.gesture = { t: 'wallDraw', id: e.pointerId, sx: p.x, sy: p.y };
      return this.wallClick(w, this.wallMode(e));
    }
    if (tool.kind === 'cut') {
      const at = this.wallUnder(w);
      if (!at) return ed.toast('Press on a wall, then drag along the section to cut out');
      this.gesture = { t: 'cut', id: e.pointerId, hostId: at.hostId, side: at.side, from: at.offsetMm, to: at.offsetMm };
      return;
    }
    if (tool.kind === 'walk-start') return ed.pickWalkStart(w.x, w.y);
    const st = ed.store;
    // the construction inspector: a click on a coloured part chooses it
    const o = ed.ui.overlay;
    const part = o && overlayAt(o, st.activeLevelId, w.x, w.y, 4 / this.view.scale);
    if (o && part) return ed.setUi({ overlay: { ...o, selected: [part] } });
    // wall end handles of a selected wall come first
    if (st.selection.size === 1) {
      const sel = st.doc.entities[[...st.selection][0]!];
      const end = sel ? wallEndAt(sel, w, this.handlePx(e) / this.view.scale) : null;
      if (sel?.kind === 'wall' && end) {
        if (sel.locked) return ed.toast('This item is locked');
        // Alt: this wall alone
        const joined = e.altKey ? [] : cornerWalls(st.doc, sel, end);
        st.begin('Resize wall');
        this.gesture = { t: 'wallEnd', id: e.pointerId, wallId: sel.id, end, joined };
        return;
      }
    }
    const hit = hitTest(st.doc, ed.index, st.activeLevelId, w, 6 / this.view.scale);
    if (!hit && e.pointerType === 'touch') return this.startPan(e, p);
    this.gesture = { t: 'press', id: e.pointerId, sx: p.x, sy: p.y, world: w, hit, shift: e.shiftKey };
  }

  private startPan(e: PointerEvent, p: Pt) {
    this.gesture = { t: 'pan', id: e.pointerId, sx: p.x, sy: p.y, panX: this.view.panX, panY: this.view.panY };
    this.canvas.style.cursor = 'grabbing';
  }

  private move(e: PointerEvent) {
    const p = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
    const w = toWorld(this.view, p.x, p.y);
    this.live.cursor = w;
    this.onLive(this.live);
    this.shiftDown = e.shiftKey;
    const g = this.gesture;
    const ed = this.editor;
    const st = ed.store;

    if (g.t === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!a || !b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let v = zoomAt({ ...this.view }, g.mid.x, g.mid.y, (g.scale0 * (d / Math.max(1, g.d0))) / this.view.scale);
      v = { ...v, panX: v.panX + (mid.x - g.mid.x), panY: v.panY + (mid.y - g.mid.y) };
      g.mid = mid;
      return this.setView(v);
    }
    if (g.t === 'pan' && g.id === e.pointerId) return this.setView({ ...this.view, panX: g.panX + (p.x - g.sx), panY: g.panY + (p.y - g.sy) });

    if (g.t === 'press' && g.id === e.pointerId) {
      if (Math.hypot(p.x - g.sx, p.y - g.sy) < DRAG_THRESHOLD_PX) return;
      if (!g.hit) {
        this.gesture = { t: 'marquee', id: g.id, a: g.world, b: w, shift: g.shift };
      } else {
        const hitE = st.doc.entities[g.hit]!;
        if (hitE.locked) {
          this.gesture = { t: 'none' };
          ed.toast('This item is locked');
          return;
        }
        if (hitE.kind === 'opening' && hitE.hostId !== null) {
          st.setSelection([hitE.id]);
          st.begin('Move opening');
          this.place.start([hitE], new Set([hitE.id]));
          this.gesture = { t: 'opening', id: g.id, openingId: hitE.id };
        } else {
          let ids = st.selection.has(g.hit) ? [...st.selection] : [g.hit];
          if (!st.selection.has(g.hit)) st.setSelection(g.shift ? [...st.selection, g.hit] : expandGroups(st.doc, [g.hit]));
          ids = expandGroups(st.doc, g.shift ? [...st.selection] : ids).filter((id) => {
            const x = st.doc.entities[id];
            return x && !x.locked && x.kind !== 'join' && !(x.kind === 'opening' && x.hostId !== null);
          });
          const rects = ids.map((id) => entityRect(st.doc, st.doc.entities[id]!)).filter((r): r is Rect => !!r);
          st.begin(ids.length > 1 ? `Move ${ids.length} items` : 'Move');
          const carried = withContents(st.doc, ids);
          this.dragIds = new Set(carried);
          this.place.start(ids.flatMap((id) => st.doc.entities[id] ?? []), this.dragIds);
          this.gesture = { t: 'move', id: g.id, world0: g.world, ids, carried, rects, applied: { x: 0, y: 0 }, snapIds: new Set(carried) };
        }
      }
    }
    const g2 = this.gesture;
    if (g2.t === 'move' && g2.id === e.pointerId) {
      let dx = w.x - g2.world0.x;
      let dy = w.y - g2.world0.y;
      if (e.shiftKey) ({ x: dx, y: dy } = ortho(dx, dy));
      const o = this.snapOpts();
      const targets = snapTargets(ed.index, this.levels(), g2.rects, g2.snapIds, dx, dy, o.tolerance);
      const res = snapMove(g2.rects, dx, dy, targets, o);
      const ddx = res.dx - g2.applied.x;
      const ddy = res.dy - g2.applied.y;
      if (ddx || ddy) {
        st.preview(moveRecipe(g2.carried, ddx, ddy));
        g2.applied = { x: res.dx, y: res.dy };
        this.place.look(g2.ids.flatMap((id) => st.doc.entities[id] ?? []), g2.snapIds);
      }
      this.guides = res.guides;
      return this.schedule();
    }
    if (g2.t === 'opening' && g2.id === e.pointerId) {
      const o = st.doc.entities[g2.openingId] as OpeningEntity;
      const att = nearestWall(w, st.doc, ed.index, st.activeLevelId, o.widthMm, 2000, this.snapOpts().grid);
      if (att) {
        st.preview(placeOpeningRecipe(g2.openingId, att.hostId, att.side, att.offsetMm));
        this.place.look([st.doc.entities[g2.openingId]!], new Set([g2.openingId]));
      }
      return;
    }
    if (g2.t === 'wallEnd' && g2.id === e.pointerId) {
      const wall = st.doc.entities[g2.wallId];
      if (wall?.kind !== 'wall') return;
      const other = g2.end === 1 ? { x: wall.x2, y: wall.y2 } : { x: wall.x1, y: wall.y1 };
      const q = this.constrainEnd(other, w, this.wallMode(e), g2.wallId);
      st.preview((d: Draft<Design>) => {
        const wl = d.entities[g2.wallId];
        if (wl?.kind !== 'wall') return;
        const from = g2.end === 1 ? { x: wl.x1, y: wl.y1 } : { x: wl.x2, y: wl.y2 };
        const [dx, dy] = [q.x - from.x, q.y - from.y];
        for (const j of [{ id: g2.wallId, end: g2.end }, ...g2.joined]) {
          const o = d.entities[j.id];
          if (o?.kind !== 'wall') continue;
          if (j.end === 1) Object.assign(o, { x1: o.x1 + dx, y1: o.y1 + dy });
          else Object.assign(o, { x2: o.x2 + dx, y2: o.y2 + dy });
          reclampOpenings(d, j.id); // doors and windows stay on a shortened wall
        }
      });
      const now = st.doc.entities[g2.wallId];
      this.wallPreview = now?.kind === 'wall' ? { x1: now.x1, y1: now.y1, x2: now.x2, y2: now.y2 } : null;
      return;
    }
    if (g2.t === 'wallDraw' && g2.id === e.pointerId) return this.updateWallPreview(w, this.wallMode(e));
    if (g2.t === 'cut' && g2.id === e.pointerId) {
      const l = this.wallLine(g2.hostId, g2.side);
      if (!l) return;
      const step = this.snapOpts().grid;
      const t = (w.x - l.x) * l.dx + (w.y - l.y) * l.dy;
      g2.to = Math.max(0, Math.min(l.len, step ? Math.round(t / step) * step : t));
      this.wallPreview = { x1: l.x + l.dx * g2.from, y1: l.y + l.dy * g2.from, x2: l.x + l.dx * g2.to, y2: l.y + l.dy * g2.to };
      return this.schedule();
    }
    if (g2.t === 'marquee' && g2.id === e.pointerId) {
      g2.b = w;
      this.marquee = { minX: Math.min(g2.a.x, w.x), minY: Math.min(g2.a.y, w.y), maxX: Math.max(g2.a.x, w.x), maxY: Math.max(g2.a.y, w.y) };
      return this.schedule();
    }
    if (g2.t === 'none') {
      const tool = ed.ui.tool;
      if (tool.kind === 'place') return this.updateGhost(w);
      if (tool.kind === 'wall') return this.updateWallPreview(w, this.wallMode(e));
      if (e.pointerType === 'mouse') {
        const h = hitTest(st.doc, ed.index, st.activeLevelId, w, 6 / this.view.scale);
        let cursor = h ? 'move' : 'default';
        if (st.selection.size === 1) {
          const sel = st.doc.entities[[...st.selection][0]!];
          if (sel && wallEndAt(sel, w, this.handlePx(e) / this.view.scale)) cursor = 'grab';
        }
        this.canvas.style.cursor = this.spaceDown ? 'grab' : cursor;
        if (h !== this.hover) {
          this.hover = h;
          this.schedule();
        }
      }
    }
  }

  private up(e: PointerEvent, cancelled = false) {
    this.pointers.delete(e.pointerId);
    const g = this.gesture;
    const st = this.editor.store;
    this.canvas.style.cursor = '';
    if (g.t === 'pinch') {
      if (this.pointers.size < 2) this.gesture = { t: 'none' };
      return;
    }
    if ('id' in g && g.id !== e.pointerId) return;
    this.gesture = { t: 'none' };
    if (cancelled) return this.abort();
    if (g.t === 'wallDraw') {
      // dragged: the release ends the wall; a click only starts (or continues) it
      const p = this.local(e);
      if (Math.hypot(p.x - g.sx, p.y - g.sy) >= DRAG_THRESHOLD_PX * 2 && this.wallStart) {
        this.wallClick(toWorld(this.view, p.x, p.y), this.wallMode(e));
        // a dragged wall is finished: the next press starts anywhere
        this.wallStart = null;
        this.wallPreview = null;
      }
      return this.schedule();
    }
    if (g.t === 'cut') {
      this.wallPreview = null;
      this.schedule();
      if (Math.abs(g.to - g.from) < 50) return this.editor.toast('Drag along the wall to choose the section to cut out');
      return cutOut(this.editor, g.hostId, g.side, g.from, g.to);
    }
    if (g.t === 'press') {
      if (!g.hit) {
        if (!g.shift) st.setSelection([]);
      } else if (g.shift) {
        const s = new Set(st.selection);
        for (const id of expandGroups(st.doc, [g.hit])) {
          if (s.has(id)) s.delete(id);
          else s.add(id);
        }
        st.setSelection(s);
      } else st.setSelection(expandGroups(st.doc, [g.hit]));
    } else if (g.t === 'move') {
      this.place.finish(g.ids, g.snapIds, e.altKey);
    } else if (g.t === 'opening') this.place.finish([g.openingId], new Set([g.openingId]), e.altKey);
    else if (g.t === 'wallEnd') {
      this.wallPreview = null;
      st.commit([g.wallId]);
    }
    else if (g.t === 'marquee') {
      const ids = this.marquee ? itemsInRect(st.doc, this.editor.index, st.activeLevelId, this.marquee) : [];
      st.setSelection(g.shift ? [...st.selection, ...ids] : expandGroups(st.doc, ids));
    }
    this.marquee = null;
    this.guides = [];
    this.dragIds = null;
    this.schedule();
  }

  /** the wall under a point: the nearest side of a container or interior wall */
  private wallUnder(w: Pt) {
    const st = this.editor.store;
    return nearestWall(w, st.doc, this.editor.index, st.activeLevelId, 0, Math.max(150, this.tolMm() * 1.6), this.snapOpts().grid);
  }
  private wallLine(hostId: string, side: Side) {
    const h = this.editor.store.doc.entities[hostId];
    const s = h?.kind === 'wall' ? { a: { x: h.x1, y: h.y1 }, b: { x: h.x2, y: h.y2 } } : h?.kind === 'container' ? containerSides(h).find((x) => x.side === side) : null;
    if (!s) return null;
    const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    return { x: s.a.x, y: s.a.y, dx: (s.b.x - s.a.x) / len, dy: (s.b.y - s.a.y) / len, len };
  }

  /** Cancel the current gesture (Escape, pointer cancel, second finger). */
  abort() {
    const st = this.editor.store;
    if (st.inTransaction) st.cancel();
    this.place.end();
    this.gesture = { t: 'none' };
    this.marquee = null;
    this.guides = [];
    this.dragIds = null;
    this.wallStart = null;
    this.wallPreview = null;
    this.schedule();
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    const p = this.local(e);
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    this.setView(zoomAt(this.view, p.x, p.y, f));
  }

  /* ------------------------------------------------------------ placement */

  /** Called by the palette while dragging a new item over the page. */
  dragOver(clientX: number, clientY: number): boolean {
    const r = this.canvas.getBoundingClientRect();
    const inside = clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    if (inside) this.updateGhost(toWorld(this.view, clientX - r.left, clientY - r.top));
    else if (this.ghost) {
      this.ghost = null;
      this.place.end();
      this.schedule();
    }
    return inside;
  }
  dropAt(clientX: number, clientY: number, keep: boolean): boolean {
    const r = this.canvas.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return false;
    this.placeAt(toWorld(this.view, clientX - r.left, clientY - r.top), keep);
    return true;
  }

  private positioned(template: Entity, w: Pt): Entity {
    const r = positionTemplate(this.editor, template, w, this.snapOpts());
    this.guides = r.guides;
    return r.entity;
  }

  private updateGhost(w: Pt) {
    const tool = this.editor.ui.tool;
    if (tool.kind !== 'place') return;
    this.ghost = [this.positioned(tool.template, w)];
    this.place.look(this.ghost);
    this.schedule();
  }

  private placeAt(w: Pt, keep: boolean, anyway = false) {
    const ed = this.editor;
    const tool = ed.ui.tool;
    if (tool.kind !== 'place') return;
    const e = this.place.settle(this.positioned(tool.template, w), anyway);
    if (!e) return this.schedule();
    this.place.end();
    const r = ed.run(addEntities([e], `Add ${labelOf(e)}`));
    this.ghost = null;
    this.guides = [];
    if (r.ok) {
      if (keep) ed.setTool({ kind: 'place', template: { ...tool.template, id: freshId() }, viaDrag: false });
      else ed.setTool({ kind: 'select' });
    }
    this.schedule();
  }

  /** Wall drawing mode from modifier keys: orthogonal by default, Shift = 15° steps, Ctrl/⌘+Shift = any angle. */
  private wallMode(e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): 'ortho' | 'polar' | 'free' {
    return e.shiftKey ? (e.ctrlKey || e.metaKey ? 'free' : 'polar') : 'ortho';
  }

  private wallClick(w: Pt, mode: 'ortho' | 'polar' | 'free') {
    const ed = this.editor;
    const st = ed.store;
    if (!this.wallStart) {
      this.wallStart = snapWallPoint(w, st.doc, ed.index, st.activeLevelId, this.snapOpts()).p;
      // show at once where the wall starts
      this.wallPreview = { x1: this.wallStart.x, y1: this.wallStart.y, x2: this.wallStart.x, y2: this.wallStart.y };
      this.schedule();
      return;
    }
    const end = this.wallEnd(w, mode);
    if (Math.hypot(end.x - this.wallStart.x, end.y - this.wallStart.y) < 100) return;
    ed.run(addEntities([makeWall('interior', st.activeLevelId, this.wallStart.x, this.wallStart.y, end.x, end.y)], 'Draw wall'));
    this.wallStart = end; // continue the chain; Esc ends it
    this.wallPreview = null;
  }
  /** End point of a wall from `from` towards the pointer, constrained and snapped. */
  private constrainEnd(from: Pt, w: Pt, mode: 'ortho' | 'polar' | 'free', excludeId?: string): Pt {
    const ed = this.editor;
    const st = ed.store;
    const o = this.snapOpts();
    if (mode === 'free') return snapWallPoint(w, st.doc, ed.index, st.activeLevelId, o, excludeId).p;
    if (mode === 'polar') {
      const d = polar(w.x - from.x, w.y - from.y, 15);
      const len = Math.hypot(d.x, d.y);
      const k = len && o.grid ? Math.round(len / o.grid) * o.grid / len : 1;
      return { x: from.x + d.x * k, y: from.y + d.y * k };
    }
    // orthogonal: snap along the chosen axis only (to wall ends, faces, inner faces or the grid)
    const d = ortho(w.x - from.x, w.y - from.y);
    const q = { x: from.x + d.x, y: from.y + d.y };
    const sp = snapWallPoint(q, st.doc, ed.index, st.activeLevelId, o, excludeId).p;
    return d.y === 0 ? { x: sp.x, y: from.y } : { x: from.x, y: sp.y };
  }
  private wallEnd(p: Pt, mode: 'ortho' | 'polar' | 'free'): Pt {
    if (!this.wallStart) return p;
    return this.constrainEnd(this.wallStart, p, mode);
  }
  private updateWallPreview(w: Pt, mode: 'ortho' | 'polar' | 'free') {
    if (!this.wallStart) return;
    const p = this.wallEnd(w, mode);
    this.wallPreview = { x1: this.wallStart.x, y1: this.wallStart.y, x2: p.x, y2: p.y };
    this.schedule();
  }

  clearTransient() {
    this.ghost = null;
    this.place.end();
    this.wallStart = null;
    this.wallPreview = null;
    this.guides = [];
    this.schedule();
  }

  /** Screen position of an entity's centre (for tests and keyboard UI). */
  screenOf(id: string): Pt | null {
    const it = this.editor.index.get(id);
    if (!it) return null;
    const r = this.canvas.getBoundingClientRect();
    const p = toScreen(this.view, (it.minX + it.maxX) / 2, (it.minY + it.maxY) / 2);
    return { x: r.left + p.x, y: r.top + p.y };
  }
}

const freshId = newId;

/** Cuts a section out of a wall and says what went with it. */
export function cutOut(ed: Editor, hostId: string, side: Side, fromMm: number, toMm: number) {
  const r: Partial<CutResult> = {};
  if (!ed.run(cutWallSection({ hostId, side, fromMm, toMm }, r)).ok) return;
  const gone = [r.openings ? `${r.openings} door${r.openings > 1 ? 's' : ''} or window${r.openings > 1 ? 's' : ''}` : '', r.devices ? `${r.devices} outlet${r.devices > 1 ? 's' : ''} or switch${r.devices > 1 ? 'es' : ''}` : ''].filter(Boolean);
  ed.toast(`Cut ${formatLength(r.widthMm!, ed.store.doc.units)} out of the wall${gone.length ? `, with ${gone.join(' and ')}` : ''}.${r.steel ? ' Steel wall: an engineer must design the frame.' : ''}`);
}

/**
 * The wall ends that move with an end of `wall`, so rooms stay closed and square: those at the same
 * corner, and for each wall square to this one its other end too, with what meets it there.
 */
export function cornerWalls(d: Design, wall: WallEntity, end: 1 | 2): { id: string; end: 1 | 2 }[] {
  const walls = Object.values(d.entities).filter((o): o is WallEntity => o.kind === 'wall' && o.levelId === wall.levelId && o.id !== wall.id && !o.locked);
  const at = (w: WallEntity, k: 1 | 2): Pt => (k === 1 ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 });
  const [ux, uy] = [wall.x2 - wall.x1, wall.y2 - wall.y1];
  const out: { id: string; end: 1 | 2 }[] = [];
  const seen = new Set<string>();
  const corners = [at(wall, end)];
  for (let c = corners.pop(); c; c = corners.pop())
    for (const o of walls)
      for (const k of [1, 2] as const) {
        const p = at(o, k);
        if (seen.has(`${o.id}:${k}`) || Math.hypot(p.x - c.x, p.y - c.y) > CORNER_MM) continue;
        seen.add(`${o.id}:${k}`);
        out.push({ id: o.id, end: k });
        const [vx, vy] = [o.x2 - o.x1, o.y2 - o.y1];
        const other = k === 1 ? 2 : 1;
        if (Math.abs(ux * vx + uy * vy) > 1e-3 * Math.hypot(ux, uy) * Math.hypot(vx, vy) || seen.has(`${o.id}:${other}`)) continue;
        seen.add(`${o.id}:${other}`);
        out.push({ id: o.id, end: other });
        corners.push(at(o, other));
      }
  return out;
}

function labelOf(e: Entity): string {
  switch (e.kind) {
    case 'container':
      return 'container';
    case 'opening':
      return OPENING_DEFS[e.type].kind;
    default:
      return e.kind;
  }
}
