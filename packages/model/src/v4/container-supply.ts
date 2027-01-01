/**
 * What containers of each kind cost to buy, bring and make ready, as the owner was offered them (directive of 2026-12-31,
 * section 41). Every figure is for one container. A figure left out is not known; 0 means nothing to pay. The program
 * has no price of its own for any of this and fills none in.
 */
import { CONTAINER_SPECS, type SpecId } from './specs.js';

export const SUPPLY_KINDS = {
  new: 'New from the factory',
  'one-trip': 'One-trip',
  'nearly-new': 'Nearly new',
  'cargo-worthy': 'Used (cargo-worthy)',
  'weather-tight': 'Used (wind and watertight)',
  used: 'Used (condition not said)',
  'as-is': 'Used (as it is)',
  refurbished: 'Refurbished',
  modified: 'Already modified by someone else',
  specialty: 'Specialty, such as open side or insulated',
  owned: 'Already yours',
} as const;
export type SupplyKind = keyof typeof SUPPLY_KINDS;
export const SUPPLY_KIND_IDS = Object.keys(SUPPLY_KINDS) as SupplyKind[];

export const PREP_ITEMS = {
  assessment: 'Inspection and structural assessment',
  cleaning: 'Cleaning',
  surface: 'Surface preparation',
  remediation: 'Removing old paint and treated floors safely',
  repairs: 'Rust and dent repair',
  coating: 'Coating',
  flooring: 'Floor repair or replacement',
  seals: 'Door seals and gaskets',
  waste: 'Waste disposal',
} as const;
export type PrepItem = keyof typeof PREP_ITEMS;
export const PREP_ITEM_IDS = Object.keys(PREP_ITEMS) as PrepItem[];

export type SupplySize = SpecId | 'custom';
export const supplySizeLabel = (x: SupplySize): string => (x === 'custom' ? 'container of your own size' : CONTAINER_SPECS[x].label);
const SIZES = { ...CONTAINER_SPECS, custom: true };

export interface SupplyOffer {
  /** price by size, cents each */
  buy?: Partial<Record<SupplySize, number>>;
  transportCents?: number;
  prep?: Partial<Record<PrepItem, number>>;
  /** who offered it, and when */
  from?: string;
}
export interface ContainerSupply {
  offers: Partial<Record<SupplyKind, SupplyOffer>>;
  /** the kind the estimate counts with; absent: the averages of the program */
  chosen?: SupplyKind;
}
export const SUPPLY_LIMITS = { cents: 100_000_000, text: 200 } as const;

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cents = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= SUPPLY_LIMITS.cents;
/** From a file: a figure that cannot be read is named and left out, which leaves it unknown and never free. */
export function parseContainerSupply(v: unknown): { supply: ContainerSupply | null; bad: string[] } {
  if (!obj(v) || !obj(v.offers)) return { supply: null, bad: ['containerSupply'] };
  const bad: string[] = [];
  const figures = (x: unknown, known: object, at: string) => {
    if (x === undefined) return undefined;
    if (!obj(x)) { bad.push(at); return undefined; }
    const good = Object.entries(x).filter(([k, n]) => (Object.hasOwn(known, k) && cents(n)) || (bad.push(`${at}.${k.slice(0, 40)}`), false));
    return good.length ? Object.fromEntries(good) as Record<string, number> : undefined;
  };
  const offers: ContainerSupply['offers'] = {};
  for (const [k, x] of Object.entries(v.offers)) {
    const at = `containerSupply.${k.slice(0, 40)}`;
    if (!Object.hasOwn(SUPPLY_KINDS, k) || !obj(x)) { bad.push(at); continue; }
    const buy = figures(x.buy, SIZES, `${at}.buy`);
    const prep = figures(x.prep, PREP_ITEMS, `${at}.prep`);
    const o: SupplyOffer = { ...(buy ? { buy } : {}), ...(prep ? { prep } : {}) };
    if (cents(x.transportCents)) o.transportCents = x.transportCents;
    else if (x.transportCents !== undefined) bad.push(`${at}.transportCents`);
    if (typeof x.from === 'string' && x.from && x.from.length <= SUPPLY_LIMITS.text) o.from = x.from;
    else if (x.from !== undefined && x.from !== '') bad.push(`${at}.from`);
    if (Object.keys(o).length) offers[k as SupplyKind] = o;
  }
  const supply: ContainerSupply = { offers };
  if (v.chosen !== undefined) {
    if (typeof v.chosen === 'string' && Object.hasOwn(offers, v.chosen)) supply.chosen = v.chosen as SupplyKind;
    else bad.push('containerSupply.chosen');
  }
  return { supply: Object.keys(offers).length ? supply : null, bad };
}

export interface SupplyTotal {
  kind: SupplyKind;
  label: string;
  /** what is entered, for all containers of the design */
  buyCents: number;
  transportCents: number;
  prepCents: number;
  totalCents: number;
  /** what nobody has entered; while there is any, the total is only what is known so far */
  unknown: string[];
}
/** Each kind that has figures, for the containers of this design, in the order of the kinds. */
export function supplyTotals(s: ContainerSupply | undefined, specs: readonly SupplySize[]): SupplyTotal[] {
  const n = specs.length;
  if (!s || !n) return [];
  return SUPPLY_KIND_IDS.flatMap((kind): SupplyTotal[] => {
    const o = s.offers[kind];
    if (!o) return [];
    const buyCents = specs.reduce((t, x) => t + (o.buy?.[x] ?? 0), 0);
    const transportCents = n * (o.transportCents ?? 0);
    const prepCents = n * PREP_ITEM_IDS.reduce((t, k) => t + (o.prep?.[k] ?? 0), 0);
    const unknown = [
      ...[...new Set(specs)].filter((x) => o.buy?.[x] === undefined).map((x) => `price of a ${supplySizeLabel(x)}`),
      ...(o.transportCents === undefined ? ['transport'] : []),
      ...PREP_ITEM_IDS.filter((k) => o.prep?.[k] === undefined).map((k) => PREP_ITEMS[k].toLowerCase()),
    ];
    return [{ kind, label: SUPPLY_KINDS[kind], buyCents, transportCents, prepCents, totalCents: buyCents + transportCents + prepCents, unknown }];
  });
}
export interface SupplyRoom {
  kind: SupplyKind;
  label: string;
  /** what making ONE container ready may cost before it costs as much as the new one; below zero: it costs more already */
  roomCents: number;
  /** what is entered for making one ready, and what is not */
  spentCents: number;
  open: string[];
}
/** How much repair a kind can take before a new container would have cost no more; null without a new or one-trip kind that is complete. */
export function supplyRoom(totals: readonly SupplyTotal[], boxes: number): { against: SupplyTotal; kinds: SupplyRoom[] } | null {
  const fresh = (t: SupplyTotal) => t.kind === 'new' || t.kind === 'one-trip';
  const against = totals.filter((t) => fresh(t) && !t.unknown.length).sort((a, b) => a.totalCents - b.totalCents)[0];
  if (!against || !boxes) return null;
  const preps = new Set(PREP_ITEM_IDS.map((k) => PREP_ITEMS[k].toLowerCase()));
  const kinds = totals
    .filter((t) => !fresh(t) && t.unknown.every((x) => preps.has(x)))
    .map((t) => ({ kind: t.kind, label: t.label, roomCents: Math.round((against.totalCents - t.buyCents - t.transportCents) / boxes), spentCents: Math.round(t.prepCents / boxes), open: t.unknown }));
  return kinds.length ? { against, kinds } : null;
}
/** The same in sentences, one for each kind. */
export function supplyRoomText(totals: readonly SupplyTotal[], boxes: number): string[] {
  const r = supplyRoom(totals, boxes);
  const usd = (c: number) => `$${Math.round(c / 100).toLocaleString('en-US')}`;
  const ref = r?.against.label.toLowerCase();
  return (r?.kinds ?? []).map((k) =>
    k.roomCents <= 0
      ? `${k.label}: costs as much as ${ref} or more before any work on it.`
      : `${k.label}: making one ready may cost up to ${usd(k.roomCents)} before ${ref} would have cost no more. Entered so far: ${usd(k.spentCents)}${k.spentCents > k.roomCents ? ', which is past that' : ''}${k.open.length ? `; not known: ${k.open.join(', ')}` : ''}.`,
  );
}
/** Which costs least, in a sentence: only kinds with every figure are compared. */
export function supplyAdvice(totals: readonly SupplyTotal[]): string {
  const whole = totals.filter((t) => !t.unknown.length).sort((a, b) => a.totalCents - b.totalCents);
  const open = totals.filter((t) => t.unknown.length).map((t) => t.label.toLowerCase());
  const rest = open.length ? ` Not compared, for figures are missing: ${open.join('; ')}.` : '';
  if (whole.length < 2) return `Two kinds with every figure are needed to say which costs less.${rest}`;
  const [a, b] = whole as [SupplyTotal, SupplyTotal];
  const more = b.totalCents - a.totalCents;
  return `${more ? `${a.label} costs least, ready to build with: $${Math.round(more / 100).toLocaleString('en-US')} less than ${b.label.toLowerCase()}.` : `${a.label} and ${b.label.toLowerCase()} cost the same.`}${rest} Cost says nothing about how sound a container is.`;
}
