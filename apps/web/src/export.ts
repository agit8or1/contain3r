/**
 * Exports: plan PNG, 3D PNG, scaled vector plan sheets (SVG) and a PDF drawing set (a vector
 * plan sheet per level at a standard scale, a 3D view, quantities and the placeholder allowance
 * schedule). jsPDF is the vendored UMD build, loaded on demand.
 */
import { ALLOWANCE_DISCLAIMER, allowanceSourceText, formatArea, formatFtIn, type Design } from '@contain3r/model/v4';
import type { Room, SpatialIndex } from '@contain3r/geometry';
import { planLabels, type Takeoff } from '@contain3r/engine';
import { LIGHT, PlanRenderer, designExtents, fitRect, planSheet, stampMaker, type RenderState, type Sheet } from '@contain3r/render2d';
import type { ViewPicture } from './view3d/pictures';
import type { PlanView } from '@contain3r/reports';
import type { RenderSettings } from '@contain3r/render3d';
import { download, money } from './format';
import { loadView3D } from './view3dLoader';

export { download, money };

export const ATTRIBUTION = 'Contain3r · originated from the Container Home Layout Tool by Oasis Engineering · © 2025 Oasis Engineering, © 2026 Dewey Straughn (MIT License)';
export const PLANNING_NOTE = 'Planning information only — not engineering, not a permit approval, not a quote.';

interface JsPdfDoc {
  internal: { pageSize: { getWidth(): number; getHeight(): number } };
  setFont(f: string, s?: string): void;
  addFileToVFS(name: string, base64: string): void;
  addFont(file: string, family: string, style: string): void;
  setFontSize(n: number): void;
  setTextColor(r: number, g?: number, b?: number): void;
  setDrawColor(r: number, g?: number, b?: number): void;
  setFillColor(r: number, g?: number, b?: number): void;
  text(t: string | string[], x: number, y: number, o?: Record<string, unknown>): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  rect(x: number, y: number, w: number, h: number, style?: string): void;
  lines(deltas: number[][], x: number, y: number, scale?: number[], style?: string | null, closed?: boolean): void;
  setLineWidth(w: number): void;
  setLineDashPattern(p: number[], phase: number): void;
  addImage(data: string, fmt: string, x: number, y: number, w: number, h: number, alias?: string, compression?: string): void;
  addPage(format?: string | number[], orientation?: string): void;
  splitTextToSize(t: string, w: number): string[];
  getTextWidth(t: string): number;
  setPage(n: number): void;
  getNumberOfPages(): number;
  output(type: 'blob'): Blob;
}
type JsPdfCtor = new (o: Record<string, unknown>) => JsPdfDoc;

/** The font of every PDF: Arimo, embedded. It has Helvetica's letter widths and the marks a drawing needs (′ ″ → ≥). */
export const PDF_FONT = 'Arimo';
const FACES = ['normal', 'bold', 'italic'] as const;
/** Characters the PDF font does not have, as plain text; nothing is ever dropped silently. */
export function pdfSafe(s: string): string {
  return s
    .replace(/∞/g, 'inf')
    .replace(/✓/g, 'ok')
    .replace(/✗/g, 'x')
    .replace(/[⌀∅]/g, 'Ø')
    .replace(/[^\n\x20-\x7e\xa0-\u017f\u2009\u202f–—‘’“”•…′″€™←↑→↓−≈≠≤≥●▲]/gu, (c) => c.normalize('NFKD').replace(/[^\x20-\x7e]/g, '') || '?');
}

const script = (src: string, what: string) =>
  new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error(`${what} could not be loaded`));
    document.head.appendChild(s);
  });
let jspdfPromise: Promise<JsPdfCtor> | null = null;
/** jsPDF whose documents have PDF_FONT; both are loaded with the first PDF. */
export function loadJsPdf(): Promise<JsPdfCtor> {
  jspdfPromise ??= (async () => {
    const g = globalThis as { jspdf?: { jsPDF: JsPdfCtor }; __contain3rPdfFonts?: Record<(typeof FACES)[number], string> };
    await Promise.all([g.jspdf ? null : script('vendor/jspdf.umd.min.js', 'jsPDF'), g.__contain3rPdfFonts ? null : script('vendor/pdf-fonts.js', 'the PDF font')]);
    const [Base, fonts] = [g.jspdf?.jsPDF, g.__contain3rPdfFonts];
    if (!Base || !fonts) throw new Error('jsPDF did not load');
    return function (o: Record<string, unknown>) {
      const pdf = new Base(o);
      for (const f of FACES) {
        pdf.addFileToVFS(`${PDF_FONT}-${f}.ttf`, fonts[f]);
        pdf.addFont(`${PDF_FONT}-${f}.ttf`, PDF_FONT, f);
      }
      pdf.setFont(PDF_FONT, 'normal');
      return pdf;
    } as unknown as JsPdfCtor;
  })().catch((e: Error) => {
    jspdfPromise = null;
    throw e;
  });
  return jspdfPromise;
}

/** Render one level's plan to a canvas in the light theme. */
export function renderPlanImage(doc: Design, index: SpatialIndex, levelId: string, underlay: string | null, spaces: RenderState['spaces'], w: number, h: number, scale = 2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const r = new PlanRenderer(canvas, LIGHT);
  r.resize(w, h, scale);
  let bounds = null as null | { minX: number; minY: number; maxX: number; maxY: number };
  for (const it of index.all(levelId)) bounds = bounds ? { minX: Math.min(bounds.minX, it.minX), minY: Math.min(bounds.minY, it.minY), maxX: Math.max(bounds.maxX, it.maxX), maxY: Math.max(bounds.maxY, it.maxY) } : { ...it };
  r.view = fitRect(r.view, bounds, 50);
  r.render({ doc, index, levelId, underlayLevelId: underlay, selection: new Set(), hover: null, errorIds: new Set(), engineeringIds: new Set(), guides: [], ghost: null, marquee: null, dragIds: null, spaces, showGrid: true, showDimensions: false, units: doc.units });
  return canvas;
}

/** One picture of the 3D view (a data URL), or null without WebGL. Loads the 3D engine on first use. */
export const render3DImage = async (doc: Design, w: number, h: number): Promise<string | null> => (await loadView3D()).render3DImage(doc, w, h);
/** Pictures of the design for the build plans (view3d/pictures.ts). */
export const render3DViews = async (doc: Design, views: readonly PlanView[], render: RenderSettings, pixels: number): Promise<ViewPicture[] | null> => (views.length ? (await loadView3D()).render3DViews(doc, views, render, pixels) : null);

export const safeFileName = (s: string) => s.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'design';

const PT = 72 / 25.4;
/** paper size in points, rounded to 0.001 pt (431.8 mm is exactly 1224 pt) */
/** jsPDF turns a page to fit the word, whatever its size says */
export const pageWay = (s: Sheet) => (s.widthMm >= s.heightMm ? 'landscape' : 'portrait');
export const pagePt = (s: Sheet) => [Math.round(s.widthMm * PT * 1000) / 1000, Math.round(s.heightMm * PT * 1000) / 1000];
const rgb = (hex: string): [number, number, number] => {
  // “#555” is short for “#555555”
  const n = parseInt(hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Draw a vector sheet (paper mm) on the current PDF page (points). */
export function drawSheet(pdf: JsPdfDoc, s: Sheet) {
  for (const p of s.prims) {
    if (p.t === 'text') {
      pdf.setFont(PDF_FONT, p.bold ? 'bold' : 'normal');
      pdf.setFontSize(p.size * PT * 1.0);
      pdf.setTextColor(...rgb(p.color ?? '#000000'));
      const s = pdfSafe(p.text);
      // jsPDF aligns before it turns, which moves turned text off its middle: its start is worked out here
      const back = p.anchor === 'start' ? 0 : pdf.getTextWidth(s) * (p.anchor === 'end' ? 1 : 0.5);
      const a = (-(p.rot ?? 0) * Math.PI) / 180;
      pdf.text(s, p.x * PT - Math.cos(a) * back, p.y * PT + Math.sin(a) * back, p.rot ? { angle: -p.rot } : {});
      continue;
    }
    pdf.setLineWidth(Math.max(p.w, 0.05) * PT);
    pdf.setLineDashPattern((p.dash ?? []).map((v) => v * PT), 0);
    if (p.t === 'line') {
      pdf.setDrawColor(...rgb(p.color ?? '#000000'));
      pdf.line(p.x1 * PT, p.y1 * PT, p.x2 * PT, p.y2 * PT);
      continue;
    }
    const fill = p.fill;
    const stroke = p.w > 0 ? (p.stroke ?? '#000000') : null;
    if (fill) pdf.setFillColor(...rgb(fill));
    if (stroke) pdf.setDrawColor(...rgb(stroke));
    const style = fill && stroke ? 'FD' : fill ? 'F' : 'S';
    const d: number[][] = [];
    for (let i = 1; i < p.pts.length; i++) d.push([(p.pts[i]!.x - p.pts[i - 1]!.x) * PT, (p.pts[i]!.y - p.pts[i - 1]!.y) * PT]);
    pdf.lines(d, p.pts[0]!.x * PT, p.pts[0]!.y * PT, [1, 1], style, p.closed);
  }
  pdf.setLineDashPattern([], 0);
}

/** One vector sheet per level, all at one scale and position so they overlay. */
export function planSheets(doc: Design, rooms: readonly Room[] | null, date: string, maker: string): Sheet[] {
  const extents = designExtents(doc);
  return doc.levels.map((l, i) => stampMaker(planSheet(doc, l.id, { ...(rooms ? { labels: planLabels(doc) } : {}), extents, date, sheetNumber: `A-${101 + i}` }), maker));
}

export async function exportPdf(doc: Design, takeoff: Takeoff, rooms: readonly Room[] | null, maker: string): Promise<Blob> {
  const JsPDF = await loadJsPdf();
  const date = new Date().toISOString().slice(0, 10);
  const sheets = planSheets(doc, rooms, date, maker);
  // the first page takes the first sheet's paper size (points, landscape)
  const pdf = new JsPDF({ orientation: pageWay(sheets[0]!), unit: 'pt', format: pagePt(sheets[0]!), compress: true });
  const W = 792;
  const H = 612;
  const header = (title: string) => {
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(15);
    pdf.setTextColor(15, 23, 42);
    pdf.text(pdfSafe(`${doc.name} — ${title}`), 30, 34);
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`${date} · ${doc.units === 'metric' ? 'metric' : 'feet-inches'} · ISO 668 container sizes`, W - 30, 34, { align: 'right' });
  };
  // plans: vector, to scale (print at 100 % / "actual size")
  sheets.forEach((s, i) => {
    if (i > 0) pdf.addPage(pagePt(s), pageWay(s));
    drawSheet(pdf, s);
  });
  const sheetPages = sheets.length;
  // 3D
  const img3d = await render3DImage(doc, 1400, 900);
  if (img3d) {
    pdf.addPage('letter', 'landscape');
    header('3D view');
    pdf.addImage(img3d, 'JPEG', 30, 46, W - 60, ((W - 60) * 900) / 1400, 'view3d', 'FAST');
  }
  // quantities + allowances
  pdf.addPage('letter', 'landscape');
  header('Quantities and allowances');
  let y = 62;
  const row = (cols: string[], xs: number[], bold = false, align: ('left' | 'right')[] = []) => {
    pdf.setFont(PDF_FONT, bold ? 'bold' : 'normal');
    cols.forEach((c, k) => pdf.text(pdfSafe(c), xs[k]!, y, { align: align[k] ?? 'left' }));
    y += 14;
    if (y > H - 60) {
      pdf.addPage('letter', 'landscape');
      header('Quantities and allowances (continued)');
      y = 62;
    }
  };
  pdf.setFontSize(9);
  pdf.setTextColor(15, 23, 42);
  const t = takeoff.totals;
  row([`Containers ${t.containers} · doors ${t.doors} · windows ${t.windows} · interior wall ${formatFtIn(t.wallLengthMm)} · footprint ${formatArea(t.footprintMm2, doc.units)} (all levels)`], [30]);
  y += 6;
  row(['Item', 'Quantity', 'Unit', 'Class'], [30, 360, 420, 470], true, ['left', 'right']);
  for (const l of takeoff.lines) row([l.label, fmtQ(l.quantity, l.unit), l.unit, l.class], [30, 360, 420, 470], false, ['left', 'right']);
  y += 10;
  pdf.setTextColor(146, 64, 14);
  for (const line of pdf.splitTextToSize(`ALLOWANCES — ${ALLOWANCE_DISCLAIMER}`, W - 60)) row([line], [30], true);
  pdf.setTextColor(15, 23, 42);
  row(['Allowance', 'Quantity', 'Rate', 'Amount', 'Source'], [30, 360, 450, 560, 580], true, ['left', 'right', 'right', 'right']);
  for (const a of takeoff.allowances.lines) row([a.label, `${fmtQ(a.quantity, a.unit)} ${a.unit}`, money(a.rateCents), money(a.amountCents), allowanceSourceText(a)], [30, 360, 450, 560, 580], false, ['left', 'right', 'right', 'right']);
  row(['Allowance total (published averages, not a quote)', '', '', money(takeoff.allowances.totalCents)], [30, 360, 450, 560], true, ['left', 'right', 'right', 'right']);
  if (takeoff.allowances.unpriced.length) {
    y += 6;
    row(['No price (no placeholder exists — obtain quotes):'], [30], true);
    for (const u of takeoff.allowances.unpriced) row([`${u.label}: ${fmtQ(u.quantity, u.unit)} ${u.unit}${u.class === 'preliminary-engineering' ? ' (engineering required)' : ''}`], [40]);
  }
  // footer on every page
  const n = pdf.getNumberOfPages();
  for (let p = sheetPages + 1; p <= n; p++) {
    pdf.setPage(p);
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${ATTRIBUTION}. ${PLANNING_NOTE}`, 30, H - 18);
    pdf.text(pdfSafe(maker), 30, H - 8);
    pdf.text(`${p} / ${n}`, W - 30, H - 18, { align: 'right' });
  }
  return pdf.output('blob');
}

const fmtQ = (q: number, unit: string) => (unit === 'ea' ? String(Math.round(q)) : q.toLocaleString('en-US', { maximumFractionDigits: 1 }));
