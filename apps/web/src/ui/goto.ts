import type { useEditor } from './hooks';

/** Close the dialog and open a tab on the right; with a section, scroll to it once it is there (folded sections open). */
export function goToSection(ed: ReturnType<typeof useEditor>, tab: 'qty' | 'checks' | 'props', where?: string): void {
  ed.setSettings({ rightOff: false });
  ed.setUi({ modal: null, panelAsked: ed.ui.panelAsked + 1 });
  // the tab opens first, then its section exists
  requestAnimationFrame(() => {
    document.getElementById(`rtab-${tab}`)?.click();
    if (!where) return;
    let tries = 0;
    const look = () => {
      const el = document.getElementById(where);
      if (el instanceof HTMLDetailsElement) el.open = true;
      if (el) el.scrollIntoView({ block: 'start' });
      else if (tries++ < 60) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}
