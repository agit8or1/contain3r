/** User actions shared by menus, toolbars and keyboard shortcuts. */
import { serializeDesignV4, type ContainerEntity } from '@contain3r/model/v4';
import { containerRect, unionRect, entityRect } from '@contain3r/geometry';
import {
  alignEntities,
  combineContainers,
  deleteEntities,
  distributeEntities,
  duplicateEntities,
  expandGroups,
  groupEntities,
  mirrorEntities,
  moveEntities,
  rotateEntities,
  separateContainers,
  stackContainers,
  ungroupEntities,
  type AlignMode,
} from '@contain3r/editor-core';
import type { Editor } from './editor';
import type { PlanInteraction } from './plan/interaction';
import { download, exportPdf, planSheets, renderPlanImage, safeFileName } from './export';
import { makerLabel, sheetToSvg } from '@contain3r/render2d';
import { madeBy } from './version';

export function selected(ed: Editor): string[] {
  return [...ed.store.selection];
}

export function deleteSelection(ed: Editor) {
  const ids = selected(ed);
  if (ids.length) ed.run(deleteEntities(ids));
}
export function duplicateSelection(ed: Editor) {
  const ids = expandGroups(ed.store.doc, selected(ed));
  if (!ids.length) return;
  // offset by the selection's height (plus a gap), so the copy lands next to the original
  const r = unionRect(ids.map((id) => entityRect(ed.store.doc, ed.store.doc.entities[id]!)).filter((x): x is NonNullable<typeof x> => !!x));
  const dy = r ? r.maxY - r.minY + 610 : 3000;
  ed.run(duplicateEntities(ed.store.doc, ids, 0, dy));
}
export function rotateSelection(ed: Editor, ccw = false) {
  const ids = expandGroups(ed.store.doc, selected(ed));
  if (ids.length) ed.run(rotateEntities(ids, ccw));
}
export function mirrorSelection(ed: Editor, topToBottom = false) {
  const ids = expandGroups(ed.store.doc, selected(ed));
  if (ids.length) ed.run(mirrorEntities(ids, topToBottom));
}
export function nudgeSelection(ed: Editor, dx: number, dy: number) {
  const ids = expandGroups(ed.store.doc, selected(ed)).filter((id) => {
    const e = ed.store.doc.entities[id];
    return e && !(e.kind === 'opening' && e.hostId !== null);
  });
  if (ids.length) ed.run(moveEntities(ids, dx, dy, 'Nudge'));
}
export function stackSelection(ed: Editor) {
  const ids = selected(ed).filter((id) => ed.store.doc.entities[id]?.kind === 'container');
  if (!ids.length) return ed.toast('Select containers to stack');
  const r = ed.run(stackContainers(ed.store.doc, ids));
  if (r.ok) {
    const first = ed.store.doc.entities[[...ed.store.selection][0]!];
    if (first) {
      const keep = [...ed.store.selection];
      ed.store.setActiveLevel(first.levelId);
      ed.store.setSelection(keep);
    }
    ed.toast('Stacked on the level above — corner castings aligned');
  }
}
export function combineSelection(ed: Editor) {
  const ids = selected(ed).filter((id) => ed.store.doc.entities[id]?.kind === 'container');
  if (ids.length !== 2) return ed.toast('Select exactly two touching containers to combine');
  const r = ed.run(combineContainers(ids[0]!, ids[1]!));
  if (r.ok) ed.toast('Combined — wall removal needs a licensed engineer’s design');
}
export function separateSelection(ed: Editor) {
  const ids = new Set(selected(ed));
  const joins = Object.values(ed.store.doc.entities).filter((e) => e.kind === 'join' && (ids.has(e.a) || ids.has(e.b))).map((e) => e.id);
  if (!joins.length) return ed.toast('No combined containers selected');
  ed.run(separateContainers(joins));
}
export function alignSelection(ed: Editor, mode: AlignMode) {
  ed.run(alignEntities(ed.store.doc, selected(ed), mode));
}
export function distributeSelection(ed: Editor, axis: 'h' | 'v') {
  ed.run(distributeEntities(ed.store.doc, selected(ed), axis));
}
export function groupSelection(ed: Editor) {
  ed.run(groupEntities(selected(ed)));
}
export function ungroupSelection(ed: Editor) {
  ed.run(ungroupEntities(selected(ed)));
}
export function selectAll(ed: Editor) {
  const L = ed.store.activeLevelId;
  ed.store.setSelection(Object.values(ed.store.doc.entities).filter((e) => e.levelId === L && e.kind !== 'join' && !(e.kind === 'opening' && e.hostId !== null)).map((e) => e.id));
}
/** Keyboard selection: cycle through the items of the active level. */
export function cycleSelection(ed: Editor, dir: 1 | -1) {
  const L = ed.store.activeLevelId;
  const ids = Object.values(ed.store.doc.entities)
    .filter((e) => e.levelId === L && e.kind !== 'join')
    .map((e) => e.id)
    .sort();
  if (!ids.length) return;
  const cur = [...ed.store.selection][0];
  const i = cur ? ids.indexOf(cur) : -1;
  ed.store.setSelection([ids[(i + dir + ids.length) % ids.length]!]);
}

export function saveFile(ed: Editor) {
  const d = ed.store.committedDoc;
  download(`${safeFileName(d.name)}.contain3r.json`, new Blob([serializeDesignV4(d)], { type: 'application/json' }));
  ed.toast(ed.store.inTrial ? 'Design file downloaded, without the changes being tried' : 'Design file downloaded');
}

export async function openFile(ed: Editor, file: File, plan: PlanInteraction | null) {
  if (file.size > 50 * 1024 * 1024) return ed.setUi({ notice: { title: 'File too large', body: 'Design files are limited to 50 MB.', tone: 'bad' } });
  const ok = await ed.importFile(await file.text(), file.name);
  if (ok) requestAnimationFrame(() => plan?.fit());
}

export async function exportPng(ed: Editor, plan: PlanInteraction | null, canvas3d: HTMLCanvasElement | null) {
  const d = ed.store.doc;
  const canvas =
    ed.ui.view === '3d' && canvas3d
      ? canvas3d
      : renderPlanImage(d, ed.index, ed.store.activeLevelId, ed.levelBelow(), ed.derived.spaces, plan?.view.width ?? 1600, plan?.view.height ?? 1000, 2);
  // toBlob, not fetch(dataURL): the page's CSP limits connect-src to 'self'
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) return ed.toast('Image export failed');
  download(`${safeFileName(d.name)}-${ed.ui.view}.png`, blob);
  ed.toast('Image downloaded');
}

export async function exportPdfAction(ed: Editor) {
  ed.toast('Preparing PDF…');
  try {
    const blob = await exportPdf(ed.store.doc, ed.derived.takeoff, ed.derived.rooms, makerLabel(madeBy(ed.ui.deployment)));
    download(`${safeFileName(ed.store.doc.name)}.pdf`, blob);
    ed.toast('PDF downloaded');
  } catch (e) {
    ed.setUi({ notice: { title: 'PDF export failed', body: (e as Error).message, tone: 'bad' } });
  }
}

/** The active level's plan as a scaled vector sheet (SVG, paper millimetres). */
export function exportSvgAction(ed: Editor) {
  const d = ed.store.doc;
  const i = Math.max(0, d.levels.findIndex((l) => l.id === ed.store.activeLevelId));
  const s = planSheets(d, ed.derived.rooms, new Date().toISOString().slice(0, 10), makerLabel(madeBy(ed.ui.deployment)))[i]!;
  download(`${safeFileName(d.name)}-${safeFileName(d.levels[i]!.name)}-plan.svg`, new Blob([sheetToSvg(s)], { type: 'image/svg+xml' }));
  ed.toast(`Plan sheet downloaded (scale ${s.scale.label})`);
}

/** Bring an item into view and select it. */
export function focusItem(ed: Editor, plan: PlanInteraction | null, ids: string[]) {
  const first = ed.store.doc.entities[ids[0] ?? ''];
  if (!first) return;
  ed.store.setActiveLevel(first.levelId);
  ed.store.setSelection(ids.filter((id) => ed.store.doc.entities[id]?.kind !== 'join'));
  if (plan && first.kind === 'container') {
    const r = containerRect(first as ContainerEntity);
    const v = plan.view;
    plan.setView({ ...v, panX: -((r.minX + r.maxX) / 2) * v.scale, panY: -((r.minY + r.maxY) / 2) * v.scale });
  }
}
