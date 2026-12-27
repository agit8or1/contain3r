/**
 * Where a library item lands for a pointer position: shared by the 2D plan and the 3D view, so
 * both place and snap identically. Openings attach to the nearest container side or interior
 * wall; walls are placed horizontally; placed rectangles snap to containers on the active level
 * and the level below (stacking), else to the grid.
 */
import { DEVICE_DEFS, OPENING_DEFS, type Entity } from '@contain3r/model/v4';
import { entityRect, nearestRun, nearestWall, runPoint, wallRuns, snapMove, snapPoint, snapTargets, type Pt, type SnapGuide, type SnapOptions } from '@contain3r/geometry';
import type { Editor } from './editor';

/** Search distance for attaching a new opening to a wall (mm). */
export const OPENING_ATTACH_MM = 1200;

/** Search distance for putting an outlet or switch on a wall (mm). */
export const DEVICE_ATTACH_MM = 900;

export function snapLevels(ed: Editor): string[] {
  const below = ed.levelBelow();
  return below ? [ed.store.activeLevelId, below] : [ed.store.activeLevelId];
}

export function positionTemplate(ed: Editor, template: Entity, w: Pt, o: SnapOptions, onLevel?: string): { entity: Entity; guides: SnapGuide[] } {
  const st = ed.store;
  const levelId = onLevel ?? st.activeLevelId;
  if (template.kind === 'opening') {
    const att = nearestWall(w, st.doc, ed.index, levelId, template.widthMm, OPENING_ATTACH_MM, o.grid);
    const def = OPENING_DEFS[template.type];
    const base = { id: template.id, levelId, kind: 'opening' as const, type: template.type, widthMm: def.widthMm, heightMm: def.heightMm, sillMm: def.sillMm };
    return { entity: att ? { ...base, hostId: att.hostId, side: att.side, offsetMm: att.offsetMm } : { ...base, hostId: null, cx: w.x, cy: w.y, rot: 0 }, guides: [] };
  }
  if (template.kind === 'device') {
    // wall devices go on the nearest wall face, turned to the room; ceiling ones where they are put
    const near = DEVICE_DEFS[template.type].mount === 'wall' ? nearestRun(wallRuns(st.doc, levelId), w, DEVICE_ATTACH_MM) : null;
    const p = near ? runPoint(near.run, near.t) : w;
    return { entity: { ...template, levelId, cx: Math.round(p.x), cy: Math.round(p.y), rot: near ? near.run.rot : template.rot }, guides: [] };
  }
  if (template.kind === 'wall') {
    const len = Math.hypot(template.x2 - template.x1, template.y2 - template.y1);
    const p = snapPoint({ x: w.x - len / 2, y: w.y }, st.doc, ed.index, levelId, { ...o, objectSnap: false }).p;
    return { entity: { ...template, levelId, x1: p.x, y1: p.y, x2: p.x + len, y2: p.y }, guides: [] };
  }
  if (!('cx' in template)) return { entity: template, guides: [] };
  const t = { ...template, levelId, cx: 0, cy: 0 } as Entity & { cx: number; cy: number };
  const r0 = entityRect(st.doc, t)!;
  const targets = snapTargets(ed.index, snapLevels(ed), [r0], new Set(), w.x, w.y, o.tolerance);
  const res = snapMove([r0], w.x, w.y, targets, o);
  return { entity: { ...t, cx: res.dx, cy: res.dy } as Entity, guides: res.guides };
}

/** Grid step for snapping: ½ ft (imperial) or 100 mm (metric), or 0 when grid snap is off. */
export function gridStepMm(ed: Editor): number {
  return ed.ui.settings.snapGrid ? (ed.store.doc.units === 'metric' ? 100 : 152.4) : 0;
}
