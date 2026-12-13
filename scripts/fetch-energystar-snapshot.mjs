#!/usr/bin/env node
/**
 * Download a slice of a public ENERGY STAR dataset (data.energystar.gov, SODA API) into a
 * snapshot file with its provenance (dataset id, query, retrieval time). Snapshots are used as
 * sourced test records and as C1 catalog import input. No key is needed for small volumes; for
 * regular use register a free Socrata app token and pass it as SODA_APP_TOKEN.
 *
 *   node scripts/fetch-energystar-snapshot.mjs <datasetId> "<SoQL query string>" <out.json>
 *   e.g. 83eb-xbyy "\$where=product_type='HP - Mini or Multi Split'&\$order=pd_id&\$limit=50" heat-pumps.json
 */
import { writeFileSync } from 'node:fs';

const [id, query = '$limit=10', out] = process.argv.slice(2);
if (!id || !out || !/^[a-z0-9]{4}-[a-z0-9]{4}$/.test(id)) {
  console.error('usage: fetch-energystar-snapshot.mjs <datasetId> "<query>" <out.json>');
  process.exit(2);
}
const headers = { 'User-Agent': 'contain3r-catalog-import', ...(process.env.SODA_APP_TOKEN ? { 'X-App-Token': process.env.SODA_APP_TOKEN } : {}) };
const meta = await (await fetch(`https://data.energystar.gov/api/views/${id}.json`, { headers })).json();
const url = `https://data.energystar.gov/resource/${id}.json?${encodeURI(query)}`;
const res = await fetch(url, { headers });
if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
const rows = await res.json();
const snap = {
  dataset: { id, name: meta.name, publisher: 'US EPA ENERGY STAR', url: `https://data.energystar.gov/resource/${id}.json`, licence: 'US EPA ENERGY STAR open data (data.energystar.gov); US government work. Use of the ENERGY STAR mark requires EPA permission and is not made.' },
  query,
  retrievedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  rows,
};
writeFileSync(out, JSON.stringify(snap, null, 1));
console.log(`${rows.length} rows from ${meta.name} → ${out}`);
