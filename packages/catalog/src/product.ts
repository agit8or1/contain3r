/**
 * Product records. Every specification, certification and coverage value is a CLAIM with its own
 * verification (source + level). Names and descriptions are display text only (ADR 0017).
 */
import { z } from 'zod/mini';
import { isCategoryPath } from './categories.js';
import { SPEC_KEYS, isSpecKey } from './spec-keys.js';
import { verificationSchema } from './source.js';
import { UNITS, quantitySchema, unitSchema, type Unit } from './units.js';

/** GTIN-8/12/13/14 with a valid GS1 mod-10 check digit. */
export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  let sum = 0;
  // weights 3,1,3,1… from the right, excluding the check digit
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i]! * w;
  return (10 - (sum % 10)) % 10 === check;
}
/** GTINs compare as 14 digits (a UPC-A 012345678905 is GTIN-14 00012345678905). */
export const gtin14 = (code: string): string => code.padStart(14, '0');

export const specClaimSchema = z
  .object({
    key: z.string().check(z.minLength(1), z.maxLength(64)),
    value: z.union([z.number(), z.string().check(z.maxLength(500)), z.boolean()]),
    unit: z.optional(unitSchema),
    note: z.optional(z.string().check(z.maxLength(500))),
    verification: verificationSchema,
  })
  .check(
    z.superRefine((c, ctx) => {
    if (!isSpecKey(c.key)) return; // free-form keys: kept as text, never used for decisions
    const def = SPEC_KEYS[c.key];
    if (typeof c.value !== def.type) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' must be a ${def.type}` });
    if ('dimension' in def) {
      if (!c.unit) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' needs a unit` });
      else if (UNITS[c.unit].dimension !== def.dimension) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' needs a ${def.dimension} unit, not '${c.unit}'` });
    } else if (c.unit) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' takes no unit` });
  }),
  );
export type SpecClaim = z.infer<typeof specClaimSchema>;

export const CERT_SCHEMES = ['fl-product-approval', 'miami-dade-noa', 'astm-e1996-impact', 'tdi-windstorm', 'nfrc', 'energy-star', 'ahri-certified', 'ul-listing', 'fire-rating', 'watersense', 'other'] as const;
export type CertScheme = (typeof CERT_SCHEMES)[number];

export const certificationSchema = z.object({
  scheme: z.enum(CERT_SCHEMES),
  identifier: z.optional(z.string().check(z.minLength(1), z.maxLength(100))),
  attributes: z._default(z.array(specClaimSchema), []),
  validFrom: z.optional(z.iso.date()),
  validTo: z.optional(z.iso.date()),
  verification: verificationSchema,
});
export type CertificationClaim = z.infer<typeof certificationSchema>;

export const SELL_UNITS = ['ea', 'pr', 'sheet', 'board', 'piece', 'box', 'case', 'bag', 'roll', 'bundle', 'pail', 'tube', 'carton', 'pallet', 'kit', 'set', 'lf', 'sf', 'cy', 'gal', 'lb', 'ton'] as const;
export const sellUnitSchema = z
  .object({
    unit: z.enum(SELL_UNITS),
    /** count content, e.g. a box contains 1,000 ea */
    contains: z.optional(quantitySchema),
    /** what one sell unit covers or yields, e.g. a 4×8 sheet covers 32 sf, a bag yields 0.6 cf */
    coverage: z.optional(quantitySchema),
    verification: z.optional(verificationSchema),
  })
  .check(
    z.superRefine((s, ctx) => {
    if ((s.contains || s.coverage) && !s.verification) ctx.addIssue({ code: 'custom', message: 'content and coverage need a source' });
    for (const q of [s.contains, s.coverage]) if (q && !(q.value > 0)) ctx.addIssue({ code: 'custom', message: 'content and coverage must be positive' });
  }),
  );
export type SellUnit = z.infer<typeof sellUnitSchema>;

const imageSchema = z.object({ url: z.optional(z.url({ protocol: /^https?$/ })), fileId: z.optional(z.string()), verification: verificationSchema, license: z.optional(z.string()) });
const docSchema = z.object({ title: z.string().check(z.minLength(1)), url: z.optional(z.url({ protocol: /^https?$/ })), fileId: z.optional(z.string()), kind: z.enum(['datasheet', 'installation', 'approval', 'warranty', 'sds', 'other']) });
const sourcedText = z.object({ text: z.string().check(z.minLength(1), z.maxLength(5000)), verification: verificationSchema });

export const productSchema = z
  .object({
    id: z.string().check(z.minLength(1), z.maxLength(64)),
    category: z.string().check(z.refine(isCategoryPath, 'unknown category path')),
    manufacturer: z.string().check(z.minLength(1), z.maxLength(200)),
    brand: z.optional(z.string().check(z.maxLength(200))),
    name: z.string().check(z.minLength(1), z.maxLength(300)),
    model: z.optional(z.string().check(z.maxLength(120))),
    gtins: z._default(z.array(z.string().check(z.refine(isValidGtin, 'invalid GTIN (length or check digit)'))), []),
    description: z.optional(z.string().check(z.maxLength(5000))),
    images: z._default(z.array(imageSchema), []),
    specs: z._default(z.array(specClaimSchema), []),
    certifications: z._default(z.array(certificationSchema), []),
    documents: z._default(z.array(docSchema), []),
    warranty: z.optional(sourcedText),
    installation: z.optional(sourcedText),
    status: z._default(z.enum(['active', 'discontinued', 'unverified']), 'unverified'),
    verification: verificationSchema,
    synthetic: z.optional(z.literal(true)),
  })
  .check(
    z.superRefine((p, ctx) => {
    if (new Set(p.gtins.map(gtin14)).size !== p.gtins.length) ctx.addIssue({ code: 'custom', message: 'duplicate GTIN' });
  }),
  );
export type Product = z.infer<typeof productSchema>;
export type ProductInput = z.input<typeof productSchema>;

/** All claims for a spec key (several sources may disagree: they are kept side by side). */
export const claimsFor = (p: Pick<Product, 'specs'>, key: string): SpecClaim[] => p.specs.filter((s) => s.key === key);

/**
 * A numeric spec in `unit`, only if every claim agrees (within `tol` in that unit).
 * Returns { value } or { conflict } or null when absent. Never picks one source silently.
 */
export function numericSpec(p: Pick<Product, 'specs'>, key: string, unit: Unit, tol = 1e-6): { value: number; claims: SpecClaim[] } | { conflict: SpecClaim[] } | null {
  const cs = claimsFor(p, key).filter((c) => typeof c.value === 'number');
  if (!cs.length) return null;
  const vals: number[] = [];
  for (const c of cs) {
    const from = c.unit ?? unit;
    const f = UNITS[from].dimension === UNITS[unit].dimension ? (c.value as number) * (UNITS[from].factor / UNITS[unit].factor) : NaN;
    vals.push(f);
  }
  if (vals.some((v) => Number.isNaN(v))) return { conflict: cs };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return max - min <= tol ? { value: vals[0]!, claims: cs } : { conflict: cs };
}
