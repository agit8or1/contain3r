/**
 * Editing in the 3D view. Same commands, snapping and undo steps as the 2D plan:
 * - click selects (Shift toggles; groups expand); clicking an item on another level makes that
 *   level active; a click on empty space clears the selection, a drag on empty space orbits;
 * - dragging an item moves the selection on its level's floor plane, snapping to containers on the
 *   level and the level below (stacking onto castings) and to the grid; Shift = orthogonal;
 *   one undo step per drag;
 * - gizmo: the red/blue arrows move along plan x / plan y only; the yellow ring rotates 90°;
 * - place tool / library drag: a ghost follows the pointer on the active level, click places;
 * - walk mode: drag to look (movement keys are handled by the viewport); with the mouse captured
 *   (pointer lock) the mouse looks and a click acts on the door at the centre of the view;
 * - Lock (view setting `lockEdits`): navigation only. A click still selects, but a drag on an item
 *   orbits, the gizmo is hidden, nothing is placed, and the keyboard cannot move, rotate,
 *   duplicate or delete while the 3D view has the focus (App.tsx).
 */
import { Vector3 as THREE_V } from 'three';
import type { Entity } from '@contain3r/model/v4';
import { entityRect, ortho, snapMove, snapTargets, unionRect, type Pt, type Rect } from '@contain3r/geometry';
import { addEntities, expandGroups, moveRecipe, withContents } from '@contain3r/editor-core';
import { newId } from '@contain3r/model/v4';
import type { Editor } from '../editor';
import { rotateSelection } from '../actions';
import { gridStepMm, positionTemplate, snapLevels } from '../placement';
import { LivePlace } from '../placing';
import type { GizmoHandle, Viewport3D } from './Viewport3D';

const DRAG_THRESHOLD_PX = 4;
const SNAP_PX = 10;

type Gesture =
  | { t: 'none' }
  | { t: 'press'; id: number; sx: number; sy: number; hit: string | null; level: string | null; shift: boolean; handle: GizmoHandle | null }
  | { t: 'move'; id: number; ids: string[]; carried: string[]; rects: Rect[]; elevationMm: number; start: Pt; applied: Pt; axis: 'x' | 'z' | null }
  | { t: 'look'; id: number; x: number; y: number; sx: number; sy: number }
  | { t: 'part'; id: number; sx: number; sy: number; part: string }
  | { t: 'orbit'; id: number };

export class Interaction3D {
  private gesture: Gesture = { t: 'none' };
  private disposers: (() => void)[] = [];
  private hoverRaf = 0;
  private lastHoverEvent: PointerEvent | null = null;
  private ghost: Entity | null = null;

  /** in words in the status line; colours are in the plan */
  private readonly place: LivePlace;
  constructor(
    readonly vp: Viewport3D,
    readonly editor: Editor,
  ) {
    this.place = new LivePlace(editor, () => {});
    const c = vp.canvas;
    const on = <K extends keyof HTMLElementEventMap>(ev: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      c.addEventListener(ev, fn as EventListener, opts);
      this.disposers.push(() => c.removeEventListener(ev, fn as EventListener, opts));
    };
    // capture phase: decide before OrbitControls whether this press edits or orbits
    on('pointerdown', (e) => this.down(e), { capture: true });
    on('pointermove', (e) => this.move(e));
    on('pointerup', (e) => this.up(e));
    on('pointercancel', () => this.abort());
    // walk mode: double-click a floor (or the ground) to walk there along a planned route
    on('dblclick', (e) => {
      if (this.vp.nav !== 'walk' || this.vp.pointerLocked) return;
      e.preventDefault();
      const p = this.local(e);
      const msg = this.vp.walkTo(p.x, p.y);
      if (msg) this.editor.toast(msg);
    });
    on('pointerleave', () => {
      if (this.ghost && this.editor.ui.tool.kind === 'place' && !this.editor.ui.tool.viaDrag) this.clearGhost();
      this.setHover(null);
    });
  }

  dispose() {
    for (const d of this.disposers) d();
    cancelAnimationFrame(this.hoverRaf);
  }

  private local(e: { clientX: number; clientY: number }): Pt {
    const r = this.vp.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private elevationOf(levelId: string) {
    return this.vp.design.levelElevationMm(levelId);
  }

  /** Snap options at a world point (tolerance = 10 px on screen). */
  private snapOpts(atMm: Pt, elevationMm: number) {
    const tol = SNAP_PX * this.vp.mmPerPixel(new THREE_V(atMm.x / 1000, elevationMm / 1000, atMm.y / 1000));
    return { tolerance: tol, grid: gridStepMm(this.editor), objectSnap: this.editor.ui.settings.snapObjects };
  }

  /* ------------------------------------------------------------ pointer */

  private down(e: PointerEvent) {
    if (e.button !== 0) return;
    const p = this.local(e);
    const ed = this.editor;
    if (this.vp.walking && this.vp.pointerLocked) {
      // mouse captured: the view looks with the mouse; a click acts on what is at the centre
      if (this.vp.nav === 'walk') {
        const r = this.vp.canvas.getBoundingClientRect();
        this.vp.clickInWalk(r.width / 2, r.height / 2);
      }
      return;
    }
    if (this.vp.walking) {
      this.gesture = { t: 'look', id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
      this.vp.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    if (ed.ui.tool.kind === 'place') {
      e.stopImmediatePropagation();
      this.placeAt(p, e.shiftKey, e.altKey);
      return;
    }
    const rc = this.vp.ray(p.x, p.y);
    // the construction inspector: a click on a coloured part chooses it, a drag still orbits
    const part = ed.ui.overlay ? this.vp.pickLayer(rc) : null;
    if (part) {
      this.gesture = { t: 'part', id: e.pointerId, sx: p.x, sy: p.y, part };
      return;
    }
    const handle = this.vp.pickGizmo(rc);
    const hit = handle ? null : this.vp.pickAt(rc);
    // exploded levels: a click selects, a drag orbits (items are not where they are drawn)
    // locked: a click selects, a drag always navigates
    const editable = !this.vp.exploded && !this.vp.editLocked && (handle || (hit && !ed.store.doc.entities[hit.id]?.locked));
    if (editable) {
      // keep OrbitControls out of it
      e.stopImmediatePropagation();
      this.vp.canvas.setPointerCapture?.(e.pointerId);
    }
    this.gesture = { t: 'press', id: e.pointerId, sx: p.x, sy: p.y, hit: hit?.id ?? null, level: hit?.levelId ?? null, shift: e.shiftKey, handle };
  }

  private move(e: PointerEvent) {
    const g = this.gesture;
    const ed = this.editor;
    const st = ed.store;
    const p = this.local(e);
    if (g.t === 'look' && g.id === e.pointerId) {
      this.vp.look(e.clientX - g.x, e.clientY - g.y);
      g.x = e.clientX;
      g.y = e.clientY;
      return;
    }
    if (g.t === 'none') {
      if (ed.ui.tool.kind === 'place') return this.updateGhost(p);
      if (e.pointerType === 'mouse' && !e.buttons) this.queueHover(e);
      return;
    }
    if (g.t === 'press' && g.id === e.pointerId) {
      if (Math.hypot(p.x - g.sx, p.y - g.sy) < DRAG_THRESHOLD_PX) return;
      if ((!g.hit && !g.handle) || this.vp.exploded || this.vp.editLocked) {
        this.gesture = { t: 'orbit', id: g.id };
        return;
      }
      if (g.handle === 'rotate') return; // the ring is a click target
      // start moving: the pressed item (with the selection if it is selected), or the selection (gizmo)
      let ids: string[];
      if (g.hit) {
        if (g.level && g.level !== st.activeLevelId) {
          st.setActiveLevel(g.level);
          ed.toast(`Level: ${st.doc.levels.find((l) => l.id === g.level)?.name ?? ''}`);
        }
        if (!st.selection.has(g.hit)) st.setSelection(g.shift ? [...st.selection, g.hit] : expandGroups(st.doc, [g.hit]));
        ids = [...st.selection];
      } else ids = [...st.selection];
      ids = expandGroups(st.doc, ids).filter((id) => {
        const x = st.doc.entities[id];
        return x && !x.locked && x.kind !== 'join' && !(x.kind === 'opening' && x.hostId !== null);
      });
      if (!ids.length) {
        if (g.hit && st.doc.entities[g.hit]?.kind === 'opening') ed.toast('Openings slide along their wall in the 2D plan');
        this.gesture = { t: 'none' };
        return;
      }
      const rects = ids.map((id) => entityRect(st.doc, st.doc.entities[id]!)).filter((r): r is Rect => !!r);
      const lv = st.doc.entities[ids[0]!]!.levelId;
      const elevationMm = this.elevationOf(lv);
      const start = this.vp.planPoint(this.vp.ray(g.sx, g.sy), elevationMm);
      if (!start) {
        this.gesture = { t: 'none' };
        return;
      }
      st.begin(ids.length > 1 ? `Move ${ids.length} items` : 'Move');
      this.gesture = { t: 'move', id: g.id, ids, carried: withContents(st.doc, ids), rects, elevationMm, start, applied: { x: 0, y: 0 }, axis: g.handle === 'x' || g.handle === 'z' ? g.handle : null };
      this.place.start(ids.flatMap((id) => st.doc.entities[id] ?? []), new Set(withContents(st.doc, ids)));
    }
    const g2 = this.gesture;
    if (g2.t === 'move' && g2.id === e.pointerId) {
      const w = this.vp.planPoint(this.vp.ray(p.x, p.y), g2.elevationMm);
      if (!w) return;
      let dx = w.x - g2.start.x;
      let dy = w.y - g2.start.y;
      if (g2.axis === 'x') dy = 0;
      else if (g2.axis === 'z') dx = 0;
      else if (e.shiftKey) ({ x: dx, y: dy } = ortho(dx, dy));
      const o = this.snapOpts(w, g2.elevationMm);
      const targets = snapTargets(ed.index, snapLevels(ed), g2.rects, new Set(g2.carried), dx, dy, o.tolerance);
      const res = snapMove(g2.rects, dx, dy, targets, o);
      if (g2.axis === 'x') res.dy = 0;
      if (g2.axis === 'z') res.dx = 0;
      const ddx = res.dx - g2.applied.x;
      const ddy = res.dy - g2.applied.y;
      if (ddx || ddy) {
        st.preview(moveRecipe(g2.carried, ddx, ddy));
        this.place.look(g2.ids.flatMap((id) => st.doc.entities[id] ?? []), new Set(g2.carried));
        g2.applied = { x: res.dx, y: res.dy };
      }
      this.vp.setGuides(res.guides.filter((gd) => (g2.axis === 'x' ? gd.axis === 'x' : g2.axis === 'z' ? gd.axis === 'y' : true)), g2.elevationMm);
      ed.setUi({ guides: res.guides, cursor: w });
    }
  }

  private up(e: PointerEvent) {
    const g = this.gesture;
    if (!('id' in g) || g.id !== e.pointerId) return;
    this.gesture = { t: 'none' };
    const st = this.editor.store;
    if (g.t === 'look') {
      // a click (no drag) in walk mode opens or closes the door under the pointer
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < DRAG_THRESHOLD_PX && this.vp.nav === 'walk') {
        const p = this.local(e);
        const id = this.vp.clickInWalk(p.x, p.y);
        if (id) {
          const cargo = this.editor.store.doc.entities[id]?.kind === 'container';
          this.editor.toast(`${cargo ? 'Cargo doors' : 'Door'} ${this.vp.design.isDoorOpen(id) ? 'opened' : 'closed'}`);
        }
      }
      return;
    }
    if (g.t === 'part') {
      const p = this.local(e);
      const o = this.editor.ui.overlay;
      if (o && Math.hypot(p.x - g.sx, p.y - g.sy) < DRAG_THRESHOLD_PX) this.editor.setUi({ overlay: { ...o, selected: [g.part] } });
      return;
    }
    if (g.t === 'press') {
      if (g.handle === 'rotate') return rotateSelection(this.editor, e.shiftKey);
      if (g.handle) return;
      if (!g.hit) {
        if (!g.shift) st.setSelection([]);
        return;
      }
      if (g.level && g.level !== st.activeLevelId) st.setActiveLevel(g.level);
      if (g.shift) {
        const s = new Set(st.selection);
        for (const id of expandGroups(st.doc, [g.hit])) {
          if (s.has(id)) s.delete(id);
          else s.add(id);
        }
        st.setSelection(s);
      } else st.setSelection(expandGroups(st.doc, [g.hit]));
    } else if (g.t === 'move') {
      this.place.finish(g.ids, new Set(g.carried), e.altKey);
      this.vp.setGuides([], 0);
      this.editor.setUi({ guides: [] });
    }
  }

  abort() {
    const st = this.editor.store;
    if (this.gesture.t === 'move' && st.inTransaction) st.cancel();
    this.place.end();
    this.gesture = { t: 'none' };
    this.vp.setGuides([], 0);
  }

  /* ------------------------------------------------------------ hover */

  private queueHover(e: PointerEvent) {
    this.lastHoverEvent = e;
    if (this.hoverRaf) return;
    this.hoverRaf = requestAnimationFrame(() => {
      this.hoverRaf = 0;
      const ev = this.lastHoverEvent;
      if (!ev) return;
      const p = this.local(ev);
      const rc = this.vp.ray(p.x, p.y);
      const handle = this.vp.pickGizmo(rc);
      const hit = handle ? null : this.vp.pickAt(rc);
      this.vp.canvas.style.cursor = handle ? (handle === 'rotate' ? 'pointer' : 'move') : hit && !this.vp.exploded && !this.vp.editLocked ? 'move' : hit ? 'pointer' : 'grab';
      this.setHover(hit?.id ?? null);
    });
  }
  private hover: string | null = null;
  private setHover(id: string | null) {
    if (id === this.hover) return;
    this.hover = id;
    this.vp.setFlags({ hover: id });
  }

  /* ------------------------------------------------------------ placement */

  /**
   * The floor a new item lands on and the plan point under the pointer there: the highest shown
   * level whose containers the pointer looks into (so an item goes where it is pointed at, also
   * when the active level is another one), else the active level, else the lowest shown level.
   */
  private floorPoint(p: Pt): { w: Pt; levelId: string } | null {
    const st = this.editor.store;
    const ray = this.vp.ray(p.x, p.y);
    const shown = st.doc.levels.map((l) => l.id).filter((id) => this.vp.design.isLevelVisible(id));
    for (const lid of [...shown].reverse()) {
      const w = this.vp.planPoint(ray, this.elevationOf(lid));
      if (!w) continue;
      for (const id in st.doc.entities) {
        const e = st.doc.entities[id]!;
        if (e.kind !== 'container' || e.levelId !== lid) continue;
        const r = entityRect(st.doc, e);
        if (r && w.x >= r.minX && w.x <= r.maxX && w.y >= r.minY && w.y <= r.maxY) return { w, levelId: lid };
      }
    }
    const lid = shown.includes(st.activeLevelId) ? st.activeLevelId : (shown[0] ?? st.activeLevelId);
    const w = this.vp.planPoint(ray, this.elevationOf(lid));
    return w ? { w, levelId: lid } : null;
  }

  private positioned(p: Pt): Entity | null {
    const tool = this.editor.ui.tool;
    if (tool.kind !== 'place') return null;
    const f = this.floorPoint(p);
    if (!f) return null;
    const elev = this.elevationOf(f.levelId);
    const r = positionTemplate(this.editor, tool.template, f.w, this.snapOpts(f.w, elev), f.levelId);
    this.vp.setGuides(r.guides, elev);
    return r.entity;
  }

  private updateGhost(p: Pt) {
    const e = this.positioned(p);
    this.ghost = e;
    this.place.look(e ? [e] : []);
    const st = this.editor.store;
    const lid = e?.levelId ?? st.activeLevelId;
    this.vp.setGhost(e ? st.doc : null, e, this.vp.design.levelHeightMm(lid), this.elevationOf(lid));
  }

  clearGhost() {
    this.place.end();
    this.ghost = null;
    this.vp.setGhost(null, null);
    this.vp.setGuides([], 0);
  }

  private placeAt(p: Pt, keep: boolean, anyway = false): boolean {
    if (this.vp.editLocked) {
      this.editor.toast('3D editing is locked: unlock it (Lock button) to place items here');
      return false;
    }
    if (this.vp.exploded) {
      this.editor.toast('Levels are pulled apart: turn off Exploded to place items');
      return false;
    }
    const ed = this.editor;
    const tool = ed.ui.tool;
    if (tool.kind !== 'place') return false;
    const at = this.positioned(p);
    const e = at && this.place.settle(at, anyway);
    if (!e) return false;
    this.clearGhost();
    const r = ed.run(addEntities([e], 'Add item'));
    if (r.ok) ed.setTool(keep ? { kind: 'place', template: { ...tool.template, id: newId() }, viaDrag: false } : { kind: 'select' });
    return r.ok;
  }

  /** Library drag over the page (client coordinates). Returns true when over the 3D canvas. */
  dragOver(clientX: number, clientY: number): boolean {
    const r = this.vp.canvas.getBoundingClientRect();
    const inside = clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    if (inside) this.updateGhost({ x: clientX - r.left, y: clientY - r.top });
    else if (this.ghost) this.clearGhost();
    return inside;
  }
  dropAt(clientX: number, clientY: number, keep: boolean): boolean {
    const r = this.vp.canvas.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return false;
    return this.placeAt({ x: clientX - r.left, y: clientY - r.top }, keep);
  }

  /** Canvas-relative screen position of an entity's centre at its mid-height (tests, keyboard UI). */
  screenOf(id: string): Pt | null {
    const b = this.vp.design.entityBoxMm(id);
    if (!b) return null;
    const c = new THREE_V((b.min.x + b.max.x) / 2000, (b.min.y + b.max.y) / 2000, (b.min.z + b.max.z) / 2000).project(this.vp.view);
    const r = this.vp.canvas.getBoundingClientRect();
    return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
  }

  /** Plan centre (mm) of the selection's bounds, for the gizmo. */
  selectionCenter(): { x: number; y: number; elevationMm: number } | null {
    const st = this.editor.store;
    const rs: Rect[] = [];
    let lv: string | null = null;
    for (const id of st.selection) {
      const e = st.doc.entities[id];
      if (!e || e.locked || e.kind === 'join' || (e.kind === 'opening' && e.hostId !== null)) continue;
      const r = entityRect(st.doc, e);
      if (r) rs.push(r);
      lv ??= e.levelId;
    }
    const u = unionRect(rs);
    if (!u || !lv) return null;
    return { x: (u.minX + u.maxX) / 2, y: (u.minY + u.maxY) / 2, elevationMm: this.elevationOf(lv) };
  }
}

