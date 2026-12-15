/**
 * PDF rendering of a report document (packages/reports): title block, metadata, headings with
 * PDF outline bookmarks, paragraphs, and tables with wrapped cells, header rows repeated on each
 * page, right-aligned numbers, and a footer with page numbers. Letter landscape, jsPDF core
 * fonts (WinAnsi), so characters outside it are replaced with plain equivalents.
 */
import { cellText, type ReportDoc, type Table } from '@contain3r/reports';
import { ATTRIBUTION, loadJsPdf } from './export';

/** Characters the PDF core fonts cannot show, mapped to plain text. */
export function pdfSafe(s: string): string {
  return s
    .replace(/−/g, '-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/∞/g, 'inf')
    .replace(/✓/g, 'ok')
    .replace(/✗/g, 'x')
    .replace(new RegExp('[\u2009\u202f]', 'g'), ' ')
    .replace(/[^\x20-\x7e\xa0-\xff–—‘’“”•…€]/g, '?');
}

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
  addPage(format?: string, orientation?: string): void;
  splitTextToSize(t: string, w: number): string[];
  setPage(n: number): void;
  getNumberOfPages(): number;
  getCurrentPageInfo?(): { pageNumber: number };
  outline?: { add(parent: unknown, title: string, o: { pageNumber: number }): unknown };
  setProperties?(p: Record<string, string>): void;
  output(type: 'blob'): Blob;
};

export async function reportPdf(doc: ReportDoc): Promise<Blob> {
  const JsPDF = await loadJsPdf();
  const pdf = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true }) as unknown as Pdf;
  pdf.setProperties?.({ title: pdfSafe(doc.title), subject: pdfSafe(doc.subtitle ?? ''), creator: 'Contain3r' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 36;
  const BOTTOM = H - 40;
  let y = M;
  const page = () => pdf.getNumberOfPages();
  const newPage = () => {
    pdf.addPage('letter', 'landscape');
    y = M;
  };
  const need = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };
  const ink = () => pdf.setTextColor(15, 23, 42);

  // title block
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  ink();
  pdf.text(pdfSafe(doc.title), M, y + 14);
  y += 24;
  if (doc.subtitle) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(12);
    pdf.setTextColor(71, 85, 105);
    pdf.text(pdfSafe(doc.subtitle), M, y + 8);
    y += 20;
  }
  pdf.setFontSize(9);
  for (const [k, v] of doc.meta) {
    pdf.setFont('helvetica', 'bold');
    ink();
    pdf.text(pdfSafe(`${k}:`), M, y + 8);
    pdf.setFont('helvetica', 'normal');
    pdf.text(pdfSafe(v), M + 110, y + 8);
    y += 12;
  }
  y += 8;

  for (const s of doc.sections) {
    need(s.table ? 60 : 30);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(s.level === 2 ? 11 : 13);
    ink();
    pdf.text(pdfSafe(s.heading), M, y + 12);
    pdf.outline?.add(null, pdfSafe(s.heading), { pageNumber: page() });
    y += 20;
    pdf.setFont('helvetica', 'normal');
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
    const sum = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / sum) * (W - 2 * M));
    const right = t.columns.map((c) => c.kind !== 'text');
    const wrap = (cells: string[], bold: boolean) => {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      return cells.map((c, i) => pdf.splitTextToSize(pdfSafe(c), widths[i]! - 2 * PAD));
    };
    const drawRow = (lines: string[][], bold: boolean, fill: boolean) => {
      const h = Math.max(...lines.map((l) => l.length)) * LH + 2 * PAD;
      if (fill) {
        pdf.setFillColor(232, 236, 242);
        pdf.rect(M, y, W - 2 * M, h, 'F');
      }
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(FS);
      ink();
      let x = M;
      lines.forEach((l, i) => {
        const tx = right[i] ? x + widths[i]! - PAD : x + PAD;
        l.forEach((ln, k) => pdf.text(ln, tx, y + PAD + FS + k * LH, right[i] ? { align: 'right' } : {}));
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
    const headerH = Math.max(...header.map((l) => l.length)) * LH + 2 * PAD;
    need(headerH + LH + 2 * PAD);
    drawRow(header, true, true);
    const body = [...t.rows.map((r) => ({ cells: t.columns.map((c, i) => cellText(r[i] ?? null, c)), bold: false }))];
    if (t.total)
      body.push({
        cells: t.columns.map((c, i) =>
          t.total![i] === null || t.total![i] === undefined ? '' : cellText(t.total![i]!, c),
        ),
        bold: true,
      });
    for (const r of body) {
      const lines = wrap(r.cells, r.bold);
      const h = Math.max(...lines.map((l) => l.length)) * LH + 2 * PAD;
      if (y + h > BOTTOM) {
        newPage();
        drawRow(header, true, true);
      }
      drawRow(lines, r.bold, false);
    }
  }

  const n = page();
  for (let p = 1; p <= n; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    pdf.text(pdfSafe(doc.footer), M, H - 20, { maxWidth: W - 2 * M - 60 });
    pdf.text(pdfSafe(ATTRIBUTION), M, H - 11, { maxWidth: W - 2 * M - 60 });
    pdf.text(`${p} / ${n}`, W - M, H - 20, { align: 'right' });
  }
  return pdf.output('blob');
}
