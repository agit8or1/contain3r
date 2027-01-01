/**
 * Prices the owner collected for the estimate: from quotes, suppliers or a price list (cost directive, sections 8 and 9).
 * They stay in the design file. Which one is used is worked out here: for the place of the home first, then its state,
 * then the country; a price from somewhere else is kept and never used.
 */
import * as z from 'zod/mini';

export const PRICE_UNITS = ['ea', 'sf', 'lf'] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];
export interface PriceNote {
  /** the line of the estimate it is for, such as plan.finBoardWall */
  key: string;
  cents: number;
  unit: PriceUnit;
  supplier: string;
  /** of the price, YYYY-MM-DD */
  date: string;
  includes: 'installed' | 'material';
  /** town, county, state or ZIP it holds for; absent: anywhere in the country */
  place?: string;
  product?: string;
  /** holds from this quantity on */
  from?: number;
  /** hundredths of a percent on top; absent: nothing is said about tax */
  taxBp?: number;
  deliveryCents?: number;
  expires?: string;
  /** offered for this home */
  quote?: true;
}
export const PRICE_NOTE_LIMIT = 2000;
/** older than this is called old, unless the owner sets another number of days */
export const FRESH_DAYS = 365;

const words = (n: number) => z.string().check(z.minLength(1), z.maxLength(n));
const isDay = (x: string) => { const t = Date.parse(`${x}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(t) && new Date(t).toISOString().startsWith(x); };
const day = z.string().check(z.refine(isDay));
export const PRICE_KEY = /^[a-z]+\.[A-Za-z0-9]{1,40}$/;
export const priceNoteSchema = z.object({
  key: z.string().check(z.regex(PRICE_KEY)),
  cents: z.int().check(z.minimum(1), z.maximum(10_000_000_000)),
  unit: z.enum(PRICE_UNITS),
  supplier: words(120),
  date: day,
  includes: z.enum(['installed', 'material']),
  place: z.optional(words(120)),
  product: z.optional(words(200)),
  from: z.optional(z.number().check(z.gt(0), z.lte(10_000_000))),
  taxBp: z.optional(z.int().check(z.minimum(0), z.maximum(3000))),
  deliveryCents: z.optional(z.int().check(z.minimum(0), z.maximum(1_000_000_000))),
  expires: z.optional(day),
  quote: z.optional(z.literal(true)),
});

const STATES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'
  .split(',').map((x) => [x.slice(0, 2).toLowerCase(), x.slice(3).toLowerCase()] as const);
const NATION = new Set(['us', 'usa', 'united states', 'national', 'nationwide']);
interface Spot { state: string | null; towns: string[]; nation: boolean }
/** "Jacksonville, Duval County, FL 32202" taken apart; a name that is both a state and a town counts as the state only when something stands before it */
export function readPlace(text: string): Spot {
  const parts = text.toLowerCase().split(',').flatMap((p) => { const m = /^(.*?)\s*\b(\d{5})(-\d{4})?$/.exec(p.trim()); return m ? [m[1]!, m[2]!] : [p.trim()]; }).map((p) => p.replace(/\s+/g, ' ').replace(/ (county|parish)$/, '')).filter(Boolean);
  let state: string | null = null;
  const towns: string[] = [];
  let nation = false;
  parts.forEach((p, i) => {
    const s = STATES.find(([a, b]) => p === a || p === b);
    if (NATION.has(p)) nation = true;
    else if (s && (i > 0 || parts.length === 1 || p === s[0])) state = s[0];
    else towns.push(p);
  });
  return { state, towns, nation };
}
export const PRICE_REACH = { local: 'for this place', state: 'for this state', nation: 'for the whole country', elsewhere: 'for somewhere else: not used' } as const;
export type PriceReach = keyof typeof PRICE_REACH;
export function reachOf(place: string | undefined, home: string | undefined): PriceReach {
  if (!place) return 'nation';
  const p = readPlace(place);
  if (!p.towns.length && !p.state) return 'nation';
  if (!home) return 'elsewhere';
  const h = readPlace(home);
  if (p.state && h.state && p.state !== h.state) return 'elsewhere';
  if (p.towns.length) return p.towns.some((t) => h.towns.includes(t)) ? 'local' : 'elsewhere';
  return p.state === h.state ? 'state' : 'elsewhere';
}

const RANK: Record<PriceReach, number> = { local: 0, state: 1, nation: 2, elsewhere: 9 };
/** The price to use for a line, or null: a quote for this home, then the nearest, then the newest; of one list the step that fits the quantity. */
export function pickPrice(notes: readonly PriceNote[], want: { key: string; unit: string; quantity: number; includes: readonly PriceNote['includes'][] }, home: string | undefined): PriceNote | null {
  const fit = notes.filter((n) => n.key === want.key && n.unit === want.unit && want.includes.includes(n.includes) && (n.from ?? 0) <= want.quantity && reachOf(n.place, home) !== 'elsewhere');
  return fit.sort((a, b) => Number(!!b.quote) - Number(!!a.quote) || RANK[reachOf(a.place, home)] - RANK[reachOf(b.place, home)] || b.date.localeCompare(a.date) || (b.from ?? 0) - (a.from ?? 0) || a.supplier.localeCompare(b.supplier) || a.cents - b.cents)[0] ?? null;
}
/** What the quantity comes to, with the tax and the delivery that go with the price. */
export const priceAmount = (n: PriceNote, quantity: number): number => Math.round(quantity * n.cents * (1 + (n.taxBp ?? 0) / 10000)) + (n.deliveryCents ?? 0);
/** Days since the price, and whether it is past its own end or older than the owner wants. */
export function priceAge(n: PriceNote, today: string, freshDays = FRESH_DAYS): { days: number; old: boolean; expired: boolean } {
  const days = Math.round((Date.parse(today) - Date.parse(n.date)) / 86_400_000);
  return { days, old: days > freshDays, expired: !!n.expires && n.expires < today };
}
/** Prices for the same line, unit and reach that lie more than a quarter apart: one of them may be for other work. */
export function priceConflicts(notes: readonly PriceNote[], home: string | undefined): { key: string; low: PriceNote; high: PriceNote }[] {
  const groups = new Map<string, PriceNote[]>();
  for (const n of notes) { const r = reachOf(n.place, home); if (r !== 'elsewhere') { const k = [n.key, n.unit, n.includes, r].join('|'); groups.set(k, [...(groups.get(k) ?? []), n]); } }
  return [...groups.values()].flatMap((g) => {
    const by = [...g].sort((a, b) => a.cents - b.cents);
    const [low, high] = [by[0]!, by.at(-1)!];
    return low.supplier !== high.supplier && high.cents > low.cents * 1.25 ? [{ key: low.key, low, high }] : [];
  });
}
