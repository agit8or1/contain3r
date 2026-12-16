/**
 * Supplier directory: real US suppliers with their public website and, where one was confirmed,
 * the address of their own site search, so a quantity line can open "search at <supplier>" in a
 * new browser tab. Links only: nothing is fetched, scraped or priced from these sites, and no
 * product, price or availability comes from this list (SUPPLIER-SOURCES.md). Checked 2026-12-16
 * (docs/design/research/supplier-directory-2026-12-16.md): websites and search addresses from the
 * suppliers' own pages, robots.txt, search-engine-indexed addresses or published API docs; a
 * search address that could not be confirmed is null. Coverage is approximate.
 */

export type DirectoryCategory = 'general' | 'lumber' | 'electrical' | 'plumbing' | 'hvac' | 'roofing' | 'insulation' | 'hardware' | 'appliances' | 'containers';

export interface DirectorySupplier {
  key: string;
  name: string;
  kind: 'retail' | 'distributor' | 'manufacturer' | 'dealer' | 'service';
  website: string;
  /** site search with `{q}` for the URL-encoded query, or null when none was confirmed */
  searchUrl: string | null;
  categories: readonly DirectoryCategory[];
  coverage: string;
  notes: string;
}

const ALL: readonly DirectoryCategory[] = ['general', 'lumber', 'electrical', 'plumbing', 'hvac', 'roofing', 'insulation', 'hardware', 'appliances'];

export const SUPPLIER_DIRECTORY_CHECKED = '2026-12-16';

export const SUPPLIER_DIRECTORY: readonly DirectorySupplier[] = [
  { key: 'homedepot', name: 'The Home Depot', kind: 'retail', website: 'https://www.homedepot.com', searchUrl: 'https://www.homedepot.com/s/{q}', categories: ALL, coverage: 'US national', notes: 'Prices and stock depend on the chosen store; Pro Xtra for volume pricing.' },
  { key: 'lowes', name: "Lowe's", kind: 'retail', website: 'https://www.lowes.com', searchUrl: 'https://www.lowes.com/search?searchTerm={q}', categories: ALL, coverage: 'US national', notes: "Prices depend on the chosen store; Lowe's Pro for volume pricing." },
  { key: 'menards', name: 'Menards', kind: 'retail', website: 'https://www.menards.com', searchUrl: 'https://www.menards.com/main/search.html?search={q}', categories: ALL, coverage: 'US Midwest', notes: 'Regional (Midwest stores).' },
  { key: 'ace', name: 'Ace Hardware', kind: 'retail', website: 'https://www.acehardware.com', searchUrl: 'https://www.acehardware.com/search?query={q}', categories: ['general', 'hardware', 'electrical', 'plumbing', 'lumber'], coverage: 'US national', notes: 'Independently owned stores; stock varies, lumber at some stores.' },
  { key: 'truevalue', name: 'True Value', kind: 'retail', website: 'https://www.truevalue.com', searchUrl: 'https://www.truevalue.com/search/?search_query={q}', categories: ['general', 'hardware', 'electrical', 'plumbing'], coverage: 'US national', notes: 'Independently owned dealer stores (part of Do it Best since 2024).' },
  { key: '84lumber', name: '84 Lumber', kind: 'dealer', website: 'https://www.84lumber.com', searchUrl: 'https://www.84lumber.com/search-results/?q={q}', categories: ['lumber', 'roofing', 'insulation', 'hardware'], coverage: 'US, about 30 states', notes: 'Contractor dealer; quotes through branches (site search covers site content, not prices).' },
  { key: 'walmart', name: 'Walmart', kind: 'retail', website: 'https://www.walmart.com', searchUrl: 'https://www.walmart.com/search?q={q}', categories: ['general', 'hardware', 'electrical', 'plumbing', 'appliances'], coverage: 'US national', notes: 'Includes marketplace sellers; few building materials.' },
  { key: 'amazon', name: 'Amazon', kind: 'retail', website: 'https://www.amazon.com', searchUrl: 'https://www.amazon.com/s?k={q}', categories: ['general', 'hardware', 'electrical', 'plumbing', 'hvac', 'appliances', 'insulation'], coverage: 'US national', notes: 'Mostly third-party sellers; Amazon Business for business pricing.' },
  { key: 'grainger', name: 'Grainger', kind: 'distributor', website: 'https://www.grainger.com', searchUrl: 'https://www.grainger.com/search?searchQuery={q}', categories: ['electrical', 'plumbing', 'hvac', 'hardware', 'general'], coverage: 'US national', notes: 'Business account for contract pricing.' },
  { key: 'zoro', name: 'Zoro', kind: 'retail', website: 'https://www.zoro.com', searchUrl: 'https://www.zoro.com/search?q={q}', categories: ['electrical', 'plumbing', 'hvac', 'hardware', 'general'], coverage: 'US national (online)', notes: 'Online only (Grainger); no account needed.' },
  { key: 'graybar', name: 'Graybar', kind: 'distributor', website: 'https://www.graybar.com', searchUrl: 'https://www.graybar.com/search/?text={q}', categories: ['electrical'], coverage: 'US national', notes: 'Trade distributor; account for pricing and orders.' },
  { key: 'platt', name: 'Platt Electric Supply', kind: 'distributor', website: 'https://www.platt.com', searchUrl: 'https://www.platt.com/s/search?q={q}', categories: ['electrical'], coverage: 'US West', notes: 'Regional (Rexel).' },
  { key: 'ferguson', name: 'Ferguson', kind: 'distributor', website: 'https://www.ferguson.com', searchUrl: 'https://www.ferguson.com/search?q={q}', categories: ['plumbing', 'hvac', 'appliances'], coverage: 'US national', notes: 'Trade-focused; some items "call for pricing".' },
  { key: 'supplyhouse', name: 'SupplyHouse.com', kind: 'retail', website: 'https://www.supplyhouse.com', searchUrl: 'https://www.supplyhouse.com/sh/control/search/~SEARCH_STRING={q}', categories: ['plumbing', 'hvac', 'electrical'], coverage: 'US national (online)', notes: 'Online only; public prices.' },
  { key: 'build', name: 'Build.com (Ferguson Home)', kind: 'retail', website: 'https://www.build.com', searchUrl: null, categories: ['plumbing', 'hvac', 'appliances', 'hardware'], coverage: 'US national (online)', notes: 'Fixtures, faucets, lighting. Search address not confirmed: use the site.' },
  { key: 'abcsupply', name: 'ABC Supply', kind: 'distributor', website: 'https://www.abcsupply.com', searchUrl: 'https://www.abcsupply.com/?s={q}', categories: ['roofing', 'insulation', 'lumber'], coverage: 'US national', notes: 'Wholesale to contractors; prices through a branch (site search covers site content).' },
  { key: 'qxo', name: 'QXO (formerly Beacon)', kind: 'distributor', website: 'https://www.qxo.com', searchUrl: 'https://www.qxo.com/search/{q}', categories: ['roofing', 'insulation', 'lumber', 'hardware'], coverage: 'US national', notes: 'Beacon roofing supply, renamed after the 2025 acquisition; contractor account for prices.' },
  { key: 'bldr', name: 'Builders FirstSource', kind: 'dealer', website: 'https://www.bldr.com', searchUrl: null, categories: ['lumber', 'roofing', 'insulation', 'hardware'], coverage: 'US national', notes: 'Pro dealer; quotes through branches. No public product search.' },
  { key: 'conexdepot', name: 'Conex Depot', kind: 'dealer', website: 'https://www.conexdepot.com', searchUrl: null, categories: ['containers'], coverage: 'US national', notes: 'New and used containers; delivered price by ZIP code.' },
  { key: 'containerone', name: 'Container One', kind: 'dealer', website: 'https://containerone.net', searchUrl: null, categories: ['containers'], coverage: 'US national', notes: 'New, used and modified containers; prices include delivery.' },
  { key: 'boxhub', name: 'Boxhub', kind: 'dealer', website: 'https://www.boxhub.com', searchUrl: null, categories: ['containers'], coverage: 'US and Canada', notes: 'Online container marketplace; price by size, condition and ZIP code.' },
  { key: 'westerncontainer', name: 'Western Container Sales', kind: 'dealer', website: 'https://www.westerncontainersales.com', searchUrl: null, categories: ['containers'], coverage: 'US (by ZIP code)', notes: 'New (one-trip) and used containers, sales and rentals.' },
  { key: 'willscot', name: 'WillScot (Mobile Mini)', kind: 'service', website: 'https://www.willscot.com', searchUrl: null, categories: ['containers'], coverage: 'US national', notes: 'Mainly rentals of storage containers and offices; purchase available.' },
  { key: 'falcon', name: 'Falcon Structures', kind: 'manufacturer', website: 'https://www.falconstructures.com', searchUrl: null, categories: ['containers'], coverage: 'US national', notes: 'Builds modified container structures; not plain ISO containers.' },
];

/** The supplier's own search page for a query, or null when the supplier has no confirmed search address. */
export function directorySearchUrl(s: Pick<DirectorySupplier, 'searchUrl'>, query: string): string | null {
  const q = query.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!s.searchUrl || !q) return null;
  return s.searchUrl.replace('{q}', encodeURIComponent(q));
}

/** Directory categories for a takeoff trade (assemblies.ts); general stores carry every trade. */
export const TRADE_CATEGORIES: Readonly<Record<string, readonly DirectoryCategory[]>> = {
  framing: ['lumber'],
  decks: ['lumber'],
  stairs: ['lumber'],
  casework: ['lumber', 'hardware'],
  exterior: ['lumber', 'roofing'],
  roofing: ['roofing'],
  insulation: ['insulation'],
  drywall: ['insulation'],
  painting: ['hardware'],
  flooring: ['lumber'],
  tile: ['hardware'],
  concrete: ['lumber'],
  foundations: ['lumber'],
  openings: ['lumber'],
  plumbing: ['plumbing'],
  electrical: ['electrical'],
  hvac: ['hvac'],
  steel: ['hardware'],
  containers: ['containers'],
};

/** Suppliers with a search address that carry a trade: general stores first, then specialists. */
export function suppliersForTrade(trade: string): DirectorySupplier[] {
  const cats = TRADE_CATEGORIES[trade] ?? [];
  const searchable = SUPPLIER_DIRECTORY.filter((s) => s.searchUrl);
  const general = searchable.filter((s) => s.categories.includes('general') && (cats.length === 0 || cats.some((c) => s.categories.includes(c))));
  const special = searchable.filter((s) => !s.categories.includes('general') && cats.some((c) => s.categories.includes(c)));
  return [...general, ...special];
}

/** The suppliers whose website host matches a URL (to offer a directory search for a saved supplier). */
export function directoryByWebsite(url: string | null | undefined): DirectorySupplier | null {
  if (!url) return null;
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
  return SUPPLIER_DIRECTORY.find((s) => new URL(s.website).hostname.replace(/^www\./, '') === host) ?? null;
}
