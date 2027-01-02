/**
 * What the building department and the designer have said about the project (cost directive, section 71), recorded by a
 * person from their papers. The program sets none of it, and a design that changes afterwards is no longer the one it was for.
 */
import * as z from 'zod/mini';
import { REVIEW_GROUP_IDS, reviewBasis } from './reviews.js';
import { fingerprint } from './structure.js';
import type { Design } from './types.js';

export const PERMIT_STEPS = {
  submitted: 'Application handed in',
  granted: 'Permit granted',
  issued: 'Construction documents issued',
} as const;
export type PermitStep = keyof typeof PERMIT_STEPS;
export const PERMIT_STEP_IDS = Object.keys(PERMIT_STEPS) as PermitStep[];
export interface PermitRecord {
  step: PermitStep;
  /** YYYY-MM-DD, as on the paper */
  date: string;
  /** the department, or the licensed designer who issued the documents */
  by: string;
  /** number of the application, the permit or the set */
  number?: string;
  /** of the design it was recorded for */
  fingerprint: string;
}
export const permitSchema = z.object({
  step: z.enum(PERMIT_STEP_IDS as [PermitStep, ...PermitStep[]]),
  date: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')),
  by: z.string().check(z.minLength(1), z.maxLength(120)),
  number: z.optional(z.string().check(z.minLength(1), z.maxLength(60))),
  fingerprint: z.string().check(z.minLength(1), z.maxLength(64)),
});
/** From a file: one record for each step; what cannot be read is counted and left out. */
export function parsePermits(v: unknown): { permits: PermitRecord[]; bad: number } {
  if (!Array.isArray(v)) return { permits: [], bad: 1 };
  const out = new Map<PermitStep, PermitRecord>();
  for (const x of v.slice(0, 20)) { const r = permitSchema.safeParse(x); if (r.success) out.set(r.data.step, r.data as PermitRecord); }
  return { permits: PERMIT_STEP_IDS.flatMap((s) => out.get(s) ?? []), bad: v.length - out.size };
}
/** All that any discipline looks at; names, notes and prices are not in it. */
export const permitBasis = (d: Design): string => fingerprint(REVIEW_GROUP_IDS.map((g) => reviewBasis(d, g)));
export const permitCurrent = (d: Design, p: PermitRecord): boolean => p.fingerprint === permitBasis(d);
