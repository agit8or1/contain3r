/**
 * Minimal WordprocessingML (ECMA-376) writer: real headings (Heading1/2 styles, so Word builds a
 * navigation pane and table of contents), paragraphs and tables with a repeated header row,
 * a page footer, Letter landscape pages. Editable text, no images of text. Zipped with fflate.
 */
import { strToU8, zipSync } from 'fflate';
import { cellText, isNumericKind, xmlText, type Cell, type Column, type ReportDoc, type Table } from './doc.js';
import { coreProps } from './xlsx.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const run = (t: string, bold = false, size?: number) =>
  `<w:r>${bold || size ? `<w:rPr>${bold ? '<w:b/>' : ''}${size ? `<w:sz w:val="${size}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlText(t)}</w:t></w:r>`;
const para = (t: string, style?: string, bold = false) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${run(t, bold)}</w:p>`;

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
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="666666"/><w:sz w:val="14"/></w:rPr></w:style>
</w:styles>`;

/** The report as an editable .docx file. */
export function toDocx(doc: ReportDoc, at: Date = new Date()): Uint8Array {
  const body: string[] = [para(doc.title, 'Title')];
  if (doc.subtitle) body.push(para(doc.subtitle, 'Subtitle'));
  for (const [k, v] of doc.meta) body.push(`<w:p>${run(`${k}: `, true)}${run(v)}</w:p>`);
  for (const s of doc.sections) {
    body.push(para(s.heading, s.level === 2 ? 'Heading2' : 'Heading1'));
    for (const p of s.paragraphs ?? []) body.push(para(p));
    if (s.table) body.push(s.table.rows.length || s.table.total ? tableXml(s.table) : para('None.'));
  }
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="864" w:right="864" w:bottom="864" w:left="864" w:header="432" w:footer="432" w:gutter="0"/></w:sectPr>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body.join('')}${sect}</w:body></w:document>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="${W}" xmlns:r="${R}"><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${run(`${doc.footer} · Page `)}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ),
    'docProps/core.xml': strToU8(coreProps(doc.title, at)),
    'word/document.xml': strToU8(document),
    'word/styles.xml': strToU8(STYLES),
    'word/footer1.xml': strToU8(footer),
    'word/_rels/document.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/footer" Target="footer1.xml"/></Relationships>`,
    ),
  };
  return zipSync(files, { level: 6, mtime: at });
}

/** RFC 4180 CSV of one table: money in dollars, quantities to 2 decimals, formula-leading text
 * prefixed with ' so spreadsheets do not run it. */
export function toCsv(t: Table): string {
  const q = (s: string) => {
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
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
