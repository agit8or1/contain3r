/**
 * Looks at a finished set of build plans as a careful reader would: opens the file, reads it back and compares
 * it with the design it was made from (directive 2026-12-27, phase 33). It uses nothing of what drew the pages:
 * lengths are measured on the paper, counts come straight from the design. It says whether the file is a true
 * and readable copy of the design; whether the design is right is for the other checks and for professionals.
 */
import { DEVICE_DEFS, OPENING_DEFS, parseLength, type Design, type DeviceType } from '@contain3r/model/v4';
import { PLUMBING_NEEDS, designSnapshot } from '@contain3r/engine';
import { about, planCost } from './costs.js';
import type { PdfFile, PdfLine, PdfPage, PdfWord } from './pdf-read.js';

export interface PdfPoint {
  id: 'pages' | 'letters' | 'fits' | 'overlap' | 'twice' | 'empty' | 'words' | 'contents' | 'sheets' | 'scale' | 'revision' | 'units' | 'containers' | 'openings' | 'rooms' | 'fixtures' | 'equipment' | 'schedules' | 'sums' | 'cost' | 'use' | 'enlarged' | 'small' | 'inside' | 'alike' | 'pictures' | 'spare';
  what: string;
  result: 'right' | 'wrong' | 'not-looked-at';
  /** what was compared, or what is wrong and on which page */
  found: string[];
  /** larger paper could mend it */
  layout?: boolean;
  /** setting the text closer could mend it */
  reflow?: boolean;
}
export interface PdfInspection {
  pages: number;
  sheets: number;
  /** dimension lines measured on the paper */
  measured: number;
  points: PdfPoint[];
}
export interface PdfFacts {
  revision: number;
  /** the parts asked for; what was not asked for is not missed */
  parts: readonly string[];
}

const PT = 72 / 25.4;
const MOST = 8;
const FOOT = 34;
const LENGTH = /^(?:\d+'-\d+(?: \d+\/\d+)?"|\d+(?: \d+\/\d+)?"|[\d,]+(?:\.\d+)? ?(?:mm|m))$/;
const plain = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 1:n of “1/8" = 1'-0"” or “1:50” */
export function scaleOf(text: string): number | null {
  const m = /^(?:(\d+)[ -])?(?:(\d+)\/(\d+)|(\d+))" = 1'-0"$/.exec(text);
  if (m) return 12 / (Number(m[1] ?? 0) + (m[4] ? Number(m[4]) : Number(m[2]) / Number(m[3])));
  const r = /^1 ?: ?(\d+)$/.exec(text);
  return r ? Number(r[1]) : null;
}
interface Box { minX: number; maxX: number; minY: number; maxY: number }
/** the letters themselves, from the base line to the top of a capital */
function boxOf(w: PdfWord): Box {
  const [c, s] = [Math.cos((w.angle * Math.PI) / 180), Math.sin((w.angle * Math.PI) / 180)];
  const h = w.size * 0.7;
  const xs = [w.x, w.x + c * w.width, w.x - s * h, w.x + c * w.width - s * h];
  const ys = [w.y, w.y + s * w.width, w.y + c * h, w.y + s * w.width + c * h];
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
const isSheet = (p: PdfPage) => p.words.some((w) => w.text === 'SHEET') && p.words.some((w) => /^[A-Z]{1,2}-\d{3}$/.test(w.text));
const sheetNumber = (p: PdfPage) => {
  const s = p.words.find((w) => w.text === 'SHEET')!;
  return p.words.filter((w) => /^[A-Z]{1,2}-\d{3}$/.test(w.text)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]!.text;
};
const titleText = (p: PdfPage, key: string) => p.words.find((w) => w.text.startsWith(`${key} `))?.text.slice(key.length).trim();

export function inspectPdf(file: PdfFile, d: Design, facts: PdfFacts): PdfInspection {
  const points: PdfPoint[] = [];
  const say = (id: PdfPoint['id'], what: string, wrong: string[], right: string, more: Partial<PdfPoint> = {}) => {
    const all = [...new Set(wrong)];
    points.push({ id, what, result: all.length ? 'wrong' : 'right', found: all.length ? [...all.slice(0, MOST), ...(all.length > MOST ? [`and ${all.length - MOST} more`] : [])] : [right], ...(all.length ? more : {}) });
  };
  const skip = (id: PdfPoint['id'], what: string, why: string) => points.push({ id, what, result: 'not-looked-at', found: [why] });
  const N = file.pages.length;
  const pages = file.pages.map((p, i) => ({ p, n: i + 1, sheet: isSheet(p), boxes: p.words.map((w) => ({ w, b: boxOf(w) })) }));
  const sheets = pages.filter((q) => q.sheet);
  const texts = pages.filter((q) => !q.sheet);
  const cover = pages[0]!;

  // ---- the paper
  const count = pages.flatMap(({ p }) => p.words.flatMap((w) => /^(\d+) \/ (\d+)$/.exec(w.text) ?? []));
  const said = /^(\d+): (\d+) drawing sheets? and/.exec(cover.p.words.find((w, i) => cover.p.words[i - 1]?.text === 'PDF pages' && w)?.text ?? '');
  say(
    'pages', 'Number of pages and sheets',
    [
      ...(said && Number(said[1]) !== N ? [`The cover says ${said[1]} pages, the file has ${N}`] : []),
      ...(said && Number(said[2]) !== sheets.length ? [`The cover says ${said[2]} drawing sheets, the file has ${sheets.length}`] : []),
      ...texts.flatMap(({ p, n }) => {
        const m = p.words.map((w) => /^(\d+) \/ (\d+)$/.exec(w.text)).filter((x) => x);
        return m.length && !m.some((x) => Number(x![1]) === n && Number(x![2]) === N) ? [`Page ${n} is numbered ${m[0]![0]}`] : [];
      }),
    ],
    `${N} pages, ${sheets.length} of them drawing sheets${count.length ? ', numbered in order' : ''}`,
  );
  say('letters', 'Every letter can be read and searched', pages.flatMap(({ p, n }) => (p.unread ? [`Page ${n}: ${p.unread} letters have no reading`] : [])), `${pages.reduce((a, q) => a + q.p.words.length, 0)} pieces of text read back`);
  say(
    'fits', 'Nothing runs off the paper',
    pages.flatMap(({ p, n, boxes }) => boxes.flatMap(({ w, b }) => (b.minX < 4 || b.minY < 4 || b.maxX > p.width - 4 || b.maxY > p.height - 4 ? [`Page ${n}: “${short(w.text)}” leaves the paper`] : []))),
    'All text is inside the page', { layout: true },
  );
  const over: string[] = [];
  const twice: string[] = [];
  for (const { n, boxes } of pages) {
    // by place, so that a page of a thousand words is not compared word by word
    const sorted = [...boxes].sort((a, b) => a.b.minX - b.b.minX);
    sorted.forEach((a, i) => {
      for (let k = i + 1; k < sorted.length && sorted[k]!.b.minX < a.b.maxX; k++) {
        const c = sorted[k]!;
        const w = Math.min(a.b.maxX, c.b.maxX) - Math.max(a.b.minX, c.b.minX);
        const h = Math.min(a.b.maxY, c.b.maxY) - Math.max(a.b.minY, c.b.minY);
        if (w <= 0 || h <= 0) continue;
        if (a.w.text === c.w.text && Math.hypot(a.w.x - c.w.x, a.w.y - c.w.y) < 1.5) twice.push(`Page ${n}: “${short(a.w.text)}” is drawn twice in one place`);
        else if (w * h > 0.2 * Math.min(area(a.b), area(c.b))) over.push(`Page ${n}: “${short(a.w.text)}” over “${short(c.w.text)}”`);
      }
    });
  }
  say('overlap', 'No text over other text', over, 'Every piece of text stands clear of the others', { layout: true });
  say('twice', 'Nothing is drawn twice', twice, 'No text is repeated in one place');
  say(
    'empty', 'No page is empty',
    pages.flatMap(({ p, n, sheet, boxes }) => {
      if (n === 1 || p.images) return [];
      const body = sheet ? boxes : boxes.filter(({ b }) => b.minY > FOOT);
      return body.length < 3 || (sheet && p.lines.length < 12) ? [`Page ${n} has next to nothing on it`] : [];
    }),
    'Every page has something on it',
  );
  const bad = /\b(undefined|NaN|Infinity|null)\b|\[object|\$\{|�/;
  say(
    'words', 'No broken or placeholder words',
    pages.flatMap(({ p, n }) => p.words.flatMap((w) => (bad.test(w.text) || (/^\d{3} Room \d+$/.test(w.text) && w.text) ? [`Page ${n}: “${short(w.text)}”`] : []))),
    'None found',
  );

  // ---- the contents against the pages they name
  const contents = texts.filter(({ p }) => p.words.some((w) => /^Contents( \(continued\))?$/.test(w.text) && w.size > 14));
  if (contents.length) {
    const wrong: string[] = [];
    let looked = 0;
    for (const { p } of contents)
      for (const w of p.words) {
        if (!/^\d+$/.test(w.text)) continue;
        // the nearest text to its left on the same line
        const e = p.words.filter((q) => q !== w && q.x < w.x && Math.abs(q.y - w.y) < 1 && !/^\d+$/.test(q.text)).sort((a, b) => b.x - a.x)[0];
        if (!e || w.y < FOOT) continue;
        looked++;
        const on = pages[Number(w.text) - 1];
        const key = plain(e.text.replace(/ ?…$/, '')).toLowerCase().slice(0, 40);
        const all = on ? plain(on.p.words.map((q) => q.text).join(' ')).toLowerCase() : '';
        // a drawing carries its title in its title block, the contents may say more about it
        if (!on || !(all.includes(key) || key.replace(/^sheet /, '').split(/[:,—–]/).map(plain).filter((k) => k.length > 2).some((k) => all.includes(k)))) wrong.push(`“${short(e.text)}” is not on page ${w.text}`);
      }
    say('contents', 'The contents name the right pages', wrong, `${looked} entries looked up`);
  } else skip('contents', 'The contents name the right pages', 'This set has no contents page');

  // ---- the sheets
  const numbers = sheets.map((q) => ({ n: q.n, s: sheetNumber(q.p) }));
  const known = new Set(numbers.map((q) => q.s));
  say(
    'sheets', 'Every sheet has its own number, and the sheets named in the text exist',
    [
      ...numbers.flatMap((q, i) => (numbers.findIndex((x) => x.s === q.s) !== i ? [`Page ${q.n}: sheet ${q.s} is there twice`] : [])),
      ...pages.flatMap(({ p, n }) => p.words.flatMap((w) => [...w.text.matchAll(/\b[Ss]heets? ([A-Z]{1,2}-\d{3})\b/g)].flatMap((m) => (known.has(m[1]!) ? [] : [`Page ${n} names sheet ${m[1]}, which is not in the set`])))),
    ],
    numbers.length ? `${numbers[0]!.s} to ${numbers.at(-1)!.s}` : 'No sheets',
  );
  const project = plain(d.name || 'Untitled design');
  say(
    'revision', 'The same design and revision on every sheet',
    sheets.flatMap(({ p, n }) => {
      const r = /Revision (\S+)/.exec(titleText(p, 'Date') ?? '')?.[1];
      return [...(r !== String(facts.revision) ? [`Page ${n} says revision ${r ?? 'nothing'}, the design is ${facts.revision}`] : []), ...(p.words.some((w) => same(w.text, project)) ? [] : [`Page ${n} does not name the design`])];
    }),
    `Revision ${facts.revision} on ${sheets.length} sheets`,
  );
  const foreign = d.units === 'metric' ? /^\d+'-\d/ : /^[\d,.]+ ?(mm|m)$/;
  say('units', `Dimensions in ${d.units === 'metric' ? 'metric units' : 'feet and inches'}`, sheets.flatMap(({ p, n }) => p.words.flatMap((w) => (foreign.test(w.text) ? [`Page ${n}: “${w.text}”`] : []))), 'On every sheet');

  // ---- how the paper is used (directive 2026-12-28)
  const drawn = sheets.map((q) => ({ ...q, no: sheetNumber(q.p), ...drawingOf(q.p) }));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  say(
    'use', 'Every drawing fills its sheet',
    // one small detail at the largest scale there is cannot be drawn larger
    drawn.flatMap((q) => (Math.max(q.wide, q.high) < LEAST_USE && !((scaleOf(plain(titleText(q.p, 'Scale') ?? '')) ?? Infinity) <= 12) ? [`Page ${q.n}, sheet ${q.no}: the drawing takes ${pct(q.wide)} of the width and ${pct(q.high)} of the height`] : [])),
    drawn.length ? `At least ${pct(Math.min(...drawn.map((q) => Math.max(q.wide, q.high))))} of the width or the height on ${drawn.length} sheets, ${pct(drawn.reduce((a, q) => a + Math.max(q.wide, q.high), 0) / drawn.length)} on average` : 'No sheets',
  );
  say(
    'inside', 'No drawing crosses the frame of its sheet',
    drawn.flatMap((q) => (q.out ? [`Page ${q.n}, sheet ${q.no}: ${q.out} lines cross the frame or the title block`] : [])),
    'Every drawing is inside its frame', { layout: true },
  );
  const ratioOf = (p: PdfPage) => scaleOf(plain(titleText(p, 'Scale') ?? ''));
  const parts = drawn.filter((q) => q.p.words.some((w) => /^Enlarged /.test(w.text)));
  say(
    'enlarged', 'Every enlarged plan is larger than the plan it belongs to',
    parts.flatMap((q) => {
      const parent = drawn.find((x) => x.no === parentOf(q.no));
      const [mine, its] = [ratioOf(q.p), parent && ratioOf(parent.p)];
      if (!mine || !its) return [`Page ${q.n}, sheet ${q.no}: the plan it belongs to was not found`];
      return its / mine < 1.5 - 1e-6 ? [`Page ${q.n}, sheet ${q.no} is only ${(its / mine).toFixed(2)} times as large as sheet ${parent!.no}`] : [];
    }),
    parts.length ? `${parts.length} enlarged sheets, each at least 1.5 times as large` : 'None is needed: the plans themselves are at a scale that is easy to read',
  );
  // a plan with enlarged parts is read on those
  const overview = new Set(parts.map((q) => drawn.find((x) => x.no === parentOf(q.no))?.n));
  const smallest = (list: typeof pages) => list.flatMap(({ p, n }) => p.words.map((w) => ({ n, w })));
  say(
    'small', 'No lettering is too small to read',
    [...smallest(sheets).filter(({ n, w }) => w.size < (overview.has(n) || Math.min(pages[n - 1]!.p.width, pages[n - 1]!.p.height) < 270 * PT ? LEAST_LETTER_PT : LEAST_SHEET_PT)), ...smallest(texts).filter(({ w }) => w.size < LEAST_TEXT_PT)].map(({ n, w }) => `Page ${n}: “${short(w.text)}” is ${w.size.toFixed(1)} points high`),
    `At least ${Math.min(...pages.flatMap(({ p }) => p.words.map((w) => w.size))).toFixed(1)} points`, { layout: true },
  );
  const print = (q: (typeof drawn)[number]) => q.body.map((w) => `${w.text}@${Math.round(w.x)},${Math.round(w.y)}`).sort().join('|') + `#${q.p.lines.length}`;
  const prints = drawn.map(print);
  say('alike', 'No sheet repeats another', drawn.flatMap((q, i) => (prints.indexOf(prints[i]!) < i ? [`Page ${q.n}: sheet ${q.no} shows the same as sheet ${drawn[prints.indexOf(prints[i]!)]!.no}`] : [])), `${drawn.length} different drawings`);
  const shown = texts.filter(({ p }) => p.pictures.length);
  const covered = (p: PdfPage) => {
    const xs = p.pictures.flatMap((q) => [q.x, q.x + q.w]);
    const ys = p.pictures.flatMap((q) => [q.y, q.y + q.h]);
    return Math.max((Math.max(...xs) - Math.min(...xs)) / (p.width - 72), (Math.max(...ys) - Math.min(...ys)) / (p.height - 72));
  };
  if (facts.parts.includes('views') && shown.length) say('pictures', 'The 3D pictures fill their pages', shown.flatMap(({ p, n }) => (covered(p) < 0.75 ? [`Page ${n}: the pictures take ${pct(covered(p))} of the page`] : [])), `${shown.reduce((a, { p }) => a + p.pictures.length, 0)} pictures on ${shown.length} pages`);
  else skip('pictures', 'The 3D pictures fill their pages', 'This set has no 3D pictures');
  const spare = texts.filter(({ p, n, boxes }) => n > 1 && n < N && !p.images && !contents.some((c) => c.n === n) && (p.height - 36 - Math.min(...boxes.filter(({ b }) => b.minY > FOOT).map(({ b }) => b.minY))) / (p.height - 76) < 0.2);
  say('spare', 'No page of text is nearly empty', spare.map(({ n }) => `Page ${n} has only a few lines on it`), `${texts.length} pages looked at`, { reflow: true });

  // ---- lengths measured on the paper
  let measured = 0;
  const off: string[] = [];
  for (const { p, n } of sheets) {
    const ratio = scaleOf(plain(titleText(p, 'Scale') ?? ''));
    if (!ratio) continue;
    const ticks = ticksOf(p.lines);
    for (const w of p.words) {
      if (!LENGTH.test(w.text) && !(d.units === 'metric' && /^\d{2,6}$/.test(w.text))) continue;
      const mm = parseLength(w.text, d.units === 'metric' ? 'mm' : 'ft');
      if (!mm) continue;
      const m = pieceAt(w, p.lines, ticks);
      if (m === null) continue;
      measured++;
      if (Math.abs(m - (mm / ratio) * PT) > Math.max(0.6, (4 / ratio) * PT)) off.push(`Page ${n}: ${w.text} is drawn ${((m / PT) * ratio / 25.4).toFixed(1)} in long at the scale of the sheet`);
    }
  }
  if (sheets.length && measured) say('scale', 'Dimensions measured on the paper agree with the scale', off, `${measured} dimension lines measured`);
  else skip('scale', 'Dimensions measured on the paper agree with the scale', 'No dimensioned drawing in this set');

  // ---- against the design
  const es = Object.values(d.entities);
  const boxes = es.filter((e) => e.kind === 'container').length;
  const plans = sheets.filter(({ p }) => p.words.some((w) => /^(Floor plan|Part of the floor plan|Enlarged)/i.test(w.text) && w.size > 9));
  const saidBoxes = /^(\d+) on/.exec(cover.p.words.find((_, i) => cover.p.words[i - 1]?.text === 'Containers')?.text ?? '');
  const elevations = new Set(sheets.flatMap(({ p }) => p.words.flatMap((w) => /^Container (C\d+)\b/.exec(w.text)?.[1] ?? [])));
  say(
    'containers', 'All containers are in the plans',
    [...(saidBoxes && Number(saidBoxes[1]) !== boxes ? [`The cover says ${saidBoxes[1]}, the design has ${boxes}`] : []), ...(facts.parts.includes('elevations') && elevations.size !== boxes ? [`${elevations.size} of ${boxes} containers have a sheet of their sides`] : [])],
    `${boxes} in the design`,
  );
  if (plans.length && facts.parts.includes('plans')) {
    const on = (re: RegExp) => new Set(plans.flatMap(({ p }) => p.words.flatMap((w) => (re.test(w.text) ? [w.text] : []))));
    const units = { D: es.filter((e) => e.kind === 'opening' && e.hostId !== null && e.type !== 'cutout' && OPENING_DEFS[e.type].kind === 'door').length, W: es.filter((e) => e.kind === 'opening' && e.hostId !== null && e.type !== 'cutout' && OPENING_DEFS[e.type].kind === 'window').length };
    const onPlans = { D: on(/^D\d+$/).size, W: on(/^W\d+$/).size };
    say('openings', 'All doors and windows are on the floor plans', [...(onPlans.D !== units.D ? [`${onPlans.D} doors are marked, the design has ${units.D}`] : []), ...(onPlans.W !== units.W ? [`${onPlans.W} windows are marked, the design has ${units.W}`] : [])], `${units.D} doors and ${units.W} windows`);
    const rooms = designSnapshot(d).rooms.filter((r) => r.finished);
    const words = plans.map(({ p }) => plain(p.words.map((w) => w.text).join(' ')));
    say('rooms', 'All rooms are named on the floor plans', rooms.flatMap((r) => (words.some((t) => t.includes(`${r.mark} `) && r.name.split(' ').every((k) => t.includes(k))) ? [] : [`${r.mark} ${r.name} is not on them`])), `${rooms.length} rooms`);
  } else {
    skip('openings', 'All doors and windows are on the floor plans', 'This set has no floor plans');
    skip('rooms', 'All rooms are named on the floor plans', 'This set has no floor plans');
  }

  // ---- the schedules, read as rows across the pages of text
  const rows = texts.flatMap(({ p, n }) => rowsOf(p).map((row) => ({ n, row })));
  // a table in two columns begins a second time just right of the middle of the page
  const middle = (texts.find(({ p }) => !p.images)?.p.width ?? 792) / 2;
  const first = (re: RegExp) => new Set(rows.flatMap(({ row }) => (row.length > 2 ? row.filter((w, i) => re.test(w.text) && (!i || (w.x > middle && w.x < middle + 14))).map((w) => w.text) : [])));
  const marked = (letter: string, re: RegExp) => new Set(sheets.filter(({ p }) => new RegExp(`^${letter}-1`).test(sheetNumber(p))).flatMap(({ p }) => p.words.flatMap((w) => (re.test(w.text) ? [w.text] : []))));
  const has = (k: string) => facts.parts.includes(k);
  const FIXTURES = 'All plumbing fixtures are in the plumbing plans and the fixture schedule';
  if (has('plumbing')) {
    const real = es.filter((e) => (e.kind === 'furniture' && e.type in PLUMBING_NEEDS) || (e.kind === 'device' && e.type === 'tanklessHeater')).length;
    const [drawn, listed] = [marked('P', /^P\d+$/).size, first(/^P\d+$/).size];
    say('fixtures', FIXTURES, [...(drawn !== real ? [`${drawn} are marked on the plans, the design has ${real}`] : []), ...(listed !== real ? [`${listed} are in the schedule, the design has ${real}`] : [])], `${real} in the design`);
  } else skip('fixtures', FIXTURES, 'This set has no plumbing plans');
  const EQUIPMENT = 'All outlets, lights and equipment are in the electrical lists';
  if (has('electrical')) {
    const listed = new Map<string, number>();
    const add = (what: string, count: number) => listed.set(what, (listed.get(what) ?? 0) + count);
    let loose = false;
    for (const { row } of rows) {
      for (const [at, w] of row.entries()) if (/^(120|240) V$/.test(w.text) && at > 1 && /^\d+$/.test(row[at - 1]!.text)) add(row[at - 2]!.text, Number(row[at - 1]!.text));
      // what has no circuit yet is listed under a heading of its own
      if (row[0]!.text === 'Not in the panel schedule yet' && row.length === 1) loose = true;
      else if (row.length === 1 && row[0]!.size > 10.5) loose = false;
      else if (loose && row.length > 2) add(row[0]!.text, 1);
    }
    const devices = es.flatMap((e) => (e.kind === 'device' ? [e] : []));
    const wrong = (Object.keys(DEVICE_DEFS) as DeviceType[]).flatMap((t) => {
      const def = DEVICE_DEFS[t];
      const mine = devices.filter((e) => e.type === t);
      const said = listed.get(def.label) ?? 0;
      if (def.group === 'switch' || t === 'panel' || said === mine.length || !(said || def.amps > 0 || mine.some((e) => e.circuit))) return [];
      return [`${def.label}: ${said} listed, the design has ${mine.length}`];
    });
    say('equipment', EQUIPMENT, wrong, `${[...listed.values()].reduce((a, b) => a + b, 0)} listed`);
  } else skip('equipment', EQUIPMENT, 'This set has no electrical plans');
  const SCHEDULES = 'Every mark on a plan is in its schedule, and the other way round';
  const pairs = [
    ...(has('plans') && has('schedules') ? [{ on: marked('A', /^[DW]\d+$/), in: first(/^[DW]\d+$/) }] : []),
    ...(has('plumbing') ? [{ on: marked('P', /^P\d+$/), in: first(/^P\d+$/) }] : []),
    ...(has('hvac') ? [{ on: marked('M', AIR), in: first(AIR) }] : []),
  ];
  if (pairs.length)
    say(
      'schedules', SCHEDULES,
      pairs.flatMap((q) => [...[...q.on].filter((m) => !q.in.has(m)).map((m) => `${m} is on a plan and in no schedule`), ...[...q.in].filter((m) => !q.on.has(m)).map((m) => `${m} is in a schedule and on no plan`)]),
      `${pairs.reduce((a, q) => a + q.on.size, 0)} marks compared`,
    );
  else skip('schedules', SCHEDULES, 'This set has no schedules');
  const SUMS = 'The amounts of the cost list add up';
  if (has('costs')) {
    const money = (w: PdfWord) => (/^\$[\d,]+\.\d\d$/.test(w.text) ? Math.round(Number(w.text.replace(/[$,]/g, '')) * 100) : null);
    const wrong: string[] = [];
    let [sum, lines] = [0, 0];
    let total: number | null = null;
    const from = rows.findIndex(({ row }) => row.length === 1 && row[0]!.text === 'Cost by item' && row[0]!.size > 10.5);
    for (const { n, row } of from < 0 ? [] : rows.slice(from)) {
      const cash = row.flatMap((w, i) => (money(w) === null ? [] : [{ i, cents: money(w)! }]));
      if (row[0]!.text === 'Total' && cash.length === 1) {
        total = cash[0]!.cents;
        break;
      }
      if (cash.length !== 2) continue;
      const [rate, amount] = [cash[0]!, cash[1]!];
      sum += amount.cents;
      lines++;
      const quantity = Number(row[rate.i - 2]?.text.replace(/,/g, ''));
      // the quantity is printed to a tenth, the amount comes from the full one
      if (!(Math.abs(quantity * rate.cents - amount.cents) <= rate.cents * 0.051 + 1)) wrong.push(`Page ${n}: ${short(row[rate.i - 3]?.text ?? '')}, ${row[rate.i - 2]?.text} at ${row[rate.i]!.text} is not ${row[amount.i]!.text}`);
    }
    if (total === null) skip('sums', SUMS, 'The list of cost by item was not found');
    else say('sums', SUMS, [...wrong, ...(Math.abs(sum - total) > lines ? [`The lines come to $${(sum / 100).toFixed(2)}, the total says $${(total / 100).toFixed(2)}`] : [])], `${lines} lines`);
  } else skip('sums', SUMS, 'This set has no cost pages');
  if (facts.parts.includes('costs')) {
    const cents = planCost(d).totalCents;
    const exact = `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const totals = texts.flatMap(({ p, n }) => p.words.filter((w) => w.text === 'Total estimated cost').map((w) => ({ n, row: p.words.filter((q) => q !== w && Math.abs(q.y - w.y) < 1).map((q) => q.text) })));
    const front = cover.p.words.find((_, i) => cover.p.words[i - 1]?.text === 'Estimated cost')?.text;
    say(
      'cost', 'The cost is the same everywhere, and that of the design',
      [...(totals.length ? totals.filter((t) => !t.row.includes(exact)).map((t) => `Page ${t.n} has another total: ${t.row.join(', ')}`) : ['No total was found']), ...(front && !front.startsWith(about(cents)) ? [`The cover says ${short(front)}, the estimate is ${about(cents)}`] : [])],
      `${exact} in ${totals.length} ${totals.length === 1 ? 'table' : 'tables'}`,
    );
  } else skip('cost', 'The cost is the same everywhere, and that of the design', 'This set has no cost pages');
  return { pages: N, sheets: sheets.length, measured, points };
}

/** a drawing that takes less than this of both the width and the height is lost on its sheet */
const LEAST_USE = 0.6;
/** the smallest lettering, points: on sheets, that may be printed at half size, and on pages of text */
const LEAST_SHEET_PT = 5;
/** paper of letter size, when that is chosen, holds no more */
const LEAST_LETTER_PT = 4.2;
/** the plan an enlarged sheet belongs to: A-501 to A-101, A-601 to A-102 */
const parentOf = (no: string) => `${no.split('-')[0]}-1${String(Number(no.split('-')[1]![0]) - 4).padStart(2, '0')}`;
const LEAST_TEXT_PT = 5.9;
/** What is drawn inside the frame of a sheet, above its title block, and how much of it that fills. */
function drawingOf(p: PdfPage): { body: PdfWord[]; wide: number; high: number; out: number } {
  // the frame is the largest rectangle; the title block ends at the highest line over its whole width near the foot
  const long = p.lines.filter((l) => Math.abs(l.y1 - l.y2) < 0.1 && Math.abs(l.x1 - l.x2) > p.width * 0.9);
  const ys = long.map((l) => l.y1).sort((a, b) => a - b);
  const top = ys.at(-1) ?? p.height;
  const foot = ys.filter((v) => v < Math.min(p.height * 0.35, 40 * PT + ys[0]!)).at(-1) ?? 0;
  const left = Math.min(...long.flatMap((l) => [l.x1, l.x2]));
  const right = Math.max(...long.flatMap((l) => [l.x1, l.x2]));
  const e = 0.6;
  const frame = (l: PdfLine) => (Math.abs(l.x1 - l.x2) < 0.1 && (Math.abs(l.x1 - left) < e || Math.abs(l.x1 - right) < e)) || long.includes(l);
  const lines = p.lines.filter((l) => !frame(l) && Math.max(l.y1, l.y2) > foot + e);
  const inside = (l: PdfLine) => Math.min(l.x1, l.x2) >= left - e && Math.max(l.x1, l.x2) <= right + e && Math.min(l.y1, l.y2) >= foot - e && Math.max(l.y1, l.y2) <= top + e;
  const kept = lines.filter(inside);
  const body = p.words.filter((w) => w.y > foot);
  const b = body.map(boxOf);
  const xs = [...kept.flatMap((l) => [l.x1, l.x2]), ...b.flatMap((q) => [q.minX, q.maxX])];
  const vs = [...kept.flatMap((l) => [l.y1, l.y2]), ...b.flatMap((q) => [q.minY, q.maxY])];
  if (!xs.length) return { body, wide: 0, high: 0, out: 0 };
  return { body, wide: (xs.reduce((a, v) => Math.max(a, v), -Infinity) - xs.reduce((a, v) => Math.min(a, v), Infinity)) / (right - left), high: (vs.reduce((a, v) => Math.max(a, v), -Infinity) - vs.reduce((a, v) => Math.min(a, v), Infinity)) / (top - foot), out: lines.length - kept.length };
}
/** marks of units and grilles on the heating and cooling plans */
const AIR = /^(?:AHU|(?:AH|HP|RH|EF|SA|RA|DV)\d+)$/;
/** the words of a page in lines, from the top, each from left to right */
function rowsOf(p: PdfPage): PdfWord[][] {
  const out: PdfWord[][] = [];
  for (const w of [...p.words].filter((q) => q.text.trim() && q.y > FOOT).sort((a, b) => b.y - a.y)) {
    const last = out.at(-1);
    if (last && Math.abs(last[0]!.y - w.y) < 1) last.push(w);
    else out.push([w]);
  }
  return out.map((r) => r.sort((a, b) => a.x - b.x));
}
const area = (b: Box) => (b.maxX - b.minX) * (b.maxY - b.minY);
const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
/** letters the font does not have are replaced in the file */
const same = (a: string, b: string) => a.replace(/[^\w]/g, '') === b.replace(/[^\w]/g, '');

/**
 * How long the piece of a dimension string is that some words stand at the middle of, points on the paper: between
 * two of its slanted ticks. null when they stand at no such piece (the size of a room, of a door).
 */
function pieceAt(w: PdfWord, lines: readonly PdfLine[], ticks: readonly { x: number; y: number }[]): number | null {
  const upright = Math.abs(w.angle) === 90;
  const b = boxOf(w);
  const mid = upright ? (b.minY + b.maxY) / 2 : (b.minX + b.maxX) / 2;
  const level = upright ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2;
  let best: { far: number; long: number } | null = null;
  for (const l of lines) {
    if (upright ? Math.abs(l.x1 - l.x2) > 0.05 : Math.abs(l.y1 - l.y2) > 0.05) continue;
    const [p, q, at] = upright ? [l.y1, l.y2, l.x1] : [l.x1, l.x2, l.y1];
    const [lo, hi] = [Math.min(p, q), Math.max(p, q)];
    const far = Math.abs(at - level);
    if (far > w.size * 1.6 || (best && far >= best.far) || mid < lo || mid > hi) continue;
    const on = ticks.filter((t) => Math.abs((upright ? t.x : t.y) - at) < 0.3 && (upright ? t.y : t.x) > lo - 0.3 && (upright ? t.y : t.x) < hi + 0.3).map((t) => (upright ? t.y : t.x)).sort((x, y) => x - y);
    const i = on.findIndex((v) => v > mid);
    if (i > 0 && Math.abs((on[i]! + on[i - 1]!) / 2 - mid) < 1) best = { far, long: on[i]! - on[i - 1]! };
  }
  return best && best.long;
}
/** the middles of the short slanted strokes that end each piece of a dimension string */
const ticksOf = (lines: readonly PdfLine[]) =>
  lines.flatMap((l) => {
    const [w, h] = [Math.abs(l.x1 - l.x2), Math.abs(l.y1 - l.y2)];
    return w > 2 && w < 12 && Math.abs(w - h) < 0.1 ? [{ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 }] : [];
  });
