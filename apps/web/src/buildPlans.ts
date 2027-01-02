/**
 * Build plans and the automatic electrical layout. Their builders are in the on-demand report
 * script (reportsLoader.ts); this file gives them the open design and hands the result on.
 */
import { setAutoDevices, type Mutation } from '@contain3r/editor-core';
import { computeTakeoffV2 } from '@contain3r/engine';
import { entityRect, unionRect } from '@contain3r/geometry';
import { fitRect } from '@contain3r/render2d';
import type { PlanInteraction } from './plan/interaction';
import type { DesignCheckActions } from './ui/DesignCheckContent';
import type { Viewport3D } from './view3d/Viewport3D';
import type { AnswerEffect, BuildPlanPart, CheckItem, CodeRow, ExportState, PlanChecks, Readiness, RulePack, RuleReviews } from '@contain3r/reports';
import type { Design, DrawingPrecision } from '@contain3r/model/v4';
import { inBackground } from './background';
import { getMatching } from './matchingStore';
import { priceBook } from './priceBook';
import type { Editor } from './editor';
import { download, render3DViews, safeFileName } from './export';
import { PICTURE_PAGE, reportPdf, type PdfFigure } from './reportPdf';
import { loadReports } from './reportsLoader';
import type { PdfInspection } from '@contain3r/reports';
import type { MadePlans } from './ui/BuildPlansContent';
import { keepLastPlans } from './lastPlans';
import { madeBy } from './version';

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

/** a short pause, so the page can draw and take clicks between two pieces of work */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Checking and correcting the open design, for the Checks panel. The work is done by the reports script. */
export function designCheckActions(ed: Editor, plan: PlanInteraction | null, view: () => Viewport3D | null): DesignCheckActions {
  const frame = (ids: readonly string[]) => {
    const doc = ed.store.doc;
    const found = ids.filter((id) => doc.entities[id]);
    if (!found.length) return;
    const level = doc.entities[found[0]!]!.levelId;
    ed.store.setActiveLevel(level);
    const here = found.filter((id) => doc.entities[id]!.levelId === level);
    ed.store.setSelection(here.filter((id) => doc.entities[id]!.kind !== 'join'));
    const r = unionRect(here.flatMap((id) => entityRect(doc, doc.entities[id]!) ?? []));
    if (plan && r) plan.setView(fitRect(plan.view, { minX: r.minX - 1200, minY: r.minY - 1200, maxX: r.maxX + 1200, maxY: r.maxY + 1200 }));
    view()?.fitSelection(here);
  };
  return {
    async check(reviews) {
      return (await inBackground('check', ed.store.doc, [{ reviews }]))!;
    },
    async correct(x, wish, before, reviews) {
      return (await inBackground('correct', ed.store.doc, [{ reviews, ...wish }, x, before]))!;
    },
    redesign: (rooms, wish, before, reviews, step, stopped) => inBackground('redesign', ed.store.doc, [{ reviews, ...wish }, rooms, before], step, stopped),
    correctAll: (o, reviews, step, stopped) => inBackground('correctAll', ed.store.doc, [{ reviews, ...o }], step, stopped),
    async cost(base, next) {
      const r = await loadReports();
      return r.costDifference(base, next);
    },
    async show(x) {
      const r = await loadReports();
      const overlay = r.findingOverlay(ed.store.doc, x);
      if (x.ids.length || x.containerIds.length) frame(x.ids.length ? x.ids : x.containerIds);
      else {
        // rooms only: the floor they are on, and all that is drawn for them
        if (x.levelId) ed.store.setActiveLevel(x.levelId);
        ed.store.setSelection([]);
        const b = unionRect(overlay.parts.flatMap((p) => p.boxes.map((q) => ({ minX: q.cx - q.hx, maxX: q.cx + q.hx, minY: q.cy - q.hy, maxY: q.cy + q.hy }))));
        if (b && plan) plan.setView(fitRect(plan.view, { minX: b.minX - 1200, minY: b.minY - 1200, maxX: b.maxX + 1200, maxY: b.maxY + 1200 }));
        else plan?.fit();
        view()?.fitSelection([]);
      }
      ed.setUi({ overlay });
    },
    async deliveries(step, stopped) {
      const r = await loadReports();
      const run = r.delivering(ed.store.doc);
      for (;;) {
        await breathe();
        if (stopped()) return null;
        const s = run.next();
        if (s.done) return s.value;
        step(s.value);
      }
    },
    async routes() {
      const r = await loadReports();
      await breathe();
      const { overlay, ...found } = r.routesOf(ed.store.doc);
      ed.setUi({ overlay });
      return found;
    },
    async fire() {
      const r = await loadReports();
      await breathe();
      return r.fireScreen(ed.store.doc);
    },
    async wiring() {
      const r = await loadReports();
      await breathe();
      const { overlay, ...found } = r.wiringSketch(ed.store.doc);
      ed.setUi({ overlay });
      return found;
    },
    async takeBack(index) {
      const r = await loadReports();
      const base = ed.store.doc;
      const x = r.withoutCorrection(base, index);
      if ('error' in x) return x.error;
      const done = ed.store.execute(r.undoCorrection(base, index, x.next));
      return done.ok ? null : (done.error ?? 'It could not be taken back.');
    },
    async preview(base, next, label, records) {
      const r = await loadReports();
      if (ed.store.doc !== base) return 'The design has changed since this correction was worked out. Check it again.';
      if (!ed.store.startTrial()) return 'You are trying other changes. Apply or cancel them first.';
      const done = ed.store.execute(r.applyCorrection(base, next, label, records));
      if (!done.ok) {
        ed.store.cancelTrial();
        return done.error ?? 'The correction could not be shown.';
      }
      const overlay = r.changeOverlay(base, next);
      const moved = [...new Set(overlay.parts.map((p) => p.id.slice(4)))];
      if (moved.length > 6) {
        plan?.fit();
        view()?.fitSelection([]);
      } else frame(moved.filter((id) => next.entities[id]));
      ed.setUi({ overlay, correcting: true });
      return null;
    },
    clear: () => ed.setUi({ overlay: null, correcting: false }),
  };
}

/** What the open design still needs, by area. */
export async function designReadiness(ed: Editor, reviews: RuleReviews): Promise<Readiness> {
  const r = await loadReports();
  return r.readiness({ doc: ed.store.doc, takeoff: ed.derived.takeoff2, prices: priceBook(getMatching()), now: new Date(), reviews });
}

/** What is open in the design as it is now, before its plans are made. */
export async function planState(ed: Editor, checks: PlanChecks = {}): Promise<ExportState> {
  const { exportState } = await loadReports();
  return exportState(ed.store.doc, { takeoff: ed.derived.takeoff2, ...(checks.code ? { permitDate: checks.code.permitDate, reviews: checks.code.reviews } : {}) });
}

/** What a choice would change in the checks. The design itself stays as it is. */
export async function planAnswer(ed: Editor, m: Mutation, checks: PlanChecks = {}): Promise<AnswerEffect> {
  const { answerEffect } = await loadReports();
  const then = structuredClone(ed.store.doc) as Design;
  m.recipe(then);
  const code = checks.code ? { permitDate: checks.code.permitDate, reviews: checks.code.reviews } : {};
  return answerEffect(ed.store.doc, then, { now: { takeoff: ed.derived.takeoff2, ...code }, then: { takeoff: computeTakeoffV2(then), ...code } });
}

/** larger than what the plans choose by themselves: tried once when the lettering of a set does not fit */
const LARGER = { imperial: 'archD', metric: 'a1' } as const;

class Stopped extends Error {}

export async function makeBuildPlans(ed: Editor, parts: readonly BuildPlanPart[], checks: PlanChecks = {}, precision?: DrawingPrecision, paper?: string, step: (text: string) => void = () => {}, stopped: () => boolean = () => false): Promise<MadePlans | null> {
  const { readPdf, inspectPdf } = await loadReports();
  const doc = ed.store.doc;
  const t = ed.derived.takeoff2;
  const name = doc.name || 'Untitled design';
  // nothing is kept of plans that were stopped, and no file is given
  const go = (text: string) => {
    if (stopped()) throw new Stopped();
    step(text);
  };
  const rooms = ed.derived.rooms;
  const lay = async (on?: string) => {
    go('Laying out the drawings…');
    const set = await inBackground('plans', doc, [{
      project: { name, revision: t.designRevision, ...madeBy(ed.ui.deployment) },
      at: new Date(),
      takeoff: t,
      rooms,
      parts,
      prices: priceBook(getMatching()),
      checks,
      ...(precision ? { precision } : {}),
      ...(on ? { paper: on } : {}),
    }], undefined, stopped);
    if (!set) throw new Stopped();
    return set;
  };
  try {
    let set = await lay(paper);
    // 200 dots to the inch at the size they are printed
    const pictures = await render3DViews(doc, set.views, ed.ui.settings.render, 1_600_000, (n) => go(`Picture ${n} of ${set.views.length}…`));
    /** the file, and what is found when it is opened again and compared with the design */
    const make = async (s: typeof set, close = false) => {
      const figures = new Map<string, PdfFigure>([...s.sheets].map(([k, sheet]) => [k, { kind: 'sheet', sheet }]));
      pictures?.forEach((q, n) => figures.set(s.views[n]!.ref, { kind: 'image', format: 'JPEG', ...q }));
      const blob = await reportPdf(s.doc, figures, PICTURE_PAGE[doc.units], { close, next: async (n, of) => {
        go(`Writing section ${n} of ${of}…`);
        await breathe();
      } });
      go('Reading the finished file back…');
      await breathe();
      try {
        return { blob, look: inspectPdf(await readPdf(new Uint8Array(await blob.arrayBuffer())), doc, { revision: t.designRevision, parts }), unread: null };
      } catch (e) {
        // the plans are given all the same: it is said that they were not looked at
        return { blob, look: null, unread: (e as Error).message };
      }
    };
    let made = await make(set);
    const crowded = (l: PdfInspection | null) => l?.points.filter((p) => p.layout && p.result === 'wrong').length ?? 0;
    let mended = false;
    if (crowded(made.look) && !paper) {
      const larger = await lay(LARGER[doc.units]);
      const again = await make(larger);
      if (again.look && crowded(again.look) < crowded(made.look)) [set, made, mended] = [larger, again, true];
    }
    // a page with a few lines: the rows closer together, when that makes the set shorter and nothing else worse
    const wrong = (l: PdfInspection) => l.points.filter((p) => p.result === 'wrong').length;
    if (made.look?.points.some((p) => p.reflow && p.result === 'wrong')) {
      const again = await make(set, true);
      if (again.look && wrong(again.look) <= wrong(made.look) && again.look.pages < made.look.pages) made = again;
    }
    go('Saving the file…');
    const file = `${safeFileName(name)}-build-plans-r${t.designRevision}.pdf`;
    download(file, made.blob);
    // the design as it was when it was started: what was changed meanwhile is not in the file
    keepLastPlans(doc, { file, at: new Date().toISOString(), version: madeBy(ed.ui.deployment).appVersion, ...(made.look ? { wrong: made.look.points.filter((p) => p.result === 'wrong').length } : {}) });
    return { name: file, sheets: set.sheets.size, look: made.look, unread: made.unread, mended };
  } catch (e) {
    if (e instanceof Stopped) return null;
    throw e;
  }
}
