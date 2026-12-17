#!/usr/bin/env node
/* global createImageBitmap, OffscreenCanvas -- used inside page.evaluate (browser context) */
/**
 * Vendors the CC0 furniture models of the realistic renderer (directive §6, §9).
 *
 *   LD_LIBRARY_PATH=... node scripts/assets/fetch-models.mjs [--only sofa,armchair] [--force]
 *
 * For each furniture type: downloads the Poly Haven glTF (1k textures) into a fresh temporary
 * folder, re-encodes every texture at 512 px (JPEG, PNG kept where it has transparency) in
 * Chromium, and packs the glTF, its buffers and images into one binary GLB in
 * apps/web/assets/models/<type>.glb. The manifest records the source page, asset id, author,
 * licence (CC0-1.0), retrieval date, triangle count, natural size and SHA-256 of every file.
 * Nothing is fetched at runtime: the app loads these files from its own server.
 */
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'apps/web/assets/models');
const UA = 'contain3r-asset-fetch/1.0';
const SIZE = 512;
const RETRIEVED = new Date().toISOString().slice(0, 10);

/**
 * Furniture type → Poly Haven model. `yawDeg` turns a model whose front is not +z. Chosen for a
 * close match to the catalog item's shape; the design's footprint always wins (models.ts).
 */
export const MODEL_SOURCES = {
  sofa: { id: 'sofa_02', yawDeg: 0 },
  loveseat: { id: 'Sofa_01', yawDeg: 0 },
  armchair: { id: 'modern_arm_chair_01', yawDeg: 0 },
  coffeeTable: { id: 'modern_coffee_table_01', yawDeg: 0 },
  nightstand: { id: 'painted_wooden_nightstand', yawDeg: 0 },
  dresser: { id: 'painted_wooden_cabinet', yawDeg: 0 },
  bookshelf: { id: 'wooden_display_shelves_01', yawDeg: 0 },
  diningChair: { id: 'dining_chair_02', yawDeg: 0 },
  desk: { id: 'metal_office_desk', yawDeg: 0 },
  tvStand: { id: 'modern_wooden_cabinet', yawDeg: 0 },
};

const args = process.argv.slice(2);
const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const force = args.includes('--force');
const sha = (b) => createHash('sha256').update(b).digest('hex');

async function get(url, as = 'buffer') {
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}

/** Pack a glTF (JSON + external buffers/images) into a GLB with everything in one binary chunk. */
function packGlb(gltf, files) {
  const chunks = [];
  let offset = 0;
  const views = [];
  const add = (buf) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      offset += pad;
    }
    const at = offset;
    chunks.push(buf);
    offset += buf.length;
    return at;
  };
  // buffers: one after another; their views move by the buffer's new start
  const starts = gltf.buffers.map((b) => add(files.get(b.uri)));
  for (const v of gltf.bufferViews) views.push({ ...v, buffer: 0, byteOffset: (v.byteOffset ?? 0) + starts[v.buffer] });
  for (const img of gltf.images ?? []) {
    const f = files.get(img.uri);
    const at = add(f.data);
    views.push({ buffer: 0, byteOffset: at, byteLength: f.data.length });
    img.bufferView = views.length - 1;
    img.mimeType = f.mime;
    delete img.uri;
  }
  const pad = (4 - (offset % 4)) % 4;
  if (pad) chunks.push(Buffer.alloc(pad));
  const bin = Buffer.concat(chunks);
  gltf.buffers = [{ byteLength: bin.length }];
  gltf.bufferViews = views;
  gltf.asset = { ...gltf.asset, extras: { ...(gltf.asset?.extras ?? {}), contain3r: 'packed by scripts/assets/fetch-models.mjs; textures 512 px' } };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // glTF
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(json.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4); // JSON
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4); // BIN
  return Buffer.concat([header, jh, json, bh, bin]);
}

function triangles(gltf) {
  let n = 0;
  for (const m of gltf.meshes ?? [])
    for (const p of m.primitives) {
      const acc = gltf.accessors[p.indices ?? p.attributes.POSITION];
      n += acc.count / 3;
    }
  return Math.round(n);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const manifestPath = join(OUT, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { models: {} };
  manifest.$comment =
    'CC0 furniture models vendored by scripts/assets/fetch-models.mjs from Poly Haven: glTF with 1k textures, re-encoded at 512 px and packed into one GLB each. Drawn in place of the plain furniture boxes in Realistic and Presentation; the design footprint always wins.';
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    for (const [type, src] of Object.entries(MODEL_SOURCES)) {
      if (only && !only.has(type)) continue;
      const file = join(OUT, `${type}.glb`);
      if (existsSync(file) && !force && manifest.models[type]?.assetId === src.id) {
        console.log(`${type}: kept`);
        continue;
      }
      const info = await get(`https://api.polyhaven.com/info/${src.id}`, 'json');
      const files = await get(`https://api.polyhaven.com/files/${src.id}`, 'json');
      const g = files.gltf?.['1k']?.gltf;
      if (!g) throw new Error(`${src.id}: no 1k glTF`);
      // downloads go to a fresh folder of their own and are parsed as data only
      const dir = await mkdtemp(join(tmpdir(), 'contain3r-model-'));
      try {
        const gltf = JSON.parse((await get(g.url)).toString('utf8'));
        const blobs = new Map();
        for (const [rel, f] of Object.entries(g.include ?? {})) {
          const data = await get(f.url);
          if (f.md5 && createHash('md5').update(data).digest('hex') !== f.md5) throw new Error(`${src.id}: checksum mismatch for ${rel}`);
          blobs.set(rel, data);
          await writeFile(join(dir, rel.replace(/[\\/]/g, '_')), data);
        }
        const packed = new Map();
        for (const b of gltf.buffers) packed.set(b.uri, blobs.get(b.uri));
        for (const img of gltf.images ?? []) {
          const data = blobs.get(img.uri);
          const png = /\.png$/i.test(img.uri);
          const out = await page.evaluate(
            async ([b64, mime, size]) => {
              const bmp = await createImageBitmap(await (await fetch(`data:${mime};base64,${b64}`)).blob());
              const k = Math.min(1, size / Math.max(bmp.width, bmp.height));
              const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
              const ctx = c.getContext('2d');
              ctx.drawImage(bmp, 0, 0, c.width, c.height);
              let alpha = false;
              if (mime === 'image/png') {
                const d = ctx.getImageData(0, 0, c.width, c.height).data;
                for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; }
              }
              const blob = await c.convertToBlob(alpha ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.85 });
              const buf = new Uint8Array(await blob.arrayBuffer());
              let s = '';
              for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
              return { b64: btoa(s), mime: blob.type };
            },
            [data.toString('base64'), png ? 'image/png' : 'image/jpeg', SIZE],
          );
          packed.set(img.uri, { data: Buffer.from(out.b64, 'base64'), mime: out.mime });
        }
        const glb = packGlb(gltf, packed);
        await writeFile(file, glb);
        manifest.models[type] = {
          source: 'Poly Haven',
          assetId: src.id,
          name: info.name,
          authors: Object.keys(info.authors ?? {}),
          url: `https://polyhaven.com/a/${src.id}`,
          download: g.url,
          licence: 'CC0-1.0',
          licenceUrl: 'https://polyhaven.com/license',
          retrieved: RETRIEVED,
          yawDeg: src.yawDeg,
          triangles: triangles(gltf),
          sizeMm: (info.dimensions ?? []).map((v) => Math.round(v)),
          file: `${type}.glb`,
          bytes: glb.length,
          sha256: sha(glb),
        };
        console.log(`${type}: ${src.id} ${(glb.length / 1e6).toFixed(2)} MB, ${manifest.models[type].triangles} triangles`);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
  }
  manifest.models = Object.fromEntries(Object.entries(manifest.models).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const total = Object.values(manifest.models).reduce((a, m) => a + m.bytes, 0);
  console.log(`total ${(total / 1e6).toFixed(1)} MB`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
