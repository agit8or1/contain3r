/**
 * Project persistence.
 *
 * - ProjectRepository: list/load/save/delete designs. IndexedDB in the browser (multiple
 *   projects, one atomic transaction per save); an in-memory implementation for tests and for
 *   browsers where IndexedDB is unavailable.
 * - Every load is validated (validateDesign), so a damaged record never breaks the editor.
 * - Autosaver: saves after changes settle (debounced), never during a drag preview, retries on
 *   failure, and reports its status so the UI can show "Saving… / Saved / Not saved".
 */
import { serializeDesignV4, validateDesign, type Design, type Issue } from '@contain3r/model/v4';
import type { ChangeEvent, EditorStore } from './store.js';

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  containers: number;
  levels: number;
  bytes: number;
}

/** `raw`: the project as it was stored, when opening it changed something */
export type LoadResult = { ok: true; design: Design; issues: Issue[]; raw?: string } | { ok: false; error: string; raw?: string };

export interface ProjectRepository {
  readonly persistent: boolean;
  list(): Promise<ProjectMeta[]>;
  load(id: string): Promise<LoadResult>;
  save(doc: Design): Promise<ProjectMeta>;
  delete(id: string): Promise<void>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
}

export function metaOf(doc: Design, json: string): ProjectMeta {
  let containers = 0;
  for (const id in doc.entities) if (doc.entities[id]!.kind === 'container') containers++;
  return { id: doc.id, name: doc.name, updatedAt: doc.updatedAt, createdAt: doc.createdAt, containers, levels: doc.levels.length, bytes: json.length };
}

function parseStored(json: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'stored project is not valid JSON', raw: json };
  }
  const r = validateDesign(raw);
  if (!r.ok) return { ok: false, error: r.issues.map((i) => i.message).join('; '), raw: json };
  return { ok: true, design: r.design, issues: r.issues, ...(r.issues.length ? { raw: json } : {}) };
}

/** where the stored text of a project is kept before repairs are saved over it */
const beforeRepairs = (id: string) => `before-repairs:${id}`;
/** The project as it was stored before it was last opened with repairs, or null. */
export const storedBeforeRepairs = (repo: ProjectRepository, id: string): Promise<string | null> => repo.getSetting(beforeRepairs(id)).then((v) => v || null);
/** Keep the text a project was read from, when reading it converted or repaired it. Without room it goes on without. */
export const keepStoredText = (repo: ProjectRepository, id: string, text: string): Promise<void> => repo.setSetting(beforeRepairs(id), text).catch(() => {});
/** The next save would write the repaired project over the stored one, so that one is put aside first. */
async function keeping(repo: ProjectRepository, id: string, r: LoadResult): Promise<LoadResult> {
  // without room for a copy the project still opens, and the page offers the copy as a file
  if (r.ok && r.raw) await keepStoredText(repo, id, r.raw);
  return r;
}

export class MemoryRepository implements ProjectRepository {
  readonly persistent = false;
  private data = new Map<string, { json: string; meta: ProjectMeta }>();
  private settings = new Map<string, string>();
  async list() {
    return [...this.data.values()].map((v) => v.meta).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async load(id: string): Promise<LoadResult> {
    const v = this.data.get(id);
    return v ? keeping(this, id, parseStored(v.json)) : { ok: false, error: 'project not found' };
  }
  async save(doc: Design) {
    const json = serializeDesignV4(doc);
    const meta = metaOf(doc, json);
    this.data.set(doc.id, { json, meta });
    return meta;
  }
  async delete(id: string) {
    this.data.delete(id);
    this.settings.delete(beforeRepairs(id));
  }
  async getSetting(k: string) {
    return this.settings.get(k) ?? null;
  }
  async setSetting(k: string, v: string) {
    this.settings.set(k, v);
  }
}

const DB_VERSION = 1;
const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error ?? new Error('IndexedDB request failed'));
  });
const done = (t: IDBTransaction) =>
  new Promise<void>((res, rej) => {
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error ?? new Error('IndexedDB transaction failed'));
    t.onabort = () => rej(t.error ?? new Error('IndexedDB transaction aborted'));
  });

export class IdbRepository implements ProjectRepository {
  readonly persistent = true;
  private dbp: Promise<IDBDatabase> | null = null;
  constructor(
    private readonly factory: IDBFactory,
    private readonly name = 'contain3r',
  ) {}

  /** Open (and upgrade) the database. Rejects if IndexedDB is unusable. */
  open(): Promise<IDBDatabase> {
    if (!this.dbp)
      this.dbp = new Promise((res, rej) => {
        const r = this.factory.open(this.name, DB_VERSION);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('designs')) db.createObjectStore('designs');
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error ?? new Error('cannot open IndexedDB'));
        r.onblocked = () => rej(new Error('IndexedDB is blocked by another tab'));
      });
    return this.dbp;
  }

  async list(): Promise<ProjectMeta[]> {
    const db = await this.open();
    const all = await req(db.transaction('meta').objectStore('meta').getAll());
    return (all as ProjectMeta[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async load(id: string): Promise<LoadResult> {
    const db = await this.open();
    const json = await req(db.transaction('designs').objectStore('designs').get(id));
    return typeof json === 'string' ? keeping(this, id, parseStored(json)) : { ok: false, error: 'project not found' };
  }
  async save(doc: Design): Promise<ProjectMeta> {
    const db = await this.open();
    const json = serializeDesignV4(doc);
    const meta = metaOf(doc, json);
    const t = db.transaction(['designs', 'meta'], 'readwrite');
    t.objectStore('designs').put(json, doc.id);
    t.objectStore('meta').put(meta);
    await done(t);
    return meta;
  }
  async delete(id: string): Promise<void> {
    const db = await this.open();
    const t = db.transaction(['designs', 'meta', 'settings'], 'readwrite');
    t.objectStore('designs').delete(id);
    t.objectStore('meta').delete(id);
    t.objectStore('settings').delete(beforeRepairs(id));
    await done(t);
  }
  async getSetting(k: string): Promise<string | null> {
    const db = await this.open();
    const v = await req(db.transaction('settings').objectStore('settings').get(k));
    return typeof v === 'string' ? v : null;
  }
  async setSetting(k: string, v: string): Promise<void> {
    const db = await this.open();
    const t = db.transaction('settings', 'readwrite');
    t.objectStore('settings').put(v, k);
    await done(t);
  }
}

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';

export class Autosaver {
  status: SaveStatus = 'saved';
  lastError: string | null = null;
  lastSavedAt: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight: Promise<void> | null = null;
  private dirty = false;
  private listeners = new Set<(s: SaveStatus) => void>();
  private off: () => void;
  private failures = 0;

  constructor(
    private readonly store: EditorStore,
    private readonly repo: ProjectRepository,
    private readonly delayMs = 400,
  ) {
    this.off = store.onChange((e) => this.onChange(e));
  }

  onStatus(fn: (s: SaveStatus) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private set(s: SaveStatus) {
    this.status = s;
    for (const fn of this.listeners) fn(s);
  }

  private onChange(e: ChangeEvent) {
    if (e.source === 'preview' || this.store.inTrial) return; // drags save once, on commit; tried changes when applied
    this.dirty = true;
    this.set('pending');
    this.schedule(this.delayMs);
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Save now if there are unsaved changes. Resolves when the save has finished. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.inflight) await this.inflight;
    if (!this.dirty) return;
    if (this.store.inTransaction) return this.schedule(this.delayMs);
    this.dirty = false;
    this.set('saving');
    const doc = this.store.committedDoc;
    this.inflight = this.repo
      .save(doc)
      .then(() => {
        this.failures = 0;
        this.lastError = null;
        this.lastSavedAt = new Date().toISOString();
        this.set(this.dirty ? 'pending' : 'saved');
        if (this.dirty) this.schedule(this.delayMs);
      })
      .catch((err: unknown) => {
        this.dirty = true;
        this.failures++;
        this.lastError = err instanceof Error ? err.message : String(err);
        this.set('error');
        this.schedule(Math.min(30_000, 1000 * 2 ** Math.min(this.failures, 5)));
      })
      .finally(() => {
        this.inflight = null;
      });
    await this.inflight;
  }

  /** Mark the current design as needing a save (e.g. after load of a new project). */
  markDirty() {
    this.dirty = true;
    this.set('pending');
    this.schedule(0);
  }

  dispose() {
    this.off();
    if (this.timer) clearTimeout(this.timer);
  }
}
