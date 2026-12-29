/** docs/TEST-COVERAGE.md claims nothing that is not there (owner's directive 2026-12-29, section 37). */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const table = readFileSync(resolve(root, 'docs/TEST-COVERAGE.md'), 'utf8');
const rows = [...table.matchAll(/^\|.*?\| `((?:packages|tests)\/[^`]+)` \| `([^`]+)` \|$/gm)].map((m) => [m[1]!, m[2]!] as const);

it('has rows to check, each with a file and words', () => {
  expect(rows.length).toBeGreaterThan(20);
  expect([...table.matchAll(/`(?:packages|tests)\/[^`]+\/test\/[^`]+`/g)].length).toBeGreaterThanOrEqual(rows.length);
});
it.each(rows)('%s has “%s”', (file, words) => {
  expect(existsSync(resolve(root, file)), file).toBe(true);
  expect(readFileSync(resolve(root, file), 'utf8')).toContain(words);
});
