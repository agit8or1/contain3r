/**
 * The quality gate of the templates (directive R2 2026-12-27, section 30): one template through all fifteen
 * steps, from making it to its PDF. Run by scripts/template-gate.mjs, which writes docs/TEMPLATE-QUALITY.md.
 * What stays open on purpose (a professional's design, what only the owner or the site can say) is counted and
 * named, never passed as solved.
 */
import { isDeepStrictEqual } from 'node:util';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { drawingFaults, planSheet, sheetToSvg, type Sheet } from '@contain3r/render2d';
import { entityParts, partsContext } from '@contain3r/render3d';
import { buildPlans, finishHome, findings, planCost, type Finding, type ReportDoc } from '../src/index.js';
import { mayStay } from './may-stay.js';
import { misdeeds } from './misdeeds.js';
import type { Template } from './templates.js';

export const STEPS = ['Made', 'Rooms', 'Geometry', 'Furniture', 'Ways through', 'Utilities', 'Auto-Correct', 'Again', 'Saved and read', '2D', '3D', 'PDF', 'Materials', 'Costs', 'Whole check'] as const;
export type Step = (typeof STEPS)[number];
export interface GateResult {
  id: string;
  label: string;
  /** what went wrong, by step; a step that is not in here passed */
  failed: Partial<Record<Step, string[]>>;
  corrected: number;
  /** avoidable problems before the shared step finished the home, and after it */
  before: number;
  after: number;
  /** open on purpose: rules that may stay, and what needs a professional or an answer */
  open: { professional: number; missing: number; mayStay: string[] };
  parts: number;
  sheets: number;
  pdfKiB: number;
  ms: number;
}
const HARD: ReadonlySet<string> = new Set(['critical', 'warning', 'missing']);
const OF: readonly (readonly [Step, readonly Finding['category'][]])[] = [
  ['Geometry', ['layout', 'openings']],
  ['Furniture', ['furniture', 'fixtures', 'rooms']],
  ['Ways through', ['access']],
  ['Utilities', ['electrical', 'plumbing', 'hvac', 'service', 'trades']],
];
const NOT_WORDS = /undefined|NaN|\[object/;

/** the page's own writer (apps/web/src/reportPdf.ts), which the script brings along */
export type PdfWriter = (doc: ReportDoc, figures: ReadonlyMap<string, { kind: 'sheet'; sheet: Sheet }>) => Promise<Blob>;

export async function gate(t: Template, write?: PdfWriter): Promise<GateResult> {
  const began = performance.now();
  const failed: GateResult['failed'] = {};
  const fail = (s: Step, ...why: string[]) => { if (why.length) (failed[s] ??= []).push(...why.slice(0, 5)); };
  const r: GateResult = { id: t.id, label: t.label, failed, corrected: 0, before: 0, after: 0, open: { professional: 0, missing: 0, mayStay: [] }, parts: 0, sheets: 0, pdfKiB: 0, ms: 0 };
  /** a step that throws has failed, and the others still run where they can */
  const step = async <T>(s: Step, f: () => T | Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { fail(s, `stopped: ${(e as Error).message}`); return null; } };

  const home = await step('Made', () => {
    const raw = t.make();
    const h = finishHome(raw, t.systems);
    r.before = findings(raw).filter((x) => HARD.has(x.severity)).length;
    r.corrected = h.corrected.length;
    return h;
  });
  if (home) {
    const d: Design = home.design;
    const name = t.id.replace(/^\w+:/, '');
    const stays = (x: Finding) => mayStay(name, x);
    await step('Rooms', () => {
      const s = designSnapshot(d);
      if (!s.rooms.length) fail('Rooms', 'no rooms were found');
      for (const x of s.rooms) if (!(x.room.areaMm2 > 0)) fail('Rooms', `${x.name} has no floor`);
      const boxes = new Set(s.rooms.flatMap((x) => x.room.containerIds));
      for (const e of Object.values(d.entities)) if (e.kind === 'container' && !boxes.has(e.id)) fail('Rooms', `${e.id} is in no room`);
    });
    for (const [s, cs] of OF) fail(s, ...home.left.filter((x) => cs.includes(x.category) && !stays(x)).map((x) => x.text));
    r.after = home.left.filter((x) => !stays(x)).length;

    // Auto-Correct as the owner would run it, on the finished home: nothing lost, nothing endless, nothing left to do twice
    for (const m of (await step('Auto-Correct', () => misdeeds(d, true))) ?? []) fail(/second run|another result/.test(m) ? 'Again' : /read/.test(m) ? 'Saved and read' : 'Auto-Correct', m);
    await step('Saved and read', () => {
      const v = validateDesign(JSON.parse(JSON.stringify(d)));
      if (!v.ok) fail('Saved and read', 'the saved home cannot be read');
      else if (v.issues.length) fail('Saved and read', ...v.issues.map((i) => JSON.stringify(i)));
      else if (!isDeepStrictEqual(v.design.entities, JSON.parse(JSON.stringify(d.entities)))) fail('Saved and read', 'reading changes it');
    });
    await step('2D', () => {
      for (const l of d.levels) {
        const sheet = planSheet(d, l.id);
        fail('2D', ...drawingFaults(l.name, sheet));
        if (NOT_WORDS.test(sheetToSvg(sheet))) fail('2D', `${l.name}: a value is missing in the drawing`);
      }
    });
    await step('3D', () => {
      const ctx = partsContext(d);
      for (const e of Object.values(d.entities)) {
        if (e.kind === 'join') continue;
        const parts = entityParts(d, e, 2896, ctx);
        r.parts += parts.length;
        const numbers = (v: unknown): boolean => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every(numbers) : true);
        if (!parts.every(numbers)) fail('3D', `${e.id}: a part without a size or place`);
        if (e.kind === 'container' && !parts.length) fail('3D', `${e.id} is not drawn`);
      }
    });
    const takeoff = await step('Materials', () => {
      const q = computeTakeoffV2(d);
      if (!q.records.length) fail('Materials', 'nothing was counted');
      if (NOT_WORDS.test(JSON.stringify(q.records))) fail('Materials', 'a value is missing');
      return q;
    });
    await step('Costs', () => {
      const c = planCost(d);
      if (!(c.totalCents > 0) || !(c.lowCents <= c.totalCents && c.totalCents <= c.highCents)) fail('Costs', 'the sum is not between its low and high');
      // what is left out of the sum is named, never counted as nothing
      if (!c.excluded.length) fail('Costs', 'nothing is named as left out');
    });
    if (takeoff) {
      await step('PDF', async () => {
        const p = buildPlans({ project: { name: d.name, revision: 1, appVersion: 'gate' }, at: new Date(0), doc: d, takeoff, rooms: detectRooms(d, detectSpaces(d)).rooms });
        r.sheets = p.sheets.size;
        for (const [ref, s] of p.sheets) if (NOT_WORDS.test(sheetToSvg(s))) fail('PDF', `${ref}: a value is missing in the drawing`);
        if (!write) return fail('PDF', 'no writer was given');
        const pdf = new Uint8Array(await (await write(p.doc, new Map([...p.sheets].map(([k, sheet]) => [k, { kind: 'sheet' as const, sheet }])))).arrayBuffer());
        r.pdfKiB = Math.round(pdf.length / 1024);
        const ends = (at: number, n: number) => new TextDecoder('latin1').decode(pdf.slice(at, at + n));
        if (ends(0, 5) !== '%PDF-' || !ends(pdf.length - 32, 32).includes('%%EOF')) fail('PDF', 'the file is not a whole PDF');
      });
      await step('Whole check', () => {
        const all = findings(d, { takeoff });
        r.open = { professional: all.filter((x) => x.severity === 'professional').length, missing: all.filter((x) => x.severity === 'missing').length, mayStay: [...new Set([...home.left, ...all.filter((x) => x.severity === 'critical')].filter(stays).map((x) => x.rule))].sort() };
        fail('Whole check', ...all.filter((x) => x.severity === 'critical' && !stays(x)).map((x) => x.text));
        // a drawing alone never answers what an engineer has to
        if (!r.open.professional) fail('Whole check', 'nothing is left to a professional: that cannot be');
      });
    }
  }
  r.ms = Math.round(performance.now() - began);
  return r;
}
