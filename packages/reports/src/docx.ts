/**
 * Minimal WordprocessingML (ECMA-376) writer: real headings (Heading1/2 styles, so Word builds a
 * navigation pane and table of contents), paragraphs and tables with a repeated header row,
 * a page footer, Letter landscape pages, an optional cover page and contents field, and drawings
 * as embedded images (each on its own page). Editable text, no images of text. Zipped with fflate.
 */
import { strToU8, zipSync } from 'fflate';
import {
  cellText,
  contentsEntries,
  isNumericKind,
  xmlText,
  type Cell,
  type Column,
  type ReportDoc,
  type Table,
} from './doc.js';
import { coreProps } from './xlsx.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const run = (t: string, bold = false, size?: number) =>
  `<w:r>${bold || size ? `<w:rPr>${bold ? '<w:b/>' : ''}${size ? `<w:sz w:val="${size}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlText(t)}</w:t></w:r>`;
const para = (t: string, style?: string, bold = false, pageBreakBefore = false) =>
  `<w:p>${style || pageBreakBefore ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${pageBreakBefore ? '<w:pageBreakBefore/>' : ''}</w:pPr>` : ''}${run(t, bold)}</w:p>`;
const PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

/** A drawing for a figure: PNG or JPEG bytes and the pixel size (for the aspect ratio). */
export interface DocxImage {
  data: Uint8Array;
  type: 'png' | 'jpeg';
  widthPx: number;
  heightPx: number;
}

const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const EMU_PER_TWIP = 635;
// figure box: the usable page less room for the caption
const FIG_W = (15840 - 2 * 864) * EMU_PER_TWIP;
const FIG_H = (12240 - 2 * 864 - 900) * EMU_PER_TWIP;

function imageXml(n: number, rid: string, img: DocxImage, caption: string): string {
  const k = Math.min(FIG_W / img.widthPx, FIG_H / img.heightPx);
  const cx = Math.round(img.widthPx * k);
  const cy = Math.round(img.heightPx * k);
  const d = xmlText(caption);
  return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Figure ${n}" descr="${d}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="${PIC}"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="figure${n}.${img.type === 'png' ? 'png' : 'jpeg'}" descr="${d}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

/** A TOC field over headings 1–3, pre-filled with the entries (Word updates page numbers on open). */
function contentsXml(doc: ReportDoc): string {
  const entries = contentsEntries(doc);
  const fld = (t: string) => `<w:r><w:fldChar w:fldCharType="${t}"${t === 'begin' ? ' w:dirty="true"' : ''}/></w:r>`;
  const out = [para('Contents', 'TOCHeading')];
  entries.forEach((e, i) => {
    const first =
      i === 0
        ? `${fld('begin')}<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>${fld('separate')}`
        : '';
    const last = i === entries.length - 1 ? fld('end') : '';
    out.push(`<w:p><w:pPr><w:pStyle w:val="TOC${e.level}"/></w:pPr>${first}${run(e.text)}${last}</w:p>`);
  });
  return out.join('');
}

// usable width of Letter landscape with 0.6 in margins, in twentieths of a point
const TABLE_TWIPS = 15840 - 2 * 864;

function tableXml(t: Table): string {
  const weights = t.columns.map((c) => Math.max(6, c.width ?? c.label.length + 2));
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => Math.floor((w / sum) * TABLE_TWIPS));
  const right = (i: number) => isNumericKind(t.columns[i]!.kind);
  const cell = (text: string, i: number, bold: boolean, shade = false) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${shade ? '<w:shd w:val="clear" w:color="auto" w:fill="E8ECF2"/>' : ''}</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${right(i) ? '<w:jc w:val="right"/>' : ''}</w:pPr>${run(text, bold, 16)}</w:p></w:tc>`;
  const header = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${t.columns.map((c, i) => cell(c.label, i, true, true)).join('')}</w:tr>`;
  const rows = t.rows
    .map(
      (r) =>
        `<w:tr><w:trPr><w:cantSplit/></w:trPr>${t.columns.map((c, i) => cell(cellText(r[i] ?? null, c), i, false)).join('')}</w:tr>`,
    )
    .join('');
  const total = t.total
    ? `<w:tr>${t.columns.map((c, i) => cell(t.total![i] === null || t.total![i] === undefined ? '' : cellText(t.total![i]!, c), i, true)).join('')}</w:tr>`
    : '';
  const border = (s: string) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="B8C0CC"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${TABLE_TWIPS}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${header}${rows}${total}</w:tbl><w:p/>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="555555"/><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOCHeading"><w:name w:val="TOC Heading"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOC1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOC2"><w:name w:val="toc 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="20"/><w:ind w:left="360"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="TOC3"><w:name w:val="toc 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="20"/><w:ind w:left="720"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Notice"><w:name w:val="Notice"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="B45309"/><w:left w:val="single" w:sz="6" w:space="4" w:color="B45309"/><w:bottom w:val="single" w:sz="6" w:space="4" w:color="B45309"/><w:right w:val="single" w:sz="6" w:space="4" w:color="B45309"/></w:pBdr><w:spacing w:before="360"/></w:pPr><w:rPr><w:color w:val="78350F"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="666666"/><w:sz w:val="14"/></w:rPr></w:style>
</w:styles>`;

/**
 * The report as an editable .docx file. `images` resolves figure refs; a figure without an image
 * gets its caption and a note instead.
 */
export function toDocx(
  doc: ReportDoc,
  at: Date = new Date(),
  images: ReadonlyMap<string, DocxImage> = new Map(),
): Uint8Array {
  const body: string[] = [para(doc.title, 'Title')];
  if (doc.subtitle) body.push(para(doc.subtitle, 'Subtitle'));
  for (const [k, v] of doc.meta) body.push(`<w:p>${run(`${k}: `, true)}${run(v)}</w:p>`);
  if (doc.cover) body.push(para(doc.cover.notice, 'Notice'), PAGE_BREAK);
  if (doc.contents) body.push(contentsXml(doc), PAGE_BREAK);
  const media: { name: string; rid: string; img: DocxImage }[] = [];
  let first = true;
  for (const s of doc.sections) {
    body.push(para(s.heading, s.level === 2 ? 'Heading2' : 'Heading1', false, !!s.pageBreak && !first));
    first = false;
    for (const p of s.paragraphs ?? []) body.push(para(p));
    if (s.table) body.push(s.table.rows.length || s.table.total ? tableXml(s.table) : para('None.'));
    for (const f of s.figures ?? []) {
      body.push(para(f.caption, 'Heading3', false, true));
      const img = images.get(f.ref);
      if (!img) {
        body.push(para('This drawing is in the PDF version of the report.'));
        continue;
      }
      const n = media.length + 1;
      const m = { name: `figure${n}.${img.type === 'png' ? 'png' : 'jpeg'}`, rid: `rIdFig${n}`, img };
      media.push(m);
      body.push(imageXml(n, m.rid, img, f.caption));
    }
  }
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="864" w:right="864" w:bottom="864" w:left="864" w:header="432" w:footer="432" w:gutter="0"/></w:sectPr>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${WP}" xmlns:a="${A}" xmlns:pic="${PIC}"><w:body>${body.join('')}${sect}</w:body></w:document>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="${W}" xmlns:r="${R}"><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${run(`${doc.footer} · Page `)}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ),
    'docProps/core.xml': strToU8(coreProps(doc.title, at)),
    'word/document.xml': strToU8(document),
    'word/styles.xml': strToU8(STYLES),
    'word/footer1.xml': strToU8(footer),
    // updateFields: Word offers to fill in the contents page numbers when the file is opened
    'word/settings.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="${W}">${doc.contents ? '<w:updateFields w:val="true"/>' : ''}</w:settings>`,
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/footer" Target="footer1.xml"/><Relationship Id="rId3" Type="${R}/settings" Target="settings.xml"/>${media.map((m) => `<Relationship Id="${m.rid}" Type="${R}/image" Target="media/${m.name}"/>`).join('')}</Relationships>`,
    ),
  };
  for (const m of media) files[`word/media/${m.name}`] = m.img.data;
  return zipSync(files, { level: 6, mtime: at });
}

/** RFC 4180 CSV of one table: money in dollars, quantities to 2 decimals, formula-leading text
 * prefixed with ' so spreadsheets do not run it. */
export const csvText = (s: string): string => {
  // a number below zero is no formula
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function toCsv(t: Table): string {
  const q = csvText;
  const value = (c: Cell, col: Column, total: boolean): string => {
    if (c === null || c === undefined) return total ? '' : (col.empty ?? '');
    if (typeof c === 'string') return c;
    if (col.kind === 'money') return (c / 100).toFixed(2);
    return String(Math.round(c * 100) / 100);
  };
  const line = (cells: string[]) => cells.map(q).join(',');
  const out = [line(t.columns.map((c) => c.label))];
  for (const r of t.rows) out.push(line(t.columns.map((c, i) => value(r[i] ?? null, c, false))));
  if (t.total) out.push(line(t.columns.map((c, i) => value(t.total![i] ?? null, c, true))));
  return out.join('\r\n') + '\r\n';
}
