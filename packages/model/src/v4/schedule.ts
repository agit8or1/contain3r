/** What the owner knows about the time the work takes (cost directive, section 61). Never changes a quantity or a price. */
import * as z from 'zod/mini';
import { CHECKLIST_KEY } from './checklist.js';

export interface TaskTime {
  /** days of work */
  days?: number;
  /** calendar days of waiting before the work of this task can begin: an answer, a delivery, concrete getting hard */
  wait?: number;
}
export interface BuildSchedule {
  /** who leads the work */
  by?: 'contractor' | 'owner';
  /** YYYY-MM-DD, when the first open task begins */
  start?: string;
  people?: number;
  /** days of work in a week */
  week?: number;
  tasks?: Record<string, TaskTime>;
}
export const SCHEDULE_LIMITS = { people: 50, days: 1000, tasks: 200 } as const;
const days = z.optional(z.number().check(z.gte(0), z.lte(SCHEDULE_LIMITS.days)));
export const taskTimeSchema = z.object({ days, wait: days });
export const scheduleSchema = z.object({
  by: z.optional(z.enum(['contractor', 'owner'])),
  start: z.optional(z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD'), z.refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'no such day'))),
  people: z.optional(z.int().check(z.gte(1), z.lte(SCHEDULE_LIMITS.people))),
  week: z.optional(z.int().check(z.gte(1), z.lte(7))),
  tasks: z.optional(z.record(z.string().check(z.regex(CHECKLIST_KEY)), taskTimeSchema)),
});
