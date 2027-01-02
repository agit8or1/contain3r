/**
 * Report builders and writers, loaded with the first report (scripts/build-web.mjs builds them
 * into a separate script). A script tag, not fetch or import(), so it works from file://.
 */
import reports from 'contain3r:reports';
import type { isHvac, withElectrical, withHvac } from '@contain3r/engine';
import type { racewaySides, serviceFits, serviceNotes, CONTAINER_PACK, applyCorrection, correcting, corrections, designCheck, designHealth, JOBS, bringHome, toSend, undoCorrection, withoutCorrection, findingOverlay, routesOf, fireScreen, wiringSketch, changeOverlay, costDifference, finishHome, homeTraits, answerEffect, exportState, readPdf, inspectPdf, bomReport, buildPlans, codeCheck, comparisonReport, constructionReport, editionFor, planCheck, readiness, structureCheck, projectReport, quoteRequest, shoppingReport, toDocx, toXlsx, delivering } from '@contain3r/reports';
import { scriptUrl } from './version';

export interface ReportWriters {
  applyCorrection: typeof applyCorrection;
  correcting: typeof correcting;
  corrections: typeof corrections;
  designCheck: typeof designCheck;
  designHealth: typeof designHealth;
  JOBS: typeof JOBS;
  bringHome: typeof bringHome;
  toSend: typeof toSend;
  undoCorrection: typeof undoCorrection;
  withoutCorrection: typeof withoutCorrection;
  findingOverlay: typeof findingOverlay;
  routesOf: typeof routesOf;
  fireScreen: typeof fireScreen;
  wiringSketch: typeof wiringSketch;
  changeOverlay: typeof changeOverlay;
  costDifference: typeof costDifference;
  finishHome: typeof finishHome;
  homeTraits: typeof homeTraits;
  delivering: typeof delivering;
  answerEffect: typeof answerEffect;
  exportState: typeof exportState;
  readPdf: typeof readPdf;
  inspectPdf: typeof inspectPdf;
  bomReport: typeof bomReport;
  buildPlans: typeof buildPlans;
  withElectrical: typeof withElectrical;
  withHvac: typeof withHvac;
  isHvac: typeof isHvac;
  planCheck: typeof planCheck;
  readiness: typeof readiness;
  structureCheck: typeof structureCheck;
  codeCheck: typeof codeCheck;
  editionFor: typeof editionFor;
  CONTAINER_PACK: typeof CONTAINER_PACK;
  comparisonReport: typeof comparisonReport;
  constructionReport: typeof constructionReport;
  projectReport: typeof projectReport;
  quoteRequest: typeof quoteRequest;
  shoppingReport: typeof shoppingReport;
  toDocx: typeof toDocx;
  toXlsx: typeof toXlsx;
  racewaySides: typeof racewaySides;
  serviceFits: typeof serviceFits;
  serviceNotes: typeof serviceNotes;
}

let loading: Promise<ReportWriters> | null = null;
export function loadReports(): Promise<ReportWriters> {
  const w = window as unknown as { __contain3rReports?: ReportWriters };
  if (w.__contain3rReports) return Promise.resolve(w.__contain3rReports);
  loading ??= new Promise<ReportWriters>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = scriptUrl(reports.file);
    s.onload = () => (w.__contain3rReports ? resolve(w.__contain3rReports) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The report writers of this build are no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}
