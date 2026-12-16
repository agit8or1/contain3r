import { describe, expect, it } from 'vitest';
import { SUPPLIER_DIRECTORY, TRADE_CATEGORIES, directoryByWebsite, directorySearchUrl, suppliersForTrade } from '../src/directory.js';

describe('supplier directory', () => {
  it('every entry is well formed: unique key and name, https website, a search address with one {q} on the same site', () => {
    const keys = new Set<string>();
    const names = new Set<string>();
    for (const s of SUPPLIER_DIRECTORY) {
      expect(keys.has(s.key), s.key).toBe(false);
      expect(names.has(s.name), s.name).toBe(false);
      keys.add(s.key);
      names.add(s.name);
      expect(s.website, s.key).toMatch(/^https:\/\/[a-z0-9.-]+$/);
      expect(s.categories.length, s.key).toBeGreaterThan(0);
      if (s.searchUrl) {
        expect(s.searchUrl.split('{q}').length, s.key).toBe(2);
        expect(new URL(s.searchUrl.replace('{q}', 'x')).hostname, s.key).toBe(new URL(s.website).hostname);
      }
    }
  });
  it('builds search links with the query encoded (path and query styles); empty queries give none', () => {
    const hd = SUPPLIER_DIRECTORY.find((s) => s.key === 'homedepot')!;
    expect(directorySearchUrl(hd, '  2x4  stud & plate ')).toBe('https://www.homedepot.com/s/2x4%20stud%20%26%20plate');
    const lowes = SUPPLIER_DIRECTORY.find((s) => s.key === 'lowes')!;
    expect(directorySearchUrl(lowes, 'R-13 batt/insulation')).toBe('https://www.lowes.com/search?searchTerm=R-13%20batt%2Finsulation');
    expect(directorySearchUrl(lowes, '   ')).toBeNull();
    expect(directorySearchUrl(SUPPLIER_DIRECTORY.find((s) => s.key === 'build')!, 'faucet')).toBeNull();
    // a query cannot break out of the parameter or the path
    const u = new URL(directorySearchUrl(lowes, 'a?b=1#c')!);
    expect(u.searchParams.get('searchTerm')).toBe('a?b=1#c');
    expect(u.hash).toBe('');
  });
  it('suppliers for a trade: searchable only, general stores first, specialists that carry it', () => {
    const plumbing = suppliersForTrade('plumbing').map((s) => s.key);
    expect(plumbing.slice(0, 2)).toEqual(['homedepot', 'lowes']);
    expect(plumbing).toContain('ferguson');
    expect(plumbing).not.toContain('graybar');
    expect(plumbing).not.toContain('build'); // no confirmed search address
    const roofing = suppliersForTrade('roofing').map((s) => s.key);
    expect(roofing).toEqual(expect.arrayContaining(['abcsupply', 'qxo']));
    expect(roofing).not.toContain('ace'); // Ace carries no roofing in the directory
    for (const t of Object.keys(TRADE_CATEGORIES)) if (t !== 'containers') expect(suppliersForTrade(t).length, t).toBeGreaterThan(1);
    expect(suppliersForTrade('unknown-trade').every((s) => s.categories.includes('general'))).toBe(true);
  });
  it('finds a directory entry from a saved supplier website', () => {
    expect(directoryByWebsite('https://lowes.com/some/page')?.key).toBe('lowes');
    expect(directoryByWebsite('not a url')).toBeNull();
    expect(directoryByWebsite('https://example.test')).toBeNull();
  });
});
