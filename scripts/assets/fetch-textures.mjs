#!/usr/bin/env node
/* global createImageBitmap, OffscreenCanvas -- used inside page.evaluate (browser context) */
/**
 * Vendors the CC0 texture sets of the material library (realistic-renderer directive §5).
 *
 *   LD_LIBRARY_PATH=... node scripts/assets/fetch-textures.mjs [--only key,key] [--force]
 *
 * For each entry below: downloads the ambientCG 1K-JPG set (or a Poly Haven 1k texture), keeps the
 * maps the material uses (colour, OpenGL normal, roughness, metalness), resizes them to SIZE px
 * in headless Chromium (no native image libraries needed), and writes
 * apps/web/assets/textures/<key>/<map>.jpg plus apps/web/assets/textures/manifest.json with the
 * source URL, asset id, licence, retrieval date and SHA-256 of every file. `tint` colour maps are
 * stored as neutral greyscale (mean 0.85) so the material or instance colour paints them.
 *
 * Licences, checked 2026-12-17 (evidence in docs/legal/assets/): every ambientCG asset is CC0 1.0
 * (docs.ambientcg.com/license); every Poly Haven asset is CC0 (polyhaven.com/license). The app
 * never loads these from the network: they are served from apps/web/assets.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'apps/web/assets/textures');
const SIZE = 512;
const UA = 'contain3r-asset-fetch/1.0';
const RETRIEVED = new Date().toISOString().slice(0, 10);

/**
 * key → ambientCG asset id, maps wanted, tint (store colour as greyscale), note.
 * Maps: color, normal, roughness, metalness.
 */
export const TEXTURE_SOURCES = {
  // exterior metals
  'steel-scratched': { id: 'Metal038', maps: ['normal', 'roughness'], note: 'painted container steel: wear in normal and roughness only; the paint colour comes from the design' },
  galvanized: { id: 'Metal032', maps: ['color', 'normal', 'roughness', 'metalness'], tint: true },
  'steel-weathered': { id: 'Metal063', maps: ['color', 'normal', 'roughness', 'metalness'] },
  'steel-rusted': { id: 'Metal064', maps: ['color', 'normal', 'roughness', 'metalness'] },
  corten: { id: 'Rust009', maps: ['color', 'normal', 'roughness'] },
  'metal-brushed': { id: 'Metal009', maps: ['color', 'normal', 'roughness', 'metalness'], tint: true },
  // exterior cladding and masonry
  'lap-siding': { id: 'WoodSiding008', maps: ['color', 'normal', 'roughness'], tint: true, note: 'lap siding pattern for fibre cement and vinyl siding (painted)' },
  'timber-cladding': { id: 'WoodSiding005', maps: ['color', 'normal', 'roughness'] },
  brick: { id: 'Bricks105', maps: ['color', 'normal', 'roughness'] },
  stone: { id: 'Bricks113A', maps: ['color', 'normal', 'roughness'] },
  stucco: { id: 'Plaster001', maps: ['color', 'normal', 'roughness'], tint: true },
  concrete: { id: 'Concrete046', maps: ['color', 'normal', 'roughness'] },
  // interior
  drywall: { id: 'PaintedPlaster017', maps: ['normal', 'roughness'], note: 'painted drywall: fine texture only; the paint colour comes from the design' },
  plywood: { id: 'Wood096', maps: ['color', 'normal', 'roughness'], note: 'light softwood face standing in for plywood' },
  osb: { id: 'Chipboard004', maps: ['color', 'normal', 'roughness'], note: 'chipboard texture standing in for OSB' },
  hardwood: { id: 'WoodFloor051', maps: ['color', 'normal', 'roughness'] },
  laminate: { source: 'polyhaven', id: 'laminate_floor_03', maps: ['color', 'normal', 'roughness'] },
  'vinyl-plank': { source: 'polyhaven', id: 'plank_flooring_04', maps: ['color', 'normal', 'roughness'], note: 'varnished plank pattern standing in for vinyl plank' },
  'tile-ceramic': { id: 'Tiles107', maps: ['color', 'normal', 'roughness'] },
  'tile-porcelain': { id: 'Tiles142', maps: ['color', 'normal', 'roughness'] },
  carpet: { id: 'Carpet016', maps: ['color', 'normal', 'roughness'] },
  'concrete-floor': { id: 'Concrete048', maps: ['color', 'normal', 'roughness'] },
  timber: { id: 'Wood095', maps: ['color', 'normal', 'roughness'] },
  'ceiling-acoustic': { id: 'OfficeCeiling001', maps: ['color', 'normal', 'roughness'] },
  // roofing
  'roof-corrugated': { id: 'CorrugatedSteel005', maps: ['color', 'normal', 'roughness', 'metalness'], tint: true },
  'roof-clay-tiles': { source: 'polyhaven', id: 'clay_roof_tiles_02', maps: ['color', 'normal', 'roughness'] },
  // no CC0 asphalt-shingle or standing-seam set was found: those are drawn procedurally (textures.ts)
  'roof-membrane': { source: 'polyhaven', id: 'bitumen', maps: ['color', 'normal', 'roughness'], note: 'bitumen roofing standing in for membrane roofing' },
  // other
  rubber: { id: 'Rubber001', maps: ['color', 'normal', 'roughness'] },
  insulation: { id: 'Styrofoam004', maps: ['color', 'normal', 'roughness'], tint: true },
  // site
  grass: { id: 'Grass004', maps: ['color', 'normal', 'roughness'] },
  gravel: { id: 'Gravel043', maps: ['color', 'normal', 'roughness'] },
  soil: { id: 'Ground037', maps: ['color', 'normal', 'roughness'] },
  asphalt: { id: 'Asphalt031', maps: ['color', 'normal', 'roughness'] },
  paving: { id: 'PavingStones138', maps: ['color', 'normal', 'roughness'] },
};

/** HDR environments (Poly Haven, 1k equirectangular .hdr): image-based lighting and the sky. */
export const HDRI_SOURCES = {
  day: { id: 'kloofendal_48d_partly_cloudy_puresky', note: 'partly cloudy sky, sun high' },
  dusk: { id: 'qwantani_dusk_2_puresky', note: 'clear sky at dusk, sun low' },
};

const MAP_SUFFIX = { color: 'Color', normal: 'NormalGL', roughness: 'Roughness', metalness: 'Metalness' };
const POLYHAVEN_MAP = { color: 'Diffuse', normal: 'nor_gl', roughness: 'Rough', metalness: 'Metal' };

/** Source files of a set: name → bytes, and how to find each map in them. */
async function sourceFiles(src) {
  if (src.source === 'polyhaven') {
    const info = JSON.parse(new TextDecoder().decode(await get(`https://api.polyhaven.com/files/${src.id}`)));
    const files = {};
    const urls = {};
    for (const m of src.maps) {
      const u = info[POLYHAVEN_MAP[m]]?.['1k']?.jpg?.url;
      if (!u) throw new Error(`${src.id}: no 1k ${m} map`);
      files[`${src.id}_${m}.jpg`] = await get(u);
      urls[m] = u;
    }
    return { files, find: (m) => `${src.id}_${m}.jpg`, download: urls, url: `https://polyhaven.com/a/${src.id}`, source: 'Poly Haven', licenceUrl: 'https://polyhaven.com/license' };
  }
  const download = `https://ambientcg.com/get?file=${src.id}_1K-JPG.zip`;
  const files = unzipSync(await get(download));
  return { files, find: (m) => Object.keys(files).find((f) => f.endsWith(`_${MAP_SUFFIX[m]}.jpg`)), download, url: `https://ambientcg.com/view?id=${src.id}`, source: 'ambientCG', licenceUrl: 'https://docs.ambientcg.com/license/' };
}

const args = process.argv.slice(2);
const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const force = args.includes('--force');

async function get(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
    if (i === 2) throw new Error(`${url}: HTTP ${r.status}`);
    await new Promise((res) => setTimeout(res, 1500));
  }
}

const sha = (b) => createHash('sha256').update(b).digest('hex');

async function main() {
  await mkdir(OUT, { recursive: true });
  const manifestPath = join(OUT, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : { $comment: '', textures: {} };
  manifest.$comment =
    'CC0 texture sets vendored by scripts/assets/fetch-textures.mjs. Each entry: source, asset id, licence, retrieval date, files with SHA-256. Resized to 512 px JPEG; tint = colour stored as neutral greyscale.';
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    for (const [key, src] of Object.entries(TEXTURE_SOURCES)) {
      if (only && !only.has(key)) continue;
      const dir = join(OUT, key);
      if (!force && manifest.textures[key]?.assetId === src.id && src.maps.every((m) => existsSync(join(dir, `${m}.jpg`)))) continue;
      process.stdout.write(`${key} ← ${src.id} … `);
      const set = await sourceFiles(src);
      const files = set.files;
      await mkdir(dir, { recursive: true });
      const out = {};
      for (const m of src.maps) {
        const name = set.find(m);
        if (!name) throw new Error(`${src.id}: no ${m} map in the set (${Object.keys(files).join(', ')})`);
        const b64 = Buffer.from(files[name]).toString('base64');
        const res = await page.evaluate(
          async ({ b64, size, grey, normal }) => {
            const blob = await (await fetch(`data:image/jpeg;base64,${b64}`)).blob();
            const bmp = await createImageBitmap(blob);
            const c = new OffscreenCanvas(size, size);
            const g = c.getContext('2d');
            g.imageSmoothingQuality = 'high';
            g.drawImage(bmp, 0, 0, size, size);
            if (grey) {
              const img = g.getImageData(0, 0, size, size);
              const d = img.data;
              let sum = 0;
              for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
              const k = (0.85 * 255) / Math.max(1, sum / (d.length / 4));
              for (let i = 0; i < d.length; i += 4) {
                const l = Math.min(255, (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * k);
                d[i] = d[i + 1] = d[i + 2] = l;
              }
              g.putImageData(img, 0, 0);
            }
            const out = await c.convertToBlob({ type: 'image/jpeg', quality: normal ? 0.9 : 0.82 });
            const buf = new Uint8Array(await out.arrayBuffer());
            let s = '';
            for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            return btoa(s);
          },
          { b64, size: SIZE, grey: m === 'color' && !!src.tint, normal: m === 'normal' },
        );
        const bytes = Buffer.from(res, 'base64');
        await writeFile(join(dir, `${m}.jpg`), bytes);
        out[m] = { file: `${key}/${m}.jpg`, bytes: bytes.length, sha256: sha(bytes), from: name };
      }
      manifest.textures[key] = {
        source: set.source,
        assetId: src.id,
        url: set.url,
        download: set.download,
        licence: 'CC0-1.0',
        licenceUrl: set.licenceUrl,
        retrieved: RETRIEVED,
        sizePx: SIZE,
        tint: !!src.tint,
        note: src.note ?? '',
        files: out,
      };
      console.log(Object.keys(out).join(', '));
    }
    // HDR environments (kept as delivered: 1k .hdr)
    await mkdir(join(ROOT, 'apps/web/assets/hdri'), { recursive: true });
    manifest.hdri ??= {};
    for (const [key, src] of Object.entries(HDRI_SOURCES)) {
      if (only && !only.has(key)) continue;
      const file = join(ROOT, 'apps/web/assets/hdri', `${key}.hdr`);
      if (!force && manifest.hdri[key]?.assetId === src.id && existsSync(file)) continue;
      const info = JSON.parse(new TextDecoder().decode(await get(`https://api.polyhaven.com/files/${src.id}`)));
      const url = info.hdri['1k'].hdr.url;
      const bytes = await get(url);
      await writeFile(file, bytes);
      manifest.hdri[key] = { source: 'Poly Haven', assetId: src.id, url: `https://polyhaven.com/a/${src.id}`, download: url, licence: 'CC0-1.0', licenceUrl: 'https://polyhaven.com/license', retrieved: RETRIEVED, note: src.note, file: `../hdri/${key}.hdr`, bytes: bytes.length, sha256: sha(bytes) };
      console.log(`hdri ${key} ← ${src.id}`);
    }
  } finally {
    await browser.close();
  }
  const sorted = Object.fromEntries(Object.entries(manifest.textures).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(manifestPath, JSON.stringify({ $comment: manifest.$comment, textures: sorted, hdri: manifest.hdri ?? {} }, null, 2) + '\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
