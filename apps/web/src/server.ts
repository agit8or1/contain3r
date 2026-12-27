/**
 * Client for the Contain3r API (apps/api). The browser editor stays offline-first: designs live
 * in this browser (IndexedDB) and are uploaded to the server as immutable revisions. A link
 * (design id → server project and revision) is kept in browser storage so saves send the
 * revision they are based on; the server refuses stale saves instead of overwriting.
 */
import type { Design } from '@contain3r/model/v4';
import type { ProjectRepository } from '@contain3r/editor-core';
import type { Deployment } from './version';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  detail?: unknown;
}
export interface Me {
  user: { id: string; email: string; display_name: string; role: 'admin' | 'member'; must_change_password?: boolean };
  csrf: string;
}
export interface Link {
  projectId: string;
  rev: number;
  sha256: string;
  at: string;
}

/** The API base URL for this deployment, or null (opened from disk, or no backend configured). */
export function apiBase(d: Deployment | null): string | null {
  if (typeof location === 'undefined' || location.protocol === 'file:' || !d?.backend?.url) return null;
  return new URL(d.backend.url, location.href).toString().replace(/\/?$/, '/');
}

export class ServerApi {
  csrf = '';
  constructor(readonly base: string) {}
  async req<T = unknown>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (method !== 'GET' && this.csrf) headers['x-csrf-token'] = this.csrf;
    try {
      const r = await fetch(this.base + path.replace(/^\//, ''), { method, headers, credentials: 'same-origin', cache: 'no-store', ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
      const text = await r.text();
      const data = text ? JSON.parse(text) : null;
      return { ok: r.ok, status: r.status, data: data as T, ...(r.ok ? {} : { error: (data as { error?: string } | null)?.error ?? `${r.status} ${r.statusText}`, detail: (data as { detail?: unknown } | null)?.detail }) };
    } catch (e) {
      return { ok: false, status: 0, data: null as T, error: `The server cannot be reached (${(e as Error).message}).` };
    }
  }
  async me(): Promise<Me | null> {
    const r = await this.req<Me>('GET', 'auth/me');
    if (r.ok) this.csrf = r.data.csrf;
    return r.ok ? r.data : null;
  }
  async login(email: string, password: string) {
    const r = await this.req<Me>('POST', 'auth/login', { email, password });
    if (r.ok) this.csrf = r.data.csrf;
    return r;
  }
}

/** Canonical JSON (sorted keys) and its SHA-256, identical to the server's (apps/api routes/projects.ts). */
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
/** SHA-256 of bytes, hex (a supporting file's fingerprint; the server checks the same) */
export async function sha256Bytes(b: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b as unknown as ArrayBuffer));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const linkKey = (designId: string) => `server.link.${designId}`;
export async function getLink(repo: ProjectRepository, designId: string): Promise<Link | null> {
  const raw = await repo.getSetting(linkKey(designId)).catch(() => null);
  try {
    return raw ? (JSON.parse(raw) as Link) : null;
  } catch {
    return null;
  }
}
export const setLink = (repo: ProjectRepository, designId: string, l: Link) => repo.setSetting(linkKey(designId), JSON.stringify(l));

export type SaveOutcome =
  | { kind: 'saved'; rev: number; unchanged: boolean }
  | { kind: 'created'; projectId: string; rev: number }
  | { kind: 'conflict'; currentRev: number; message: string }
  | { kind: 'error'; message: string };

/** Save a design to the server as a new revision (or create the project on first save). */
export async function saveToServer(api: ServerApi, repo: ProjectRepository, doc: Design): Promise<SaveOutcome> {
  const link = await getLink(repo, doc.id);
  if (!link) {
    const r = await api.req<{ status: string; id: string; rev: number; sha256: string }>('POST', 'projects/import', { text: JSON.stringify(doc), source: 'browser-import' });
    if (!r.ok) return { kind: 'error', message: r.error ?? 'save failed' };
    if (r.data.status === 'exists-different') {
      // the project exists on the server (uploaded earlier, link lost): save on top of its current revision only after the user confirms
      return { kind: 'conflict', currentRev: r.data.rev, message: 'This design is already on the server with different content.' };
    }
    await setLink(repo, doc.id, { projectId: r.data.id, rev: r.data.rev, sha256: r.data.sha256, at: new Date().toISOString() });
    return { kind: 'created', projectId: r.data.id, rev: r.data.rev };
  }
  const r = await api.req<{ rev: number; sha256: string; unchanged: boolean }>('POST', `projects/${link.projectId}/revisions`, { baseRev: link.rev, doc });
  if (r.status === 409) return { kind: 'conflict', currentRev: (r.detail as { currentRev?: number } | undefined)?.currentRev ?? -1, message: r.error ?? 'conflict' };
  if (!r.ok) return { kind: 'error', message: r.error ?? 'save failed' };
  await setLink(repo, doc.id, { projectId: link.projectId, rev: r.data.rev, sha256: r.data.sha256, at: new Date().toISOString() });
  return { kind: 'saved', rev: r.data.rev, unchanged: r.data.unchanged };
}

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const bytes = (n: number | null | undefined) => (n == null ? '—' : n > 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n > 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
