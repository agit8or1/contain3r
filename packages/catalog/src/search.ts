/**
 * Deterministic catalog search. `parseQuery` turns plain phrases ("impact-rated sliding glass
 * door, approximately 72 by 80 inches, under $3,000") into structured filters without AI, and
 * says what it assumed. Results come only from catalog records; a product passes a spec or
 * certification filter only with sourced data (unknown = excluded, and counted).
 */
import { CATEGORIES, inCategory } from './categories.js';
import { normalise } from './identity.js';
import { currentPrice, type Offer, type PriceObservation, type PriceSelectionOptions } from './price.js';
import { gtin14, type CertScheme, type Product } from './product.js';
import { checkRequirement, type Requirement } from './requirements.js';
import { LEVEL_RANK, type VerificationLevel } from './source.js';
import type { Unit } from './units.js';

export interface CatalogRecord {
  product: Product;
  offers: Offer[];
}

export interface Query {
  text?: string[];
  category?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  sku?: string;
  gtin?: string;
  ranges?: { key: string; min?: number; max?: number; unit?: Unit }[];
  certifications?: CertScheme[];
  material?: string;
  priceMinCents?: number;
  priceMaxCents?: number;
  inStockOnly?: boolean;
  minLevel?: VerificationLevel;
  includeSynthetic?: boolean;
  limit?: number;
  offset?: number;
}

export interface SearchHit {
  product: Product;
  offers: Offer[];
  bestPrice: PriceObservation | null;
  matched: string[];
  score: number;
}
export interface SearchResult {
  hits: SearchHit[];
  total: number;
  /** products that might match but lack sourced data for a filter (shown as "needs verification") */
  excludedForMissingData: number;
}

const haystack = (p: Product) => normalise([p.manufacturer, p.brand ?? '', p.name, p.model ?? '', p.description ?? '', p.category.replace('/', ' ')].join(' '));

export function search(records: readonly CatalogRecord[], q: Query, prices: readonly PriceObservation[], now: Date, priceOpts: PriceSelectionOptions = {}): SearchResult {
  const hits: SearchHit[] = [];
  let missing = 0;
  const terms = (q.text ?? []).map(normalise).filter(Boolean);
  const structured = !!(q.category || q.manufacturer || q.brand || q.model || q.sku || q.gtin || q.ranges?.length || q.certifications?.length || q.material || q.priceMaxCents !== undefined || q.priceMinCents !== undefined);
  for (const r of records) {
    const p = r.product;
    if (p.synthetic && !q.includeSynthetic) continue;
    const matched: string[] = [];
    if (q.category) {
      if (!inCategory(p.category, q.category)) continue;
      matched.push(`category ${q.category}`);
    }
    if (q.manufacturer && normalise(p.manufacturer) !== normalise(q.manufacturer)) continue;
    if (q.brand && normalise(p.brand ?? '') !== normalise(q.brand)) continue;
    if (q.model && !normalise(p.model ?? '').startsWith(normalise(q.model))) continue;
    if (q.gtin && !p.gtins.some((g) => gtin14(g) === gtin14(q.gtin!))) continue;
    if (q.sku && !r.offers.some((o) => o.supplierSku && normalise(o.supplierSku) === normalise(q.sku!))) continue;
    if (q.minLevel && LEVEL_RANK[p.verification.level] > LEVEL_RANK[q.minLevel]) continue;
    if (q.material) {
      const mats = p.specs.filter((s) => s.key === 'material' || s.key === 'frame-material').map((s) => normalise(String(s.value)));
      if (!mats.some((m) => m.includes(normalise(q.material!)))) continue;
      matched.push(`material ${q.material}`);
    }
    if (q.ranges?.length || q.certifications?.length) {
      const req: Requirement = { ranges: q.ranges ?? [], certifications: (q.certifications ?? []).map((scheme) => ({ scheme })), minLevel: q.minLevel ?? 'user' };
      const res = checkRequirement(p, req, now);
      if (res.result === 'fails') continue;
      if (res.result === 'unknown') {
        missing++;
        continue;
      }
      matched.push(...res.checks.map((c) => `${c.what}: ${c.detail}`));
    }
    // price: cheapest current price among the product's offers (per pack)
    let best: PriceObservation | null = null;
    for (const o of r.offers) {
      const cp = currentPrice(o.id, prices, now, priceOpts);
      if (cp && (!best || cp.packPriceCents < best.packPriceCents)) best = cp;
    }
    if ((q.priceMaxCents !== undefined || q.priceMinCents !== undefined) && !best) continue;
    if (q.priceMaxCents !== undefined && best!.packPriceCents > q.priceMaxCents) continue;
    if (q.priceMinCents !== undefined && best!.packPriceCents < q.priceMinCents) continue;
    if (q.inStockOnly && best?.availability?.status !== 'in-stock') continue;
    const hay = haystack(p);
    const termHits = terms.filter((t) => hay.includes(t));
    if (!structured && terms.length && !termHits.length) continue;
    matched.push(...termHits.map((t) => `text "${t}"`));
    hits.push({ product: p, offers: r.offers, bestPrice: best, matched, score: termHits.length + (structured ? 10 : 0) });
  }
  hits.sort((a, b) => b.score - a.score || (a.bestPrice?.packPriceCents ?? Infinity) - (b.bestPrice?.packPriceCents ?? Infinity) || a.product.name.localeCompare(b.product.name));
  const offset = q.offset ?? 0;
  const limit = q.limit ?? 50;
  return { hits: hits.slice(offset, offset + limit), total: hits.length, excludedForMissingData: missing };
}

/* ------------------------------------------------------------------ plain-language queries */

export interface ParsedQuery {
  query: Query;
  /** what the parser assumed, shown to the user so they can correct it */
  assumptions: string[];
  /** words that need a human or a code check to turn into requirements */
  notes: string[];
}

const PHRASES: [RegExp, string][] = [
  [/\bsliding (glass|patio) doors?\b/, 'doors/sliding-patio'],
  [/\bfrench doors?\b/, 'doors/french'],
  [/\bpocket doors?\b/, 'doors/pocket'],
  [/\bbi-?fold doors?\b/, 'doors/bifold'],
  [/\bgarage doors?\b/, 'doors/garage'],
  [/\b(entry|front|exterior) doors?\b/, 'doors/exterior-entry'],
  [/\b(interior|prehung) doors?\b/, 'doors/interior-prehung'],
  [/\bsingle[- ]hung\b/, 'windows/single-hung'],
  [/\bdouble[- ]hung\b/, 'windows/double-hung'],
  [/\bcasement\b/, 'windows/casement'],
  [/\bawning windows?\b/, 'windows/awning'],
  [/\b(picture|fixed) windows?\b/, 'windows/picture'],
  [/\bsliding windows?\b/, 'windows/sliding'],
  [/\begress windows?\b/, 'windows/egress'],
  [/\bskylights?\b/, 'windows/skylight'],
  [/\bmini[- ]?splits?\b/, 'hvac/mini-split'],
  [/\bwater heaters?\b/, 'plumbing/water-heaters'],
  [/\bwindows?\b/, 'windows'],
  [/\bdoors?\b/, 'doors'],
];
const STOP = new Set('a an the and or for with of to in on at by find show me i need want suitable approximately approx about around roughly inches inch in ft feet home house that is are be under below over above less more than'.split(' '));

/** "72", "72\"", "72 in", "6'", "6'8\"", "6 ft" → inches */
function toInches(s: string, unitHint?: string): number | null {
  const t = s.trim();
  let m = /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?)?)?$/.exec(t);
  if (m) return Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0);
  m = /^(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?)?$/.exec(t);
  if (m) return /^(ft|feet|')$/.test(unitHint ?? '') ? Number(m[1]) * 12 : Number(m[1]);
  return null;
}

export function parseQuery(input: string): ParsedQuery {
  const s = normalise(input).replace(/×/g, 'x');
  const q: Query = { ranges: [], certifications: [] };
  const assumptions: string[] = [];
  const notes: string[] = [];
  let rest = s;
  for (const [re, cat] of PHRASES) {
    if (re.test(rest)) {
      q.category = cat;
      rest = rest.replace(re, ' ');
      break;
    }
  }
  // dimensions: "<a> by|x <b> [unit]"
  const side = String.raw`\d+(?:\.\d+)?\s*(?:'\s*(?:\d+(?:\.\d+)?\s*"?)?|ft|feet|"|in(?:ch(?:es)?)?)?`;
  const dim = new RegExp(String.raw`(${side})\s*(?:x|by)\s*(${side})(?:\s*(inches|inch|in|ft|feet))?`);
  const m = dim.exec(rest);
  if (m) {
    const approx = /\b(approx(imately)?|about|around|roughly|~)\b/.test(s);
    // "3 x 5 ft": a unit written only after the second number applies to both
    const trailing = /(?:'|ft|feet)\s*$/.test(m[2]!) ? 'ft' : undefined;
    const hint = m[3] ?? trailing;
    const w = toInches(m[1]!, hint);
    const h = toInches(m[2]!, hint);
    if (w !== null && h !== null) {
      const tol = approx ? 2 : 0.5;
      q.ranges!.push({ key: 'width', min: w - tol, max: w + tol, unit: 'in' }, { key: 'height', min: h - tol, max: h + tol, unit: 'in' });
      assumptions.push(`width ${w} in × height ${h} in (unit size), ±${tol} in${approx ? ' because of "approximately"' : ''}`);
      if (!m[3] && !/['"]|in|ft/.test(m[0])) assumptions.push('no unit given: read as inches');
      rest = rest.replace(m[0], ' ');
    }
  }
  const cert = (re: RegExp, scheme: CertScheme, why: string) => {
    if (re.test(rest)) {
      if (!q.certifications!.includes(scheme)) q.certifications!.push(scheme);
      assumptions.push(why);
      rest = rest.replace(re, ' ');
    }
  };
  cert(/\b(impact[- ]?(rated|resistant)?|hurricane[- ]?(rated|resistant|proof)?)\b/, 'astm-e1996-impact', '"impact/hurricane" → a sourced impact certification (ASTM E1996 test) is required');
  cert(/\bmiami[- ]?dade\b/, 'miami-dade-noa', '"Miami-Dade" → a Miami-Dade NOA is required');
  cert(/\benergy ?star\b/, 'energy-star', '"Energy Star" → ENERGY STAR certification is required');
  cert(/\bfire[- ]?rated\b/, 'fire-rating', '"fire-rated" → a sourced fire rating is required');
  if (/\bflorida\b/.test(rest)) {
    if (!q.certifications!.includes('fl-product-approval')) q.certifications!.push('fl-product-approval');
    assumptions.push('"Florida" → a Florida Product Approval (or local approval) is required for this product type');
    rest = rest.replace(/\bflorida\b/, ' ');
  }
  if (/\bcoastal\b/.test(rest)) {
    notes.push('"coastal": the required design pressure depends on the site\'s wind speed, exposure and the opening\'s location — add it from the project\'s code check rather than a guess');
    rest = rest.replace(/\bcoastal\b/, ' ');
  }
  const price = /\b(under|below|less than|max(?:imum)?|up to)\s*\$\s?([\d,]+(?:\.\d{1,2})?)/.exec(rest);
  if (price) {
    q.priceMaxCents = dollarsToCents(price[2]!) ?? undefined;
    rest = rest.replace(price[0], ' ');
  }
  const priceMin = /\b(over|above|more than|at least)\s*\$\s?([\d,]+(?:\.\d{1,2})?)/.exec(rest);
  if (priceMin) {
    q.priceMinCents = dollarsToCents(priceMin[2]!) ?? undefined;
    rest = rest.replace(priceMin[0], ' ');
  }
  const mat = /\b(vinyl|aluminum|aluminium|fiberglass|wood|steel|composite)\b/.exec(rest);
  if (mat && (q.category?.startsWith('windows') || q.category?.startsWith('doors'))) {
    q.material = mat[1]!;
    rest = rest.replace(mat[0], ' ');
  }
  q.text = rest
    .split(/[^a-z0-9.-]+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  if (!q.ranges!.length) delete q.ranges;
  if (!q.certifications!.length) delete q.certifications;
  if (q.category && !CATEGORIES[q.category.split('/')[0]!]) delete q.category;
  return { query: q, assumptions, notes };
}

/** "$1,234.50" / "1234.5" → 123450 (exact, no floating point). */
export function dollarsToCents(s: string): number | null {
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(s.trim());
  if (!m) return null;
  const whole = Number(m[1]!.replace(/,/g, ''));
  const frac = Number((m[2] ?? '').padEnd(2, '0'));
  return whole * 100 + frac;
}
