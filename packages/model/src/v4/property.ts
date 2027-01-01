/**
 * The lot as a person drew it or took it from a survey (cost directive, section 37): its corners, the setbacks, and what
 * stands or runs there. East and north of a point of the survey, in mm. Every entry says where it is from; nothing is
 * looked up, and nothing here says that a lot can be built on.
 */
import * as z from 'zod/mini';
import { CONDITION_SOURCES, type ConditionSource } from './conditions.js';

export interface LotPt { e: number; n: number }
export const LOT_EDGES = ['front', 'rear', 'side', 'street'] as const;
export type LotEdge = (typeof LOT_EDGES)[number];
export const LOT_EDGE_LABELS: Readonly<Record<LotEdge, string>> = { front: 'Front, at the road', rear: 'Rear', side: 'Side', street: 'Side, at a second road' };
export const LOT_THINGS = {
  structure: { label: 'Building that stays', blocks: true },
  tree: { label: 'Tree to keep', blocks: true },
  easement: { label: 'Easement', blocks: true },
  septic: { label: 'Septic tank or field', blocks: true },
  well: { label: 'Well', blocks: true },
  protected: { label: 'Protected ground or water', blocks: true },
  flood: { label: 'Flood area', blocks: false },
  driveway: { label: 'Driveway', blocks: false },
  utility: { label: 'Utility connection', blocks: false },
  crane: { label: 'Place for the crane', blocks: false },
  truck: { label: 'Place for the truck', blocks: false },
  staging: { label: 'Place to set containers down', blocks: false },
  elevation: { label: 'Ground height', blocks: false },
} as const;
export type LotThingKind = keyof typeof LOT_THINGS;
export interface LotThing {
  id: string;
  kind: LotThingKind;
  note?: string;
  at: LotPt;
  /** east-west and north-south; without them a point */
  widthMm?: number;
  depthMm?: number;
  /** to keep free round it */
  awayMm?: number;
  /** ground height, mm above the datum of the survey */
  heightMm?: number;
  source: ConditionSource;
}
export interface Property {
  corners: LotPt[];
  /** what lies along each side: side i runs from corner i to the next */
  edges: LotEdge[];
  source: ConditionSource;
  reference?: string;
  /** where the datum of the plan (its 0, 0) stands */
  home: LotPt;
  setbacks?: Partial<Record<LotEdge, number>>;
  setbackSource?: ConditionSource;
  maxCoverPct?: number;
  maxHeightMm?: number;
  limitSource?: ConditionSource;
  things: LotThing[];
}

const mm = z.number().check(z.gte(-1e8), z.lte(1e8));
const len = z.number().check(z.gt(0), z.lte(1e7));
const src = z.enum(CONDITION_SOURCES);
const pt = z.object({ e: mm, n: mm });
export const propertySchema = z
  .object({
    corners: z.array(pt).check(z.minLength(3), z.maxLength(100)),
    edges: z.array(z.enum(LOT_EDGES)),
    source: src,
    reference: z.optional(z.string().check(z.minLength(1), z.maxLength(300))),
    home: pt,
    setbacks: z.optional(z.partialRecord(z.enum(LOT_EDGES), z.number().check(z.gte(0), z.lte(1e6)))),
    setbackSource: z.optional(src),
    maxCoverPct: z.optional(z.number().check(z.gt(0), z.lte(100))),
    maxHeightMm: z.optional(len),
    limitSource: z.optional(src),
    things: z.array(z.object({ id: z.string().check(z.minLength(1), z.maxLength(64)), kind: z.enum(Object.keys(LOT_THINGS) as [LotThingKind, ...LotThingKind[]]), note: z.optional(z.string().check(z.maxLength(200))), at: pt, widthMm: z.optional(len), depthMm: z.optional(len), awayMm: z.optional(z.number().check(z.gte(0), z.lte(1e6))), heightMm: z.optional(mm), source: src })).check(z.maxLength(200)),
  })
  .check(z.refine((p) => p.edges.length === p.corners.length, 'every side needs its kind'), z.refine((p) => !lotCrosses(p.corners), 'the sides of the lot cross each other'), z.refine((p) => lotArea(p.corners) > 1e6, 'the corners enclose no ground'));

/** mm² */
export const lotArea = (c: readonly LotPt[]): number => Math.abs(c.reduce((t, p, i) => { const q = c[(i + 1) % c.length]!; return t + p.e * q.n - q.e * p.n; }, 0)) / 2;
const turn = (a: LotPt, b: LotPt, c: LotPt) => Math.sign((b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e));
/** sides that do not meet at a corner and cut each other */
export function lotCrosses(c: readonly LotPt[]): boolean {
  for (let i = 0; i < c.length; i++)
    for (let j = i + 2; j < c.length; j++) {
      if (i === 0 && j === c.length - 1) continue;
      const [a, b, p, q] = [c[i]!, c[i + 1]!, c[j]!, c[(j + 1) % c.length]!];
      if (turn(a, b, p) * turn(a, b, q) < 0 && turn(p, q, a) * turn(p, q, b) < 0) return true;
    }
  return false;
}

export interface SurveyText { corners: LotPt[]; /** calls only: how far the last one ends from the start, mm */ closesMm: number | null }
const CALL = /^\s*([NS])\s*(\d+(?:\.\d+)?)\s*(?:°|deg|d|-|\s)?\s*(?:(\d+(?:\.\d+)?)\s*(?:'|′|m|-|\s)\s*)?(?:(\d+(?:\.\d+)?)\s*(?:"|″|s)?\s*)?([EW])[\s,;]+(\d+(?:\.\d+)?)/i;
/**
 * Corners from text, one in a line: “east, north” or the calls of a deed, such as N 45°30'15" E 120.50.
 * Calls start at 0, 0; when they end within 1% of their length from there, that is the way a survey closes.
 */
export function readSurvey(text: string, unit: 'ft' | 'm'): { ok: true; value: SurveyText } | { ok: false; error: string } {
  const k = unit === 'm' ? 1000 : 304.8;
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const corners: LotPt[] = [];
  let way = 0;
  let calls = 0;
  for (const [i, s] of lines.entries()) {
    const c = CALL.exec(s);
    if (c) {
      const [deg, min, sec] = [Number(c[2]), Number(c[3] ?? 0), Number(c[4] ?? 0)];
      if (deg > 90 || min >= 60 || sec >= 60) return { ok: false, error: `Line ${i + 1}: a bearing goes from 0 to 90 degrees.` };
      if (corners.length && !calls) return { ok: false, error: `Line ${i + 1}: give either points or bearings, not both.` };
      const a = ((deg + min / 60 + sec / 3600) * Math.PI) / 180;
      const d = Number(c[6]) * k;
      const from = corners.at(-1) ?? { e: 0, n: 0 };
      if (!corners.length) corners.push(from);
      corners.push({ e: from.e + Math.sin(a) * d * (/w/i.test(c[5]!) ? -1 : 1), n: from.n + Math.cos(a) * d * (/s/i.test(c[1]!) ? -1 : 1) });
      way += d;
      calls++;
      continue;
    }
    const p = /^(-?\d+(?:\.\d+)?)\s*[,;\t ]\s*(-?\d+(?:\.\d+)?)$/.exec(s);
    if (!p) {
      if (i === 0 && !/\d/.test(s)) continue; // a heading
      return { ok: false, error: `Line ${i + 1} could not be read: “${s.slice(0, 60)}”.` };
    }
    if (calls) return { ok: false, error: `Line ${i + 1}: give either points or bearings, not both.` };
    corners.push({ e: Number(p[1]) * k, n: Number(p[2]) * k });
  }
  let closesMm: number | null = null;
  const end = corners.at(-1);
  const gap = end ? Math.hypot(end.e - corners[0]!.e, end.n - corners[0]!.n) : 0;
  if (calls) {
    closesMm = gap;
    if (gap > way * 0.01) return { ok: false, error: `The calls end ${(gap / k).toFixed(2)} ${unit} from where they start: one is missing or misread.` };
    corners.pop();
  } else if (gap < 1) corners.pop();
  if (corners.length < 3) return { ok: false, error: 'A lot has at least three corners.' };
  if (lotCrosses(corners)) return { ok: false, error: 'The sides cross each other: check the order of the corners.' };
  return { ok: true, value: { corners, closesMm } };
}

export function parseProperty(raw: unknown): { ok: true; value: Property } | { ok: false; error: string } {
  const r = propertySchema.safeParse(raw);
  return r.success ? { ok: true, value: r.data as Property } : { ok: false, error: r.error.issues.map((i) => i.message).join('; ') };
}
