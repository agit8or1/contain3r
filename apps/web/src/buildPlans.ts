/**
 * Build plans and the automatic electrical layout. Their builders are in the on-demand report
 * script (reportsLoader.ts); this file gives them the open design and hands the result on.
 */
import { setAutoDevices } from '@contain3r/editor-core';
import type { BuildPlanPart, CheckItem, CodeRow, PlanChecks, Readiness, RulePack, RuleReviews } from '@contain3r/reports';
import type { DrawingPrecision } from '@contain3r/model/v4';
import { getMatching } from './matchingStore';
import { priceBook } from './priceBook';
import type { Editor } from './editor';
import { download, render3DViews, safeFileName } from './export';
import { reportPdf, type PdfFigure } from './reportPdf';
import { loadReports } from './reportsLoader';
import { RELEASE, fetchDeployment } from './version';

/** Place outlets, switches, lights and the rest in every room, as one step that can be undone; how many. */
export async function layOutElectrical(ed: Editor): Promise<number> {
  const { isHvac, withElectrical } = await loadReports();
  const devices = Object.values(withElectrical(ed.store.doc).entities).flatMap((e) => (e.kind === 'device' && e.auto && !isHvac(e) ? [e] : []));
  if (!devices.length) throw new Error('There is no room to lay out: place containers first.');
  ed.run(setAutoDevices(devices));
  return devices.length;
}

/** Place indoor and outdoor units (or grilles), range hoods and a water heater where they are missing, in one step; how many. */
export async function layOutHvac(ed: Editor): Promise<number> {
  const { isHvac, withHvac } = await loadReports();
  const devices = Object.values(withHvac(ed.store.doc).entities).flatMap((e) => (e.kind === 'device' && e.auto && isHvac(e) ? [e] : []));
  if (!devices.length) throw new Error('There is no room to heat or cool: place containers first.');
  ed.run(setAutoDevices(devices, true));
  return devices.length;
}

export interface CheckResults {
  /** the design they are about: older results are out of date */
  doc: unknown;
  plan?: CheckItem[];
  structure?: CheckItem[];
  containers?: { pack: RulePack; rows: CodeRow[] };
  code?: { pack: RulePack; rows: CodeRow[]; permitDate: string };
}
/** Run the chosen checks on the open design. */
export async function checkDesign(ed: Editor, c: PlanChecks & { reviews: RuleReviews }): Promise<CheckResults> {
  const r = await loadReports();
  const doc = ed.store.doc;
  const pack = c.code ? r.editionFor(c.code.permitDate) : null;
  return {
    doc,
    ...(c.plan ? { plan: r.planCheck(doc) } : {}),
    ...(c.structure ? { structure: r.structureCheck(doc, ed.derived.takeoff2), containers: { pack: r.CONTAINER_PACK, rows: r.codeCheck(doc, r.CONTAINER_PACK, c.reviews) } } : {}),
    ...(c.code && pack ? { code: { pack, rows: r.codeCheck(doc, pack, c.reviews), permitDate: c.code.permitDate } } : {}),
  };
}

/** What the open design still needs, by area. */
export async function designReadiness(ed: Editor, reviews: RuleReviews): Promise<Readiness> {
  const r = await loadReports();
  return r.readiness({ doc: ed.store.doc, takeoff: ed.derived.takeoff2, prices: priceBook(getMatching()), now: new Date(), reviews });
}

export async function makeBuildPlans(ed: Editor, parts: readonly BuildPlanPart[], checks: PlanChecks = {}, precision?: DrawingPrecision): Promise<{ name: string; sheets: number }> {
  const [{ buildPlans }, dep] = await Promise.all([loadReports(), fetchDeployment()]);
  const doc = ed.store.doc;
  const t = ed.derived.takeoff2;
  const name = doc.name || 'Untitled design';
  const { doc: report, sheets, views } = buildPlans({
    project: { name, revision: t.designRevision, appVersion: dep?.version ?? RELEASE.version, ...(dep ? { build: `Build ${dep.build}, ${dep.commit}` } : {}) },
    at: new Date(),
    doc,
    takeoff: t,
    rooms: ed.derived.rooms,
    parts,
    prices: priceBook(getMatching()),
    checks,
    ...(precision ? { precision } : {}),
  });
  const figures = new Map<string, PdfFigure>([...sheets].map(([k, sheet]) => [k, { kind: 'sheet', sheet }]));
  const [w, h] = [1600, 1000];
  (await render3DViews(doc, views, ed.ui.settings.render, w, h))?.forEach((dataUrl, n) => figures.set(views[n]!.ref, { kind: 'image', dataUrl, format: 'JPEG', widthPx: w, heightPx: h }));
  const file = `${safeFileName(name)}-build-plans-r${t.designRevision}.pdf`;
  download(file, await reportPdf(report, figures));
  return { name: file, sheets: sheets.size };
}
