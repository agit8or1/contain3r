// Minimal static file server for local use and Playwright (no dependencies).
// Usage: node tests/support/serve.mjs [--port 8080] [--host 127.0.0.1]
import { createServer } from 'node:http';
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
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};
// Only the app and its docs are served; never dotfiles, node_modules or tests.
const ALLOWED = [/^\/$/, /^\/index\.html$/, /^\/legacy\//, /^\/apps\/web\/dist\//, /^\/LICENSE$/];

createServer(async (req, res) => {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
  };
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!ALLOWED.some((r) => r.test(url)) || url.split('/').some((p) => p.startsWith('.'))) {
      res.writeHead(404, headers).end('Not found');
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
