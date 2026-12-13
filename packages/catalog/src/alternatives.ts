/**
 * Alternatives to a selected product (supplement §3). Each candidate is classified:
 *  - exact:       the same product (ADR 0017 identity), e.g. from another supplier
 *  - equivalent:  meets every requirement and matches the selected product on every key spec
 *                 of its category (numbers within tolerance, text equal)
 *  - approximate: meets every requirement but differs on some key spec (differences listed)
 *  - ineligible:  fails, or cannot prove, a requirement — never suggested, however cheap
 * Replacing a selection is always a proposal the user approves; nothing here changes a design.
 */
import { CATEGORIES } from './categories.js';
import { compareIdentity, normalise } from './identity.js';
import { claimsFor, numericSpec, type Product } from './product.js';
import { checkRequirement, type Requirement, type RequirementResult } from './requirements.js';
import { SPEC_KEYS, type SpecKey } from './spec-keys.js';

export type AlternativeClass = 'exact' | 'equivalent' | 'approximate' | 'ineligible';
export interface Difference {
  key: string;
  selected: string;
  candidate: string;
}
export interface Alternative {
  product: Product;
  class: AlternativeClass;
  requirement: RequirementResult;
  differences: Difference[];
  reasons: string[];
}

const RANK: Record<AlternativeClass, number> = { exact: 0, equivalent: 1, approximate: 2, ineligible: 3 };

export function keySpecs(p: Pick<Product, 'category'>): SpecKey[] {
  const [t, l] = p.category.split('/');
  return CATEGORIES[t!]?.leaves[l!]?.keys ?? [];
}

function describe(p: Product, k: SpecKey): string | null {
  const def = SPEC_KEYS[k];
  if ('dimension' in def) {
    const v = numericSpec(p, k, def.dimension === 'length' ? 'mm' : def.dimension === 'mass' ? 'kg' : 'mm2');
    if (!v) return null;
    return 'conflict' in v ? 'conflicting sources' : `${Math.round(v.value * 10) / 10} ${def.dimension === 'length' ? 'mm' : def.dimension === 'mass' ? 'kg' : 'mm²'}`;
  }
  const cs = claimsFor(p, k);
  if (!cs.length) return null;
  return [...new Set(cs.map((c) => (typeof c.value === 'string' ? normalise(c.value) : String(c.value))))].join(' / ');
}

export function classifyAlternative(selected: Product, candidate: Product, requirement: Requirement, opts: { now?: Date; toleranceMm?: number } = {}): Alternative {
  const req = checkRequirement(candidate, requirement, opts.now);
  const id = compareIdentity(selected, candidate);
  const reasons: string[] = [];
  if (req.result !== 'meets') {
    for (const c of req.checks) if (c.result !== 'meets') reasons.push(`${c.what}: ${c.result === 'fails' ? 'fails' : 'not proven'} — ${c.detail}`);
    return { product: candidate, class: 'ineligible', requirement: req, differences: [], reasons };
  }
  if (id.kind === 'same') return { product: candidate, class: 'exact', requirement: req, differences: [], reasons: [`same product (${id.evidence})`] };
  const tol = opts.toleranceMm ?? 1;
  const diffs: Difference[] = [];
  for (const k of keySpecs(selected)) {
    const a = describe(selected, k);
    if (a === null) continue; // the selected product doesn't state it: nothing to match
    const b = describe(candidate, k);
    let same = a === b;
    const def = SPEC_KEYS[k];
    if (!same && b !== null && 'dimension' in def && def.dimension === 'length') {
      const va = numericSpec(selected, k, 'mm');
      const vb = numericSpec(candidate, k, 'mm');
      same = !!va && !!vb && 'value' in va && 'value' in vb && Math.abs(va.value - vb.value) <= tol;
    }
    if (!same) diffs.push({ key: k, selected: a, candidate: b ?? 'not stated' });
  }
  if (id.kind === 'possible') reasons.push(`possibly the same product (${id.reasons.join('; ')}) — confirm before treating as exact`);
  if (id.kind === 'conflict') reasons.push(`identity conflict: ${id.reason}`);
  return { product: candidate, class: diffs.length ? 'approximate' : 'equivalent', requirement: req, differences: diffs, reasons };
}

/** Classify and order candidates: exact, equivalent, approximate (fewest differences first), then ineligible. */
export function findAlternatives(selected: Product, candidates: readonly Product[], requirement: Requirement, opts: { now?: Date; toleranceMm?: number } = {}): Alternative[] {
  return candidates
    .filter((c) => c.id !== selected.id && !c.synthetic === !selected.synthetic)
    .map((c) => classifyAlternative(selected, c, requirement, opts))
    .sort((a, b) => RANK[a.class] - RANK[b.class] || a.differences.length - b.differences.length);
}
