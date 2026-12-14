/**
 * Extracts product facts from a fetched web page, as a DRAFT for a person to review.
 *
 * The page is untrusted data: nothing is executed, rendered or followed; only machine-readable
 * structured data the site publishes for this purpose is read (schema.org Product in JSON-LD,
 * then microdata-free OpenGraph / product meta tags as a fallback). Every value is a short string
 * kept exactly as published (trimmed and length-capped) with the place it came from, so the
 * reviewer can see the evidence. Nothing is guessed: a value the page does not publish is absent,
 * and a price is only reported with its currency and the page it came from.
 */

export interface Evidence {
  /** where on the page the value came from, e.g. "json-ld Product.offers.price" */
  from: string;
}
export interface Extracted<T = string> {
  value: T;
  from: string;
}

export interface PageDraft {
  /** true when the page published a schema.org Product (best evidence) */
  structured: boolean;
  name?: Extracted;
  brand?: Extracted;
  manufacturer?: Extracted;
  model?: Extracted;
  mpn?: Extracted;
  sku?: Extracted;
  gtin?: Extracted;
  description?: Extracted;
  category?: Extracted;
  images: Extracted[];
  url?: Extracted;
  price?: Extracted<{ amount: string; currency: string; availability?: string; validUntil?: string; seller?: string }>;
  /** name/value specifications published as additionalProperty or width/height/depth/weight */
  specs: { name: string; value: string; unit?: string; from: string }[];
  documents: { title: string; url: string; from: string }[];
  warranty?: Extracted;
  /** what could not be read, so the reviewer knows to enter it */
  notes: string[];
}

const MAX = { text: 300, description: 2000, items: 40, jsonLd: 400_000 };

const clean = (v: unknown, max = MAX.text): string | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') return undefined;
  const s = decodeEntities(v)
    .replace(/<[^>]*>/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s ? s.slice(0, max) : undefined;
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|#39);/gi, (_m, e: string) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos' || k === '#39') return "'";
    if (k === 'nbsp') return ' ';
    const n = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
}

const httpUrl = (v: unknown, base: string): string | undefined => {
  const s = typeof v === 'string' ? v : v && typeof v === 'object' && typeof (v as { url?: unknown }).url === 'string' ? (v as { url: string }).url : undefined;
  if (!s) return undefined;
  try {
    const u = new URL(s.trim(), base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString().slice(0, 1000) : undefined;
  } catch {
    return undefined;
  }
};

const nameOf = (v: unknown): string | undefined => (typeof v === 'string' ? clean(v) : v && typeof v === 'object' ? clean((v as { name?: unknown }).name) : undefined);
const arr = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const isType = (o: Record<string, unknown>, t: string) => arr(o['@type'] as string | string[]).some((x) => typeof x === 'string' && x.replace(/^.*[/#:]/, '').toLowerCase() === t.toLowerCase());

/** All JSON-LD objects on the page, flattened (@graph and nested arrays). */
export function jsonLdObjects(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
  let m: RegExpExecArray | null;
  let total = 0;
  while ((m = re.exec(html))) {
    total += m[1]!.length;
    if (total > MAX.jsonLd) break;
    let data: unknown;
    try {
      data = JSON.parse(m[1]!.trim().replace(/^<!--|-->$/g, ''));
    } catch {
      continue;
    }
    const visit = (v: unknown, depth: number) => {
      if (depth > 6 || out.length > 200) return;
      if (Array.isArray(v)) v.forEach((x) => visit(x, depth + 1));
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        out.push(o);
        if (o['@graph']) visit(o['@graph'], depth + 1);
      }
    };
    visit(data, 0);
  }
  return out;
}

function metaTags(html: string): Map<string, string> {
  const m = new Map<string, string>();
  const re = /<meta\b([^>]*)>/gi;
  let x: RegExpExecArray | null;
  while ((x = re.exec(html)) && m.size < 300) {
    const attrs = x[1]!;
    const key = /(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.toLowerCase();
    const content = /content\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1];
    if (key && content !== undefined && !m.has(key)) m.set(key, content);
  }
  return m;
}

const SPEC_PROPS: [string, string][] = [
  ['width', 'Width'],
  ['height', 'Height'],
  ['depth', 'Depth'],
  ['weight', 'Weight'],
  ['color', 'Colour'],
  ['material', 'Material'],
];

export function extractProduct(html: string, pageUrl: string): PageDraft {
  const d: PageDraft = { structured: false, images: [], specs: [], documents: [], notes: [] };
  const objects = jsonLdObjects(html);
  const product = objects.find((o) => isType(o, 'Product')) ?? objects.find((o) => isType(o, 'ProductGroup'));
  if (product) {
    d.structured = true;
    const P = 'json-ld Product';
    const set = (k: 'name' | 'model' | 'mpn' | 'sku' | 'category', v: unknown, from: string) => {
      const s = clean(v);
      if (s) d[k] = { value: s, from };
    };
    set('name', product.name, `${P}.name`);
    const brand = nameOf(product.brand);
    if (brand) d.brand = { value: brand, from: `${P}.brand` };
    const mfr = nameOf(product.manufacturer);
    if (mfr) d.manufacturer = { value: mfr, from: `${P}.manufacturer` };
    set('model', typeof product.model === 'object' ? nameOf(product.model) : product.model, `${P}.model`);
    set('mpn', product.mpn, `${P}.mpn`);
    set('sku', product.sku, `${P}.sku`);
    set('category', typeof product.category === 'object' ? nameOf(product.category) : product.category, `${P}.category`);
    for (const k of ['gtin14', 'gtin13', 'gtin12', 'gtin8', 'gtin']) {
      const g = clean(product[k])?.replace(/\D/g, '');
      if (g && g.length >= 8 && g.length <= 14) {
        d.gtin = { value: g, from: `${P}.${k}` };
        break;
      }
    }
    const desc = clean(product.description, MAX.description);
    if (desc) d.description = { value: desc, from: `${P}.description` };
    for (const img of arr(product.image as unknown).slice(0, 8)) {
      const u = httpUrl(img, pageUrl);
      if (u) d.images.push({ value: u, from: `${P}.image` });
    }
    const url = httpUrl(product.url, pageUrl);
    if (url) d.url = { value: url, from: `${P}.url` };
    // offers: Offer or AggregateOffer; only a price that states its currency is reported
    const offers = arr(product.offers as unknown).flatMap((o) => (o && typeof o === 'object' ? [o as Record<string, unknown>] : []));
    for (const o of offers) {
      const spec = arr(o.priceSpecification as unknown).find((x) => x && typeof x === 'object') as Record<string, unknown> | undefined;
      const amount = clean(o.price ?? o.lowPrice ?? spec?.price);
      const currency = clean(o.priceCurrency ?? spec?.priceCurrency);
      if (amount && currency && /^\d+(\.\d+)?$/.test(amount.replace(/,/g, '')) && /^[A-Z]{3}$/.test(currency)) {
        const availability = clean(o.availability)?.replace(/^.*[/#]/, '');
        const validUntil = clean(o.priceValidUntil);
        const seller = nameOf(o.seller);
        d.price = {
          value: { amount: amount.replace(/,/g, ''), currency, ...(availability ? { availability } : {}), ...(validUntil ? { validUntil } : {}), ...(seller ? { seller } : {}) },
          from: `${P}.offers${o.lowPrice !== undefined && o.price === undefined ? ' (lowPrice of a price range)' : ''}`,
        };
        break;
      }
    }
    if (offers.length && !d.price) d.notes.push('The page lists an offer, but without a numeric price and currency; no price was taken.');
    for (const p of arr(product.additionalProperty as unknown).slice(0, MAX.items)) {
      if (!p || typeof p !== 'object') continue;
      const o = p as Record<string, unknown>;
      const n = clean(o.name);
      const v = clean(o.value);
      if (n && v) d.specs.push({ name: n, value: v, ...(clean(o.unitText ?? o.unitCode) ? { unit: clean(o.unitText ?? o.unitCode)! } : {}), from: `${P}.additionalProperty` });
    }
    for (const [k, label] of SPEC_PROPS) {
      const v = product[k];
      if (v === undefined) continue;
      if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        const val = clean(o.value);
        if (val) d.specs.push({ name: label, value: val, ...(clean(o.unitText ?? o.unitCode) ? { unit: clean(o.unitText ?? o.unitCode)! } : {}), from: `${P}.${k}` });
      } else {
        const val = clean(v);
        if (val) d.specs.push({ name: label, value: val, from: `${P}.${k}` });
      }
    }
    const warranty = product.warranty && typeof product.warranty === 'object' ? clean((product.warranty as Record<string, unknown>).name ?? (product.warranty as Record<string, unknown>).durationOfWarranty) : clean(product.warranty);
    if (warranty) d.warranty = { value: warranty, from: `${P}.warranty` };
  }
  // fallback / complement: OpenGraph and product meta tags
  const meta = metaTags(html);
  const fromMeta = (key: string) => clean(meta.get(key));
  if (!d.name) {
    const t = fromMeta('og:title') ?? clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]);
    if (t) d.name = { value: t, from: meta.has('og:title') ? 'meta og:title' : 'page title' };
  }
  if (!d.brand && fromMeta('product:brand')) d.brand = { value: fromMeta('product:brand')!, from: 'meta product:brand' };
  if (!d.images.length) {
    const u = httpUrl(meta.get('og:image'), pageUrl);
    if (u) d.images.push({ value: u, from: 'meta og:image' });
  }
  if (!d.price) {
    const amount = fromMeta('product:price:amount') ?? fromMeta('og:price:amount');
    const currency = fromMeta('product:price:currency') ?? fromMeta('og:price:currency');
    if (amount && currency && /^\d+(\.\d+)?$/.test(amount.replace(/,/g, '')) && /^[A-Z]{3}$/.test(currency))
      d.price = { value: { amount: amount.replace(/,/g, ''), currency }, from: 'meta product:price' };
  }
  if (!d.description && fromMeta('og:description')) d.description = { value: clean(meta.get('og:description'), MAX.description)!, from: 'meta og:description' };
  // documents linked from the page: PDFs whose link text names installation, warranty, spec…
  const linkRe = /<a\b[^>]*href\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi;
  let a: RegExpExecArray | null;
  while ((a = linkRe.exec(html)) && d.documents.length < 12) {
    const url = httpUrl(a[1], pageUrl);
    const title = clean(a[2]) ?? 'Document';
    if (url && !d.documents.some((x) => x.url === url)) d.documents.push({ title, url, from: 'PDF link on the page' });
  }
  if (!d.structured) d.notes.push('The page publishes no schema.org Product data; only its title, description and image tags were read. Enter the remaining details from the page or the manufacturer’s data sheet.');
  if (!d.manufacturer && !d.brand) d.notes.push('No manufacturer or brand published.');
  if (!d.model && !d.mpn) d.notes.push('No model or manufacturer part number published.');
  if (!d.price) d.notes.push('No price published in machine-readable form.');
  return d;
}
