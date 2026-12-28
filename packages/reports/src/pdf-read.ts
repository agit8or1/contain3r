/**
 * Reads a finished PDF of this program back: pages, words with their places, lines. It knows nothing of the
 * drawing code that made the file; it reads only what a viewer would read (directive 2026-12-27, phase 33).
 * It reads the plain files jsPDF writes (one cross-reference table, no object streams), not any PDF.
 */
export interface PdfWord {
  text: string;
  /** left end of the base line, points from the lower left corner of the page */
  x: number;
  y: number;
  size: number;
  width: number;
  /** degrees against the clock */
  angle: number;
}
export interface PdfLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface PdfPage {
  width: number;
  height: number;
  words: PdfWord[];
  lines: PdfLine[];
  /** number of pictures on it */
  images: number;
  /** where they stand, points from the lower left corner */
  pictures: { x: number; y: number; w: number; h: number }[];
  /** letters the file has no reading for */
  unread: number;
}
export interface PdfFile {
  pages: PdfPage[];
  /** titles of the bookmarks */
  bookmarks: number;
}

interface Obj {
  dict: string;
  /** where its stream starts in the file, when it has one */
  at: number | null;
}
interface Font {
  read: Map<number, string> | null;
  width: (code: number) => number;
}

const latin = (b: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return out;
};
async function inflate(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const refs = (s: string): number[] => [...s.matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));

export async function readPdf(bytes: Uint8Array): Promise<PdfFile> {
  const s = latin(bytes);
  if (!s.startsWith('%PDF-')) throw new Error('This file is not a PDF.');
  const from = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(s.slice(-200))?.[1] ?? NaN);
  const head = /^xref\s+0 (\d+)\s+/.exec(s.slice(from, from + 40));
  if (!head) throw new Error('The PDF is cut off: it has no table of its parts.');
  const objs = new Map<number, Obj>();
  const rows = s.slice(from + head[0].length, from + head[0].length + Number(head[1]) * 20);
  for (let i = 1; i < Number(head[1]); i++) {
    const row = rows.slice(i * 20, i * 20 + 20);
    if (row[17] !== 'n') continue;
    const at = Number(row.slice(0, 10));
    const end = s.indexOf('endobj', at);
    const stream = s.indexOf('stream', at);
    const inside = stream >= 0 && stream < end;
    const text = s.slice(at, inside ? stream : end);
    if (!text.startsWith(`${i} 0 obj`)) throw new Error(`The PDF is damaged: part ${i} is not where its table says.`);
    objs.set(i, { dict: text, at: inside ? stream + 6 + (s[stream + 6] === '\r' ? 2 : 1) : null });
  }
  const get = (n: number | undefined): Obj => {
    const o = n === undefined ? undefined : objs.get(n);
    if (!o) throw new Error(`The PDF is damaged: part ${n} is missing.`);
    return o;
  };
  const data = async (o: Obj): Promise<string> => {
    if (o.at === null) return '';
    const length = /\/Length (\d+)( 0 R)?/.exec(o.dict);
    const n = length?.[2] ? Number(/obj\s+(\d+)/.exec(get(Number(length[1])).dict)?.[1]) : Number(length?.[1]);
    const raw = bytes.subarray(o.at, o.at + n);
    return latin(/\/FlateDecode/.test(o.dict) ? await inflate(raw) : raw);
  };

  const root = get(Number(/\/Root (\d+) 0 R/.exec(s.slice(from + head[0].length + rows.length))?.[1]));
  const list: number[] = [];
  const walk = (n: number) => {
    const o = get(n).dict;
    if (/\/Type \/Pages\b/.test(o)) for (const k of refs(/\/Kids \[([^\]]*)\]/.exec(o)?.[1] ?? '')) walk(k);
    else list.push(n);
  };
  walk(Number(/\/Pages (\d+) 0 R/.exec(root.dict)?.[1]));

  // the fonts named on the pages, each with its table of letters and its widths
  const fonts = new Map<string, Font>();
  const res = get(Number(/\/Resources (\d+) 0 R/.exec(get(list[0]).dict)?.[1])).dict;
  for (const m of (/\/Font <<([\s\S]*?)>>/.exec(res)?.[1] ?? '').matchAll(/\/(F\d+) (\d+) 0 R/g)) {
    const o = get(Number(m[2])).dict;
    const map = /\/ToUnicode (\d+) 0 R/.exec(o);
    if (!map) {
      fonts.set(m[1]!, { read: null, width: () => 0.55 });
      continue;
    }
    const read = new Map<number, string>();
    const cmap = await data(get(Number(map[1])));
    for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
      for (const c of block[1]!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) read.set(parseInt(c[1]!, 16), String.fromCharCode(...(c[2]!.match(/.{4}/g) ?? []).map((h) => parseInt(h, 16))));
    for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
      for (const c of block[1]!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) for (let k = parseInt(c[1]!, 16), v = parseInt(c[3]!, 16); k <= parseInt(c[2]!, 16); k++, v++) read.set(k, String.fromCharCode(v));
    const kid = /\/DescendantFonts \[(\d+) 0 R/.exec(o);
    const wide = new Map<number, number>();
    const w = /\/W \[([\s\S]*)\]/.exec(kid ? get(Number(kid[1])).dict : o)?.[1] ?? '';
    for (const c of w.matchAll(/(\d+)\s*\[([^\]]*)\]/g)) c[2]!.trim().split(/\s+/).forEach((v, k) => wide.set(Number(c[1]) + k, Number(v) / 1000));
    fonts.set(m[1]!, { read, width: (c) => wide.get(c) ?? 0.55 });
  }

  const pages: PdfPage[] = [];
  for (const n of list) {
    const o = get(n).dict;
    const box = (/\/MediaBox \[([^\]]*)\]/.exec(o)?.[1] ?? '').trim().split(/\s+/).map(Number);
    const page: PdfPage = { width: box[2]! - box[0]!, height: box[3]! - box[1]!, words: [], lines: [], images: 0, pictures: [], unread: 0 };
    for (const c of refs(/\/Contents (\d+ 0 R|\[[^\]]*\])/.exec(o)?.[1] ?? '')) readContent(await data(get(c)), page, fonts);
    pages.push(page);
  }
  const outline = /\/Outlines (\d+) 0 R/.exec(root.dict);
  return { pages, bookmarks: outline ? [...objs.values()].filter((q) => /\/Title \(/.test(q.dict) && /\/Parent \d+ 0 R/.test(q.dict)).length : 0 };
}

/** The drawing orders of a page. */
function readContent(s: string, page: PdfPage, fonts: ReadonlyMap<string, Font>) {
  type M = [number, number, number, number, number, number];
  const ONE: M = [1, 0, 0, 1, 0, 0];
  const mul = (a: M, b: M): M => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  const at = (m: M, x: number, y: number) => ({ x: x * m[0] + y * m[2] + m[4], y: x * m[1] + y * m[3] + m[5] });
  let ctm = ONE;
  const stack: M[] = [];
  let tm = ONE;
  let size = 0;
  let font: Font | undefined;
  let args: string[] = [];
  let path: PdfLine[] = [];
  let pen = { x: 0, y: 0 };
  let start = pen;
  const num = (k: number) => Number(args[args.length + k]);
  const to = (p: { x: number; y: number }) => {
    path.push({ x1: pen.x, y1: pen.y, x2: p.x, y2: p.y });
    pen = p;
  };
  for (const [t] of s.matchAll(/<[0-9a-fA-F]*>|\((?:\\[\s\S]|[^\\)])*\)|\[[^\]]*\]|\/[^\s/[(<]+|[^\s/[(<]+/g)) {
    if (/^[-+.\d]|^[/<([]/.test(t)) {
      args.push(t);
      continue;
    }
    if (t === 'q') stack.push(ctm);
    else if (t === 'Q') ctm = stack.pop() ?? ONE;
    else if (t === 'cm') ctm = mul([num(-6), num(-5), num(-4), num(-3), num(-2), num(-1)], ctm);
    else if (t === 'BT') tm = ONE;
    else if (t === 'Tf') {
      font = fonts.get(args.at(-2)!.slice(1));
      size = num(-1);
    } else if (t === 'Td') tm = mul([1, 0, 0, 1, num(-2), num(-1)], tm);
    else if (t === 'Tm') tm = [num(-6), num(-5), num(-4), num(-3), num(-2), num(-1)];
    else if (t === 'Tj') {
      const raw = args.at(-1)!;
      const codes = raw[0] === '<' ? (raw.slice(1, -1).match(/.{4}/g) ?? []).map((h) => parseInt(h, 16)) : [...raw.slice(1, -1)].map((c) => c.charCodeAt(0));
      const m = mul(tm, ctm);
      const zoom = Math.hypot(m[0], m[1]);
      let text = '';
      let width = 0;
      for (const c of codes) {
        const r = font?.read ? font.read.get(c) : String.fromCharCode(c);
        if (r === undefined || !font) page.unread++;
        text += r ?? '\ufffd';
        width += font?.width(c) ?? 0.55;
      }
      if (text.trim()) page.words.push({ text, x: m[4], y: m[5], size: size * zoom, width: width * size * zoom, angle: Math.round((Math.atan2(m[1], m[0]) * 180) / Math.PI) });
    } else if (t === 'm') start = pen = at(ctm, num(-2), num(-1));
    else if (t === 'l') to(at(ctm, num(-2), num(-1)));
    else if (t === 'c') pen = at(ctm, num(-2), num(-1));
    else if (t === 'h') to(start);
    else if (t === 're') {
      const [x, y, w, h] = [num(-4), num(-3), num(-2), num(-1)];
      const p = [at(ctm, x, y), at(ctm, x + w, y), at(ctm, x + w, y + h), at(ctm, x, y + h)];
      p.forEach((a, i) => path.push({ x1: a.x, y1: a.y, x2: p[(i + 1) % 4]!.x, y2: p[(i + 1) % 4]!.y }));
    } else if (/^(S|s|B|b|B\*|b\*|f|F|f\*)$/.test(t)) {
      page.lines.push(...path);
      path = [];
    } else if (t === 'n') path = [];
    else if (t === 'Do') {
      page.images++;
      const [a, b] = [at(ctm, 0, 0), at(ctm, 1, 1)];
      page.pictures.push({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    }
    args = [];
  }
}
