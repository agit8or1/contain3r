/**
 * Loads the 3D engine (apps/web/src/view3d.ts: three.js, the viewport and its pane) with the first 3D
 * view or picture: a script tag, so it works from file:// as well. It shares the editor's React and hooks.
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { useEffect, useState, type ComponentType, type RefObject } from 'react';
import view3d from 'contain3r:view3d';
import * as api from './ui/api';
import * as hooks from './ui/hooks';
import * as problems from './problems';
import * as version from './version';

type Mod = {
  View3D: ComponentType<{ canvasRef: RefObject<HTMLCanvasElement | null> }>;
  RenderWorkspace: ComponentType;
  render3DImage: typeof import('./view3d/pictures').render3DImage;
  render3DViews: typeof import('./view3d/pictures').render3DViews;
  modelGlb: typeof import('@contain3r/render3d').modelGlb;
  modelObj: typeof import('@contain3r/render3d').modelObj;
};
type Global = { __contain3rView3D?: Mod; __contain3rShared?: Record<string, unknown> };

let loading: Promise<Mod> | null = null;
export function loadView3D(): Promise<Mod> {
  const w = globalThis as unknown as Global;
  if (w.__contain3rView3D) return Promise.resolve(w.__contain3rView3D);
  w.__contain3rShared = { ...w.__contain3rShared, react: React, 'react/jsx-runtime': jsxRuntime, hooks, api, version, problems };
  loading ??= new Promise<Mod>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = version.scriptUrl(view3d.file);
    s.onload = () => (w.__contain3rView3D ? resolve(w.__contain3rView3D) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The 3D view of this build is no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

// scripts loaded on demand (dialogs, panels) reach the 3D engine through the editor's one loader
{
  const w = globalThis as unknown as Global;
  w.__contain3rShared = { react: React, 'react/jsx-runtime': jsxRuntime, hooks, api, version, problems, ...w.__contain3rShared, view3d: { loadView3D } };
}

function useEngine(): { mod: Mod | null; err: string | null } {
  const [mod, setMod] = useState<Mod | null>(() => (globalThis as unknown as Global).__contain3rView3D ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mod) return;
    let live = true;
    loadView3D().then(
      (m) => live && setMod(m),
      (e: Error) => live && setErr(e.message),
    );
    return () => {
      live = false;
    };
  }, [mod]);
  return { mod, err };
}
/** The 3D pane, loaded on first use. */
export function View3D(p: { canvasRef: RefObject<HTMLCanvasElement | null> }) {
  const { mod, err } = useEngine();
  if (mod) return <mod.View3D {...p} />;
  return (
    <div className="view3d-msg" role={err ? 'alert' : 'status'}>
      {err ?? 'Loading the 3D view…'}
    </div>
  );
}
/** The Render dialog's content, loaded on first use. */
export function RenderPanel() {
  const { mod, err } = useEngine();
  if (mod) return <mod.RenderWorkspace />;
  return <p role={err ? 'alert' : 'status'}>{err ?? 'Loading…'}</p>;
}
