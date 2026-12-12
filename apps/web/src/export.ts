/**
 * Exports: plan PNG, 3D PNG and a PDF drawing set (a plan per level, a 3D view, quantities and
 * the placeholder allowance schedule). jsPDF is the vendored UMD build, loaded on demand.
 */
import { ALLOWANCE_DISCLAIMER, formatArea, formatFtIn, formatLength, type Design } from '@contain3r/model/v4';
import type { SpatialIndex } from '@contain3r/geometry';
import type { Takeoff } from '@contain3r/engine';
import { LIGHT, PlanRenderer, fitRect, type RenderState } from '@contain3r/render2d';
import { Preview3D, webglAvailable } from './view3d/Preview3D';

export const ATTRIBUTION = 'Contain3r · based on Oasis Container Home Studio, © 2025 Oasis Engineering (MIT License)';
export const PLANNING_NOTE = 'Planning information only — not engineering, not a permit approval, not a quote.';

interface JsPdfDoc {
  internal: { pageSize: { getWidth(): number; getHeight(): number } };
  setFont(f: string, s?: string): void;
  setFontSize(n: number): void;
  setTextColor(r: number, g?: number, b?: number): void;
  setDrawColor(r: number, g?: number, b?: number): void;
  setFillColor(r: number, g?: number, b?: number): void;
  text(t: string | string[], x: number, y: number, o?: Record<string, unknown>): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  rect(x: number, y: number, w: number, h: number, style?: string): void;
  addImage(data: string, fmt: string, x: number, y: number, w: number, h: number, alias?: string, compression?: string): void;
  addPage(format?: string, orientation?: string): void;
  splitTextToSize(t: string, w: number): string[];
  setPage(n: number): void;
  getNumberOfPages(): number;
  output(type: 'blob'): Blob;
}
type JsPdfCtor = new (o: Record<string, unknown>) => JsPdfDoc;

let jspdfPromise: Promise<JsPdfCtor> | null = null;
export function loadJsPdf(): Promise<JsPdfCtor> {
  const g = globalThis as { jspdf?: { jsPDF: JsPdfCtor } };
  if (g.jspdf) return Promise.resolve(g.jspdf.jsPDF);
  if (!jspdfPromise)
    jspdfPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/jspdf.umd.min.js';
      s.onload = () => (g.jspdf ? res(g.jspdf.jsPDF) : rej(new Error('jsPDF did not load')));
      s.onerror = () => {
        jspdfPromise = null;
        rej(new Error('jsPDF could not be loaded'));
      };
      document.head.appendChild(s);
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

/** Render the 3D view to a data URL using a temporary offscreen preview. */
export function render3DImage(doc: Design, w: number, h: number): string | null {
  if (!webglAvailable()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const p = new Preview3D(canvas, false);
  try {
    p.resize(w, h, 1);
    p.sync(doc);
    p.fit();
    p.renderNow();
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    p.dispose();
  }
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export const safeFileName = (s: string) => s.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'design';

export async function exportPdf(doc: Design, index: SpatialIndex, takeoff: Takeoff, spaces: RenderState['spaces'], elevationsMm: number[]): Promise<Blob> {
  const JsPDF = await loadJsPdf();
  const pdf = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const date = new Date().toISOString().slice(0, 10);
  const header = (title: string) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${doc.name} — ${title}`, 30, 34);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`${date} · ${doc.units === 'metric' ? 'metric' : 'feet-inches'} · ISO 668 container sizes`, W - 30, 34, { align: 'right' });
  };
  // plans
  doc.levels.forEach((l, i) => {
    if (i > 0) pdf.addPage('letter', 'landscape');
    header(`Plan · ${l.name} (floor at ${formatLength(elevationsMm[i] ?? 0, doc.units)})`);
    const img = renderPlanImage(doc, index, l.id, i > 0 ? doc.levels[i - 1]!.id : null, spaces, 1460, 980, 1.5);
    pdf.addImage(img.toDataURL('image/png'), 'PNG', 30, 46, W - 60, ((W - 60) * 980) / 1460, `plan${i}`, 'FAST');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Not to scale. Dashed outlines show the level below. Dimensions in the editor are authoritative.', 30, H - 34);
  });
  // 3D
  const img3d = render3DImage(doc, 1400, 900);
  if (img3d) {
    pdf.addPage('letter', 'landscape');
    header('3D view');
    pdf.addImage(img3d, 'JPEG', 30, 46, W - 60, ((W - 60) * 900) / 1400, 'view3d', 'FAST');
  }
  // quantities + allowances
  pdf.addPage('letter', 'landscape');
  header('Quantities and placeholder allowances');
  let y = 62;
  const row = (cols: string[], xs: number[], bold = false, align: ('left' | 'right')[] = []) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    cols.forEach((c, k) => pdf.text(c, xs[k]!, y, { align: align[k] ?? 'left' }));
    y += 14;
    if (y > H - 60) {
      pdf.addPage('letter', 'landscape');
      header('Quantities and placeholder allowances (continued)');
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
  for (const line of pdf.splitTextToSize(`PLACEHOLDER ALLOWANCES — ${ALLOWANCE_DISCLAIMER}`, W - 60)) row([line], [30], true);
  pdf.setTextColor(15, 23, 42);
  row(['Allowance', 'Quantity', 'Rate', 'Amount', 'Source'], [30, 360, 450, 560, 580], true, ['left', 'right', 'right', 'right']);
  for (const a of takeoff.allowances.lines) row([a.label, `${fmtQ(a.quantity, a.unit)} ${a.unit}`, money(a.rateCents), money(a.amountCents), a.source === 'user' ? 'user-entered' : 'unsourced placeholder'], [30, 360, 450, 560, 580], false, ['left', 'right', 'right', 'right']);
  row(['Allowance total (unsourced placeholders, not an estimate)', '', '', money(takeoff.allowances.totalCents)], [30, 360, 450, 560], true, ['left', 'right', 'right', 'right']);
  if (takeoff.allowances.unpriced.length) {
    y += 6;
    row(['No price (no placeholder exists — obtain quotes):'], [30], true);
    for (const u of takeoff.allowances.unpriced) row([`${u.label}: ${fmtQ(u.quantity, u.unit)} ${u.unit}${u.class === 'preliminary-engineering' ? ' (engineering required)' : ''}`], [40]);
  }
  // footer on every page
  const n = pdf.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${ATTRIBUTION}. ${PLANNING_NOTE}`, 30, H - 18);
    pdf.text(`${p} / ${n}`, W - 30, H - 18, { align: 'right' });
  }
  return pdf.output('blob');
}

const fmtQ = (q: number, unit: string) => (unit === 'ea' ? String(Math.round(q)) : q.toLocaleString('en-US', { maximumFractionDigits: 1 }));
export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
