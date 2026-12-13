/**
 * docs/API.md is generated from the route table (method, path, access, summary), so the
 * documentation cannot drift from the code. Regenerate with: UPDATE_API_DOCS=1 npx vitest run apps/api/test/api-docs.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ROUTES } from '../src/app.js';
import type { Access } from '../src/http.js';

const access = (a: Access) => (a.kind === 'project' ? `project: ${a.action}` : a.kind);

export function apiMarkdown(): string {
  const groups = new Map<string, typeof ROUTES>();
  for (const r of ROUTES) {
    const g = r.url.split('/')[2] ?? '';
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const lines = [
    '# Contain3r API',
    '',
    'Generated from `apps/api/src` by `apps/api/test/api-docs.test.ts`; do not edit by hand.',
    '',
    'Base path `/api` (nginx proxies it to the API service on 127.0.0.1:8787). JSON in and out.',
    'Sign in with `POST /api/auth/login`; the session is an HttpOnly, SameSite=Strict cookie. Every',
    'POST, PUT, PATCH and DELETE also needs the `x-csrf-token` header returned by sign-in or',
    '`GET /api/auth/me`. Errors are `{ "error": "…", "detail"?: … }` with 400 (invalid input),',
    '401 (not signed in), 403 (not allowed), 404 (not found — also for projects you cannot see),',
    '409 (conflict, e.g. a stale revision), 413, 422 (invalid design or data), 429 (rate limit).',
    '',
    'Access: **public**; **user** (any signed-in account); **admin** (administrators); **project: read /',
    'design / manage** (by project role: owner = all; designer = read, design; estimator, purchaser,',
    'viewer = read; administrators = all). Any route without a declaration is refused at startup.',
    '',
  ];
  for (const [g, rs] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`## ${g}`, '', '| Method | Path | Access | Purpose |', '|---|---|---|---|');
    for (const r of rs) lines.push(`| ${r.method} | \`${r.url}\` | ${access(r.access)} | ${r.summary.replace(/\|/g, '\\|')} |`);
    lines.push('');
  }
  return lines.join('\n');
}

it('docs/API.md matches the routes', () => {
  const file = join(__dirname, '../../../docs/API.md');
  const md = apiMarkdown();
  if (process.env.UPDATE_API_DOCS === '1') writeFileSync(file, md);
  expect(readFileSync(file, 'utf8')).toBe(md);
});
