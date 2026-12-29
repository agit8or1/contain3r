/** Put a design that was worked out on trial in place of the open one; what was there is kept as a snapshot. Says why when it cannot. */
import { saveSnapshot } from '@contain3r/editor-core';
import type { Design } from '@contain3r/model/v4';
import { applyCorrection } from '@contain3r/reports';
import type { useEditor } from './hooks';

export function tryDesign(ed: ReturnType<typeof useEditor>, of: Design, next: Design, label: string, before: string, stay = false): string | null {
  const own = ed.store.doc;
  if (of !== own) return 'The design has changed since. Close this and open it again.';
  if (!ed.store.startTrial()) return 'Another trial is open: apply or cancel it first.';
  const r = ed.store.execute(applyCorrection(own, next, label, []));
  if (!r.ok) {
    ed.store.cancelTrial();
    return r.error ?? 'That did not work.';
  }
  // part of the trial: kept when it is applied, gone when it is cancelled
  ed.run(saveSnapshot(`${before}, ${new Date().toLocaleString()}`, own, new Date(), 'optimize'));
  if (!stay) ed.setUi({ modal: null });
  return null;
}
