/**
 * Version and build identity, and detection of newer deployments.
 *
 * - The bundle carries the release (semantic version, channel, phase), development status and
 *   changelog, generated at build time from committed files (scripts/project-info.mjs).
 * - Each deployment writes `version.json` next to index.html (scripts/deploy.mjs) with the
 *   build number, commit, deployment time and the hashed script name. It is fetched with
 *   `cache: 'no-store'`; when its script name differs from the one this page loaded, a newer
 *   version is live and the app offers a reload (after saving).
 * - Opened from disk (file://) there is no version.json: the app shows "local build".
 */
import info, { type ProjectDetails } from 'contain3r:project-info';

export const RELEASE = info.release;

// the app script's own address, captured while the bundle first runs (currentScript is null later)
const SCRIPT_BASE = typeof document !== 'undefined' && document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';
let details: Promise<ProjectDetails> | null = null;
/** the address of a file of this build (next to the app script: index.html and the bundle share a folder) */
export function scriptUrl(file: string): string {
  return new URL(file, SCRIPT_BASE || location.href).href;
}
/**
 * Development status and changelog, from the build's project-info script (loaded once, on
 * demand: only the About dialog needs them). A script tag, not fetch, so it works from file://.
 */
export function loadProjectDetails(): Promise<ProjectDetails> {
  const w = window as unknown as { __contain3rProjectInfo?: ProjectDetails };
  if (w.__contain3rProjectInfo) return Promise.resolve(w.__contain3rProjectInfo);
  details ??= new Promise<ProjectDetails>((resolve, reject) => {
    const s = document.createElement('script');
    // next to the app script (index.html and the bundle live in the same folder)
    s.src = scriptUrl(info.detailsFile);
    s.onload = () => (w.__contain3rProjectInfo ? resolve(w.__contain3rProjectInfo) : reject(new Error('empty')));
    s.onerror = () => {
      details = null;
      s.remove();
      reject(new Error('The status file of this build is no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return details;
}

export interface Deployment {
  name: string;
  version: string;
  channel: string;
  phase: { id: string; name: string };
  build: number;
  commit: string;
  dirty: boolean;
  deployedAt: string;
  app: string;
  styles: string;
  frontend: string;
  /** the backend this deployment is configured with, or null for a static-only deployment */
  backend?: { url: string } | null;
  /** earlier deployments, newest first (so an older open page can still name its own build) */
  history: { build: number; commit: string; dirty: boolean; version: string; deployedAt: string; app: string }[];
}

/** The deployment this page is running: the live one, or its entry in the history. */
export function ownDeployment(live: Deployment): Deployment | null {
  if (!LOADED_SCRIPT || live.app === LOADED_SCRIPT) return live;
  const h = live.history?.find((x) => x.app === LOADED_SCRIPT);
  return h ? { ...live, ...h } : null;
}

/** File name of the script this page is running (captured while the bundle executes). */
export const LOADED_SCRIPT: string | null = (() => {
  const src = (typeof document !== 'undefined' && (document.currentScript as HTMLScriptElement | null)?.src) || '';
  const m = /([^/?#]+\.js)(?:[?#].*)?$/.exec(src);
  return m ? m[1]! : null;
})();

export async function fetchDeployment(): Promise<Deployment | null> {
  if (typeof location === 'undefined' || location.protocol === 'file:') return null;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const d = (await r.json()) as Deployment;
    return typeof d.build === 'number' && typeof d.app === 'string' ? d : null;
  } catch {
    return null;
  }
}

export function versionLabel(d: Deployment | null): string {
  if (!d) return `Contain3r v${RELEASE.version} | local build`;
  return `Contain3r v${d.version} | Build ${d.build} | ${d.commit}${d.dirty ? '+' : ''}`;
}

/** What made an exported document: the version and build of this page, which may be older than the live one. */
export function madeBy(own: Deployment | null): { appVersion: string; build?: string } {
  return own ? { appVersion: own.version, build: `Build ${own.build}, ${own.commit}${own.dirty ? '+' : ''}` } : { appVersion: RELEASE.version };
}

/**
 * Poll for a newer deployment (every `intervalMs` and when the tab becomes visible).
 * Calls `onNewer` once per newer deployment. Returns a stop function.
 */
export function watchForUpdates(onNewer: (d: Deployment) => void, intervalMs = 60_000): () => void {
  if (typeof location === 'undefined' || location.protocol === 'file:' || !LOADED_SCRIPT) return () => {};
  let seen = LOADED_SCRIPT;
  let stopped = false;
  const check = async () => {
    if (stopped) return;
    const d = await fetchDeployment();
    if (d && d.app !== seen) {
      seen = d.app;
      onNewer(d);
    }
  };
  const t = setInterval(() => void check(), intervalMs);
  const vis = () => document.visibilityState === 'visible' && void check();
  document.addEventListener('visibilitychange', vis);
  void check();
  return () => {
    stopped = true;
    clearInterval(t);
    document.removeEventListener('visibilitychange', vis);
  };
}

/** URL that bypasses any cached copy of index.html for a given build. */
export function reloadUrl(d: Deployment): string {
  const u = new URL(location.href);
  u.searchParams.set('build', String(d.build));
  return u.toString();
}
/** A file of the asset folder beside dist (apps/web/assets/). */
export const assetUrl = (rel: string) => new URL(`../assets/${rel}`, document.baseURI).href;
