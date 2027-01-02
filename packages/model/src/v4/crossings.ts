/**
 * What is settled for a place where a service passes the steel or the floor (cost directive, section 60). The places
 * themselves are worked out from the design (packages/engine/src/passage-register.ts); this is the owner's record of what
 * the trades and the engineer said. It is no approval, adds no hole and no price.
 */
import * as z from 'zod/mini';

export const CROSSING_STATES = { open: 'Open', planned: 'Planned by the trade', agreed: 'Agreed by the engineer', made: 'Made and closed', inspected: 'Looked at, photographed' } as const;
export type CrossingState = keyof typeof CROSSING_STATES;
export const CROSSING_TEXTS = { sleeve: 'Sleeve or frame', water: 'Kept out: water', air: 'Kept out: air', rust: 'Cut edge against rust', fire: 'Fire protection' } as const;
export type CrossingText = keyof typeof CROSSING_TEXTS;
export interface CrossingEntry {
  /** diameter of the hole, in */
  holeIn?: number;
  sleeve?: string;
  water?: string;
  air?: string;
  rust?: string;
  fire?: string;
  state?: CrossingState;
  /** who said so, and when (YYYY-MM-DD) */
  by?: string;
  date?: string;
  /** the same name for crossings that go through one hole */
  hole?: string;
  /** where it was when its state was entered */
  place?: string;
}
export const MAX_CROSSINGS = 500;
export const CROSSING_KEY = /^[a-z]{1,20}(:[\w-]{1,80})?$/;
const text = (n: number) => z.optional(z.string().check(z.minLength(1), z.maxLength(n)));
export const crossingSchema = z.object({
  holeIn: z.optional(z.number().check(z.gt(0), z.lte(48))),
  sleeve: text(120), water: text(120), air: text(120), rust: text(120), fire: text(120),
  state: z.optional(z.enum(Object.keys(CROSSING_STATES) as [CrossingState, ...CrossingState[]])),
  by: text(120),
  date: z.optional(z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD'))),
  hole: text(20), place: text(80),
});
/** From a file: what cannot be read is counted and left out. */
export function parseCrossings(v: unknown): { crossings: Record<string, CrossingEntry>; bad: number } {
  const crossings: Record<string, CrossingEntry> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { crossings, bad: 1 };
  const all = Object.entries(v);
  for (const [k, x] of all.slice(0, MAX_CROSSINGS)) { const r = crossingSchema.safeParse(x); if (r.success && CROSSING_KEY.test(k)) crossings[k] = r.data as CrossingEntry; }
  return { crossings, bad: all.length - Object.keys(crossings).length };
}
