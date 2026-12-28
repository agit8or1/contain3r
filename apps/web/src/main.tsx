/**
 * Bootstrap: open storage, restore the last project (or start one), and render the app.
 *
 * First run: if the classic studio's browser autosave exists, it is imported once as a new
 * project (the classic data itself is left untouched).
 */
import { createRoot } from 'react-dom/client';
import { emptyDesign, parseDesignFile, type Design, type Issue } from '@contain3r/model/v4';
import { Editor, createRepository } from './editor';
import { App } from './ui/App';
import { fetchDeployment, ownDeployment, watchForUpdates } from './version';
import { noteProblem, setProblemContext, watchProblems } from './problems';
import './styles.css';

const CLASSIC_KEYS = ['contain3r-autosave', 'oasis-layout-autosave'];

watchProblems();

async function boot() {
  const repo = await createRepository();
  let doc: Design | null = null;
  const issues: string[] = [];
  let importedClassic = false;
  let repaired: { issues: Issue[]; raw?: string } | null = null;
  const last = await repo.getSetting('lastProject').catch(() => null);
  if (last) {
    const r = await repo.load(last).catch((e: Error) => ({ ok: false as const, error: e.message }));
    if (r.ok) {
      doc = r.design;
      if (r.issues.length) repaired = r;
    } else issues.push(`The last project could not be opened (${r.error}). It is still listed under Projects.`);
  }
  if (!doc) {
    const list = await repo.list().catch(() => []);
    if (list[0]) {
      const r = await repo.load(list[0].id).catch(() => null);
      if (r?.ok) {
        doc = r.design;
        if (r.issues.length) repaired = r;
      }
    }
    if (!list.length && !(await repo.getSetting('classicImported').catch(() => null))) {
      for (const key of CLASSIC_KEYS) {
        let raw: string | null = null;
        try {
          raw = localStorage.getItem(key);
        } catch {
          /* storage blocked */
        }
        if (!raw) continue;
        const r = parseDesignFile(raw, { fileName: 'classic studio autosave' });
        if (r.ok) {
          doc = r.design;
          doc.name = doc.name && doc.name !== 'Untitled design' ? doc.name : 'Imported from classic studio';
          importedClassic = true;
          await repo.setSetting('classicImported', new Date().toISOString()).catch(() => {});
        }
        break;
      }
    }
  }
  const editor = new Editor(doc ?? emptyDesign('Untitled design'), repo);
  if (!last || !doc || importedClassic) editor.saver.markDirty();
  await repo.setSetting('lastProject', editor.store.doc.id).catch(() => {});
  if (repaired) editor.showRepairs(repaired.issues, editor.store.doc.name, repaired.raw);
  else if (importedClassic) editor.setUi({ notice: { title: 'Classic design imported', body: 'Your design from the classic studio was copied into a new project. The classic studio still has its own copy.', items: editor.store.doc.provenance?.notes, tone: 'info' } });
  else if (issues.length) editor.setUi({ notice: { title: 'Notice', body: issues.join(' '), tone: 'warn' } });
  if (!repo.persistent) editor.toast('Browser storage is unavailable — use File → Save to file to keep your work');
  setProblemContext(() => {
    const { view, settings: s } = editor.ui;
    const gpu = (window as unknown as { __contain3r3d?: { gpu: { renderer: string } } }).__contain3r3d?.gpu.renderer;
    return `view ${view}, ${s.theme} theme, 3D ${s.render.mode}/${s.render.quality}, ${Object.keys(editor.store.doc.entities).length} items, ${editor.derived.errorIds.size} overlapping${gpu ? `, ${gpu}` : ''}, ${navigator.userAgent}`;
  });
  createRoot(document.getElementById('root')!, { onUncaughtError: (e) => noteProblem(`The page failed: ${(e as Error)?.stack ?? String(e)}`) }).render(<App editor={editor} />);
  // version and update detection (no-op when opened from disk)
  void fetchDeployment().then((d) => d && editor.setUi({ deployment: ownDeployment(d) }));
  watchForUpdates((d) => editor.setUi({ update: d, updateDismissed: false }));
}

boot().catch((e: Error) => {
  const el = document.getElementById('root');
  if (el) el.textContent = `Contain3r could not start: ${e.message}`;
  console.error(e);
});
