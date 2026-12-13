/**
 * Product records. Every specification, certification and coverage value is a CLAIM with its own
 * verification (source + level). Names and descriptions are display text only (ADR 0017).
 */
import { z } from 'zod';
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
    key: z.string().min(1).max(64),
    value: z.union([z.number().finite(), z.string().max(500), z.boolean()]),
    unit: unitSchema.optional(),
    note: z.string().max(500).optional(),
    verification: verificationSchema,
  })
  .superRefine((c, ctx) => {
    if (!isSpecKey(c.key)) return; // free-form keys: kept as text, never used for decisions
    const def = SPEC_KEYS[c.key];
    if (typeof c.value !== def.type) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' must be a ${def.type}` });
    if ('dimension' in def) {
      if (!c.unit) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' needs a unit` });
      else if (UNITS[c.unit].dimension !== def.dimension) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' needs a ${def.dimension} unit, not '${c.unit}'` });
    } else if (c.unit) ctx.addIssue({ code: 'custom', message: `spec '${c.key}' takes no unit` });
  });
export type SpecClaim = z.infer<typeof specClaimSchema>;

export const CERT_SCHEMES = ['fl-product-approval', 'miami-dade-noa', 'astm-e1996-impact', 'tdi-windstorm', 'nfrc', 'energy-star', 'ahri-certified', 'ul-listing', 'fire-rating', 'watersense', 'other'] as const;
export type CertScheme = (typeof CERT_SCHEMES)[number];

export const certificationSchema = z.object({
  scheme: z.enum(CERT_SCHEMES),
  identifier: z.string().min(1).max(100).optional(),
  attributes: z.array(specClaimSchema).default([]),
  validFrom: z.iso.date().optional(),
  validTo: z.iso.date().optional(),
  verification: verificationSchema,
});
export type CertificationClaim = z.infer<typeof certificationSchema>;

export const SELL_UNITS = ['ea', 'pr', 'sheet', 'board', 'piece', 'box', 'case', 'bag', 'roll', 'bundle', 'pail', 'tube', 'carton', 'pallet', 'kit', 'set', 'lf', 'sf', 'cy', 'gal', 'lb', 'ton'] as const;
export const sellUnitSchema = z
  .object({
    unit: z.enum(SELL_UNITS),
    /** count content, e.g. a box contains 1,000 ea */
    contains: quantitySchema.optional(),
    /** what one sell unit covers or yields, e.g. a 4×8 sheet covers 32 sf, a bag yields 0.6 cf */
    coverage: quantitySchema.optional(),
    verification: verificationSchema.optional(),
  })
  .superRefine((s, ctx) => {
    if ((s.contains || s.coverage) && !s.verification) ctx.addIssue({ code: 'custom', message: 'content and coverage need a source' });
    for (const q of [s.contains, s.coverage]) if (q && !(q.value > 0)) ctx.addIssue({ code: 'custom', message: 'content and coverage must be positive' });
  });
export type SellUnit = z.infer<typeof sellUnitSchema>;

const imageSchema = z.object({ url: z.url({ protocol: /^https?$/ }).optional(), fileId: z.string().optional(), verification: verificationSchema, license: z.string().optional() });
const docSchema = z.object({ title: z.string().min(1), url: z.url({ protocol: /^https?$/ }).optional(), fileId: z.string().optional(), kind: z.enum(['datasheet', 'installation', 'approval', 'warranty', 'sds', 'other']) });
const sourcedText = z.object({ text: z.string().min(1).max(5000), verification: verificationSchema });

export const productSchema = z
  .object({
    id: z.string().min(1).max(64),
    category: z.string().refine(isCategoryPath, 'unknown category path'),
    manufacturer: z.string().min(1).max(200),
    brand: z.string().max(200).optional(),
    name: z.string().min(1).max(300),
    model: z.string().max(120).optional(),
    gtins: z.array(z.string().refine(isValidGtin, 'invalid GTIN (length or check digit)')).default([]),
    description: z.string().max(5000).optional(),
    images: z.array(imageSchema).default([]),
    specs: z.array(specClaimSchema).default([]),
    certifications: z.array(certificationSchema).default([]),
    documents: z.array(docSchema).default([]),
    warranty: sourcedText.optional(),
    installation: sourcedText.optional(),
    status: z.enum(['active', 'discontinued', 'unverified']).default('unverified'),
    verification: verificationSchema,
    synthetic: z.literal(true).optional(),
  })
  .superRefine((p, ctx) => {
    if (new Set(p.gtins.map(gtin14)).size !== p.gtins.length) ctx.addIssue({ code: 'custom', message: 'duplicate GTIN' });
  });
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
