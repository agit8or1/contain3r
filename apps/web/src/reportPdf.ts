/**
 * PDF rendering of a report document (packages/reports): title block, metadata, headings with
 * PDF outline bookmarks, paragraphs, and tables with wrapped cells, header rows repeated on each
 * page, right-aligned numbers, and a footer with page numbers. Optional cover page, contents
 * page (page numbers and links), and figures: plan sheets drawn as vectors to scale on their own
 * paper size, or images fitted to a Letter page. Letter landscape, in the embedded PDF_FONT;
 * characters it does not have are replaced with plain equivalents.
 */
import type qrcodeFactory from 'qrcode-generator';
import { cellText, contentsEntries, isNumericKind, type Cell, type ReportDoc, type Table } from '@contain3r/reports';
import type { Sheet } from '@contain3r/render2d';
import { ATTRIBUTION, PDF_FONT, drawSheet, loadJsPdf, pagePt, pageWay, pdfSafe } from './export';

type QrFactory = typeof qrcodeFactory;
let qrPromise: Promise<QrFactory> | null = null;
/**
 * qrcode-generator is served beside the bundle (vendor/qrcode.js, a classic script that defines
 * `qrcode`) and loaded with the first PDF, like jsPDF: only reports use it, and it kept the editor
 * bundle over its size budget.
 */
function loadQr(): Promise<QrFactory> {
  const g = globalThis as { qrcode?: QrFactory };
  if (g.qrcode) return Promise.resolve(g.qrcode);
  if (!qrPromise)
    qrPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/qrcode.js';
      s.onload = () => (g.qrcode ? res(g.qrcode) : rej(new Error('the QR code generator did not load')));
      s.onerror = () => {
        qrPromise = null;
        rej(new Error('the QR code generator could not be loaded'));
      };
      document.head.appendChild(s);
    });
  return qrPromise;
}

/** What a figure ref resolves to in the PDF. */
export type PdfFigure =
  | { kind: 'sheet'; sheet: Sheet }
  | { kind: 'image'; dataUrl: string; format: 'JPEG' | 'PNG'; widthPx: number; heightPx: number };

type Pdf = {
  internal: { pageSize: { getWidth(): number; getHeight(): number } };
  setFont(f: string, s?: string): void;
  setFontSize(n: number): void;
  setTextColor(r: number, g?: number, b?: number): void;
  setDrawColor(r: number, g?: number, b?: number): void;
  setFillColor(r: number, g?: number, b?: number): void;
  setLineWidth(w: number): void;
  text(t: string | string[], x: number, y: number, o?: Record<string, unknown>): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  rect(x: number, y: number, w: number, h: number, style?: string): void;
  addPage(format?: string | number[], orientation?: string): void;
  addImage(
    data: string,
    fmt: string,
    x: number,
    y: number,
    w: number,
    h: number,
    alias?: string,
    compression?: string,
  ): void;
  link?(x: number, y: number, w: number, h: number, o: { pageNumber: number }): void;
  splitTextToSize(t: string, w: number): string[];
  getTextWidth(t: string): number;
  setPage(n: number): void;
  getNumberOfPages(): number;
  getCurrentPageInfo?(): { pageNumber: number };
  outline?: { add(parent: unknown, title: string, o: { pageNumber: number }): unknown };
  setProperties?(p: Record<string, string>): void;
  output(type: 'blob'): Blob;
};

export async function reportPdf(doc: ReportDoc, figures: ReadonlyMap<string, PdfFigure> = new Map()): Promise<Blob> {
  const [JsPDF, qrcode] = await Promise.all([loadJsPdf(), loadQr()]);
  const pdf = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true }) as unknown as Pdf;
  pdf.setProperties?.({ title: pdfSafe(doc.title), subject: pdfSafe(doc.subtitle ?? ''), creator: 'Contain3r' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 36;
  const BOTTOM = H - 40;
  let y = M;
  const qrCache = new Map<string, { q: ReturnType<typeof qrcode>; n: number }>();
  const page = () => pdf.getNumberOfPages();
  const newPage = () => {
    pdf.addPage('letter', 'landscape');
    y = M;
  };
  const need = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };
  const ink = () => pdf.setTextColor(15, 23, 42);
  /** pages that carry a drawing sheet with its own title block (no report footer) */
  const sheetPages = new Set<number>();
  /** page of each contents entry, in contentsEntries order */
  const entryPages: number[] = [];
  const entries = doc.contents ? contentsEntries(doc) : [];

  /** where the cover says how many pages there are, once that is known */
  let pagesAt = 0;
  if (doc.cover) {
    // cover page: title, subtitle and metadata in the upper third, the notice in a box below
    y = H * 0.22;
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(30);
    ink();
    pdf.text(pdfSafe(doc.title), M + 20, y);
    y += 30;
    if (doc.subtitle) {
      pdf.setFont(PDF_FONT, 'normal');
      pdf.setFontSize(18);
      pdf.setTextColor(71, 85, 105);
      pdf.text(pdfSafe(doc.subtitle), M + 20, y);
      y += 34;
    }
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(1.5);
    pdf.line(M + 20, y, W - M - 20, y);
    y += 22;
    pdf.setFontSize(10.5);
    for (const [k, v] of doc.meta) {
      pdf.setFont(PDF_FONT, 'bold');
      ink();
      pdf.text(pdfSafe(k), M + 20, y);
      pdf.setFont(PDF_FONT, 'normal');
      pdf.text(pdfSafe(v), M + 190, y);
      y += 16;
    }
    pagesAt = y;
    y += 36;
    pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(pdfSafe(doc.cover.notice), W - 2 * M - 64);
    const boxH = lines.length * 13 + 20;
    pdf.setFillColor(255, 251, 235);
    pdf.setDrawColor(180, 83, 9);
    pdf.setLineWidth(1);
    pdf.rect(M + 20, y, W - 2 * M - 40, boxH, 'FD');
    pdf.setTextColor(120, 53, 15);
    lines.forEach((l, i) => pdf.text(l, M + 32, y + 18 + i * 13));
    newPage();
  } else {
    // title block
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(20);
    ink();
    pdf.text(pdfSafe(doc.title), M, y + 14);
    y += 24;
    if (doc.subtitle) {
      pdf.setFont(PDF_FONT, 'normal');
      pdf.setFontSize(12);
      pdf.setTextColor(71, 85, 105);
      pdf.text(pdfSafe(doc.subtitle), M, y + 8);
      y += 20;
    }
    pdf.setFontSize(9);
    for (const [k, v] of doc.meta) {
      pdf.setFont(PDF_FONT, 'bold');
      ink();
      pdf.text(pdfSafe(`${k}:`), M, y + 8);
      pdf.setFont(PDF_FONT, 'normal');
      pdf.text(pdfSafe(v), M + 110, y + 8);
      y += 12;
    }
    y += 8;
  }

  // contents: reserve its pages now, fill them in when every page number is known
  const CONTENTS_LH = 15;
  const perContentsPage = Math.floor((BOTTOM - M - 34) / CONTENTS_LH);
  const contentsPages = entries.length ? Math.ceil(entries.length / perContentsPage) : 0;
  if (contentsPages && y > M) newPage();
  const contentsStart = page();
  for (let i = 0; i < contentsPages; i++) newPage();

  let first = true;
  for (const s of doc.sections) {
    if (s.pageBreak && !first && y > M) newPage();
    first = false;
    need(s.table ? 60 : 30);
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(s.level === 2 ? 11 : 13);
    ink();
    pdf.text(pdfSafe(s.heading), M, y + 12);
    pdf.outline?.add(null, pdfSafe(s.heading), { pageNumber: page() });
    entryPages.push(page());
    y += 20;
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(9);
    for (const p of s.paragraphs ?? []) {
      for (const line of pdf.splitTextToSize(pdfSafe(p), W - 2 * M)) {
        need(12);
        pdf.text(line, M, y + 8);
        y += 11.5;
      }
      y += 4;
    }
    if (s.table) drawTable(s.table);
    y += 8;
    for (const f of s.figures ?? []) {
      const fig = figures.get(f.ref);
      if (fig?.kind === 'sheet') {
        pdf.addPage(pagePt(fig.sheet), pageWay(fig.sheet));
        drawSheet(pdf as unknown as Parameters<typeof drawSheet>[0], fig.sheet);
        sheetPages.add(page());
      } else {
        newPage();
        pdf.setFont(PDF_FONT, 'bold');
        pdf.setFontSize(13);
        ink();
        pdf.text(pdfSafe(f.caption), M, y + 12);
        y += 22;
        if (fig) {
          const k = Math.min((W - 2 * M) / fig.widthPx, (BOTTOM - y) / fig.heightPx);
          const w = fig.widthPx * k;
          const h = fig.heightPx * k;
          pdf.addImage(fig.dataUrl, fig.format, M + (W - 2 * M - w) / 2, y, w, h, f.ref, 'FAST');
        } else {
          pdf.setFont(PDF_FONT, 'normal');
          pdf.setFontSize(9);
          pdf.text('This drawing could not be made in this browser.', M, y + 8);
        }
      }
      pdf.outline?.add(null, pdfSafe(f.caption), { pageNumber: page() });
      entryPages.push(page());
      // following content starts on a new Letter page
      y = BOTTOM + 1;
    }
  }

  if (contentsPages) {
    entries.forEach((e, i) => {
      const p = contentsStart + Math.floor(i / perContentsPage);
      pdf.setPage(p);
      const row = i % perContentsPage;
      if (row === 0) {
        pdf.setFont(PDF_FONT, 'bold');
        pdf.setFontSize(16);
        ink();
        pdf.text(i === 0 ? 'Contents' : 'Contents (continued)', M, M + 14);
        if (i === 0) pdf.outline?.add(null, 'Contents', { pageNumber: p });
      }
      const ty = M + 40 + row * CONTENTS_LH;
      const x = M + (e.level - 1) * 18;
      pdf.setFont(PDF_FONT, e.level === 1 ? 'bold' : e.level === 3 ? 'italic' : 'normal');
      pdf.setFontSize(e.level === 1 ? 10.5 : 9.5);
      ink();
      const label = pdf.splitTextToSize(pdfSafe(e.text), W - M - 60 - x)[0] ?? '';
      pdf.text(label, x, ty);
      pdf.text(String(entryPages[i] ?? ''), W - M, ty, { align: 'right' });
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.3);
      pdf.line(x, ty + 3.5, W - M, ty + 3.5);
      if (entryPages[i]) pdf.link?.(x, ty - 10, W - M - x, CONTENTS_LH, { pageNumber: entryPages[i]! });
    });
  }

  function drawTable(t: Table) {
    if (!t.rows.length && !t.total) {
      need(12);
      pdf.text('None.', M, y + 8);
      y += 14;
      return;
    }
    const FS = t.columns.length > 12 ? 6.5 : t.columns.length > 8 ? 7.5 : 8.5;
    const LH = FS * 1.2;
    const PAD = 3;
    const weights = t.columns.map((c) => Math.max(5, c.width ?? c.label.length + 2));
    // no column narrower than the longest word of its heading: the others give way in proportion
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(FS);
    const least = t.columns.map((c) => Math.max(0, ...pdfSafe(c.label).split(/\s+/).map((w) => pdf.getTextWidth(w))) + 2 * PAD + 0.5);
    const widths = weights.map(() => 0);
    const fixed = new Set<number>();
    for (;;) {
      const free = weights.map((_, i) => i).filter((i) => !fixed.has(i));
      const room = W - 2 * M - [...fixed].reduce((a, i) => a + widths[i]!, 0);
      const sum = free.reduce((a, i) => a + weights[i]!, 0);
      for (const i of free) widths[i] = (weights[i]! / sum) * room;
      const tight = free.filter((i) => widths[i]! < least[i]!);
      if (!tight.length || tight.length === free.length) break;
      for (const i of tight) {
        widths[i] = least[i]!;
        fixed.add(i);
      }
    }
    const right = t.columns.map((c) => isNumericKind(c.kind));
    const special = (i: number) => t.columns[i]!.kind === 'check' || t.columns[i]!.kind === 'link';
    /** QR size for a URL: at least 1.2 pt per module (with the quiet zone), within the column */
    const qrSize = (url: string, colWidth: number) => Math.min(colWidth - 4, Math.max(42, (qrMatrix(url).n + 4) * 1.2));
    const isUrl = (v: Cell): v is string => typeof v === 'string' && /^https?:\/\//.test(v);
    const wrap = (cells: string[], bold: boolean) => {
      pdf.setFont(PDF_FONT, bold ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      return cells.map((c, i) => pdf.splitTextToSize(pdfSafe(c), widths[i]! - 2 * PAD));
    };
    /** raw: the row's cells when drawing data rows (boxes and QR codes); null for header and total rows */
    const rowHeight = (lines: string[][], raw: Cell[] | null) => {
      const text = Math.max(1, ...lines.map((l) => l.length)) * LH + 2 * PAD;
      const qr =
        raw === null
          ? 0
          : Math.max(
              0,
              ...t.columns.map((c, i) =>
                c.kind === 'link' && isUrl(raw[i]!) ? qrSize(raw[i] as string, widths[i]!) : 0,
              ),
            );
      return qr ? Math.max(text, qr + 2 * PAD) : text;
    };
    const drawRow = (lines: string[][], bold: boolean, fill: boolean, raw: Cell[] | null) => {
      const h = rowHeight(lines, raw);
      if (fill) {
        pdf.setFillColor(232, 236, 242);
        pdf.rect(M, y, W - 2 * M, h, 'F');
      }
      pdf.setFont(PDF_FONT, bold ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      ink();
      let x = M;
      lines.forEach((l, i) => {
        const col = t.columns[i]!;
        if (raw && col.kind === 'check') {
          pdf.setDrawColor(71, 85, 105);
          pdf.setLineWidth(0.8);
          pdf.rect(x + widths[i]! / 2 - 5, y + PAD + 1, 10, 10);
        } else if (raw && col.kind === 'link') {
          const url = raw[i];
          if (isUrl(url ?? null)) {
            const size = qrSize(url as string, widths[i]!);
            drawQr(url as string, x + (widths[i]! - size) / 2, y + PAD, size);
          }
        } else {
          const tx = right[i] ? x + widths[i]! - PAD : x + PAD;
          l.forEach((ln, k) => pdf.text(ln, tx, y + PAD + FS + k * LH, right[i] ? { align: 'right' } : {}));
        }
        x += widths[i]!;
      });
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.4);
      pdf.line(M, y + h, W - M, y + h);
      y += h;
    };
    const header = wrap(
      t.columns.map((c) => c.label),
      true,
    );
    const headerH = rowHeight(header, null);
    need(headerH + LH + 2 * PAD);
    drawRow(header, true, true, null);
    const body: { cells: string[]; raw: Cell[] | null; bold: boolean }[] = t.rows.map((r) => ({
      cells: t.columns.map((c, i) => (special(i) ? '' : cellText(r[i] ?? null, c))),
      raw: r,
      bold: false,
    }));
    if (t.total)
      body.push({
        cells: t.columns.map((c, i) =>
          t.total![i] === null || t.total![i] === undefined || special(i) ? '' : cellText(t.total![i]!, c),
        ),
        raw: null,
        bold: true,
      });
    for (const r of body) {
      const lines = wrap(r.cells, r.bold);
      if (y + rowHeight(lines, r.raw) > BOTTOM) {
        newPage();
        drawRow(header, true, true, null);
      }
      drawRow(lines, r.bold, false, r.raw);
    }
  }

  /** A QR code (error correction M) drawn as vector squares, with a quiet zone. */
  function qrMatrix(text: string): { q: ReturnType<typeof qrcode>; n: number } {
    let m = qrCache.get(text);
    if (!m) {
      const q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      m = { q, n: q.getModuleCount() };
      qrCache.set(text, m);
    }
    return m;
  }
  function drawQr(text: string, x: number, y0: number, size: number) {
    const { q, n } = qrMatrix(text);
    const cell = size / (n + 4);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(x, y0, size, size, 'F');
    pdf.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (q.isDark(r, c)) pdf.rect(x + (c + 2) * cell, y0 + (r + 2) * cell, cell + 0.01, cell + 0.01, 'F');
  }

  const n = page();
  if (pagesAt) {
    pdf.setPage(1);
    pdf.setFontSize(10.5);
    ink();
    pdf.setFont(PDF_FONT, 'bold');
    pdf.text('PDF pages', M + 20, pagesAt);
    pdf.setFont(PDF_FONT, 'normal');
    pdf.text(sheetPages.size ? `${n}: ${sheetPages.size} drawing sheet${sheetPages.size === 1 ? '' : 's'} and ${n - sheetPages.size} pages of text, tables and pictures` : String(n), M + 190, pagesAt);
  }
  for (let p = 1; p <= n; p++) {
    if (sheetPages.has(p)) continue;
    pdf.setPage(p);
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    pdf.text(pdfSafe(doc.footer), M, H - 20, { maxWidth: W - 2 * M - 60 });
    pdf.text(pdfSafe(ATTRIBUTION), M, H - 11, { maxWidth: W - 2 * M - 60 });
    pdf.text(`${p} / ${n}`, W - M, H - 20, { align: 'right' });
  }
  return pdf.output('blob');
}
