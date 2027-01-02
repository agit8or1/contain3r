/**
 * Projects with immutable revisions (ADR 0021). Saving needs the revision it was based on; a
 * stale base is refused with 409 (never a silent overwrite). Restoring creates a new revision
 * equal to an old one, so history is never lost. Browser (IndexedDB) projects and design files
 * are imported through the same validation the editor uses (packages/model).
 */
import { contentProblem } from '../file-content.js';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDesignFile, validateDesign, type Design } from '@contain3r/model/v4';
import { z } from 'zod';
import { audit } from '../audit.js';
import { PROJECT_ROLES } from '../auth.js';
import { all, one, tx, type Tx } from '../db.js';
import { HttpError, USER, project, type RouteDef } from '../http.js';
import { newId, sha256 } from '../secrets.js';

const MAX_DOC_BYTES = 12 * 1024 * 1024;
/** supporting files (engineering documents): 10 MB, document and image types only (never HTML or SVG) */
const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
] as const;

/** Canonical JSON (sorted keys) so equal designs hash equally. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v);
}

function validated(doc: unknown) {
  const r = validateDesign(doc);
  if (!r.ok) throw new HttpError(422, 'The design is not valid.', r.issues);
  const text = canonical(r.design);
  if (text.length > MAX_DOC_BYTES) throw new HttpError(413, `The design is larger than ${MAX_DOC_BYTES / 1048576} MB.`);
  return { design: r.design, issues: r.issues, text, hash: sha256(text) };
}

async function insertRevision(c: Tx, p: { projectId: string; rev: number; parent: number | null; text: string; hash: string; source: string; restoredFrom?: number; message?: string; userId: string }) {
  await c.query(
    `INSERT INTO design_revision(project_id, rev, parent_rev, doc, doc_sha256, bytes, source, restored_from, message, created_by)
     VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10)`,
    [p.projectId, p.rev, p.parent, p.text, p.hash, Buffer.byteLength(p.text), p.source, p.restoredFrom ?? null, p.message ?? null, p.userId],
  );
  await c.query('UPDATE project SET current_rev = $2, updated_at = now() WHERE id = $1', [p.projectId, p.rev]);
}

async function createProject(c: Tx, userId: string, design: Design, text: string, hash: string, source: string, ip: string) {
  const id = newId('prj');
  await c.query('INSERT INTO project(id, design_id, name, created_by) VALUES ($1,$2,$3,$4)', [id, design.id, design.name.slice(0, 200) || 'Untitled design', userId]);
  await c.query("INSERT INTO project_member(project_id, user_id, role) VALUES ($1,$2,'owner')", [id, userId]);
  await insertRevision(c, { projectId: id, rev: 1, parent: null, text, hash, source, userId });
  await audit(c, { userId, ip, action: `project.${source === 'save' ? 'created' : 'imported'}`, subject: `project:${id}`, projectId: id, detail: { source, sha256: hash } });
  return id;
}

const summary = `SELECT p.id, p.design_id, p.name, p.current_rev, p.site_zip, p.created_at, p.updated_at, p.archived_at, m.role,
  p.created_by, (p.created_by = m.user_id) AS mine, cu.display_name AS owner_name,
  (SELECT count(*)::int FROM project_member pm WHERE pm.project_id = p.id) AS member_count,
  r.bytes, r.created_at AS saved_at FROM project p JOIN project_member m ON m.project_id = p.id
  JOIN app_user cu ON cu.id = p.created_by
  LEFT JOIN design_revision r ON r.project_id = p.id AND r.rev = p.current_rev`;

export const projectRoutes: RouteDef<any, any>[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  {
    method: 'GET',
    url: '/api/projects',
    access: USER,
    summary: 'Projects you are a member of',
    query: z.object({ archived: z.enum(['true', 'false']).optional() }),
    handler: async ({ deps, user, query }) => all(deps.db, `${summary} WHERE m.user_id = $1 AND (p.archived_at IS NULL) <> $2 ORDER BY p.updated_at DESC`, [user.id, query.archived === 'true']),
  },
  {
    method: 'POST',
    url: '/api/projects',
    access: USER,
    summary: 'Create a project from a design (model v4)',
    body: z.object({ doc: z.unknown() }),
    handler: async (ctx) => {
      const v = validated(ctx.body.doc);
      try {
        const id = await tx(ctx.deps.db, (c) => createProject(c, ctx.user.id, v.design, v.text, v.hash, 'save', ctx.ip));
        return { id, rev: 1, sha256: v.hash, issues: v.issues };
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'You already have a project for this design. Import it as a copy instead.');
        throw e;
      }
    },
  },
  {
    method: 'POST',
    url: '/api/projects/import',
    access: USER,
    summary: 'Import a browser project or design file (any format the editor opens). Existing imports are reported, not duplicated',
    body: z.object({ text: z.string().max(MAX_DOC_BYTES), fileName: z.string().max(200).optional(), source: z.enum(['browser-import', 'file-import']).default('file-import'), asCopy: z.boolean().default(false) }),
    handler: async (ctx) => {
      const { body, user, deps } = ctx;
      const parsed = parseDesignFile(body.text, { fileName: body.fileName });
      if (!parsed.ok) throw new HttpError(422, 'The file could not be read as a design.', parsed.issues);
      const design = parsed.design;
      if (body.asCopy) design.id = `${design.id}-copy-${Date.now().toString(36)}`;
      const v = validated(design);
      const existing = await one<{ id: string; current_rev: number; doc_sha256: string }>(
        deps.db,
        'SELECT p.id, p.current_rev, r.doc_sha256 FROM project p JOIN design_revision r ON r.project_id = p.id AND r.rev = p.current_rev WHERE p.created_by = $1 AND p.design_id = $2',
        [user.id, design.id],
      );
      if (existing) return { status: existing.doc_sha256 === v.hash ? 'already-imported' : 'exists-different', id: existing.id, rev: existing.current_rev, sha256: v.hash };
      const id = await tx(deps.db, (c) => createProject(c, user.id, v.design, v.text, v.hash, body.source, ctx.ip));
      return { status: 'imported', id, rev: 1, sha256: v.hash, format: parsed.format, issues: [...parsed.issues, ...v.issues] };
    },
  },
  {
    method: 'GET',
    url: '/api/projects/:id',
    access: project('read'),
    summary: 'A project with its current design',
    handler: async ({ deps, params }) => {
      const p = await one(deps.db, 'SELECT p.*, r.doc, r.doc_sha256 FROM project p LEFT JOIN design_revision r ON r.project_id = p.id AND r.rev = p.current_rev WHERE p.id = $1', [params.id]);
      if (!p) throw new HttpError(404, 'Project not found.');
      return p;
    },
  },
  {
    method: 'PATCH',
    url: '/api/projects/:id',
    access: project('manage'),
    summary: 'Rename, set site ZIP or permit application date, archive or unarchive',
    body: z.object({ name: z.string().trim().min(1).max(200).optional(), siteZip: z.string().regex(/^\d{5}$/).nullable().optional(), permitApplicationDate: z.iso.date().nullable().optional(), archived: z.boolean().optional() }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      await deps.db.query(
        `UPDATE project SET name = coalesce($2, name),
           site_zip = CASE WHEN $3::boolean THEN $4 ELSE site_zip END,
           permit_application_date = CASE WHEN $5::boolean THEN $6::date ELSE permit_application_date END,
           archived_at = CASE WHEN $7::boolean IS NULL THEN archived_at WHEN $7 THEN now() ELSE NULL END, updated_at = now()
         WHERE id = $1`,
        [params.id, body.name ?? null, body.siteZip !== undefined, body.siteZip ?? null, body.permitApplicationDate !== undefined, body.permitApplicationDate ?? null, body.archived ?? null],
      );
      await audit(deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'project.updated', subject: `project:${params.id}`, projectId: params.id, detail: body });
      return undefined;
    },
  },
  {
    method: 'DELETE',
    url: '/api/projects/:id',
    access: project('manage'),
    summary: 'Delete a project and its history (must be archived first)',
    handler: async (ctx) => {
      const p = await one<{ archived_at: Date | null; name: string }>(ctx.deps.db, 'SELECT archived_at, name FROM project WHERE id = $1', [ctx.params.id]);
      if (!p?.archived_at) throw new HttpError(409, 'Archive the project before deleting it.');
      const files = await all<{ sha256: string }>(ctx.deps.db, 'SELECT DISTINCT sha256 FROM stored_file WHERE project_id = $1', [ctx.params.id]);
      await tx(ctx.deps.db, async (c) => {
        await c.query('DELETE FROM project WHERE id = $1', [ctx.params.id]);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.deleted', subject: `project:${ctx.params.id}`, projectId: ctx.params.id, detail: { name: p.name } });
      });
      // the documents go with the project, unless another project keeps the same file; backups made before keep their own copies
      for (const f of files) if (!(await one(ctx.deps.db, 'SELECT 1 AS kept FROM stored_file WHERE sha256 = $1 LIMIT 1', [f.sha256]))) await rm(join(ctx.deps.config.filesDir, f.sha256.slice(0, 2), f.sha256), { force: true });
      return undefined;
    },
  },
  {
    method: 'GET',
    url: '/api/projects/:id/revisions',
    access: project('read'),
    summary: 'Revision history (newest first)',
    handler: async ({ deps, params }) =>
      all(deps.db, `SELECT r.rev, r.parent_rev, r.doc_sha256, r.bytes, r.source, r.restored_from, r.message, r.created_at, u.display_name AS created_by FROM design_revision r JOIN app_user u ON u.id = r.created_by WHERE r.project_id = $1 ORDER BY r.rev DESC`, [params.id]),
  },
  {
    method: 'GET',
    url: '/api/projects/:id/revisions/:rev',
    access: project('read'),
    summary: 'One revision with its design',
    handler: async ({ deps, params }) => {
      const r = await one(deps.db, 'SELECT * FROM design_revision WHERE project_id = $1 AND rev = $2', [params.id, Number(params.rev) || 0]);
      if (!r) throw new HttpError(404, 'No such revision.');
      return r;
    },
  },
  {
    method: 'POST',
    url: '/api/projects/:id/revisions',
    access: project('design'),
    summary: 'Save a new revision. baseRev must be the current revision, otherwise 409 with the current one',
    body: z.object({ baseRev: z.number().int().min(0), doc: z.unknown(), message: z.string().max(500).optional() }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      const v = validated(body.doc);
      return tx(deps.db, async (c) => {
        const p = await one<{ current_rev: number; design_id: string; doc_sha256: string | null }>(
          c,
          'SELECT p.current_rev, p.design_id, r.doc_sha256 FROM project p LEFT JOIN design_revision r ON r.project_id = p.id AND r.rev = p.current_rev WHERE p.id = $1 FOR UPDATE OF p',
          [params.id],
        );
        if (!p) throw new HttpError(404, 'Project not found.');
        if (v.design.id !== p.design_id) throw new HttpError(422, 'This design belongs to a different project.');
        if (body.baseRev !== p.current_rev) throw new HttpError(409, `The project changed since revision ${body.baseRev}; the current revision is ${p.current_rev}.`, { currentRev: p.current_rev });
        if (p.doc_sha256 === v.hash) return { rev: p.current_rev, sha256: v.hash, unchanged: true, issues: v.issues };
        const rev = p.current_rev + 1;
        await insertRevision(c, { projectId: params.id!, rev, parent: p.current_rev, text: v.text, hash: v.hash, source: 'save', message: body.message, userId: ctx.user.id });
        // the project list follows a renamed design (everyone sharing it sees the new name)
        await c.query('UPDATE project SET name = $2 WHERE id = $1', [params.id, v.design.name.slice(0, 200) || 'Untitled design']);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.saved', subject: `project:${params.id}`, projectId: params.id, detail: { rev, sha256: v.hash } });
        return { rev, sha256: v.hash, unchanged: false, issues: v.issues };
      });
    },
  },
  {
    method: 'POST',
    url: '/api/projects/:id/revisions/:rev/restore',
    access: project('design'),
    summary: 'Restore an earlier revision as a new revision (history is kept)',
    handler: async (ctx) => {
      const { deps, params } = ctx;
      const from = Number(params.rev) || 0;
      return tx(deps.db, async (c) => {
        const p = await one<{ current_rev: number }>(c, 'SELECT current_rev FROM project WHERE id = $1 FOR UPDATE', [params.id]);
        const old = await one<{ doc: unknown; doc_sha256: string }>(c, 'SELECT doc, doc_sha256 FROM design_revision WHERE project_id = $1 AND rev = $2', [params.id, from]);
        if (!p || !old) throw new HttpError(404, 'No such revision.');
        const text = canonical(old.doc);
        const rev = p.current_rev + 1;
        await insertRevision(c, { projectId: params.id!, rev, parent: p.current_rev, text, hash: sha256(text), source: 'restore', restoredFrom: from, message: `Restored revision ${from}`, userId: ctx.user.id });
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.restored', subject: `project:${params.id}`, projectId: params.id, detail: { from, rev } });
        return { rev, restoredFrom: from, sha256: sha256(text) };
      });
    },
  },
  {
    method: 'GET',
    url: '/api/projects/:id/members',
    access: project('read'),
    summary: 'Project members and roles',
    handler: async ({ deps, params }) => all(deps.db, 'SELECT u.id, u.email, u.display_name, m.role FROM project_member m JOIN app_user u ON u.id = m.user_id WHERE m.project_id = $1 ORDER BY u.display_name', [params.id]),
  },
  {
    method: 'PUT',
    url: '/api/projects/:id/members',
    access: project('manage'),
    summary: 'Add a member or change a role (by email)',
    body: z.object({ email: z.string().trim().toLowerCase().email(), role: z.enum(PROJECT_ROLES as [string, ...string[]]) }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      const u = await one<{ id: string }>(deps.db, 'SELECT id FROM app_user WHERE email = $1 AND disabled_at IS NULL', [body.email]);
      if (!u) throw new HttpError(404, 'No active account with this email.');
      await tx(deps.db, async (c) => {
        await c.query('INSERT INTO project_member(project_id, user_id, role) VALUES ($1,$2,$3) ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role', [params.id, u.id, body.role]);
        const owners = await one<{ n: number }>(c, "SELECT count(*)::int AS n FROM project_member WHERE project_id = $1 AND role = 'owner'", [params.id]);
        if (!owners!.n) throw new HttpError(409, 'A project needs at least one owner.');
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.member-set', subject: `project:${params.id}`, projectId: params.id, detail: { user: u.id, role: body.role } });
      });
      return undefined;
    },
  },
  {
    method: 'DELETE',
    url: '/api/projects/:id/members/:userId',
    access: project('manage'),
    summary: 'Remove a member',
    handler: async (ctx) => {
      const { deps, params } = ctx;
      await tx(deps.db, async (c) => {
        await c.query('DELETE FROM project_member WHERE project_id = $1 AND user_id = $2', [params.id, params.userId]);
        const owners = await one<{ n: number }>(c, "SELECT count(*)::int AS n FROM project_member WHERE project_id = $1 AND role = 'owner'", [params.id]);
        if (!owners!.n) throw new HttpError(409, 'A project needs at least one owner.');
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.member-removed', subject: `project:${params.id}`, projectId: params.id, detail: { user: params.userId } });
      });
      return undefined;
    },
  },
  {
    method: 'POST',
    url: '/api/projects/:id/files',
    access: project('design'),
    summary: 'Store a supporting file with the project (engineering drawings, calculations, letters), base64; kept by its sha256',
    body: z.object({ name: z.string().trim().min(1).max(200), mediaType: z.enum(FILE_TYPES), dataBase64: z.string().max(Math.ceil((MAX_FILE_BYTES * 4) / 3) + 8) }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body.dataBase64)) throw new HttpError(400, 'The file is not valid base64.');
      const buf = Buffer.from(body.dataBase64, 'base64');
      if (!buf.length) throw new HttpError(400, 'The file is empty.');
      if (buf.length > MAX_FILE_BYTES) throw new HttpError(413, `The file is larger than ${MAX_FILE_BYTES / 1048576} MB.`);
      const wrong = contentProblem(body.mediaType, buf);
      if (wrong) throw new HttpError(415, wrong);
      const hash = createHash('sha256').update(buf).digest('hex');
      const dir = join(deps.config.filesDir, hash.slice(0, 2));
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const path = join(dir, hash);
      // content-addressed: an existing copy with the same hash is the same file
      const keep = async () => {
        if (!existsSync(path)) await writeFile(path, buf, { mode: 0o600, flag: 'wx' }).catch((e: NodeJS.ErrnoException) => { if (e.code !== 'EEXIST') throw e; });
      };
      await keep();
      // no path separators or control characters in the stored name
      const name = [...body.name].map((ch) => (ch === '/' || ch === '\\' || ch.charCodeAt(0) < 32 ? '_' : ch)).join('');
      const id = newId('fil');
      await tx(deps.db, async (c) => {
        await c.query('INSERT INTO stored_file(id, project_id, name, media_type, sha256, bytes, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, params.id, name, body.mediaType, hash, buf.length, ctx.user.id]);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'project.file-stored', subject: `project:${params.id}`, projectId: params.id, detail: { file: id, sha256: hash, bytes: buf.length } });
      });
      // a project with the same file may have been deleted, and the copy with it, just before this row was written
      await keep();
      return { id, name, mediaType: body.mediaType, bytes: buf.length, sha256: hash };
    },
  },
  {
    method: 'GET',
    url: '/api/projects/:id/files',
    access: project('read'),
    summary: 'Files stored with the project',
    handler: async ({ deps, params }) =>
      all(deps.db, 'SELECT f.id, f.name, f.media_type, f.sha256, f.bytes, f.uploaded_at, u.display_name AS uploaded_by FROM stored_file f JOIN app_user u ON u.id = f.uploaded_by WHERE f.project_id = $1 ORDER BY f.uploaded_at DESC', [params.id]),
  },
  {
    method: 'GET',
    url: '/api/projects/:id/files/:fileId',
    access: project('read'),
    summary: 'Download a stored file (always as an attachment)',
    handler: async ({ deps, params, reply }) => {
      const f = await one<{ name: string; media_type: string; sha256: string }>(deps.db, 'SELECT name, media_type, sha256 FROM stored_file WHERE id = $1 AND project_id = $2', [params.fileId, params.id]);
      if (!f) throw new HttpError(404, 'File not found.');
      const buf = await readFile(join(deps.config.filesDir, f.sha256.slice(0, 2), f.sha256)).catch(() => null);
      if (!buf || createHash('sha256').update(buf).digest('hex') !== f.sha256) throw new HttpError(410, 'The stored copy is missing or damaged: restore it from a backup.');
      const ascii = f.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      return reply
        .type(f.media_type)
        .header('content-disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`)
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(buf);
    },
  },
];
