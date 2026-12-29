/* global window, document */
/**
 * The 3D pictures of docs/TEN-CONTAINER-HOME.md: both homes with the roofs off, whole and with the ground floor alone.
 * After `npm run build:web` and `npm run report:ten -- --designs=<folder>`:
 *   node scripts/ten-container-3d.mjs <folder>
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = process.argv[2];
if (!folder) throw new Error('Which folder has the designs?');
const PORT = '5433';
const srv = spawn(process.execPath, ['tests/support/serve.mjs', '--port', PORT], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));
let b;
try {
  b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const n of ['before', 'after'])
    for (const part of ['upper', 'ground']) {
      const d = JSON.parse(readFileSync(join(folder, `${n}.json`), 'utf8'));
      if (part === 'ground') for (const [k, e] of Object.entries(d.entities)) if (e.levelId === d.levels[1].id) delete d.entities[k];
      const p = await b.newPage({ viewport: { width: 1500, height: 950 } });
      await p.goto(`http://127.0.0.1:${PORT}/apps/web/dist/index.html`);
      await p.waitForFunction(() => window.__contain3r?.plan);
      await p.evaluate((x) => window.__contain3r.editor.openNewDesign(x, 'x'), d);
      await p.click('#btn-render');
      await p.selectOption('#shot-size', 'custom');
      await p.fill('#shot-w', '1600');
      await p.fill('#shot-h', '1100');
      await p.selectOption('#shot-style', 'presentation');
      await p.selectOption('#shot-detail', 'medium');
      await p.selectOption('#shot-samples', '8');
      for (const c of await p.locator('input[type=checkbox][id^="shot-"]:checked').all()) if ((await c.getAttribute('id')) !== 'shot-clear') await c.uncheck();
      await p.check('#shot-dollhouse');
      await p.click('#shot-run');
      const img = p.locator('.shot img').first();
      await img.waitFor({ timeout: 240_000 });
      const webp = await img.evaluate(async (i) => {
        await i.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
        c.getContext('2d').drawImage(i, 0, 0);
        return c.toDataURL('image/webp', 0.85).split(',')[1];
      });
      writeFileSync(join(ROOT, `docs/images/ten-container/${n}-3d-${part}.webp`), Buffer.from(webp, 'base64'));
      console.log(`${n}, ${part}`);
      await p.close();
    }
} finally {
  await b?.close();
  srv.kill();
}
