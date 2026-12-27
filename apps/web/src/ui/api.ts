/**
 * The one server client of the page (shared by the editor and the on-demand server panels, which
 * receive this module from the editor: scripts/build-web.mjs, apps/web/src/serverPanelsLoader.tsx).
 */
import { useMemo } from 'react';
import { ServerApi, apiBase } from '../server';
import { useUi } from './hooks';

let shared: ServerApi | null = null;
export function useApi(): ServerApi | null {
  const { ui } = useUi();
  const base = apiBase(ui.deployment);
  return useMemo(() => {
    if (!base) return null;
    if (!shared || shared.base !== base) shared = new ServerApi(base);
    return shared;
  }, [base]);
}
