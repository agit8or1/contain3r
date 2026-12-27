/* global window -- inside page.evaluate */
// Draw the library's pictures (apps/web/assets/thumbs/) with the app's own 3D engine.
//
//   npm run build:web && node scripts/thumbnails.mjs [id ...]
//
// Needs Playwright's Chromium. Every catalog item gets a clear-background WebP and an entry with
// its geometry fingerprint in manifest.json; tests/unit/thumbnails.test.ts fails when an item has
// no picture or its geometry has changed since.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { ROOT } from './project-info.mjs';

const OUT = join(ROOT, 'apps/web/assets/thumbs');
const PORT = '5417';
const WORKERS = 3;
const srv = spawn(process.execPath, ['tests/support/serve.mjs', '--port', PORT], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  await mkdir(OUT, { recursive: true });
  const manifest = JSON.parse(await readFile(join(OUT, 'manifest.json'), 'utf8').catch(() => '{}'));
  const open = async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/apps/web/dist/index.html`);
    await page.waitForFunction(() => window.__contain3r?.plan);
    await page.click('#view-3d');
    await page.waitForFunction(() => window.__contain3rView3D);
    await page.click('#view-2d');
    return page;
  };
  const pages = await Promise.all(Array.from({ length: WORKERS }, open));
  const all = await pages[0].evaluate(() => window.__contain3rView3D.THUMB_IDS);
  const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
  await Promise.all(
    pages.map(async (page, k) => {
      const mine = ids.filter((_, i) => i % WORKERS === k);
      await page.exposeFunction('saveThumb', async (id, url, key) => {
        await writeFile(join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
        manifest[id] = key;
      });
      await page.evaluate(async (list) => {
        const v = window.__contain3rView3D;
        const saves = [];
        await v.renderThumbs(list, 224, 128, (id, url) => saves.push(window.saveThumb(id, url, v.thumbKey(id))));
        await Promise.all(saves);
      }, mine);
    }),
  );
  const sorted = Object.fromEntries(all.filter((i) => manifest[i]).map((i) => [i, manifest[i]]));
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(sorted, null, 1) + '\n');
  console.log(`${ids.length} pictures drawn, ${Object.keys(sorted).length} of ${all.length} in the library`);
} finally {
  await browser.close();
  srv.kill();
}
