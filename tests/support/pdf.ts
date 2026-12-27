import { inflateSync } from 'node:zlib';

/**
 * Extract the decompressed content streams of a (jsPDF-generated) PDF as latin1 text.
 * Streams are located via their dictionary's /Length, so binary image data that happens
 * to contain the bytes "stream"/"endstream" cannot desynchronise the scan.
 */
export function pdfContentText(buf: Buffer): string {
  const s = buf.toString('latin1');
  const re = /<<((?:[^<>]|<<[^<>]*>>)*)>>\s*stream\r?\n/g;
  let out = '';
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const dict = m[1]!;
    const len = /\/Length (\d+)/.exec(dict);
    if (!len || /\/Subtype\s*\/Image/.test(dict)) continue;
    const start = m.index + m[0].length;
    const data = buf.subarray(start, start + Number(len[1]));
    re.lastIndex = start + data.length;
    out += /\/FlateDecode/.test(dict) ? inflateSync(data).toString('latin1') : data.toString('latin1');
  }
  return out;
}

/** The text of a PDF as a reader shows it (embedded fonts included), one drawn string per line. */
export async function pdfText(buf: Buffer): Promise<string> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(buf), useSystemFonts: false, verbosity: 0 });
  const pdf = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) for (const it of (await (await pdf.getPage(i)).getTextContent()).items) if ('str' in it && it.str) out.push(it.str);
  await task.destroy();
  return out.join('\n');
}
