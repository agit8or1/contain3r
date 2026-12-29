/**
 * Writes docs/TEN-CONTAINER-HOME.md and its floor plans: the ten-container home before and after, measured by
 * packages/reports/test/ten-container.ts. Takes some minutes on one core.
 *   npm run report:ten            --designs=<folder> also writes the designs as JSON there
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const designs = process.argv.find((a) => a.startsWith('--designs='))?.slice(10);
const dir = await mkdtemp(join(tmpdir(), 'ten-container-'));
try {
  const bundle = join(dir, 'ten.mjs');
  await build({ entryPoints: [join(ROOT, 'packages/reports/test/ten-container.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' });
  const { tenContainers } = await import(bundle);
  const r = tenContainers((what) => console.log(what));
  const out = join(ROOT, 'docs/images/ten-container');
  await mkdir(out, { recursive: true });
  for (const [name, svg] of Object.entries(r.pictures)) await writeFile(join(out, name), svg);
  await writeFile(join(ROOT, 'docs/TEN-CONTAINER-HOME.md'), r.text);
  if (designs) {
    await mkdir(designs, { recursive: true });
    for (const [name, d] of Object.entries(r.designs)) await writeFile(join(designs, `${name}.json`), JSON.stringify(d));
  }
  console.log('docs/TEN-CONTAINER-HOME.md written');
} finally {
  await rm(dir, { recursive: true, force: true });
}
