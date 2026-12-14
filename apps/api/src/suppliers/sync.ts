/**
 * Supplier sync job: runs an enabled integration's adapter in one transaction, records a
 * sync_run (status, counts, errors) and an import batch (append-only provenance).
 */
import { sha256 } from '../secrets.js';
import { all, one, tx, type Db, type Queryable } from '../db.js';
import { newId, type CredentialVault } from '../secrets.js';
import { adapterByKey, type SyncOutcome } from './registry.js';

export async function loadCredentials(db: Queryable, vault: CredentialVault, integrationId: string): Promise<Record<string, string>> {
  const rows = await all<{ name: string; ciphertext: Buffer; iv: Buffer; tag: Buffer; key_id: string }>(db, 'SELECT name, ciphertext, iv, tag, key_id FROM integration_credential WHERE integration_id = $1', [integrationId]);
  return Object.fromEntries(rows.map((r) => [r.name, vault.open({ ciphertext: r.ciphertext, iv: r.iv, tag: r.tag, keyId: r.key_id }, `${integrationId}:${r.name}`)]));
}

export async function runSync(db: Db, vault: CredentialVault, integrationId: string, opts: { fetch?: typeof fetch; now?: Date } = {}): Promise<SyncOutcome & { runId: string }> {
  const i = await one<{ id: string; adapter: string; enabled: boolean; settings: Record<string, unknown>; supplier_id: string }>(db, 'SELECT id, adapter, enabled, settings, supplier_id FROM integration WHERE id = $1', [integrationId]);
  if (!i) throw new Error('integration not found');
  const runId = newId('sync');
  const finish = async (o: SyncOutcome) => {
    await db.query('UPDATE sync_run SET finished_at = now(), status = $2, products_seen = $3, prices_recorded = $4, errors = $5, message = $6 WHERE id = $1', [runId, o.status, o.productsSeen, o.pricesRecorded, JSON.stringify(o.errors), o.message]);
    return { ...o, runId };
  };
  await db.query("INSERT INTO sync_run(id, integration_id, status) VALUES ($1,$2,'running')", [runId, integrationId]);
  const adapter = adapterByKey(i.adapter);
  if (!i.enabled) return finish({ status: 'skipped', productsSeen: 0, pricesRecorded: 0, errors: [], message: 'The integration is disabled.' });
  if (!adapter?.sync) return finish({ status: 'skipped', productsSeen: 0, pricesRecorded: 0, errors: [], message: `The ${adapter?.name ?? i.adapter} adapter has no automatic sync; use its import or entry screen.` });
  try {
    const credentials = await loadCredentials(db, vault, integrationId);
    const missing = adapter.credentialFields.filter((f) => f.required && !credentials[f.name]).map((f) => f.label);
    if (missing.length) return finish({ status: 'skipped', productsSeen: 0, pricesRecorded: 0, errors: [], message: `Missing credentials: ${missing.join(', ')}.` });
    const batchId = newId('imp');
    const outcome = await tx(db, async (c) => {
      const o = await adapter.sync!({ c, integrationId, settings: i.settings, credentials, now: opts.now ?? new Date(), fetch: opts.fetch ?? fetch, batchId });
      if (o.productsSeen || o.pricesRecorded)
        await c.query("INSERT INTO import_batch(id, kind, supplier_id, source_name, file_sha256, rows, accepted, errors) VALUES ($1,'adapter',$2,$3,$4,$5,$6,$7)", [
          batchId,
          i.supplier_id,
          `${adapter.name} sync ${runId}`,
          sha256(runId),
          o.productsSeen,
          o.productsSeen - o.errors.length,
          JSON.stringify(o.errors.slice(0, 200)),
        ]);
      return o;
    });
    return finish(outcome);
  } catch (e) {
    return finish({ status: 'failed', productsSeen: 0, pricesRecorded: 0, errors: [{ message: (e as Error).message.slice(0, 500) }], message: 'Sync failed; nothing was changed.' });
  }
}
