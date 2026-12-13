// Build the backend (apps/api) into apps/api/dist/server.mjs (ESM, Node 20+), with the SQL
// migrations next to it. npm dependencies stay external (installed with npm ci on the server);
// workspace packages (@contain3r/model, @contain3r/catalog) are bundled.
import { build } from 'esbuild';
import { cp, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = join(ROOT, 'apps/api');
const OUT = join(API, 'dist');
const pkg = JSON.parse(await readFile(join(API, 'package.json'), 'utf8'));
const release = JSON.parse(await readFile(join(ROOT, 'release.json'), 'utf8'));
await rm(OUT, { recursive: true, force: true });
await build({
  entryPoints: [join(API, 'src/server.ts')],
  outfile: join(OUT, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: Object.keys(pkg.dependencies ?? {}),
  define: { __C3_VERSION__: JSON.stringify(release.version) },
  banner: { js: "/*! Contain3r API | MIT License | (c) 2025 Oasis Engineering and Contain3r contributors */\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: 'eof',
  logLevel: 'info',
});
await cp(join(API, 'migrations'), join(OUT, 'migrations'), { recursive: true });
console.log(`apps/api/dist/server.mjs (${release.version})`);
