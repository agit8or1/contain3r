/**
 * Supporting files stored with a project (construction estimating directive §4: "upload
 * supporting documents and associate those documents with individual structural elements"):
 * content-addressed by sha256, project roles, always served as an attachment.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { emptyDesign } from '@contain3r/model/v4';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);

d('project files', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('a designer stores a PDF, a viewer downloads it as an attachment, the same bytes are kept once', async () => {
    resetLoginLimiter();
    const owner = await addUser(env.db, 'member', 'files-owner@example.test');
    const viewer = await addUser(env.db, 'member', 'files-viewer@example.test');
    const oc = await new Client(env.app).login(owner.email, owner.password);
    const p = (await oc.req('POST', '/api/projects', { doc: emptyDesign('Files', new Date('2026-12-19T12:00:00Z')) })).json();
    expect((await oc.req('PUT', `/api/projects/${p.id}/members`, { email: viewer.email, role: 'viewer' })).statusCode).toBe(204);
    const vc = await new Client(env.app).login(viewer.email, viewer.password);

    const bytes = Buffer.from('%PDF-1.4 test drawing S-1\n');
    const sha = createHash('sha256').update(bytes).digest('hex');
    const up = await oc.req('POST', `/api/projects/${p.id}/files`, { name: 'S-1 “rev A”.pdf', mediaType: 'application/pdf', dataBase64: bytes.toString('base64') });
    expect(up.statusCode).toBe(200);
    expect(up.json()).toMatchObject({ sha256: sha, bytes: bytes.length, mediaType: 'application/pdf' });
    expect(existsSync(join(env.cfg.filesDir, sha.slice(0, 2), sha))).toBe(true);
    // a viewer may read but not store
    expect((await vc.req('POST', `/api/projects/${p.id}/files`, { name: 'x.pdf', mediaType: 'application/pdf', dataBase64: bytes.toString('base64') })).statusCode).toBe(403);
    const list = (await vc.req('GET', `/api/projects/${p.id}/files`)).json();
    expect(list.map((f: { sha256: string }) => f.sha256)).toEqual([sha]);
    const get = await vc.req('GET', `/api/projects/${p.id}/files/${up.json().id}`);
    expect(get.statusCode).toBe(200);
    expect(get.rawPayload.equals(bytes)).toBe(true);
    expect(get.headers['content-type']).toMatch(/application\/pdf/);
    expect(String(get.headers['content-disposition'])).toMatch(/^attachment; filename="S-1 _rev A_.pdf"/);
    expect(get.headers['x-content-type-options']).toBe('nosniff');
    // another project's member cannot reach it
    const other = await addUser(env.db, 'member', 'files-other@example.test');
    const xc = await new Client(env.app).login(other.email, other.password);
    expect((await xc.req('GET', `/api/projects/${p.id}/files/${up.json().id}`)).statusCode).toBe(404);
  });

  it('HTML and SVG are refused; bad base64 and empty files are refused', async () => {
    resetLoginLimiter();
    const u = await addUser(env.db, 'member', 'files-types@example.test');
    const c = await new Client(env.app).login(u.email, u.password);
    const p = (await c.req('POST', '/api/projects', { doc: emptyDesign('Types', new Date('2026-12-19T12:00:00Z')) })).json();
    for (const mediaType of ['text/html', 'image/svg+xml'])
      expect((await c.req('POST', `/api/projects/${p.id}/files`, { name: 'x', mediaType, dataBase64: 'PGI+' })).statusCode).toBe(400);
    expect((await c.req('POST', `/api/projects/${p.id}/files`, { name: 'x.pdf', mediaType: 'application/pdf', dataBase64: 'not base64!' })).statusCode).toBe(400);
    expect((await c.req('POST', `/api/projects/${p.id}/files`, { name: 'x.pdf', mediaType: 'application/pdf', dataBase64: '' })).statusCode).toBe(400);
  });
});
