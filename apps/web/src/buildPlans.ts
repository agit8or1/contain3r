/**
 * Build plans and the automatic electrical layout. Their builders are in the on-demand report
 * script (reportsLoader.ts); this file gives them the open design and hands the result on.
 */
import { setAutoDevices } from '@contain3r/editor-core';
import type { BuildPlanPart } from '@contain3r/reports';
import type { Editor } from './editor';
import { download, render3DImage, safeFileName } from './export';
import { reportPdf, type PdfFigure } from './reportPdf';
import { loadReports } from './reportsLoader';
import { RELEASE, fetchDeployment } from './version';

/** Place outlets, switches, lights and the rest in every room, as one step that can be undone; how many. */
export async function layOutElectrical(ed: Editor): Promise<number> {
  const { withElectrical } = await loadReports();
  const devices = Object.values(withElectrical(ed.store.doc).entities).flatMap((e) => (e.kind === 'device' && e.auto ? [e] : []));
  if (!devices.length) throw new Error('There is no room to lay out: place containers first.');
  ed.run(setAutoDevices(devices));
  return devices.length;
}

export async function makeBuildPlans(ed: Editor, parts: readonly BuildPlanPart[]): Promise<{ name: string; sheets: number }> {
  const [{ buildPlans }, dep] = await Promise.all([loadReports(), fetchDeployment()]);
  const doc = ed.store.doc;
  const t = ed.derived.takeoff2;
  const name = doc.name || 'Untitled design';
  const { doc: report, sheets } = buildPlans({
    project: { name, revision: t.designRevision, appVersion: dep?.version ?? RELEASE.version, ...(dep ? { build: `Build ${dep.build}, ${dep.commit}` } : {}) },
    at: new Date(),
    doc,
    takeoff: t,
    rooms: ed.derived.rooms,
    parts,
  });
  const figures = new Map<string, PdfFigure>([...sheets].map(([k, sheet]) => [k, { kind: 'sheet', sheet }]));
  const [w, h] = [1600, 1000];
  const view = parts.includes('plans') ? render3DImage(doc, w, h) : null;
  if (view) {
    figures.set('view-3d', { kind: 'image', dataUrl: view, format: 'JPEG', widthPx: w, heightPx: h });
    report.sections[0]?.figures?.unshift({ ref: 'view-3d', caption: '3D view (illustration, not to scale)' });
  }
  const file = `${safeFileName(name)}-build-plans-r${t.designRevision}.pdf`;
  download(file, await reportPdf(report, figures));
  return { name: file, sheets: sheets.size };
}
