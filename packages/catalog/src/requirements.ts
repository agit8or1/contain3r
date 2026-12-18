/**
 * Requirements a product must satisfy for a use (an opening, a wall assembly, a code rule).
 * A product MEETS a requirement only with sourced claims at or above the required verification
 * level. Missing, conflicting or weakly verified data gives UNKNOWN ("needs verification"),
 * never a pass. Failing and unknown products are never eligible substitutes.
 */
import { z } from 'zod/mini';
import { inCategory } from './categories.js';
import { numericSpec, type CertScheme, type Product, CERT_SCHEMES } from './product.js';
import { LEVEL_RANK, VERIFICATION_LEVELS, type VerificationLevel } from './source.js';
import { UNIT_KEYS, type Unit } from './units.js';
import { normalise } from './identity.js';

const rangeSchema = z.object({ key: z.string(), min: z.optional(z.number()), max: z.optional(z.number()), unit: z.optional(z.enum(UNIT_KEYS)) });

export const requirementSchema = z.object({
  label: z.optional(z.string()),
  category: z.optional(z.string()),
  ranges: z._default(z.array(rangeSchema), []),
  equals: z._default(z.array(z.object({ key: z.string(), value: z.union([z.string(), z.number(), z.boolean()]) })), []),
  certifications: z._default(z.array(z.object({ scheme: z.enum(CERT_SCHEMES), ranges: z._default(z.array(rangeSchema), []) })), []),
  /** weakest verification level accepted for the claims this requirement uses */
  minLevel: z._default(z.enum(VERIFICATION_LEVELS), 'user'),
  /** the reason, shown to the user (e.g. "FBC wind-borne debris region: impact protection") */
  why: z.optional(z.string()),
});
export type Requirement = z.input<typeof requirementSchema>;

export type CheckResult = 'meets' | 'fails' | 'unknown';
export interface Check {
  what: string;
  result: CheckResult;
  detail: string;
}
export interface RequirementResult {
  result: CheckResult;
  checks: Check[];
}

const strongEnough = (level: VerificationLevel, min: VerificationLevel) => LEVEL_RANK[level] <= LEVEL_RANK[min];

function rangeCheck(p: Pick<Product, 'specs'>, r: z.infer<typeof rangeSchema>, min: VerificationLevel, label = r.key): Check {
  const unit = (r.unit ?? 'mm') as Unit;
  const bounds = `${r.min ?? '−∞'}…${r.max ?? '∞'} ${r.unit ?? ''}`.trim();
  const v = numericSpec(p, r.key, unit);
  if (!v) return { what: label, result: 'unknown', detail: `not stated by any source (need ${bounds})` };
  if ('conflict' in v) return { what: label, result: 'unknown', detail: `sources disagree (${v.conflict.map((c) => `${c.value} ${c.unit ?? ''} from ${c.verification.source.ref}`).join('; ')})` };
  const weak = v.claims.find((c) => !strongEnough(c.verification.level, min));
  if (weak) return { what: label, result: 'unknown', detail: `stated only as ${weak.verification.level} (need ${min} or better)` };
  const ok = (r.min === undefined || v.value >= r.min - 1e-9) && (r.max === undefined || v.value <= r.max + 1e-9);
  return { what: label, result: ok ? 'meets' : 'fails', detail: `${+v.value.toFixed(4)} ${r.unit ?? ''} (need ${bounds}; ${v.claims[0]!.verification.source.ref})`.replace(/ +/g, ' ') };
}

export function checkRequirement(p: Product, req: Requirement, now: Date = new Date()): RequirementResult {
  const r = requirementSchema.parse(req);
  const checks: Check[] = [];
  if (r.category) checks.push({ what: 'category', result: inCategory(p.category, r.category) ? 'meets' : 'fails', detail: `${p.category} (need ${r.category})` });
  for (const rg of r.ranges) checks.push(rangeCheck(p, rg, r.minLevel));
  for (const eq of r.equals) {
    const cs = p.specs.filter((s) => s.key === eq.key);
    if (!cs.length) {
      checks.push({ what: eq.key, result: 'unknown', detail: `not stated (need ${String(eq.value)})` });
      continue;
    }
    if (cs.some((c) => !strongEnough(c.verification.level, r.minLevel))) {
      checks.push({ what: eq.key, result: 'unknown', detail: `not verified to ${r.minLevel}` });
      continue;
    }
    const same = (x: unknown) => (typeof x === 'string' && typeof eq.value === 'string' ? normalise(x) === normalise(eq.value) : x === eq.value);
    const agree = cs.every((c) => same(c.value));
    const anyMatch = cs.some((c) => same(c.value));
    checks.push({ what: eq.key, result: agree ? 'meets' : anyMatch ? 'unknown' : 'fails', detail: `${cs.map((c) => String(c.value)).join(' / ')} (need ${String(eq.value)})` });
  }
  for (const cr of r.certifications) checks.push(certCheck(p, cr.scheme, cr.ranges, r.minLevel, now));
  const result: CheckResult = checks.some((c) => c.result === 'fails') ? 'fails' : checks.some((c) => c.result === 'unknown') ? 'unknown' : 'meets';
  return { result, checks };
}

function certCheck(p: Product, scheme: CertScheme, ranges: z.infer<typeof rangeSchema>[], min: VerificationLevel, now: Date): Check {
  const today = now.toISOString().slice(0, 10);
  const all = p.certifications.filter((c) => c.scheme === scheme);
  if (!all.length) return { what: scheme, result: 'unknown', detail: 'no sourced certification on record' };
  const valid = all.filter((c) => (!c.validFrom || c.validFrom <= today) && (!c.validTo || c.validTo >= today));
  if (!valid.length) return { what: scheme, result: 'fails', detail: `certification expired or not yet valid (${all.map((c) => `${c.identifier ?? '?'} to ${c.validTo ?? '—'}`).join('; ')})` };
  const strong = valid.filter((c) => strongEnough(c.verification.level, min));
  if (!strong.length) return { what: scheme, result: 'unknown', detail: `on record only as ${valid[0]!.verification.level} (need ${min} or better)` };
  // the certification's own attributes (e.g. design pressure, missile level) must satisfy the ranges
  let best: Check | null = null;
  for (const c of strong) {
    const sub = ranges.map((rg) => rangeCheck({ specs: c.attributes }, rg, min, `${scheme} ${rg.key}`));
    const res: CheckResult = sub.some((s) => s.result === 'fails') ? 'fails' : sub.some((s) => s.result === 'unknown') ? 'unknown' : 'meets';
    const chk: Check = { what: scheme, result: res, detail: [`${c.identifier ?? 'no identifier'} (${c.verification.source.ref})`, ...sub.map((s) => s.detail)].join('; ') };
    if (res === 'meets') return chk;
    if (!best || (best.result === 'fails' && res === 'unknown')) best = chk;
  }
  return best!;
}
