/**
 * PDF rendering of a report document (packages/reports): title block, metadata, headings with
 * PDF outline bookmarks, paragraphs, and tables with wrapped cells, header rows repeated on each
 * page, right-aligned numbers, and a footer with page numbers. Optional cover page, contents
 * page (page numbers and links), and figures: plan sheets drawn as vectors to scale on their own
 * paper size, after the page that names them, so the text goes on without a gap; images four to a
 * page. Short sections share a page and narrow tables stand in two columns: no page is nearly empty
 * without need. Letter landscape, in the embedded PDF_FONT;
 * characters it does not have are replaced with plain equivalents.
 */
import type qrcodeFactory from 'qrcode-generator';
import { cellText, contentsEntries, isNumericKind, picturePages, type Cell, type ReportDoc, type Table } from '@contain3r/reports';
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

interface Picture { caption: string; fig: Extract<PdfFigure, { kind: 'image' }> | undefined; entry: number; ref: string }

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

/** paper of the pages of pictures, points: 17 × 11 in or A3 */
export const PICTURE_PAGE = { imperial: [1224, 792], metric: [1190.55, 841.89] } as const;

export async function reportPdf(doc: ReportDoc, figures: ReadonlyMap<string, PdfFigure> = new Map(), picturePage: readonly [number, number] = PICTURE_PAGE.imperial, o: { /** rows a little closer, so that a few lines do not take a page */ close?: boolean; next?: (section: number, of: number) => Promise<void> } = {}): Promise<Blob> {
  const [JsPDF, qrcode] = await Promise.all([loadJsPdf(), loadQr()]);
  const pdf = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true }) as unknown as Pdf;
  pdf.setProperties?.({ title: pdfSafe(doc.title), subject: pdfSafe(doc.subtitle ?? ''), creator: 'Contain3r' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 36;
  const BOTTOM = H - (o.close ? 34 : 40);
  let y = M;
  const qrCache = new Map<string, { q: ReturnType<typeof qrcode>; n: number }>();
  const page = () => pdf.getNumberOfPages();
  /** drawing sheets named on the page being written: they follow it */
  let waiting: ({ sheet: Sheet; entry: number } | { pictures: Picture[] })[] = [];
  const drawWaiting = () => {
    for (const w of waiting) {
      if ('pictures' in w) {
        drawPictures(w.pictures);
        continue;
      }
      pdf.addPage(pagePt(w.sheet), pageWay(w.sheet));
      drawSheet(pdf as unknown as Parameters<typeof drawSheet>[0], w.sheet);
      sheetPages.add(page());
      entryPages[w.entry] = page();
    }
    waiting = [];
  };
  const newPage = () => {
    drawWaiting();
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
  const all = contentsEntries(doc);
  const entries = doc.contents ? all : [];
  /** lines that name a sheet, waiting for its page number */
  const named: { page: number; y: number; text: string; entry: number }[] = [];
  /** size of the pages that are not letter: their footer stands elsewhere */
  const large = new Map<number, readonly [number, number]>();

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
      // a long list goes on below, inside the line above it
      const lines: string[] = pdf.splitTextToSize(pdfSafe(v), W - 2 * M - 210);
      lines.forEach((l, i) => pdf.text(l, M + 190, y + i * 13));
      y += 16 + (lines.length - 1) * 13;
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
  const CONTENTS_LH = 13.5;
  const CONTENTS_GAP = 28;
  const contentsRows = Math.floor((BOTTOM - M - 30) / CONTENTS_LH);
  // a short list stands in one column over the whole width, a long one in two
  const contentsCols = entries.length > contentsRows ? 2 : 1;
  const perContentsPage = contentsRows * contentsCols;
  const contentsPages = entries.length ? Math.ceil(entries.length / perContentsPage) : 0;
  if (contentsPages && y > M) newPage();
  const contentsStart = page();
  for (let i = 0; i < contentsPages; i++) newPage();

  /** about the height of a table's headings and first three rows, as drawTable keeps them together: a tall row would leave the heading behind */
  const beginning = (t: Table) => {
    const weights = t.columns.map((c) => Math.max(5, c.width ?? c.label.length + 2));
    const sum = weights.reduce((a, w) => a + w, 0);
    const lines = (r: Cell[]) => Math.max(1, ...t.columns.map((c, i) => (c.kind === 'check' || c.kind === 'link' ? 1 : pdf.splitTextToSize(pdfSafe(cellText(r[i] ?? null, c)), (weights[i]! / sum) * (W - 2 * M) - 6).length)));
    return 28 + t.rows.slice(0, 3).reduce((a, r) => a + lines(r) * 10.8 + 6, 0);
  };
  /** the height a section needs to begin: its heading, its paragraphs and the first rows of its table */
  const opening = (s: ReportDoc['sections'][number]) => {
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(9);
    const text = (s.paragraphs ?? []).reduce((a, p) => a + pdf.splitTextToSize(pdfSafe(p), W - 2 * M).length * 11.5 + 4, 0);
    return Math.min(20 + text + (s.table?.rows.length ? Math.max(84, beginning(s.table)) : s.table ? 14 : 0), BOTTOM - M);
  };
  let entry = 0;
  let first = true;
  for (const [si, s] of doc.sections.entries()) {
    await o.next?.(si + 1, doc.sections.length);
    const next = doc.sections[si + 1];
    // a heading alone stays with the section under it
    const height = opening(s) + (!s.paragraphs?.length && !s.table && !s.figures?.length && next ? opening(next) : 0);
    // a part begins on the page before it while more than a third of that is free
    if (y > M && s.pageBreak && !first && y > M + (BOTTOM - M) * 0.66) newPage();
    need(height);
    if (s.pageBreak && !first && y > M) {
      y += 4;
      pdf.setDrawColor(100, 116, 139);
      pdf.setLineWidth(1);
      pdf.line(M, y, W - M, y);
      y += 8;
    }
    first = false;
    pdf.setFont(PDF_FONT, 'bold');
    pdf.setFontSize(s.level === 2 ? 11 : 13);
    ink();
    pdf.text(pdfSafe(s.heading), M, y + 12);
    entryPages[entry++] = page();
    y += 20;
    for (const p of s.paragraphs ?? []) {
      pdf.setFont(PDF_FONT, 'normal');
      pdf.setFontSize(9);
      for (const line of pdf.splitTextToSize(pdfSafe(p), W - 2 * M)) {
        need(12);
        pdf.setFont(PDF_FONT, 'normal');
        pdf.setFontSize(9);
        ink();
        pdf.text(line, M, y + 8);
        y += 11.5;
      }
      y += 4;
    }
    if (s.table) drawTable(s.table);
    y += 8;
    const pictures: Picture[] = [];
    for (const f of s.figures ?? []) {
      const fig = figures.get(f.ref);
      if (fig?.kind === 'sheet') {
        need(13);
        named.push({ page: page(), y, text: `${fig.sheet.number ? `Sheet ${fig.sheet.number}: ` : ''}${f.caption}`, entry });
        waiting.push({ sheet: fig.sheet, entry: entry++ });
        y += 12.5;
      } else {
        need(13);
        named.push({ page: page(), y, text: f.caption, entry });
        y += 12.5;
        pictures.push({ caption: f.caption, fig, entry: entry++, ref: f.ref });
      }
    }
    if (s.figures?.length) y += 6;
    if (pictures.length) waiting.push({ pictures });
  }
  drawWaiting();

  for (const l of named) {
    pdf.setPage(l.page);
    pdf.setFont(PDF_FONT, 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(30, 64, 175);
    pdf.text(pdfSafe(`${l.text}, page ${entryPages[l.entry]}`), M, l.y + 8);
    pdf.link?.(M, l.y, W - 2 * M, 12, { pageNumber: entryPages[l.entry]! });
  }

  // bookmarks: the parts, and under each its sections, drawings and pictures
  if (contentsPages) pdf.outline?.add(null, 'Contents', { pageNumber: contentsStart });
  let part: unknown = null;
  all.forEach((e, i) => {
    const node = pdf.outline?.add(e.level === 1 ? null : part, pdfSafe(e.text), { pageNumber: entryPages[i]! });
    if (e.level === 1) part = node;
  });

  const colW = (W - 2 * M - CONTENTS_GAP * (contentsCols - 1)) / contentsCols;
  entries.forEach((e, i) => {
    const on = i % perContentsPage;
    pdf.setPage(contentsStart + Math.floor(i / perContentsPage));
    if (on === 0) {
      pdf.setFont(PDF_FONT, 'bold');
      pdf.setFontSize(16);
      ink();
      pdf.text(i === 0 ? 'Contents' : 'Contents (continued)', M, M + 14);
    }
    const ty = M + 38 + (on % contentsRows) * CONTENTS_LH;
    const left = M + Math.floor(on / contentsRows) * (colW + CONTENTS_GAP);
    const x = left + (e.level - 1) * 12;
    pdf.setFont(PDF_FONT, e.level === 1 ? 'bold' : e.level === 3 ? 'italic' : 'normal');
    pdf.setFontSize(e.level === 1 ? 9.5 : 8.5);
    ink();
    const lines = pdf.splitTextToSize(pdfSafe(e.text), left + colW - 26 - x);
    pdf.text(lines.length > 1 ? `${lines[0]!.replace(/[\s,—-]+$/, '')} …` : (lines[0] ?? ''), x, ty);
    pdf.text(String(entryPages[i] ?? ''), left + colW, ty, { align: 'right' });
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.3);
    pdf.line(x, ty + 3.5, left + colW, ty + 3.5);
    if (entryPages[i]) pdf.link?.(x, ty - 10, left + colW - x, CONTENTS_LH, { pageNumber: entryPages[i]! });
  });

  /** Pictures on pages of their own, after the page that names them: the first over a whole page, the others in even rows. */
  function drawPictures(list: Picture[]) {
    const [pw, ph] = picturePage;
    const CAPTION = 18;
    const pages = picturePages(list.map(({ fig }) => (fig ? fig.widthPx / fig.heightPx : 1.6)), pw - 2 * M, ph - 2 * M - 14, 14, CAPTION);
    for (const put of pages) {
      pdf.addPage([pw, ph], pw >= ph ? 'landscape' : 'portrait');
      large.set(page(), picturePage);
      for (const p of put) {
        const { caption, fig, entry: at, ref } = list[p.i]!;
        const [x, top] = [M + p.x, M + p.y];
        entryPages[at] = page();
        pdf.setFont(PDF_FONT, 'bold');
        const room = Math.min(...put.filter((q) => Math.abs(q.y - p.y) < 1 && q.x > p.x).map((q) => q.x), pw - 2 * M) - p.x - 8;
        const title = pdfSafe(caption);
        pdf.setFontSize(11);
        pdf.setFontSize(Math.max(7, Math.min(11, (11 * room) / pdf.getTextWidth(title))));
        ink();
        pdf.text(title, x, top - 6);
        if (fig) pdf.addImage(fig.dataUrl, fig.format, x, top, p.w, p.h, ref, 'FAST');
        else {
          pdf.setFont(PDF_FONT, 'normal');
          pdf.setFontSize(9);
          pdf.text('This drawing could not be made in this browser.', x, top + 12);
        }
      }
    }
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
    const PAD = o.close ? 2.2 : 3;
    if (drawInTwo(t, FS, LH, PAD)) return;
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
    const wrapped = body.map((r) => wrap(r.cells, r.bold));
    const heights = body.map((r, i) => rowHeight(wrapped[i]!, r.raw));
    // the headings never stand without rows, and the last page of a table never has one row alone
    need(Math.min(headerH + heights.slice(0, 3).reduce((a, h) => a + h, 0), BOTTOM - M));
    drawRow(header, true, true, null);
    for (const [i, r] of body.entries()) {
      const lines = wrapped[i]!;
      const lastTwo = i > 2 && i === body.length - 2 && y + heights[i]! + heights[i + 1]! > BOTTOM;
      if (y + heights[i]! > BOTTOM || lastTwo) {
        newPage();
        drawRow(header, true, true, null);
      }
      drawRow(lines, r.bold, false, r.raw);
    }
  }

  /** A long table in two columns side by side, each with the headings, where that takes less of the paper; false when it does not. */
  function drawInTwo(t: Table, FS: number, LH: number, PAD: number, closer = false): boolean {
    if (t.total || t.rows.length < 8 || t.columns.some((c) => c.kind === 'check' || c.kind === 'link')) return false;
    const GAP = 16;
    const width = (W - 2 * M - GAP) / 2;
    const cells = t.rows.map((r) => t.columns.map((c, i) => pdfSafe(cellText(r[i] ?? null, c))));
    const heads = t.columns.map((c) => pdfSafe(c.label));
    const wide = (s: string) => pdf.getTextWidth(s) + 2 * PAD + 1;
    const longest = (s: string) => Math.max(0, ...s.split(/\s+/).map(wide));
    pdf.setFontSize(FS);
    pdf.setFont(PDF_FONT, 'bold');
    const natural = heads.map(longest);
    const least = [...natural];
    pdf.setFont(PDF_FONT, 'normal');
    for (const r of cells)
      r.forEach((c, i) => {
        natural[i] = Math.max(natural[i]!, wide(c));
        // numbers and short words are never broken
        least[i] = Math.max(least[i]!, isNumericKind(t.columns[i]!.kind) || c.length < 14 ? wide(c) : longest(c));
      });
    const sum = natural.reduce((a, b) => a + b, 0);
    const need0 = least.reduce((a, b) => a + b, 0);
    if (need0 > width || cells.some((r) => r.some((c) => c.includes('\n')))) return false;
    // what is over goes to the columns that would like more
    const widths = sum <= width ? natural.map((w) => (w / sum) * width) : least.map((w, i) => w + ((natural[i]! - w) / (sum - need0)) * (width - need0));
    const wrap = (texts: string[], bold: boolean) => {
      pdf.setFont(PDF_FONT, bold ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      return texts.map((c, i) => pdf.splitTextToSize(c, widths[i]! - 2 * PAD));
    };
    const highOf = (lines: string[][]) => Math.max(1, ...lines.map((l) => l.length)) * LH + 2 * PAD;
    const head = wrap(heads, true);
    const headH = highOf(head);
    const rows = cells.map((c) => wrap(c, false));
    const high = rows.map(highOf);
    const all = high.reduce((a, b) => a + b, 0);
    if (all / 2 > 0.8 * rows.length * (LH + 2 * PAD)) return false;
    /** how many rows stand alone on the last page, after both columns of the pages before are full */
    const over = (less: number) => {
      const head = headH - 2 * less;
      let top = y + head + 3 * (LH + 2 * PAD) > BOTTOM ? M : y;
      for (let i = 0, pages = 1; ; pages++, top = M) {
        const from = i;
        for (let side = 0; side < 2; side++) for (let used = 0; i < rows.length && used + high[i]! - 2 * less <= BOTTOM - top - head; i++) used += high[i]! - 2 * less;
        if (i >= rows.length) return { pages, rows: rows.length - from };
        if (i === from) return { pages: Infinity, rows: 0 };
      }
    };
    // a page for one to three rows: the lines stand a little closer where that saves it
    const LESS = 0.7;
    const plain = over(0);
    if (!closer && plain.pages > 1 && plain.rows <= 3 && over(LESS).pages < plain.pages) return drawInTwo(t, FS, LH, PAD - LESS, true);
    const row = (lines: string[][], left: number, top: number, isHead: boolean) => {
      const h = isHead ? headH : highOf(lines);
      if (isHead) {
        pdf.setFillColor(232, 236, 242);
        pdf.rect(left, top, width, h, 'F');
      }
      pdf.setFont(PDF_FONT, isHead ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      ink();
      let x = left;
      lines.forEach((l, i) => {
        const num = isNumericKind(t.columns[i]!.kind);
        l.forEach((c, k) => pdf.text(c, num ? x + widths[i]! - PAD : x + PAD, top + PAD + FS + k * LH, num ? { align: 'right' } : {}));
        x += widths[i]!;
      });
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.4);
      pdf.line(left, top + h, left + width, top + h);
      return h;
    };
    for (let i = 0; i < rows.length; ) {
      need(headH + 3 * (LH + 2 * PAD));
      const room = BOTTOM - y - headH;
      const left = high.slice(i).reduce((a, b) => a + b, 0);
      // the last piece stands in two equal halves, the others fill the page
      let goal = Math.min(room, left / 2 + 0.01);
      if (left > 2 * room) goal = room;
      let foot = y;
      for (const side of [0, 1]) {
        if (i >= rows.length) break;
        const x = M + side * (width + GAP);
        let at = y + row(head, x, y, true);
        const top = at;
        const most = side ? room : goal;
        do at += row(rows[i]!, x, at, false);
        while (++i < rows.length && at - top + high[i]! <= most + (side ? 0 : goal < room ? high[i]! / 2 : 0) && at - top + high[i]! <= room);
        foot = Math.max(foot, at);
      }
      y = foot;
      if (i < rows.length) newPage();
    }
    return true;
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
    const [w, h] = large.get(p) ?? [W, H];
    pdf.text(pdfSafe(doc.footer), M, h - 20, { maxWidth: w - 2 * M - 60 });
    pdf.text(pdfSafe(ATTRIBUTION), M, h - 11, { maxWidth: w - 2 * M - 60 });
    pdf.text(`${p} / ${n}`, w - M, h - 20, { align: 'right' });
  }
  return pdf.output('blob');
}
