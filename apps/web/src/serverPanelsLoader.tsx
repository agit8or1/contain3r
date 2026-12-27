/**
 * Loads the server dialogs (apps/web/src/serverPanels.ts) with the first one opened: a script tag,
 * not fetch or import(), so it works from file:// as well. The editor shares React, its hooks and
 * the server client with it, so both use one React, one editor context and one session.
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { useEffect, useState, type ComponentType } from 'react';
import panels from 'contain3r:server-panels';
import * as api from './ui/api';
import * as hooks from './ui/hooks';
import { scriptUrl } from './version';

export type ServerPanelName = 'ServerContent' | 'DataSourcesContent' | 'ProductSearchContent';
type Panels = Record<ServerPanelName, ComponentType>;
type Global = { __contain3rServerPanels?: Panels; __contain3rShared?: Record<string, unknown> };

let loading: Promise<Panels> | null = null;
export function loadServerPanels(): Promise<Panels> {
  const w = globalThis as unknown as Global;
  if (w.__contain3rServerPanels) return Promise.resolve(w.__contain3rServerPanels);
  w.__contain3rShared ??= { react: React, 'react/jsx-runtime': jsxRuntime, hooks, api };
  loading ??= new Promise<Panels>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = scriptUrl(panels.file);
    s.onload = () => (w.__contain3rServerPanels ? resolve(w.__contain3rServerPanels) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The server dialogs of this build are no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** one of the server dialogs, loaded on first use */
export function ServerPanel({ name }: { name: ServerPanelName }) {
  const [mod, setMod] = useState<Panels | null>(() => (globalThis as unknown as Global).__contain3rServerPanels ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mod) return;
    let live = true;
    loadServerPanels().then(
      (m) => live && setMod(m),
      (e: Error) => live && setErr(e.message),
    );
    return () => {
      live = false;
    };
  }, [mod]);
  if (err)
    return (
      <div className="note bad" role="alert">
        {err}
      </div>
    );
  if (!mod) return <p className="fine">Loading…</p>;
  const C = mod[name];
  return <C />;
}
