/**
 * Takeoff settings carried in the design file (T1): parameter overrides, which assembly is used
 * for each slot (project-wide or per item), and custom assemblies.
 *
 * The assembly SHAPE is defined here so the file validates offline; formulas are checked by the
 * engine's formula language (packages/engine/src/takeoff2/expr.ts) when the design is computed.
 */
import * as z from 'zod/mini';

export const TAKEOFF_UNITS = ['ea', 'lf', 'sf', 'bf', 'cy', 'cf', 'gal', 'lb', 'sq', 'hr'] as const;
export type TakeoffUnit = (typeof TAKEOFF_UNITS)[number];
export const CONFIDENCES = ['measured', 'derived', 'preliminary-engineering', 'engineer-specified', 'allowance'] as const;
export type Confidence = (typeof CONFIDENCES)[number];
export const SUBJECT_KINDS = ['container', 'wall', 'opening', 'join', 'outdoor', 'room', 'furniture', 'cut', 'member', 'connection', 'seal', 'protection', 'roof', 'foundation'] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export interface ParamDef {
  /** null = a specification that must be supplied (records that need it are gaps until it is) */
  value: number | null;
  unit: string;
  label: string;
  source: string;
}
export interface Engineering {
  reason: string;
  checklistItem: string;
}
export interface AssemblyLine {
  item: string;
  label: string;
  unit: TakeoffUnit;
  formula?: string;
  gap?: string;
  waste?: string;
  rounding: 'none' | 'ceil';
  confidence: Confidence;
  when?: string;
  engineering?: Engineering;
  assumptions?: string[];
  trade: string;
  csi: string;
}
export interface Assembly {
  id: string;
  version: number;
  label: string;
  subject: SubjectKind;
  /** the slot this assembly fills (e.g. 'wall.interior'); several assemblies may fill one slot */
  slot: string;
  params: Record<string, ParamDef>;
  lines: AssemblyLine[];
  /** set on user-defined assemblies */
  custom?: { createdAt: string; basedOn?: string; notes?: string };
}

export interface TakeoffSettings {
  /** assembly id → parameter → value (project-specific override of the default) */
  overrides?: Record<string, Record<string, number>>;
  /** slot → assembly id used for the whole project */
  slots?: Record<string, string>;
  /** entity id → slot → assembly id (overrides the project choice for one item) */
  entities?: Record<string, Record<string, string>>;
  /** custom assemblies used by this design (copied in, so the file stays self-contained) */
  custom?: Record<string, Assembly>;
}

const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
const KEY = /^[a-z0-9][a-z0-9.-]{0,80}$/;
const str = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const name = z.string().check(z.regex(NAME, 'letters, digits and _ (starting with a letter)'));
const key = z.string().check(z.regex(KEY, 'lower-case letters, digits, . and -'));
const num = z.number().check(z.gte(0), z.lte(1e9));

export const paramDefSchema = z.object({ value: z.nullable(num), unit: str(30), label: str(200), source: str(500) });
export const assemblyLineSchema = z.object({
  item: z.string().check(z.regex(/^[a-z0-9][a-z0-9.\-{}]{0,80}$/, 'item key: lower-case letters, digits, . and -')),
  label: str(200),
  unit: z.enum(TAKEOFF_UNITS),
  formula: z.optional(str(500)),
  gap: z.optional(str(500)),
  waste: z.optional(name),
  rounding: z.enum(['none', 'ceil']),
  confidence: z.enum(CONFIDENCES),
  when: z.optional(str(500)),
  engineering: z.optional(z.object({ reason: str(500), checklistItem: str(200) })),
  assumptions: z.optional(z.array(str(500)).check(z.maxLength(10))),
  trade: str(60),
  csi: z.string().check(z.maxLength(20)),
});
export const assemblySchema = z
  .object({
    id: key,
    version: z.number().check(z.int(), z.gte(1), z.lte(100000)),
    label: str(200),
    subject: z.enum(SUBJECT_KINDS),
    slot: key,
    params: z.record(name, paramDefSchema),
    lines: z.array(assemblyLineSchema).check(z.minLength(1), z.maxLength(60)),
    custom: z.optional(z.object({ createdAt: str(40), basedOn: z.optional(z.string().check(z.maxLength(100))), notes: z.optional(z.string().check(z.maxLength(2000))) })),
  })
  .check(
    z.refine((a) => Object.keys(a.params).length <= 60, 'too many parameters (60 at most)'),
    z.refine((a) => a.lines.every((l) => !!l.formula !== !!l.gap), 'every line needs either a formula or a gap'),
    z.refine((a) => a.lines.every((l) => !l.waste || l.waste in a.params), 'a waste factor must name one of the assembly’s parameters'),
    z.refine((a) => a.lines.every((l) => l.confidence !== 'preliminary-engineering' || !!l.engineering), 'an engineering line needs its reason and checklist item'),
  );

export const takeoffSettingsSchema = z.object({
  overrides: z.optional(z.record(key, z.record(name, num))),
  slots: z.optional(z.record(key, key)),
  entities: z.optional(z.record(z.string().check(z.maxLength(64)), z.record(key, key))),
  custom: z.optional(z.record(key, assemblySchema)),
});
