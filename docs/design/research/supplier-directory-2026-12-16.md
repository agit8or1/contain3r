# Supplier directory research (2026-12-16)

Evidence for `packages/catalog/src/directory.ts`. Links only: the app opens the supplier's own
website or site search in a new tab when the user clicks; nothing is fetched or scraped, and no
product, price or availability comes from this list.

Method: each search address was confirmed from the supplier's own pages (search form action,
JSON-LD `SearchAction` `urlTemplate`, JavaScript bundle), its robots.txt, search-engine-indexed
result addresses, or published third-party API documentation. Many retail sites refuse automated
requests (403 or bot challenge), so for those the evidence is indirect. A search address that
could not be confirmed is `null` (the website link remains).

| Supplier | Search address | Evidence | Confidence |
|---|---|---|---|
| The Home Depot | `/s/{q}` | robots.txt `Disallow: /s/`; API docs request `homedepot.com/s/paint%20roller` | high |
| Lowe's | `/search?searchTerm={q}` | indexed `lowes.com/search?searchTerm=…` pages | high |
| Menards | `/main/search.html?search={q}` | robots.txt entry; scraper API docs | medium |
| Ace Hardware | `/search?query={q}` | indexed search page; robots.txt `Disallow: /search` | medium |
| True Value | `/search/?search_query={q}` | homepage JSON-LD `urlTemplate`; live results page | high |
| 84 Lumber | `/search-results/?q={q}` | homepage script; live results (site content, not prices) | medium |
| Walmart | `/search?q={q}` | homepage JSON-LD `urlTemplate`; search form | high |
| Amazon | `/s?k={q}` | standard search address; live request answered | high |
| Grainger | `/search?searchQuery={q}` | two third-party API docs; live site bot-blocked | medium |
| Zoro | `/search?q={q}` | live results page | high |
| Graybar | `/search/?text={q}` | live results page titled "Search … \| Graybar" | high |
| Platt Electric Supply | `/s/search?q={q}` | indexed search pages | medium |
| Ferguson | `/search?q={q}` | indexed search pages; path style returns 404 | high |
| SupplyHouse.com | `/sh/control/search/~SEARCH_STRING={q}` | indexed search page | medium |
| Build.com (Ferguson Home) | none | only inferred from category redirects (`?term=`): not used | low |
| ABC Supply | `/?s={q}` | homepage JSON-LD `urlTemplate`; live results (site content) | medium |
| QXO (formerly Beacon) | `/search/{q}` | becn.com redirects to qxo.com; site script builds `/search/${encodeURIComponent(…)}`; live results | high |
| Builders FirstSource | none | no public product search (`/search/?text=` is 404) | — |
| Conex Depot, Container One, Boxhub, Western Container Sales, WillScot (Mobile Mini), Falcon Structures | none | container sellers price by size, condition and ZIP code; website only | — |

Notes:
- Coverage (national or regional) is approximate and was not re-checked branch by branch.
- Western Container Sales: national reach not confirmed (its locations page refused requests).
- Falcon Structures builds modified container structures; it does not sell plain ISO containers.
- Mobile Mini's site now redirects to WillScot; Beacon's to QXO (acquired 2025).
- Queries are URL-encoded with `encodeURIComponent` (spaces as `%20`), which the path-style
  addresses need and the query-string ones accept.

Re-check these addresses when a link stops working; suppliers change their sites without notice.
