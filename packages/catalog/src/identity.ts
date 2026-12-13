/**
 * Product identity (ADR 0017). Two records are the same product only on a shared valid GTIN or
 * equal normalised manufacturer + model. Normalisation is case-folding and whitespace only.
 * Looser similarities are reported as possible matches for a person to confirm; nothing merges
 * on names, and supplier SKUs never establish identity.
 */
import { gtin14, type Product } from './product.js';

export const normalise = (s: string): string => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
const loose = (s: string): string => normalise(s).replace(/[^a-z0-9]/g, '');

/** Model numbers listed as families, e.g. 'RE2H50S*-*****': '*' stands for any characters. */
export const isModelPattern = (m: string): boolean => m.includes('*');
export function modelPatternMatches(pattern: string, model: string): boolean {
  const re = new RegExp(`^${normalise(pattern).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
  return re.test(normalise(model));
}

export type IdentityResult =
  | { kind: 'same'; by: 'gtin' | 'manufacturer-model'; evidence: string }
  | { kind: 'conflict'; reason: string }
  | { kind: 'possible'; reasons: string[] }
  | { kind: 'different' };

type IdentityFields = Pick<Product, 'manufacturer' | 'model' | 'gtins' | 'name'>;

export function compareIdentity(a: IdentityFields, b: IdentityFields): IdentityResult {
  const ga = new Set(a.gtins.map(gtin14));
  const shared = b.gtins.map(gtin14).find((g) => ga.has(g));
  const sameMfr = normalise(a.manufacturer) === normalise(b.manufacturer);
  if (shared) {
    if (!sameMfr) return { kind: 'conflict', reason: `GTIN ${shared} is on both records but the manufacturers differ ("${a.manufacturer}" vs "${b.manufacturer}")` };
    if (a.model && b.model && normalise(a.model) !== normalise(b.model)) return { kind: 'conflict', reason: `GTIN ${shared} is on both records but the models differ ("${a.model}" vs "${b.model}")` };
    return { kind: 'same', by: 'gtin', evidence: `GTIN ${shared}` };
  }
  if (a.model && b.model && sameMfr && normalise(a.model) !== normalise(b.model) && (isModelPattern(a.model) || isModelPattern(b.model))) {
    // a model family never proves identity with a specific model (or another family)
    const fits = (isModelPattern(a.model) && modelPatternMatches(a.model, b.model)) || (isModelPattern(b.model) && modelPatternMatches(b.model, a.model));
    return fits ? { kind: 'possible', reasons: ['the model falls within a listed model family (wildcard); confirm the exact model'] } : { kind: 'different' };
  }
  if (a.model && b.model && sameMfr && normalise(a.model) === normalise(b.model)) {
    // different GTINs on the "same" model is a conflict (e.g. a colour or pack variant)
    if (a.gtins.length && b.gtins.length) return { kind: 'conflict', reason: 'same manufacturer and model but different GTINs (possibly a variant)' };
    return { kind: 'same', by: 'manufacturer-model', evidence: `${a.manufacturer} ${a.model}` };
  }
  const reasons: string[] = [];
  if (a.model && b.model && loose(a.manufacturer) === loose(b.manufacturer) && loose(a.model) === loose(b.model)) reasons.push('manufacturer and model match when punctuation is ignored');
  if (loose(a.name) === loose(b.name)) reasons.push('names match when punctuation is ignored');
  return reasons.length ? { kind: 'possible', reasons } : { kind: 'different' };
}

/** Group records into confirmed identities. Possible matches and conflicts are returned for review. */
export function groupIdentities<T extends IdentityFields & { id: string }>(items: readonly T[]): { groups: T[][]; review: { a: string; b: string; result: IdentityResult }[] } {
  const parent = new Map(items.map((i) => [i.id, i.id]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const review: { a: string; b: string; result: IdentityResult }[] = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const r = compareIdentity(items[i]!, items[j]!);
      if (r.kind === 'same') parent.set(find(items[i]!.id), find(items[j]!.id));
      else if (r.kind !== 'different') review.push({ a: items[i]!.id, b: items[j]!.id, result: r });
    }
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const k = find(it.id);
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  return { groups: [...groups.values()], review };
}
