/**
 * Loads the samples, build plans, allowances and help dialogs (apps/web/src/dialogs.ts) with the
 * first of them: a script tag, so it works from file:// as well. They share the editor's React,
 * hooks and list of samples.
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { useEffect, useState, type ComponentType } from 'react';
import dialogs from 'contain3r:dialogs';
import * as api from './ui/api';
import type { BuildPlansActions } from './ui/BuildPlansContent';
import type { DesignCheckActions } from './ui/DesignCheckContent';
import type { ReadinessActions } from './ui/ReadinessContent';
import * as hooks from './ui/hooks';
import * as samples from './samples';
import * as reports from './reportsLoader';
import * as background from './background';
import * as problems from './problems';
import * as version from './version';

type Mod = { AboutContent: ComponentType; AllowancesContent: ComponentType; ChangeContent: ComponentType; CourtyardContent: ComponentType; DashboardContent: ComponentType; FindContent: ComponentType; ScheduleContent: ComponentType; ExportContent: ComponentType; ExplorerContent: ComponentType; FloorWaysContent: ComponentType; FoundationsContent: ComponentType; PropertyContent: ComponentType; RoofsContent: ComponentType; HelpContent: ComponentType; OptimizeContent: ComponentType; SamplesContent: ComponentType; ShowersContent: ComponentType; SpaceContent: ComponentType; StepsContent: ComponentType; StorageUnitContent: ComponentType; TakeoffSettingsContent: ComponentType; VersionsContent: ComponentType; BuildPlansContent: ComponentType<BuildPlansActions>; ReadinessContent: ComponentType<ReadinessActions>; DesignCheckContent: ComponentType<DesignCheckActions> };
type Global = { __contain3rDialogs?: Mod; __contain3rShared?: Record<string, unknown> };

let loading: Promise<Mod> | null = null;
function loadDialogs(): Promise<Mod> {
  const w = globalThis as unknown as Global;
  if (w.__contain3rDialogs) return Promise.resolve(w.__contain3rDialogs);
  w.__contain3rShared = { ...w.__contain3rShared, react: React, 'react/jsx-runtime': jsxRuntime, hooks, api, samples, reports, background, version, problems };
  loading ??= new Promise<Mod>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = version.scriptUrl(dialogs.file);
    s.onload = () => (w.__contain3rDialogs ? resolve(w.__contain3rDialogs) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The dialogs of this build are no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** the content of a dialog, loaded on first use */
export function DialogPanel(p: { name: 'AboutContent' | 'AllowancesContent' | 'ChangeContent' | 'CourtyardContent' | 'DashboardContent' | 'FindContent' | 'ScheduleContent' | 'ExportContent' | 'ExplorerContent' | 'FloorWaysContent' | 'FoundationsContent' | 'PropertyContent' | 'RoofsContent' | 'HelpContent' | 'OptimizeContent' | 'SamplesContent' | 'ShowersContent' | 'SpaceContent' | 'StepsContent' | 'StorageUnitContent' | 'TakeoffSettingsContent' | 'VersionsContent' } | { name: 'BuildPlansContent'; actions: BuildPlansActions } | { name: 'ReadinessContent'; actions: ReadinessActions } | { name: 'DesignCheckContent'; actions: DesignCheckActions }) {
  const [mod, setMod] = useState<Mod | null>(() => (globalThis as unknown as Global).__contain3rDialogs ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mod) return;
    let live = true;
    loadDialogs().then(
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
  if (p.name === 'BuildPlansContent') return <mod.BuildPlansContent {...p.actions} />;
  if (p.name === 'ReadinessContent') return <mod.ReadinessContent {...p.actions} />;
  if (p.name === 'DesignCheckContent') return <mod.DesignCheckContent {...p.actions} />;
  const Content = mod[p.name];
  return <Content />;
}
