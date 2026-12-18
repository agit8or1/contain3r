/**
 * Provider catalog for Settings → Data Sources & Integrations: one entry per real-world source,
 * with what it offers, what it costs, where to register, how to configure it, its storage and
 * attribution limits, and — honestly — how far Contain3r's implementation goes.
 *
 * implementation:
 *   'working'               implemented and verified against the live source
 *   'awaiting-credentials'  implemented against the provider's published API documentation and
 *                           tested against recorded responses; needs the owner's account to go live
 *   'reference-only'        no usable API; the source is linked so people can look things up and
 *                           record what they find (e.g. an approval number) with its evidence
 *   'not-implemented'       a connector is possible but does not exist yet (never shown as working)
 *   'not-available'         the provider offers no API or data access to Contain3r's users
 *
 * Facts about third parties were checked against their official pages on `checkedOn`;
 * see docs/design/PROVIDER-RESEARCH.md for sources.
 */

export type ProviderGroup = 'product-database' | 'retail' | 'manufacturer' | 'local' | 'pricing' | 'ai';
export type Implementation = 'working' | 'awaiting-credentials' | 'reference-only' | 'not-implemented' | 'not-available';

export interface CredentialField {
  name: string;
  label: string;
  /** exactly where the value comes from */
  whereToGet: string;
  secret: boolean;
  required: boolean;
}

export interface Provider {
  key: string;
  name: string;
  group: ProviderGroup;
  description: string;
  productsSupported: string;
  dataAvailable: string[];
  prices: 'yes' | 'no' | 'account-pricing' | 'unconfirmed';
  availability: 'yes' | 'no' | 'unconfirmed';
  account: string;
  cost: 'free' | 'paid' | 'free-tier' | 'contract' | 'unknown';
  costDetail: string;
  registrationUrl?: string;
  docsUrl?: string;
  termsUrl?: string;
  steps: string[];
  credentials: CredentialField[];
  geographic: string;
  storage: string;
  attribution: string;
  complexity: 'low' | 'medium' | 'high';
  implementation: Implementation;
  implementationNote: string;
  /** registry adapter used when an integration is created for this provider */
  adapter?: string;
  /** supplier record created for it */
  supplierKind?: 'retail' | 'distributor' | 'manufacturer' | 'dealer' | 'service' | 'data-source';
  /** contributes results to universal search */
  searchable: boolean;
  paid: boolean;
  /** default cost per request in millionths of a dollar (owner can change it) */
  defaultCostMicro?: number;
  troubleshooting: string[];
  checkedOn: string;
  /** whether an API key or account is needed to get data (KEY_NEED); set for every provider */
  apiKey?: KeyNeed;
  apiKeyNote?: string;
}

/**
 * What a provider needs before it gives data: 'none' (public data, a public look-up site, or
 * local software: no key, no account), 'self-serve-key' (sign up and get a key yourself, usually
 * paid), 'approval' (a partner programme, customer contract or approval). From each provider's
 * `account` research; checked 2026-12-14. A test keeps it consistent with `credentials`.
 */
export type KeyNeed = 'none' | 'self-serve-key' | 'approval';
export const KEY_NEED: Readonly<Record<string, readonly [KeyNeed, string]>> = {
  energystar: ['none', 'Open data; an optional free app token only raises the rate limit.'],
  'url-import': ['none', 'Reads a public product page you paste.'],
  'local-quotes-price-files': ['none', 'Your own quotes and price files.'],
  'nfrc-cpd': ['none', 'Public search site (look-up only).'],
  'florida-product-approval': ['none', 'Public search site (look-up only).'],
  'miami-dade-noa': ['none', 'Public search site (look-up only).'],
  'cec-maedbs': ['none', 'Public search site (look-up only).'],
  'doe-ccms': ['none', 'Free public data: no account, sign-in or key (connector not built yet).'],
  upcitemdb: ['none', 'Free trial endpoint without a key (about 100 requests a day); paid plans use a key (connector not built yet).'],
  ollama: ['none', 'Runs on your own server; a key only for Ollama cloud.'],
  'searchapi-home-depot': ['self-serve-key', 'SearchAPI.io account and API key (paid plans).'],
  'serpapi-home-depot': ['self-serve-key', 'SerpApi account and API key (free plan of 250 searches a month).'],
  'openai-api': ['self-serve-key', 'OpenAI platform account and API key (paid usage).'],
  'anthropic-api': ['self-serve-key', 'Claude Console account and API key (paid usage).'],
  'lowes-developer-hub': ['approval', "Approved Lowe's commerce partner."],
  'home-depot-official': ['approval', 'No public API; procurement punch-out for business buyers.'],
  ferguson: ['approval', 'Ferguson customer with a procurement system.'],
  'hd-supply': ['approval', 'HD Supply customer account.'],
  grainger: ['approval', 'Contract Grainger account through eProcurement.'],
  fastenal: ['approval', 'Fastenal customer account.'],
  'builders-firstsource': ['approval', 'BFS customer portal.'],
  'alibaba-open-platform': ['approval', 'App approval and OAuth token.'],
  'amazon-business-product-search': ['approval', 'Amazon Business API onboarding and approval.'],
  'ahri-directory': ['approval', 'Paid AHRI data subscription (public search site is free).'],
  'rsmeans-gordian': ['approval', 'Commercial licence through Gordian sales.'],
  '1build': ['approval', '1build organisation account and API key (contract).'],
  'craftsman-national-estimator': ['approval', 'National Estimator Cloud subscription.'],
  buildzoom: ['approval', 'Sales contract.'],
};

import { RESEARCHED } from './providers-researched.js';

const CHECKED = '2026-12-14';

/**
 * AI connectors (ADR 0024): what the researched entries (generated, not edited by hand) say about
 * the AI providers is replaced by the implemented connectors' facts and setup steps.
 */
const AI_CONNECTORS: Record<string, Partial<Provider>> = {
  'openai-api': {
      name: 'OpenAI API (Chat Completions, or any OpenAI-compatible server)',
      group: 'ai',
      description:
        'Optional AI suggestions through an OpenAI-compatible Chat Completions endpoint: OpenAI itself, or another server that speaks the same protocol (set its base URL). Used for the AI price check: suggestions only, never prices.',
      productsSupported: 'AI suggestions for the price check (odd or stale prices, units, supplier pages).',
      dataAvailable: ['AI suggestions (ai-suggested, not verified)'],
      prices: 'no',
      availability: 'no',
      account: 'OpenAI platform account plus API key (paid usage)',
      cost: 'paid',
      costDetail: 'Usage-based per token (see the provider’s pricing page). Set the cost per request from your plan; one price check is one request.',
      registrationUrl: 'https://platform.openai.com/api-keys',
      docsUrl: 'https://developers.openai.com/api/reference/resources/chat',
      termsUrl: 'https://openai.com/policies/terms-of-use',
      steps: [
        'Create an API key on the OpenAI platform (Contain3r never does this for you; usage is billed to your account).',
        'Here: “Connect”, accept the terms, paste the key and save; under AI settings enter the model your account offers (and a different base URL for another OpenAI-compatible server).',
        'Set the cost per request and a monthly budget, turn free-data-only mode off only if you accept paid requests, then “Test connection” (one request) and enable it.',
        'Turn on AI assistance under Settings. Only administrators may use it until you grant “use-ai” to others under Access.',
      ],
      credentials: [{ name: 'apiKey', label: 'API key', whereToGet: 'platform.openai.com → API keys → Create new secret key.', secret: true, required: true }],
      geographic: 'n/a',
      storage: 'The listed takeoff lines and prices are sent to the provider for each check (never the design); the provider’s data terms apply.',
      attribution: 'Suggestions are labelled “AI-suggested — not verified” with the provider and model.',
      implementation: 'awaiting-credentials',
      implementationNote: 'Connector implemented and tested against recorded responses; needs the owner’s API key, model and budget for a live test.',
      adapter: 'ai-openai-compatible',
      paid: true,
      defaultCostMicro: 0,
      complexity: 'low',
      searchable: false,
      troubleshooting: [
        '“The API key was refused”: copy the key again; check it belongs to the account with credit.',
        '“Model … was not found”: check the model name under AI settings against the provider’s model list.',
        '“Free-data-only mode is on” or “No monthly budget”: paid providers need both settings before any request.',
        '“AI assistance is off”: turn it on under Settings (Data Sources); it is off by default.',
      ],
      checkedOn: '2026-12-18',
  },
  'anthropic-api': {
      name: 'Anthropic Claude API',
      group: 'ai',
      description:
        'Optional AI suggestions from Claude models through the Anthropic API (official SDK, structured JSON answers). Used for the AI price check: suggestions only, never prices.',
      productsSupported: 'AI suggestions for the price check (odd or stale prices, units, supplier pages).',
      dataAvailable: ['AI suggestions (ai-suggested, not verified)'],
      prices: 'no',
      availability: 'no',
      account: 'Claude Console account plus an API key (paid usage)',
      cost: 'paid',
      costDetail: 'Usage-based per token (see the Claude pricing page). Set the cost per request from your plan; one price check is one request.',
      registrationUrl: 'https://platform.claude.com/keys/api-keys',
      docsUrl: 'https://platform.claude.com/docs/en/api/messages',
      termsUrl: 'https://www.anthropic.com/legal/commercial-terms',
      steps: [
        'Create an API key in the Claude Console (Contain3r never does this for you; usage is billed to your account).',
        'Here: “Connect”, accept the terms, paste the key and save; the model is claude-opus-5-5 unless you choose another under AI settings.',
        'Set the cost per request and a monthly budget, turn free-data-only mode off only if you accept paid requests, then “Test connection” (one request) and enable it.',
        'Turn on AI assistance under Settings. Only administrators may use it until you grant “use-ai” to others under Access.',
      ],
      credentials: [{ name: 'apiKey', label: 'Anthropic API key', whereToGet: 'platform.claude.com → API keys → Create key.', secret: true, required: true }],
      geographic: 'n/a',
      storage: 'The listed takeoff lines and prices are sent to Anthropic for each check (never the design); Anthropic’s commercial terms apply.',
      attribution: 'Suggestions are labelled “AI-suggested — not verified” with the provider and model.',
      implementation: 'awaiting-credentials',
      implementationNote: 'Connector implemented with the official SDK and tested against recorded responses; needs the owner’s API key and budget for a live test.',
      adapter: 'ai-anthropic',
      paid: true,
      defaultCostMicro: 0,
      complexity: 'low',
      searchable: false,
      troubleshooting: [
        '“The API key was refused”: copy the key again; check it belongs to the account with credit.',
        '“Model … was not found”: check the model name under AI settings against the provider’s model list.',
        '“Free-data-only mode is on” or “No monthly budget”: paid providers need both settings before any request.',
        '“AI assistance is off”: turn it on under Settings (Data Sources); it is off by default.',
      ],
      checkedOn: '2026-12-18',
  },
  'ollama': {
      name: 'Ollama (local models, OpenAI-compatible)',
      group: 'ai',
      description:
        'Optional AI suggestions from a model running on your own Ollama server, through its OpenAI-compatible endpoint: nothing leaves your network. Used for the AI price check: suggestions only, never prices.',
      productsSupported: 'AI suggestions for the price check (odd or stale prices, units, supplier pages).',
      dataAvailable: ['AI suggestions (ai-suggested, not verified)'],
      prices: 'no',
      availability: 'no',
      account: 'None for local use; an API key only for Ollama’s cloud.',
      cost: 'free',
      costDetail: 'Free locally (your own hardware).',
      registrationUrl: 'https://ollama.com/download',
      docsUrl: 'https://docs.ollama.com/api/openai-compatibility',
      steps: [
        'Install Ollama on this server or one it can reach, and pull a model (for example “ollama pull <model>”).',
        'Here: “Connect”, accept the terms; under AI settings enter the model name and the server address (default http://localhost:11434/v1; from Docker often http://host.docker.internal:11434/v1).',
        '“Test connection”, then turn on AI assistance under Settings. Only administrators may use it until you grant “use-ai” to others under Access.',
      ],
      credentials: [{ name: 'apiKey', label: 'API key (only for Ollama cloud)', whereToGet: 'ollama.com → account → API keys (not needed for a local server).', secret: true, required: false }],
      geographic: 'n/a (self-hosted)',
      storage: 'Stays on your Ollama server. Model licences vary by model.',
      attribution: 'Suggestions are labelled “AI-suggested — not verified” with the model.',
      implementation: 'awaiting-credentials',
      implementationNote: 'Connector implemented (OpenAI-compatible) and tested against recorded responses; needs a running Ollama server for a live test.',
      adapter: 'ai-openai-compatible',
      paid: false,
      complexity: 'low',
      searchable: false,
      troubleshooting: [
        '“The API key was refused”: copy the key again; check it belongs to the account with credit.',
        '“Model … was not found”: check the model name under AI settings against the provider’s model list.',
        '“Free-data-only mode is on” or “No monthly budget”: paid providers need both settings before any request.',
        '“AI assistance is off”: turn it on under Settings (Data Sources); it is off by default.',
      ],
      checkedOn: '2026-12-18',
  },
};

export const PROVIDERS: Provider[] = [
  {
    key: 'energystar',
    name: 'ENERGY STAR certified products (US EPA)',
    group: 'product-database',
    description: 'The US EPA’s public directory of ENERGY STAR certified products, published as open data (Socrata). Contain3r reads heat pumps and mini-splits, water heaters, dehumidifiers, ventilating fans, ceiling fans and storm windows, with their certified ratings.',
    productsSupported: 'Heat pumps and mini-splits, room and window air conditioners, water heaters, dehumidifiers, ventilating and bath fans, ceiling fans, downlights, smart thermostats, refrigerators, dishwashers, clothes washers and dryers, storm windows.',
    dataAvailable: ['Brand and model numbers', 'Certified efficiency ratings (SEER2, EER2, HSPF2, UEF …)', 'Capacities and dimensions', 'Energy and water use', 'UPCs where published', 'Certification dates'],
    prices: 'no',
    availability: 'no',
    account: 'None. An optional free Socrata app token raises the request rate limit.',
    cost: 'free',
    costDetail: 'Free public data.',
    registrationUrl: 'https://data.energystar.gov/profile/edit/developer_settings',
    docsUrl: 'https://dev.socrata.com/docs/app-tokens.html',
    termsUrl: 'https://www.energystar.gov/products/spec/energy_star_api_user_essentials_pd',
    steps: [
      'Nothing is required: choose “Connect”, accept the terms and the source is available to everyone.',
      'Optional: for heavier use create a free account at data.energystar.gov, open “Developer settings” in your profile, create an app token and paste it into “Socrata app token”.',
      'Choose “Sync now” to import the selected datasets into the local catalog, or search them live from Product search.',
    ],
    credentials: [{ name: 'appToken', label: 'Socrata app token (optional)', whereToGet: 'data.energystar.gov → sign in → your profile → Developer settings → Create new app token. Copy the “App Token” value (not the secret).', secret: true, required: false }],
    geographic: 'United States (certification is national).',
    storage: 'Open government data: may be stored and reused. Records keep their dataset, query and retrieval date.',
    attribution: 'Cite “US EPA ENERGY STAR”. The ENERGY STAR mark itself is a registered mark and is not used by Contain3r.',
    complexity: 'low',
    implementation: 'working',
    implementationNote: 'Live search (full-text across six datasets) and scheduled bulk import; verified against data.energystar.gov.',
    adapter: 'energystar',
    supplierKind: 'data-source',
    searchable: true,
    paid: false,
    troubleshooting: ['HTTP 429: too many requests without an app token; add one or wait.', 'No results: the directory only lists certified products; try the brand or model number.'],
    checkedOn: CHECKED,
  },
  {
    key: 'searchapi-home-depot',
    name: 'The Home Depot via SearchAPI.io',
    group: 'pricing',
    description: 'SearchAPI.io is a paid third-party service that retrieves The Home Depot’s public product listings (title, brand, model, SKU, price, unit, link, image, pickup and delivery) for a search and ZIP code. It is not an official Home Depot API: SearchAPI collects the listings from homedepot.com itself.',
    productsSupported: 'Everything listed on homedepot.com.',
    dataAvailable: ['Product title, brand, model number', 'Listing price for a ZIP code', 'Product link and image', 'Ratings'],
    prices: 'yes',
    availability: 'unconfirmed',
    account: 'A SearchAPI.io account and API key. The owner must accept SearchAPI’s terms and decide whether using Home Depot listings this way suits their purpose.',
    cost: 'paid',
    costDetail: 'Plans checked 2026-12-14: Developer $40/month for 10,000 searches (≈ $0.004 each), Production $100/month for 35,000, BigData $250/month. Contain3r keeps this provider off until a monthly budget and the cost per request are set.',
    registrationUrl: 'https://www.searchapi.io/pricing',
    docsUrl: 'https://www.searchapi.io/docs/home-depot-search-api',
    termsUrl: 'https://www.searchapi.io/legal/terms',
    steps: [
      'Create an account at searchapi.io and choose a plan (Contain3r never does this for you). Read its terms: the service may not be offered to third parties.',
      'Copy your API key from the SearchAPI dashboard.',
      'Here: “Connect”, accept the terms, paste the key into “SearchAPI API key” and save.',
      'Under limits, set the cost per request from your plan, a monthly budget and request limits; turn off free-data-only mode only if you accept paid requests.',
      'Use “Test connection” (one paid request) and then enable it; decide who may use it under “Access” (only administrators by default).',
    ],
    credentials: [{ name: 'apiKey', label: 'SearchAPI API key', whereToGet: 'searchapi.io → sign in → dashboard → API key.', secret: true, required: true }],
    geographic: 'United States (Home Depot stores; prices vary by ZIP).',
    storage: 'SearchAPI’s terms forbid reselling, redistributing or offering its service to third parties without written consent, and require an appropriate licence for third-party content; Home Depot’s site terms also apply to the listings. Contain3r therefore keeps it private to the administrator by default (never public), caches results for 24 hours to avoid repeat charges, and saves a listing only when a person chooses to.',
    attribution: 'Prices are labelled as third-party listing prices with their date and ZIP; they are not quotes.',
    complexity: 'low',
    implementation: 'awaiting-credentials',
    implementationNote: 'Connector implemented and tested against recorded responses; needs the owner’s API key and budget for a live test.',
    adapter: 'searchapi-home-depot',
    supplierKind: 'data-source',
    searchable: true,
    paid: true,
    defaultCostMicro: 0,
    troubleshooting: ['“The API key was refused”: copy the key again from the dashboard.', '“Rate limit or plan quota reached”: your SearchAPI plan is used up for the period.', '“Free-data-only mode is on”: turn it off under API usage and expenses (it permits paid requests).'],
    checkedOn: CHECKED,
  },
  {
    key: 'url-import',
    name: 'Manufacturer and supplier product pages (URL import)',
    group: 'manufacturer',
    description: 'Paste the address of a manufacturer’s or supplier’s product page. Contain3r fetches that one page (robots.txt honoured, private networks blocked), reads the structured product data the site publishes (schema.org) and shows it for review; nothing is saved until you confirm. Linked PDFs (data sheets, installation guides, warranties) are kept as links.',
    productsSupported: 'Any product page that publishes schema.org Product data; others give a title and image to complete by hand.',
    dataAvailable: ['Name, brand, manufacturer', 'Model, MPN, SKU, GTIN', 'Specifications and dimensions where published', 'Price and currency where published', 'Images, data sheets, installation and warranty documents (links)'],
    prices: 'yes',
    availability: 'no',
    account: 'None.',
    cost: 'free',
    costDetail: 'Free. One request per import.',
    steps: ['Open Import center → Product URL import.', 'Paste the product page address and choose “Fetch”.', 'Check every field against the page, choose a category, and confirm the price only if it applies to you.', 'Save to the catalog.'],
    credentials: [],
    geographic: 'Any.',
    storage: 'Only the facts you confirm are stored, with the page address, retrieval time and content hash as evidence; images and documents stay links to the source.',
    attribution: 'Each record cites the page it came from.',
    complexity: 'low',
    implementation: 'working',
    implementationNote: 'Working for signed-in users; SSRF protection and robots.txt are enforced on the server.',
    searchable: false,
    paid: false,
    troubleshooting: ['“robots.txt does not allow…”: the site asks automated tools not to read that page; copy the details by hand.', '“resolves to a private address”: only public internet pages can be imported.', 'No price found: many sites do not publish prices in machine-readable form; enter it from a quote instead.'],
    checkedOn: CHECKED,
  },
  {
    key: 'local-quotes-price-files',
    name: 'Local suppliers: quotes and price files',
    group: 'local',
    description: 'Your local suppliers’ written quotes and price lists. Record a quote (reference and valid-until date required) on a product, or import a supplier’s CSV price file matched by SKU. Managed under Server → Suppliers.',
    productsSupported: 'Anything your suppliers quote.',
    dataAvailable: ['Quoted prices with validity', 'Price lists by SKU', 'Pack sizes and order increments'],
    prices: 'account-pricing',
    availability: 'no',
    account: 'Your own supplier relationships.',
    cost: 'free',
    costDetail: 'Free.',
    steps: ['Server → Suppliers → add the supplier and its locations.', 'Link products to the supplier’s SKUs, then record quotes or import its price file.'],
    credentials: [],
    geographic: 'Wherever your suppliers deliver.',
    storage: 'Kept on this server only; quotes and contractor prices are visible to signed-in users of this instance, never to anonymous visitors.',
    attribution: 'Each price cites its quote or file.',
    complexity: 'low',
    implementation: 'working',
    implementationNote: 'Working; reusable column mappings for recurring spreadsheets and remote feeds are in development.',
    searchable: false,
    paid: false,
    troubleshooting: ['A quote needs its reference and a valid-until date.', 'Price-file rows match existing offers by supplier SKU; link products first.'],
    checkedOn: CHECKED,
  },
];
PROVIDERS.push(...RESEARCHED);
for (const p of PROVIDERS) if (AI_CONNECTORS[p.key]) Object.assign(p, AI_CONNECTORS[p.key]);
for (const p of PROVIDERS) {
  const k = KEY_NEED[p.key];
  if (!k) throw new Error(`KEY_NEED has no entry for provider ${p.key}`);
  p.apiKey = k[0];
  p.apiKeyNote = k[1];
}

export const providerByKey = (k: string) => PROVIDERS.find((p) => p.key === k);
