import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Editor } from '../editor';
import type { PlanInteraction } from '../plan/interaction';

export const EditorContext = createContext<Editor | null>(null);
export interface PlanApi {
  current: PlanInteraction | null;
}
export const PlanContext = createContext<PlanApi>({ current: null });

export function useEditor(): Editor {
  const e = useContext(EditorContext);
  if (!e) throw new Error('EditorContext missing');
  return e;
}

/** Store snapshot (design, selection, level, history). */
export function useStore() {
  const ed = useEditor();
  return useSyncExternalStore(ed.store.subscribe, ed.store.getSnapshot);
}

/** UI state + derived data (takeoff, warnings, spaces). */
export function useUi() {
  const ed = useEditor();
  return useSyncExternalStore(ed.subscribe, ed.getSnapshot);
}

export const usePlan = () => useContext(PlanContext);
