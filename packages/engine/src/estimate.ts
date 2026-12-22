/**
 * Project estimate (construction estimating directive §14, §15 and the live change preview,
 * milestone 9): one pure function from a design, its takeoff and the last products check to the
 * dashboard's figures, and the comparison of two estimates.
 *
 * Rules
 * - Every cent is in exactly one line, one category and one column; the lines add up to the rate
 *   library's total (rates.ts), which stays the only place where money is worked out.
 * - An item without a price is listed as unpriced and never counted as $0. The total says how many
 *   items that need a price have one.
 * - Product prices come from the last check. When a design change alters a quantity, the item is
 *   priced again from the same product's pack price and pack size, and marked; when that cannot be
 *   done (another product approved, bought by sheet layout, no pack size), it is unpriced until
 *   the products are checked again.
 * - Cost by container, room and opening shares each item's cost among the takeoff records behind it
 *   by their quantity. What belongs to no container or room is shown as such.
 */
import { itemScope, type PriceSource } from '@contain3r/catalog';
import { containerRect, detectRooms, detectSpaces, openingNeighbour, type Room } from '@contain3r/geometry';
import {
  CONTRACTOR_TRADES,
  COST_CATEGORY_IDS,
  COST_PHASE_IDS,
  RATE_STATUS_LABELS,
  contractorSummary,
  hourKind,
  rateSummary,
  systemFor,
  type AlternativeDesign,
  type ContractorTrade,
  type CostCategory,
  type CostPhase,
  type Design,
  type EstimateRevision,
  type PriceClass,
  type RateCategory,
  type RateSummary,
  type SurfaceClass,
} from '@contain3r/model/v4';
import { insulationSurvey, systemPerformance } from './insulation.js';
import { structureReport, type StructureReport } from './structure-plan.js';
import { type ItemTotal, type QuantityRecord, type TakeoffV2 } from './takeoff2/engine.js';

const SQFT_MM2 = 92_903.04;

/* ------------------------------------------------------------------ product prices */

/** An approved product's price from the last products check. */
export interface ProductPrice {
  itemKey: string;
  offerId: string;
  productName: string;
  supplierName?: string;
  /** the quantity and unit the check was made for */
  quantity: number;
  unit: string;
  packs: number | null;
  /** what those packs provide in the item's unit; null when bought another way (sheet layout) */
  purchased: number | null;
  sellUnit: string;
  packPriceCents: number | null;
  extendedCents: number | null;
  source?: PriceSource;
  observedAt?: string;
}
export interface PriceBook {
  checkedAt: string;
  items: Readonly<Record<string, ProductPrice>>;
}

const SOURCE_CLASS: Readonly<Record<PriceSource, PriceClass>> = {
  quote: 'quote',
  'supplier-api': 'verified',
  'cached-verified': 'historical',
  'pricing-provider': 'catalog',
  'price-file': 'catalog',
  manufacturer: 'catalog',
  user: 'estimate',
  allowance: 'allowance',
};
/** directive §13 class of a price observation's source */
export const priceClassOf = (s: PriceSource | undefined): PriceClass => (s ? SOURCE_CLASS[s] : 'catalog');

export interface MaterialPrice {
  cents: number | null;
  /** the pack price of the check applied to a new quantity */
  repriced: boolean;
  packs: number | null;
  how: string;
}
const usd = (c: number) => `${c < 0 ? '−' : ''}$${(Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n: number) => String(Math.round(n * 100) / 100);

/** The cost of `quantity` of an item at its approved product's price. */
export function priceMaterial(p: ProductPrice, quantity: number, unit: string, approvedOfferId: string | undefined): MaterialPrice {
  const none = (how: string): MaterialPrice => ({ cents: null, repriced: false, packs: null, how });
  if (approvedOfferId !== p.offerId) return none('Another product was approved since the last check: check the products again.');
  if (unit !== p.unit) return none('The item’s unit changed since the last check: check the products again.');
  if (p.extendedCents === null || p.packPriceCents === null || p.packs === null) return none('The approved product has no current price.');
  const line = (packs: number) => `${packs} ${p.sellUnit} × ${usd(p.packPriceCents!)} = ${usd(packs * p.packPriceCents!)}`;
  if (Math.abs(quantity - p.quantity) < 1e-6) return { cents: p.extendedCents, repriced: false, packs: p.packs, how: line(p.packs) };
  if (p.purchased === null || p.packs <= 0 || p.purchased <= 0) return none('The quantity changed and this product is not bought by a pack size known here: check the products again.');
  const per = p.purchased / p.packs;
  const packs = Math.ceil(quantity / per - 1e-9);
  return {
    cents: packs * p.packPriceCents,
    repriced: true,
    packs,
    how: `${num(quantity)} ${unit} ÷ ${num(per)} per ${p.sellUnit}: ${line(packs)} (pack price of the last check; quantity breaks and minimum orders not checked again)`,
  };
}

/* ------------------------------------------------------------------ categories */

const TRADE_CATEGORY: Readonly<Record<string, CostCategory>> = {
  containers: 'containers',
  foundations: 'foundation',
  fabrication: 'cutting',
  steel: 'structure',
  welding: 'welding',
  sealing: 'waterproofing',
  waterproofing: 'waterproofing',
  coatings: 'corrosion',
  roofing: 'roofing',
  insulation: 'insulation',
  framing: 'framing',
  flooring: 'flooring',
  openings: 'openings',
};
export function itemCategory(itemKey: string, trade: string): CostCategory {
  if (itemKey === 'container.panel-removed' || itemKey === 'steel.cut-perimeter') return 'cutting';
  if (/^(weld|welding)\.|^(coating|inspection)\.weld/.test(itemKey)) return 'welding';
  if (itemKey === 'structure.roof-framing') return 'roofing';
  if (trade === 'exterior' && itemKey.startsWith('coating.')) return 'corrosion';
  if (trade === 'tile' && itemKey.startsWith('tile.floor')) return 'flooring';
  return TRADE_CATEGORY[trade] ?? 'other';
}
/** rate categories that always have their own row, whatever items they are priced on */
const RATE_ROW: Partial<Record<RateCategory, CostCategory>> = {
  container: 'containers',
  'site-preparation': 'site',
  hvac: 'hvac',
  mobilization: 'delivery',
  'equipment-delivery': 'delivery',
  'material-delivery': 'delivery',
  engineering: 'engineering',
  inspection: 'engineering',
  permit: 'engineering',
  'sales-tax': 'taxes',
  overhead: 'overhead',
  markup: 'overhead',
  contingency: 'contingency',
  material: 'other',
  'owner-materials': 'other',
};
/** of those, the ones that keep their row even when they are priced on takeoff items */
const ROW_WINS = new Set<RateCategory>(['site-preparation', 'hvac', 'mobilization', 'equipment-delivery', 'material-delivery', 'engineering', 'inspection', 'permit']);
const CONTRACTOR_CATEGORY: Readonly<Record<ContractorTrade, CostCategory>> = {
  general: 'general',
  electrical: 'other',
  plumbing: 'other',
  hvac: 'hvac',
  steel: 'cutting',
  foundations: 'foundation',
  framing: 'framing',
  insulation: 'insulation',
  drywall: 'other',
  roofing: 'roofing',
  openings: 'openings',
  flooring: 'flooring',
  tile: 'other',
  painting: 'other',
  cabinets: 'other',
  decks: 'other',
  exterior: 'corrosion',
  site: 'site',
  engineering: 'engineering',
  other: 'other',
};
const CATEGORY_PHASE: Readonly<Record<CostCategory, CostPhase>> = {
  containers: 'containers',
  site: 'site',
  foundation: 'site',
  cutting: 'fabrication',
  structure: 'fabrication',
  welding: 'fabrication',
  waterproofing: 'envelope',
  corrosion: 'envelope',
  roofing: 'envelope',
  insulation: 'interior',
  framing: 'interior',
  flooring: 'finishes',
  openings: 'envelope',
  hvac: 'services',
  other: 'finishes',
  general: 'whole',
  delivery: 'containers',
  engineering: 'design',
  taxes: 'whole',
  overhead: 'whole',
  contingency: 'whole',
};
const SERVICE_TRADES = new Set(['plumbing', 'electrical', 'hvac']);

/* ------------------------------------------------------------------ the estimate */

export interface CostColumns {
  materialCents: number;
  labourCents: number;
  equipmentCents: number;
  contractCents: number;
  otherCents: number;
  totalCents: number;
}
const zero = (): CostColumns => ({ materialCents: 0, labourCents: 0, equipmentCents: 0, contractCents: 0, otherCents: 0, totalCents: 0 });
const COLUMNS = Object.keys(zero()) as (keyof CostColumns)[];
const addTo = (a: CostColumns, b: CostColumns) => {
  for (const k of COLUMNS) a[k] += b[k];
};

/** priced; its price is in a contractor's line or owner-supplied; or still without one */
export type CostStatus = 'priced' | 'covered' | 'owner' | 'unpriced' | 'info';
export interface CostLine extends CostColumns {
  key: string;
  kind: 'item' | 'rate' | 'contractor';
  label: string;
  category: CostCategory;
  phase: CostPhase;
  trade: string;
  itemKey?: string;
  quantity: number | null;
  unit: string;
  status: CostStatus;
  /** the pack price of the last check on a changed quantity */
  repriced: boolean;
  /** how each part of the cost was worked out */
  how: string[];
  product?: { name: string; supplier?: string; class: PriceClass; observedAt?: string };
  confidence?: ItemTotal['confidence'];
  /** records of this item without a quantity */
  gaps: number;
}
export interface CostBucket {
  key: string;
  label: string;
  cents: number;
  /** items in it that have no price yet */
  unpriced: number;
}
export interface MissingInfo {
  code: 'products' | 'unpriced' | 'hours' | 'rates' | 'contractors' | 'expired' | 'double' | 'gaps' | 'engineering' | 'scope' | 'budget';
  severity: 'warning' | 'info';
  text: string;
  /** element id of the section of the Quantities tab where it is entered */
  where?: string;
}
export interface ProjectEstimate {
  lines: CostLine[];
  categories: (CostColumns & { id: CostCategory; unpriced: number })[];
  totals: CostColumns;
  complete: boolean;
  /** items that need a price, and how many have one */
  toPrice: number;
  priced: number;
  /** part of the total by how sure the price is */
  knownCents: number;
  allowanceCents: number;
  byClass: Partial<Record<PriceClass, number>>;
  unpriced: { key: string; label: string; quantity: number | null; unit: string; category: CostCategory; why: string }[];
  byContainer: CostBucket[];
  byRoom: CostBucket[];
  byOpening: CostBucket[];
  byPhase: CostBucket[];
  byTrade: CostBucket[];
  /** finished floor of the conditioned containers */
  livingSf: number;
  perLivingSfCents: number | null;
  /** nominal R-value by surface, where the insulation design gives one value for every container */
  insulation: { surface: SurfaceClass; nominalR: number | null }[];
  engineering: { items: string[]; flags: string[] };
  missing: MissingInfo[];
  rates: RateSummary;
}

export interface EstimateInput {
  doc: Design | AlternativeDesign;
  takeoff: TakeoffV2;
  prices: PriceBook | null;
  now: Date;
  rooms?: readonly Room[];
}

const SURFACES: SurfaceClass[] = ['exterior-wall', 'roof', 'floor'];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const listed = (xs: readonly string[], max = 6) => (xs.length > max ? `${xs.slice(0, max).join(', ')} and ${xs.length - max} more` : xs.join(', '));

export function projectEstimate({ doc: input, takeoff, prices, now, rooms: given }: EstimateInput): ProjectEstimate {
  const doc = input as Design;
  const items = takeoff.items;
  const byKey = new Map(items.map((i) => [i.itemKey, i]));
  const contractors = Object.values(doc.contractors ?? {});
  // a contractor's price covers a trade once it is included and priced
  const inPrice = contractors.filter((c) => c.include && typeof c.amountCents === 'number');
  const covers = (trade: string, materials: boolean) => inPrice.some((c) => (!materials || c.includesMaterials) && (CONTRACTOR_TRADES[c.trade].takeoff as readonly string[]).includes(trade));

  // material prices at this design's quantities
  const material = new Map<string, MaterialPrice>();
  for (const it of items) {
    const p = prices && Object.hasOwn(prices.items, it.itemKey) ? prices.items[it.itemKey] : undefined;
    if (p && doc.materials?.[it.itemKey]) material.set(it.itemKey, priceMaterial(p, it.withWaste, it.unit, doc.materials[it.itemKey]!.offerId));
  }
  const approved = prices ? [...material].map(([itemKey, m]) => ({ itemKey, extendedCents: m.cents })) : null;
  const rates = rateSummary(doc.rates, items, { approved, contractors: doc.contractors });
  const rateOf = doc.rates ?? {};

  /* lines per takeoff item */
  const perItem = new Map<string, CostColumns & { how: string[]; material: boolean }>();
  const at = (k: string) => perItem.get(k) ?? perItem.set(k, { ...zero(), how: [], material: false }).get(k)!;
  const lines: CostLine[] = [];
  const ownerItems = new Set<string>();
  for (const l of rates.lines) {
    if (l.status !== 'priced' && l.status !== 'diy') continue;
    const ownRow = ROW_WINS.has(l.category);
    if (l.group === 'owner-materials' && l.from.length) {
      for (const f of l.from) ownerItems.add(f.itemKey);
      continue;
    }
    if (l.shares.length && !ownRow) {
      for (const s of l.shares) {
        const c = at(s.itemKey);
        if (l.group === 'materials') {
          c.materialCents += s.cents;
          c.material = true;
        } else if (l.group === 'labour') c.labourCents += s.cents;
        else if (l.group === 'equipment') c.equipmentCents += s.cents;
        else c.otherCents += s.cents;
        c.how.push(`${l.label}: ${l.formula}${l.shares.length > 1 ? `; ${usd(s.cents)} of it here, by quantity` : ''}`);
      }
      continue;
    }
    if (l.status === 'diy') {
      for (const f of l.from) at(f.itemKey).how.push(`${l.label}: ${l.formula}`);
      continue;
    }
    const cents = l.costCents ?? 0;
    const col = zero();
    if (l.group === 'materials' || l.group === 'owner-materials') col.materialCents = cents;
    else if (l.group === 'labour') col.labourCents = cents;
    else if (l.group === 'equipment') col.equipmentCents = cents;
    else col.otherCents = cents;
    col.totalCents = cents;
    const category = RATE_ROW[l.category] ?? 'general';
    lines.push({ ...col, key: `rate:${l.id}`, kind: 'rate', label: l.label, category, phase: CATEGORY_PHASE[category], trade: '', quantity: l.quantity, unit: l.unit === 'percent' ? '$' : l.unit === 'lump' ? '' : l.unit, status: 'priced', repriced: false, how: [l.formula], gaps: 0 });
  }

  const unpriced: ProjectEstimate['unpriced'] = [];
  const unpricedHours = new Set(rates.unpricedHours.map((h) => h.itemKey));
  let toPrice = 0;
  let priced = 0;
  let missingQuantity = 0;
  for (const it of items) {
    const c = perItem.get(it.itemKey);
    const m = material.get(it.itemKey);
    const owner = ownerItems.has(it.itemKey);
    const cost: CostColumns = { ...zero(), ...(c ? { materialCents: c.materialCents, labourCents: c.labourCents, equipmentCents: c.equipmentCents, otherCents: c.otherCents } : {}) };
    if (owner) cost.materialCents = 0;
    else if (typeof m?.cents === 'number') cost.materialCents += m.cents;
    cost.totalCents = cost.materialCents + cost.labourCents + cost.equipmentCents + cost.otherCents;
    const how = [...(typeof m?.cents === 'number' ? [`Material: ${m.how}`] : []), ...(c?.how ?? [])];
    const empty = it.gaps === it.records;
    const needsQuantity = it.withWaste > 0 || empty;
    const scope = it.unit === 'hr' ? 'hours' : itemScope(it.itemKey);
    const category = itemCategory(it.itemKey, it.trade);
    let status: CostStatus;
    let why = '';
    if (scope === 'hours') {
      if (unpricedHours.has(it.itemKey) && covers(it.trade, false)) status = 'covered';
      else if (unpricedHours.has(it.itemKey) && it.withWaste > 0) {
        status = 'unpriced';
        why = `no rate for these ${hourKind(it.itemKey) === 'equipment' ? 'equipment' : 'labour'} hours`;
      } else status = c ? 'priced' : 'info';
    } else if (scope === 'measure' || scope === 'work') status = cost.totalCents !== 0 ? 'priced' : 'info';
    else if (owner) status = 'owner';
    else if (typeof m?.cents === 'number' || c?.material || (c && (scope === 'service' || it.itemKey.startsWith('disposal.')) && c.how.length > 0)) status = 'priced';
    else if (covers(it.trade, scope !== 'service')) status = 'covered';
    else if (!needsQuantity) status = 'info';
    else {
      status = 'unpriced';
      why = empty ? 'its quantity is missing in the takeoff' : (m?.how ?? (doc.materials?.[it.itemKey] ? 'product approved; check the products for its price' : scope === 'engineering' ? 'sized by the engineer: no price until then, or enter an allowance' : 'no approved product and no unit price'));
    }
    if (status !== 'info') {
      toPrice++;
      if (status !== 'unpriced') priced++;
      if (it.gaps > 0) missingQuantity++;
    }
    if (status === 'unpriced') unpriced.push({ key: it.itemKey, label: it.label, quantity: empty ? null : it.withWaste, unit: it.unit, category, why });
    if (status === 'info' && !how.length) continue;
    const p = m ? prices!.items[it.itemKey]! : undefined;
    lines.push({
      ...cost,
      key: `item:${it.itemKey}`,
      kind: 'item',
      label: it.label,
      category,
      phase: SERVICE_TRADES.has(it.trade) ? 'services' : CATEGORY_PHASE[category],
      trade: it.trade,
      itemKey: it.itemKey,
      quantity: empty ? null : it.withWaste,
      unit: it.unit,
      status,
      repriced: !!m?.repriced && !owner,
      how: status === 'unpriced' ? [...how, `Not priced: ${why}.`] : owner ? [...how, 'You supply this material: its price is not counted.'] : status === 'covered' ? [...how, 'In a contractor’s price.'] : how,
      ...(p ? { product: { name: p.productName, ...(p.supplierName ? { supplier: p.supplierName } : {}), class: priceClassOf(p.source), ...(p.observedAt ? { observedAt: p.observedAt } : {}) } } : {}),
      confidence: it.confidence,
      gaps: it.gaps,
    });
  }

  /* contractors */
  const cs = contractorSummary(doc.contractors, now, items.flatMap((i) => (material.has(i.itemKey) ? [{ itemKey: i.itemKey, trade: i.trade, extendedCents: material.get(i.itemKey)!.cents }] : [])));
  for (const c of contractors) {
    if (!c.include) continue;
    const category = CONTRACTOR_CATEGORY[c.trade];
    const cents = c.amountCents ?? 0;
    const has = typeof c.amountCents === 'number';
    toPrice++;
    if (has) priced++;
    else unpriced.push({ key: `contractor:${c.id}`, label: cs.lines.find((l) => l.id === c.id)!.label, quantity: null, unit: '', category, why: 'contractor included without a price' });
    lines.push({
      ...zero(),
      contractCents: cents,
      totalCents: cents,
      key: `contractor:${c.id}`,
      kind: 'contractor',
      label: cs.lines.find((l) => l.id === c.id)!.label,
      category,
      phase: SERVICE_TRADES.has(c.trade) ? 'services' : CATEGORY_PHASE[category],
      trade: CONTRACTOR_TRADES[c.trade].label,
      quantity: null,
      unit: '',
      status: has ? 'priced' : 'unpriced',
      repriced: false,
      how: [has ? `${c.basis === 'quote' ? 'Written quote' : 'Your estimate'} ${usd(cents)}${c.includesMaterials ? ', materials included' : ', labour only'}` : 'Not priced: contractor included without a price.'],
      gaps: 0,
    });
  }
  // rate lines that are in the total but have no amount yet
  const notCounted = rates.lines.filter((l) => !['priced', 'diy', 'excluded', 'replaced', 'covered', 'product-priced'].includes(l.status));
  for (const l of notCounted) {
    toPrice++;
    unpriced.push({ key: `rate:${l.id}`, label: l.label, quantity: l.quantity, unit: l.unit === 'percent' || l.unit === 'lump' ? '' : l.unit, category: RATE_ROW[l.category] ?? 'general', why: RATE_STATUS_LABELS[l.status] });
  }

  /* totals */
  const totals = zero();
  const categories = COST_CATEGORY_IDS.map((id) => ({ id, ...zero(), unpriced: 0 }));
  const cat = new Map(categories.map((c) => [c.id, c]));
  for (const l of lines) {
    addTo(totals, l);
    addTo(cat.get(l.category)!, l);
  }
  for (const u of unpriced) cat.get(u.category)!.unpriced++;

  /* how sure the prices are */
  const byClass: Partial<Record<PriceClass, number>> = {};
  const cls = (k: PriceClass, c: number) => {
    if (c) byClass[k] = (byClass[k] ?? 0) + c;
  };
  for (const l of rates.lines) if (l.costCents !== null && !(l.group === 'owner-materials' && l.from.length)) cls(rateOf[l.id]!.priceClass, l.costCents);
  for (const [k, m] of material) if (m.cents !== null && !ownerItems.has(k)) cls(m.repriced ? 'estimate' : priceClassOf(prices!.items[k]!.source), m.cents);
  for (const c of inPrice) cls(c.basis === 'quote' ? 'quote' : 'estimate', c.amountCents!);
  const knownCents = (byClass.verified ?? 0) + (byClass.quote ?? 0) + (byClass.catalog ?? 0);

  /* where the money goes */
  const rooms = given ?? detectRooms(doc, detectSpaces(doc)).rooms;
  const alloc = allocate(doc, takeoff.records, lines, rooms, unpriced);
  const bucket = <K extends string>(ids: readonly K[], label: (k: K) => string, of: (l: { category: CostCategory; phase?: CostPhase; trade?: string }) => K) => {
    const m = new Map<K, CostBucket>(ids.map((k) => [k, { key: k, label: label(k), cents: 0, unpriced: 0 }]));
    const get = (k: K) => m.get(k) ?? m.set(k, { key: k, label: label(k), cents: 0, unpriced: 0 }).get(k)!;
    for (const l of lines) {
      const b = get(of(l));
      b.cents += l.totalCents;
      if (l.status === 'unpriced') b.unpriced++;
    }
    return [...m.values()].filter((b) => b.cents !== 0 || b.unpriced > 0);
  };
  const byPhase = bucket<CostPhase>(COST_PHASE_IDS, (k) => k, (l) => l.phase!);
  const byTrade = bucket<string>([], (k) => k || 'Not tied to a trade', (l) => l.trade ?? '').sort((a, b) => b.cents - a.cents || a.key.localeCompare(b.key));

  const survey = insulationSurvey(doc);
  const livingSf = (doc.insulation ? survey.finishedMm2 : survey.originalMm2) / SQFT_MM2;
  const report = structureReport(doc, takeoff);
  const engineering = engineeringOutstanding(items, report);
  const complete = unpriced.length === 0 && missingQuantity === 0 && toPrice > 0;
  const est: ProjectEstimate = {
    lines: lines.sort((a, b) => COST_CATEGORY_IDS.indexOf(a.category) - COST_CATEGORY_IDS.indexOf(b.category) || b.totalCents - a.totalCents || a.key.localeCompare(b.key)),
    categories,
    totals,
    complete,
    toPrice,
    priced,
    knownCents,
    allowanceCents: totals.totalCents - knownCents,
    byClass,
    unpriced,
    ...alloc,
    byPhase,
    byTrade,
    livingSf,
    perLivingSfCents: livingSf > 0 && totals.totalCents > 0 ? Math.round(totals.totalCents / livingSf) : null,
    insulation: insulationValues(doc, survey.containers.filter((c) => c.conditioned).map((c) => c.id), survey.present),
    engineering,
    missing: [],
    rates,
  };
  est.missing = missingInfo(doc, est, takeoff, prices, cs, byKey);
  return est;
}

/** nominal R per surface: one number only when every conditioned container has the same */
function insulationValues(doc: Design, containers: readonly string[], present: ReadonlySet<SurfaceClass>): ProjectEstimate['insulation'] {
  const d = doc.insulation;
  if (!d) return [];
  return SURFACES.filter((s) => present.has(s)).map((surface) => {
    const rs = new Set(containers.map((id) => {
      const sys = systemFor(d, id, surface);
      return sys ? systemPerformance(sys, surface).nominalR : null;
    }));
    return { surface, nominalR: rs.size === 1 ? [...rs][0]! : null };
  });
}

function engineeringOutstanding(items: readonly ItemTotal[], report: StructureReport): ProjectEstimate['engineering'] {
  return {
    items: items.filter((i) => i.confidence === 'preliminary-engineering' && i.gaps < i.records).map((i) => i.label),
    flags: [...new Set(report.flags.filter((f) => f.code !== 'safety-open' && f.code !== 'hot-work-before-foam').map((f) => f.message))],
  };
}

function missingInfo(doc: Design, e: ProjectEstimate, t: TakeoffV2, prices: PriceBook | null, cs: ReturnType<typeof contractorSummary>, byKey: ReadonlyMap<string, ItemTotal>): MissingInfo[] {
  const out: MissingInfo[] = [];
  const add = (code: MissingInfo['code'], severity: MissingInfo['severity'], text: string, where?: string) => out.push({ code, severity, text, ...(where ? { where } : {}) });
  const itemsOnly = e.unpriced.filter((u) => byKey.has(u.key));
  const hours = itemsOnly.filter((u) => u.unit === 'hr');
  const products = itemsOnly.filter((u) => u.unit !== 'hr');
  if (!prices && Object.keys(doc.materials ?? {}).length) add('products', 'warning', 'Approved products are not priced yet: run Products and prices.', 'matching');
  if (products.length) add('unpriced', 'warning', `${plural(products.length, 'item')} without a price: ${listed(products.map((u) => u.label))}. Approve a product, or enter a unit price under rates.`, 'rates');
  if (hours.length) add('hours', 'warning', `${plural(hours.length, 'line')} of hours without a rate: ${listed(hours.map((u) => u.label))}.`, 'rates');
  const rl = e.unpriced.filter((u) => u.key.startsWith('rate:'));
  if (rl.length) add('rates', 'warning', `${plural(rl.length, 'rate line')} not counted: ${listed(rl.map((u) => `${u.label} (${u.why})`))}.`, 'rates');
  if (cs.includedUnpriced) add('contractors', 'warning', `${plural(cs.includedUnpriced, 'included contractor')} without a price.`, 'contractors');
  if (cs.expired) add('expired', 'warning', `${plural(cs.expired, 'contractor quote')} past the expiry date.`, 'contractors');
  if (cs.doubleCounted || e.rates.doubleCharge) add('double', 'warning', 'A contractor’s price may repeat materials or labour counted elsewhere: see the lines marked there.', cs.doubleCounted ? 'contractors' : 'rates');
  if (t.gaps) add('gaps', 'warning', `${plural(t.gaps, 'takeoff line')} without a quantity (missing specifications).`, 'takeoff2');
  const eng = e.engineering.items.length + e.engineering.flags.length;
  if (eng) add('engineering', 'warning', `Engineering outstanding: ${plural(e.engineering.items.length, 'preliminary quantity').replace('quantitys', 'quantities')}, ${plural(e.engineering.flags.length, 'open structural point')}.`, 'structure');
  const has = (c: CostCategory) => e.lines.some((l) => l.category === c && l.status !== 'unpriced') || e.unpriced.some((u) => u.category === c);
  const scope: [CostCategory, string, string][] = [
    ['site', 'site preparation', 'rates'],
    ['foundation', 'a foundation', 'foundation'],
    ['hvac', 'HVAC and humidity control', 'rates'],
    ['delivery', 'deliveries and crane', 'rates'],
    ['engineering', 'engineering, inspections and permits', 'rates'],
    ['taxes', 'sales tax', 'rates'],
    ['contingency', 'a contingency', 'rates'],
  ];
  const none = scope.filter(([c]) => !has(c));
  if (none.length) add('scope', 'info', `Nothing entered for ${listed(none.map((x) => x[1]), 10)}.`, none[0]![2]);
  if (doc.budget?.totalCents === undefined) add('budget', 'info', 'No budget entered.', 'cost-budget');
  return out;
}

/* ------------------------------------------------------------------ by container, room and opening */

function allocate(doc: Design, records: readonly QuantityRecord[], lines: readonly CostLine[], rooms: readonly Room[], unpriced: ProjectEstimate['unpriced']) {
  const E = doc.entities;
  const rects = Object.values(E).flatMap((e) => (e.kind === 'container' ? [{ id: e.id, levelId: e.levelId, r: containerRect(e) }] : []));
  const inside = (levelId: string, x: number, y: number) => rects.filter((c) => c.levelId === levelId && x >= c.r.minX && x <= c.r.maxX && y >= c.r.minY && y <= c.r.maxY).map((c) => c.id);
  const boxes = Object.values(E).filter((e) => e.kind === 'container');
  type Place = { containers: string[]; at?: { levelId: string; x: number; y: number } };
  const memo = new Map<string, Place>();
  const placeOf = (id: string): Place => {
    const hit = memo.get(id);
    if (hit) return hit;
    const e = Object.hasOwn(E, id) ? E[id] : undefined;
    let p: Place = { containers: [] };
    memo.set(id, p);
    if (e?.kind === 'container') p = { containers: [e.id] };
    else if (e?.kind === 'join') p = { containers: [e.a, e.b] };
    else if (e?.kind === 'wall' || e?.kind === 'furniture') {
      const x = e.kind === 'wall' ? (e.x1 + e.x2) / 2 : e.cx;
      const y = e.kind === 'wall' ? (e.y1 + e.y2) / 2 : e.cy;
      p = { containers: inside(e.levelId, x, y), at: { levelId: e.levelId, x, y } };
    } else if (e?.kind === 'opening') {
      if (e.hostId === null) p = { containers: inside(e.levelId, e.cx, e.cy) };
      else {
        const host = E[e.hostId];
        if (host?.kind === 'container') {
          // an opening in a wall shared with a touching container belongs to both
          const n = openingNeighbour(e, host, boxes.filter((c) => c.id !== host.id && c.levelId === host.levelId));
          p = { containers: n ? [host.id, n.id] : [host.id] };
        } else p = placeOf(e.hostId);
      }
    }
    memo.set(id, p);
    return p;
  };
  const member = (id: string) => doc.structure?.members[id]?.elementId ?? doc.structure?.connections[id]?.elementId ?? null;

  const byItem = new Map<string, QuantityRecord[]>();
  for (const r of records) (byItem.get(r.itemKey) ?? byItem.set(r.itemKey, []).get(r.itemKey)!).push(r);
  const con = new Map<string, number>();
  const room = new Map<string, number>();
  const open = new Map<string, number>();
  const unC = new Map<string, Set<string>>();
  const unO = new Map<string, Set<string>>();
  const put = (m: Map<string, number>, k: string, c: number) => m.set(k, (m.get(k) ?? 0) + c);
  const mark = (m: Map<string, Set<string>>, k: string, item: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(item);
  const roomsOf = new Map<string, { key: string; area: number }[]>();
  for (const r of rooms) for (const [c, a] of Object.entries(r.floorByContainer)) (roomsOf.get(c) ?? roomsOf.set(c, []).get(c)!).push({ key: r.key, area: a });
  const roomAt = (p: NonNullable<Place['at']>) => rooms.find((r) => r.levelId === p.levelId && p.x >= r.bounds.minX && p.x <= r.bounds.maxX && p.y >= r.bounds.minY && p.y <= r.bounds.maxY);
  const missing = new Set(unpriced.map((u) => u.key));

  const elementOf = (r: QuantityRecord): string | null => {
    const k = r.subject.kind as string;
    if (k === 'opening' || k === 'join' || k === 'cut') return Object.hasOwn(E, r.subject.id) ? r.subject.id : null;
    const el = member(r.subject.id);
    return el && Object.hasOwn(E, el) ? el : null;
  };
  const spread = (r: QuantityRecord, cents: number, itemKey: string, isMissing: boolean) => {
    const el = elementOf(r);
    if (el) {
      if (cents) put(open, el, cents);
      if (isMissing) mark(unO, el, itemKey);
    }
    const subject = el ?? r.subject.id;
    const own = Object.hasOwn(E, subject) ? placeOf(subject) : null;
    const containers = own ? own.containers : [...new Set(r.sources.flatMap((s) => placeOf(s.entityId).containers))];
    if (!containers.length) return;
    const each = cents / containers.length;
    const exact = own?.at && r.subject.kind === 'furniture' ? roomAt(own.at) : undefined;
    for (const c of containers) {
      if (cents) put(con, c, each);
      if (isMissing) mark(unC, c, itemKey);
      if (exact || !cents) continue;
      const rs = roomsOf.get(c) ?? [];
      const area = rs.reduce((s, x) => s + x.area, 0);
      if (area > 0) for (const x of rs) put(room, x.key, (each * x.area) / area);
    }
    if (exact && cents) put(room, exact.key, cents);
  };
  for (const l of lines) {
    if (l.kind !== 'item') continue;
    const recs = byItem.get(l.itemKey!) ?? [];
    const w = recs.map((r) => Math.max(0, (r.required ?? 0) * (1 + (r.waste?.factor ?? 0))));
    const sum = w.reduce((a, b) => a + b, 0);
    const isMissing = missing.has(l.itemKey!);
    recs.forEach((r, i) => spread(r, sum > 0 ? (l.totalCents * w[i]!) / sum : 0, l.itemKey!, isMissing));
  }
  const total = lines.reduce((s, l) => s + l.totalCents, 0);
  const done = (m: Map<string, number>, un: Map<string, Set<string>> | null, label: (k: string) => string, rest: string): CostBucket[] => {
    const rows = [...new Set([...m.keys(), ...(un?.keys() ?? [])])].map((k) => ({ key: k, label: label(k), cents: Math.round(m.get(k) ?? 0), unpriced: un?.get(k)?.size ?? 0 }));
    rows.sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
    const left = total - rows.reduce((s, r) => s + r.cents, 0);
    if (rows.length && left) rows.push({ key: '', label: rest, cents: left, unpriced: 0 });
    return rows;
  };
  const levelName = new Map(doc.levels.map((l) => [l.id, l.name]));
  const conLabel = (id: string) => {
    const e = E[id];
    if (e?.kind !== 'container') return id;
    return `${e.label || `Container ${boxes.indexOf(e) + 1}`}${doc.levels.length > 1 ? ` (${levelName.get(e.levelId)})` : ''}`;
  };
  const roomOf = new Map(rooms.map((r, i) => [r.key, { r, i }]));
  const roomLabel = (k: string) => {
    const x = roomOf.get(k);
    if (!x) return k;
    const t = x.r.tag;
    const name = t?.name || (t?.use && t.use !== 'unassigned' ? t.use[0]!.toUpperCase() + t.use.slice(1) : `Room ${x.i + 1}`);
    return `${name}${doc.levels.length > 1 ? ` (${levelName.get(x.r.levelId)})` : ''}`;
  };
  const openLabel = (id: string) => {
    const e = E[id];
    if (e?.kind === 'join') return `Wall removal, ${conLabel(e.a)} to ${conLabel(e.b)}`;
    if (e?.kind !== 'opening') return id;
    const host = e.hostId ? E[e.hostId] : undefined;
    return `${e.type.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())} ${Math.round(e.widthMm / 25.4)} × ${Math.round(e.heightMm / 25.4)} in${host?.kind === 'container' ? `, ${conLabel(host.id)}` : ''}`;
  };
  return {
    byContainer: done(con, unC, conLabel, 'Not tied to a container'),
    byRoom: done(room, null, roomLabel, 'Not tied to a room'),
    byOpening: done(open, unO, openLabel, 'Everything else'),
  };
}

/* ------------------------------------------------------------------ comparison */

export type ChangeGroup = 'materials' | 'steel' | 'fabrication' | 'labour' | 'envelope' | 'other';
export const CHANGE_GROUP_LABELS: Readonly<Record<ChangeGroup, string>> = {
  materials: 'Materials',
  steel: 'Steel reinforcement',
  fabrication: 'Welding and fabrication',
  labour: 'Labour and equipment',
  envelope: 'Insulation, roofing and waterproofing',
  other: 'Contractors, fees, tax and contingency',
};
const ENVELOPE = new Set<CostCategory>(['insulation', 'waterproofing', 'corrosion', 'roofing']);
const groupOf = (l: CostLine): ChangeGroup =>
  l.kind !== 'item' ? 'other' : l.unit === 'hr' ? 'labour' : l.category === 'structure' ? 'steel' : l.category === 'welding' || l.category === 'cutting' ? 'fabrication' : ENVELOPE.has(l.category) ? 'envelope' : 'materials';

export interface ItemChange {
  key: string;
  label: string;
  group: ChangeGroup;
  unit: string;
  before: number | null;
  after: number | null;
  beforeCents: number;
  afterCents: number;
  /** not priced before or after: its cost is not in the change */
  unpriced: boolean;
}
export interface EstimateChange {
  items: ItemChange[];
  groups: { id: ChangeGroup; cents: number; changed: number }[];
  beforeCents: number;
  afterCents: number;
  deltaCents: number;
  /** of the earlier total; null when that is not above zero */
  percent: number | null;
  beforeSf: number;
  afterSf: number;
  /** structural points and preliminary items that appear or go away */
  engineeringAdded: string[];
  engineeringRemoved: string[];
  /** changed items whose cost is not in the figures */
  unpricedChanges: number;
  /** both estimates fully priced */
  complete: boolean;
}

/** What changes from one estimate to another. */
export function compareEstimates(a: ProjectEstimate, b: ProjectEstimate): EstimateChange {
  // unpriced lines without cost still have a line; measurements without cost have none
  const A = new Map(a.lines.map((l) => [l.key, l]));
  const B = new Map(b.lines.map((l) => [l.key, l]));
  const items: ItemChange[] = [];
  for (const key of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(key);
    const y = B.get(key);
    const l = (y ?? x)!;
    const before = x?.quantity ?? null;
    const after = y?.quantity ?? null;
    const same = (before === null && after === null) || (before !== null && after !== null && Math.abs(before - after) < 1e-6);
    if (x && y && same && x.totalCents === y.totalCents && x.status === y.status) continue;
    items.push({ key, label: l.label, group: groupOf(l), unit: l.unit, before, after, beforeCents: x?.totalCents ?? 0, afterCents: y?.totalCents ?? 0, unpriced: x?.status === 'unpriced' || y?.status === 'unpriced' });
  }
  items.sort((p, q) => Math.abs(q.afterCents - q.beforeCents) - Math.abs(p.afterCents - p.beforeCents) || p.label.localeCompare(q.label) || p.key.localeCompare(q.key));
  const groups = (Object.keys(CHANGE_GROUP_LABELS) as ChangeGroup[]).map((id) => {
    const own = items.filter((i) => i.group === id);
    return { id, cents: own.reduce((s, i) => s + i.afterCents - i.beforeCents, 0), changed: own.length };
  });
  const ea = new Set([...a.engineering.items, ...a.engineering.flags]);
  const eb = new Set([...b.engineering.items, ...b.engineering.flags]);
  const before = a.totals.totalCents;
  const after = b.totals.totalCents;
  return {
    items,
    groups,
    beforeCents: before,
    afterCents: after,
    deltaCents: after - before,
    percent: before > 0 ? ((after - before) / before) * 100 : null,
    beforeSf: a.livingSf,
    afterSf: b.livingSf,
    engineeringAdded: [...eb].filter((x) => !ea.has(x)),
    engineeringRemoved: [...ea].filter((x) => !eb.has(x)),
    unpricedChanges: items.filter((i) => i.unpriced).length,
    complete: a.complete && b.complete,
  };
}

/** The estimate as a revision to save in the design. */
export function estimateRevision(e: ProjectEstimate, prices: PriceBook | null, id: string, label: string, at: Date): EstimateRevision {
  const unit: Record<string, number> = {};
  for (const l of e.lines) {
    const p = l.itemKey ? prices?.items[l.itemKey] : undefined;
    if (l.product && p?.packPriceCents != null && l.status === 'priced') unit[l.itemKey!] = p.packPriceCents;
  }
  return {
    id,
    at: at.toISOString(),
    label,
    totalCents: e.totals.totalCents,
    complete: e.complete,
    priced: e.priced,
    toPrice: e.toPrice,
    livingSf: Math.round(e.livingSf * 10) / 10,
    byCategory: Object.fromEntries(e.categories.filter((c) => c.totalCents !== 0).map((c) => [c.id, c.totalCents])),
    byClass: { ...e.byClass },
    ...(Object.keys(unit).length ? { unitPrices: Object.fromEntries(Object.entries(unit).slice(0, 1000)) } : {}),
  };
}
