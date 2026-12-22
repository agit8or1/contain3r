/**
 * The owner's marks on the construction checklist (construction estimating directive §17). The tasks
 * themselves are worked out from the design (packages/engine/src/checklist.ts); a mark is only a
 * record that the owner ticked one, never an approval.
 */
import * as z from 'zod/mini';

export interface ChecklistMark {
  state?: 'done' | 'not-needed';
  /** ISO time of the state */
  at?: string;
  note?: string;
}
export const CHECKLIST_LIMITS = { marks: 200, note: 500 } as const;

export const checklistMarkSchema = z.object({
  state: z.optional(z.enum(['done', 'not-needed'])),
  at: z.optional(z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/))),
  note: z.optional(z.string().check(z.minLength(1), z.maxLength(CHECKLIST_LIMITS.note))),
});
export const CHECKLIST_KEY = /^[a-z][a-z0-9-]{1,39}$/;
