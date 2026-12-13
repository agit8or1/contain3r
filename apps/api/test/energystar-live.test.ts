/**
 * Live check of the ENERGY STAR preset against data.energystar.gov (network). Runs only with
 * CONTAIN3R_LIVE_ENERGYSTAR=1, in a throwaway database: the full recommended import must finish
 * without mapping errors. Prints counts and duration.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSync } from '../src/suppliers/sync.js';
import { addUser, Client, createEnv, DB_OK, type Env } from './support.js';

const d = describe.skipIf(!DB_OK || process.env.CONTAIN3R_LIVE_ENERGYSTAR !== '1');

d('ENERGY STAR preset, live', () => {
  let env: Env;
  let c: Client;
  beforeAll(async () => {
    env = await createEnv();
    const u = await addUser(env.db, 'admin');
    c = await new Client(env.app).login(u.email, u.password);
  });
  afterAll(() => env?.close());

  it('imports the recommended datasets without errors', async () => {
    const p = (await c.req('POST', '/api/integrations/presets/energystar', { acceptTerms: true })).json();
    const t0 = Date.now();
    const r = await runSync(env.db, env.vault, p.integrationId);
    const secs = Math.round((Date.now() - t0) / 1000);
    const counts = (await env.db.query('SELECT category, count(*)::int AS n FROM product GROUP BY 1 ORDER BY 1')).rows;
    const bytes = (await env.db.query('SELECT pg_database_size(current_database())::bigint AS b')).rows[0].b;
    console.log(JSON.stringify({ secs, status: r.status, seen: r.productsSeen, errors: r.errors.slice(0, 10), counts, dbMB: Math.round(Number(bytes) / 1e6) }, null, 1));
    expect(r.errors, JSON.stringify({ errors: r.errors, seen: r.productsSeen, secs, counts })).toEqual([]);
    expect(r.status).toBe('ok');
  }, 1_800_000);
});
