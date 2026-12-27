// Minimal static file server for local use and Playwright (no dependencies).
// Usage: node tests/support/serve.mjs [--port 8080] [--host 127.0.0.1]
import { createServer, request } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : (process.env[name.toUpperCase()] ?? dflt);
};
const PORT = Number(arg('port', 8080));
const HOST = arg('host', '127.0.0.1');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.hdr': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};
// Only the app and its docs are served; never dotfiles, node_modules or tests.
const ALLOWED = [/^\/$/, /^\/index\.html$/, /^\/legacy\//, /^\/apps\/web\/dist\//, /^\/apps\/web\/assets\//, /^\/LICENSE$/];

createServer(async (req, res) => {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
  };
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url.startsWith('/api/')) {
      // like nginx in production: /api/ goes to the API service (tests start one on C3_API_PORT)
      const port = Number(process.env.C3_API_PORT ?? 8790);
      const up = request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      });
      up.on('error', () => res.writeHead(502, { ...headers, 'Content-Type': 'application/json' }).end('{"error":"API not running"}'));
      req.pipe(up);
      return;
    }
    if (!ALLOWED.some((r) => r.test(url)) || url.split('/').some((p) => p.startsWith('.'))) {
      res.writeHead(404, headers).end('Not found');
      return;
    }
    if (url === '/apps/web/dist/version.json') {
      // A deployed app always has version.json (scripts/deploy.mjs). This test server stands in
      // for a deployment: it serves the real file if present, else a labelled test deployment.
      const body = await readFile(join(ROOT, url)).catch(async () => {
        const info = JSON.parse(await readFile(join(ROOT, 'apps/web/dist/build-info.json'), 'utf8'));
        const rel = JSON.parse(await readFile(join(ROOT, 'release.json'), 'utf8'));
        return JSON.stringify({ name: 'Contain3r', version: rel.version, channel: 'development', phase: rel.phase, build: 0, commit: 'test', dirty: true, deployedAt: new Date(0).toISOString(), app: info.app, styles: info.styles, frontend: rel.version, backend: null, history: [] });
      });
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(body);
      return;
    }
    let file = normalize(join(ROOT, url));
    if (!file.startsWith(ROOT + sep) && file !== ROOT) throw new Error('traversal');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res
      .writeHead(200, {
        ...headers,
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      })
      .end(body);
  } catch {
    res.writeHead(404, headers).end('Not found');
  }
}).listen(PORT, HOST, () => console.log(`Contain3r: http://${HOST}:${PORT}/`));
