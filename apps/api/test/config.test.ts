/** Configuration: an explicit null for pgLibPath (system PostgreSQL, set by deploy/install-root.sh) is kept. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const home = mkdtempSync(join(tmpdir(), 'c3cfg-'));
afterAll(() => rmSync(home, { recursive: true, force: true }));

it('keeps pgBin and a null pgLibPath from api.json', () => {
  writeFileSync(join(home, 'api.json'), JSON.stringify({ pgBin: '/usr/lib/postgresql/17/bin', pgLibPath: null }));
  const c = loadConfig({ CONTAIN3R_HOME: home });
  expect(c.pgBin).toBe('/usr/lib/postgresql/17/bin');
  expect(c.pgLibPath).toBeNull();
  expect(c.host).toBe('127.0.0.1');
});
