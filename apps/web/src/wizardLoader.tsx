/**
 * Loads the design wizard (apps/web/src/wizard.ts) when it is first opened: a script tag, not
 * fetch or import(), so it works from file:// as well. The editor shares React, its hooks and the
 * server client with it (one React, one editor context).
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { useEffect, useState, type ComponentType } from 'react';
import wizard from 'contain3r:wizard';
import * as api from './ui/api';
import * as hooks from './ui/hooks';
import { scriptUrl } from './version';

type Mod = { WizardContent: ComponentType };
type Global = { __contain3rWizard?: Mod; __contain3rShared?: Record<string, unknown> };

let loading: Promise<Mod> | null = null;
function loadWizard(): Promise<Mod> {
  const w = globalThis as unknown as Global;
  if (w.__contain3rWizard) return Promise.resolve(w.__contain3rWizard);
  w.__contain3rShared ??= { react: React, 'react/jsx-runtime': jsxRuntime, hooks, api };
  loading ??= new Promise<Mod>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = scriptUrl(wizard.file);
    s.onload = () => (w.__contain3rWizard ? resolve(w.__contain3rWizard) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The design wizard of this build is no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** the wizard's form, loaded on first use */
export function WizardPanel() {
  const [mod, setMod] = useState<Mod | null>(() => (globalThis as unknown as Global).__contain3rWizard ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mod) return;
    let live = true;
    loadWizard().then(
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
  return <mod.WizardContent />;
}
