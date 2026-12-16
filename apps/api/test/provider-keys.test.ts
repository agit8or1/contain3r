/** Every provider says whether it needs an API key or account, consistently with its credentials. */
import { expect, it } from 'vitest';
import { KEY_NEED, PROVIDERS } from '../src/suppliers/providers.js';

it('each provider has a key requirement and a note; no stale entries', () => {
  for (const p of PROVIDERS) {
    expect(p.apiKey, p.key).toMatch(/^(none|self-serve-key|approval)$/);
    expect(p.apiKeyNote?.length, p.key).toBeGreaterThan(5);
  }
  expect(Object.keys(KEY_NEED).sort()).toEqual(PROVIDERS.map((p) => p.key).sort());
});

it('"no key" agrees with the credentials and costs: no required secret, never paid or contract', () => {
  for (const p of PROVIDERS) {
    const secretRequired = p.credentials.some((c) => c.required && c.secret);
    if (p.apiKey === 'none') {
      expect(secretRequired, p.key).toBe(false);
      expect(['paid', 'contract'], p.key).not.toContain(p.cost);
      expect(p.paid, p.key).toBe(false);
    }
    if (secretRequired) expect(p.apiKey, p.key).not.toBe('none');
  }
  // the working connectors that need nothing
  expect(PROVIDERS.filter((p) => p.apiKey === 'none' && p.implementation === 'working').map((p) => p.key).sort()).toEqual(['energystar', 'local-quotes-price-files', 'url-import']);
});
