/**
 * Loads the construction panels (apps/web/src/constructionPanels.ts) when the Quantities tab first
 * shows one: a script tag, not fetch or import(), so it works from file:// as well. The editor
 * shares React, its hooks and the server client with it (one React, one editor context, one session).
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { useEffect, useState, type ComponentType } from 'react';
import panels from 'contain3r:construction-panels';
import * as api from './ui/api';
import * as hooks from './ui/hooks';
import * as matching from './matchingStore';
import * as samples from './samples';
import * as reports from './reportsLoader';
import * as background from './background';
import * as version from './version';
import { scriptUrl } from './version';

export type ConstructionPanelName = 'InsulationSection' | 'StructureSection' | 'WeatherproofingSection' | 'CrossingsSection' | 'RoofingSection' | 'SiteSection' | 'SystemsSection' | 'EnergySection' | 'FoundationSection' | 'TradeRecordsSection' | 'ContainerSupplySection' | 'ContractorsSection' | 'RatesSection' | 'CostDashboardSection' | 'AlternativesSection' | 'ChecklistSection' | 'InspectorSection' | 'CostBar';
type Panels = Record<ConstructionPanelName, ComponentType>;
type Global = { __contain3rConstructionPanels?: Panels; __contain3rShared?: Record<string, unknown> };

let loading: Promise<Panels> | null = null;
export function loadConstructionPanels(): Promise<Panels> {
  const w = globalThis as unknown as Global;
  if (w.__contain3rConstructionPanels) return Promise.resolve(w.__contain3rConstructionPanels);
  w.__contain3rShared = { ...w.__contain3rShared, react: React, 'react/jsx-runtime': jsxRuntime, hooks, api, matching, samples, reports, background, version };
  loading ??= new Promise<Panels>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = scriptUrl(panels.file);
    s.onload = () => (w.__contain3rConstructionPanels ? resolve(w.__contain3rConstructionPanels) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The construction panels of this build are no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** one of the construction panels, loaded on first use */
export function ConstructionPanel({ name }: { name: ConstructionPanelName }) {
  const [mod, setMod] = useState<Panels | null>(() => (globalThis as unknown as Global).__contain3rConstructionPanels ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mod) return;
    let live = true;
    loadConstructionPanels().then(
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
