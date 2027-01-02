import { useEffect, useRef, useState } from 'react';
import { renameDesign } from '@contain3r/editor-core';
import { exportPdfAction, exportPng, exportSvgAction, openFile, saveFile } from '../actions';
import { Icon } from './Icons';
import { Popover } from './Popover';
import { setUnits } from '@contain3r/editor-core';
import { useEditor, usePlan, useStore, useUi } from './hooks';
import { useApi } from './api';

/**
 * Always-visible account button when a server is connected: "Set up server" before the first
 * administrator exists, "Sign in" when signed out, otherwise the signed-in name. Re-checked
 * whenever a dialog closes, so signing in or out in the Server dialog updates it.
 */
function AccountButton() {
  const api = useApi();
  const ed = useEditor();
  const { ui } = useUi();
  const [state, setState] = useState<{ kind: 'setup' | 'signin' | 'user'; name?: string } | null>(null);
  useEffect(() => {
    if (!api || ui.modal) return;
    let live = true;
    void (async () => {
      const s = await api.req<{ needsSetup: boolean }>('GET', 'auth/setup');
      if (!live || !s.ok) return setState(null);
      if (s.data?.needsSetup) return setState({ kind: 'setup' });
      const me = await api.me();
      if (live) setState(me ? { kind: 'user', name: me.user.display_name } : { kind: 'signin' });
    })();
    return () => {
      live = false;
    };
  }, [api, ui.modal]);
  if (!api || !state)
    return (
      <button className="btn ghost icon desktop-only" id="btn-user" aria-label="Account" title={api ? 'Server and account' : 'Working in this browser. Connect a Contain3r server to sign in and share projects.'} onClick={() => ed.setUi({ modal: 'server' })}>
        <Icon name="user" />
      </button>
    );
  const label = state.kind === 'setup' ? 'Set up server' : state.kind === 'signin' ? 'Sign in' : state.name!;
  return (
    <button
      className={`btn account-btn${state.kind === 'user' ? ' ghost' : ' primary'}`}
      id="btn-account"
      aria-label={label}
      data-state={state.kind}
      title={state.kind === 'setup' ? 'Create the first administrator account' : state.kind === 'signin' ? 'Sign in to the Contain3r server' : 'Account, server projects and settings'}
      onClick={() => ed.setUi({ modal: 'server' })}
    >
      <Icon name="user" />
      <span className="lbl">{label}</span>
    </button>
  );
}


export function TopBar({ onToggleLeft, onToggleRight, canvas3d }: { onToggleLeft: () => void; onToggleRight: () => void; canvas3d: () => HTMLCanvasElement | null }) {
  const ed = useEditor();
  const plan = usePlan();
  const s = useStore();
  const { ui } = useUi();
  const [name, setName] = useState(s.doc.name);
  const [menu, setMenu] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => setName(s.doc.name), [s.doc.name]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    menuRef.current?.querySelector<HTMLButtonElement>('.menu-list button')?.focus();
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);
  const commitName = () => {
    if (name.trim() && name.trim() !== s.doc.name) ed.run(renameDesign(name));
    else setName(s.doc.name);
  };
  const item = (label: string, icon: string, fn: () => void, kbd?: string, id?: string) => (
    <button
      role="menuitem"
      id={id}
      onClick={() => {
        setMenu(false);
        fn();
      }}
    >
      <Icon name={icon} />
      {label}
      {kbd && <span className="kbd">{kbd}</span>}
    </button>
  );
  const dark = ui.settings.theme === 'dark';
  return (
    <header className="topbar">
      <button className="btn ghost icon mobile-only" aria-label="Library" onClick={onToggleLeft} id="btn-toggle-left">
        <Icon name="menu" />
      </button>
      <div className="brand">
        <span className="logo" aria-hidden="true">
          C3
        </span>
        <span className="name">Contain3r</span>
      </div>
      <span className="bar" aria-hidden="true" />
      <label className="sr-only" htmlFor="project-name">
        Design name
      </label>
      <input
        id="project-name"
        className="project-name"
        value={name}
        maxLength={120}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setName(s.doc.name);
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <span className="bar desktop-only" aria-hidden="true" />
      <div className="menu" ref={menuRef}>
        <button className="btn ghost" aria-haspopup="menu" aria-expanded={menu} aria-label="File" onClick={() => setMenu((m) => !m)} id="btn-file-menu">
          <Icon name="folder" />
          <span className="lbl">File</span>
        </button>
        {menu && (
          <div className="menu-list" role="menu" aria-label="File">
            {item('Find a function, room or container…', 'search', () => ed.setUi({ modal: 'find' }), 'Ctrl+K', 'menu-find')}
            {item('New design', 'plus', () => void ed.newProject(), undefined, 'menu-new')}
            {item('Sample designs…', 'folder', () => ed.setUi({ modal: 'samples' }), undefined, 'menu-samples')}
            {item('Design wizard…', 'wand', () => ed.setUi({ modal: 'wizard' }), undefined, 'menu-wizard')}
            {item('Change this home…', 'sliders', () => ed.setUi({ modal: 'change' }), undefined, 'menu-change')}
            {item('Projects…', 'folder', () => {
              void ed.refreshProjects();
              ed.setUi({ modal: 'projects' });
            }, 'Ctrl+O', 'menu-projects')}
            {item('Duplicate design', 'copy', () => void ed.duplicateProject(), undefined, 'menu-duplicate')}
            {item('Server, suppliers and catalog…', 'folder', () => ed.setUi({ modal: 'server' }), undefined, 'menu-server')}
            {item('Product search…', 'folder', () => ed.setUi({ modal: 'product-search' }), undefined, 'menu-product-search')}
            {item('Data sources & integrations…', 'folder', () => ed.setUi({ modal: 'data-sources' }), undefined, 'menu-data-sources')}
            <hr />
            {item('Open file (Contain3r or classic)…', 'upload', () => fileRef.current?.click(), undefined, 'menu-open-file')}
            {item('Save to file', 'save', () => saveFile(ed), 'Ctrl+S', 'menu-save-file')}
            <hr />
            {item('Project at a glance…', 'info', () => ed.setUi({ modal: 'dashboard' }), undefined, 'menu-dashboard')}
            {item('Where the money goes…', 'info', () => ed.setUi({ modal: 'explorer' }), undefined, 'menu-explorer')}
            {item('Order of the work and time…', 'info', () => ed.setUi({ modal: 'schedule' }), undefined, 'menu-schedule')}
            {item('Build plans (PDF)…', 'file', () => ed.setUi({ modal: 'build-plans' }), undefined, 'menu-build-plans')}
            {item('Steps from idea to plans…', 'info', () => ed.setUi({ modal: 'steps' }), undefined, 'menu-steps')}
            {item('What do I need to finish?…', 'info', () => ed.setUi({ modal: 'readiness' }), undefined, 'menu-readiness')}
            {item('Render pictures…', 'play', () => ed.setUi({ modal: 'render' }), undefined, 'menu-render')}
            {item('Export image (PNG)', 'image', () => void exportPng(ed, plan.current, canvas3d()), undefined, 'menu-export-png')}
            {item('Export plan sheet (SVG, to scale)', 'image', () => exportSvgAction(ed), undefined, 'menu-export-svg')}
            {item('Export drawing set (PDF, to scale)', 'file', () => void exportPdfAction(ed), undefined, 'menu-export-pdf')}
            {item('Files for other programs (CAD, 3D)…', 'file', () => ed.setUi({ modal: 'export' }), undefined, 'menu-export-other')}
            <hr />
            {item(dark ? 'Light theme' : 'Dark theme', dark ? 'sun' : 'moon', () => ed.setSettings({ theme: dark ? 'light' : 'dark' }), undefined, 'menu-theme')}
            {item('Keyboard shortcuts and help', 'help', () => ed.setUi({ modal: 'help' }), '?', 'menu-help')}
            {item('About and attribution', 'info', () => ed.setUi({ modal: 'about' }), undefined, 'menu-about')}
          </div>
        )}
      </div>
      <button className="btn ghost" id="btn-samples" title="Open a furnished sample design as a new project" onClick={() => ed.setUi({ modal: 'samples' })}>
        <Icon name="grid" />
        <span className="lbl">Samples</span>
      </button>
      <button className="btn ghost desktop-only" id="btn-wizard" title="Design wizard: build a furnished home from the rooms you need" onClick={() => ed.setUi({ modal: 'wizard' })}>
        <Icon name="wand" />
        <span className="lbl">Wizard</span>
      </button>
      <button className="btn ghost desktop-only" id="btn-change" title="Change this home: one or a few things, with undo" onClick={() => ed.setUi({ modal: 'change' })}>
        <Icon name="sliders" />
        <span className="lbl">Change</span>
      </button>
      <button className="btn ghost desktop-only" id="btn-build-plans-open" title="Build plans: drawings, cut lists, electrical, plumbing and materials in one PDF" onClick={() => ed.setUi({ modal: 'build-plans' })}>
        <Icon name="file" />
        <span className="lbl">Build plans</span>
      </button>
      <input
        ref={fileRef}
        id="file-open"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void openFile(ed, f, plan.current);
        }}
      />
      <button className="btn ghost" onClick={() => ed.store.undo()} disabled={!s.canUndo} title={s.undoLabel ? `Undo ${s.undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'} aria-label="Undo" id="btn-undo">
        <Icon name="undo" />
      </button>
      <button className="btn ghost" onClick={() => ed.store.redo()} disabled={!s.canRedo} title={s.redoLabel ? `Redo ${s.redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'} aria-label="Redo" id="btn-redo">
        <Icon name="redo" />
      </button>
      <div className="spacer" />
      <div className="seg" role="group" aria-label="View">
        <button aria-pressed={ui.view === '2d'} onClick={() => ed.setUi({ view: '2d' })} id="view-2d">
          2D<span className="lbl"> Plan</span>
        </button>
        <button aria-pressed={ui.view === '3d'} onClick={() => ed.setUi({ view: '3d' })} id="view-3d">
          3D<span className="lbl"> View</span>
        </button>
        <button aria-pressed={ui.view === 'split'} onClick={() => ed.setUi({ view: 'split' })} id="view-split" className="desktop-only" title="2D plan and 3D view side by side (3)">
          Split
        </button>
      </div>
      <span className="bar desktop-only" aria-hidden="true" />
      <button className="btn primary desktop-only" id="btn-render" title="Render: pictures of this design at any size, from any saved view" onClick={() => ed.setUi({ modal: 'render' })}>
        <Icon name="play" />
        <span className="lbl">Render</span>
      </button>
      <div className="desktop-only">
        <Popover id="btn-settings" label="Settings" icon="gear" align="right" className="btn ghost icon">
          {(close) => (
            <>
              <button role="menuitem" id="btn-theme" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => {
                  close();
                  ed.setSettings({ theme: dark ? 'light' : 'dark' });
                }}>
                <Icon name={dark ? 'sun' : 'moon'} />
                {dark ? 'Light theme' : 'Dark theme'}
              </button>
              <button role="menuitemcheckbox" aria-checked={s.doc.units === 'metric'} id="set-metric" onClick={() => ed.run(setUnits(s.doc.units === 'metric' ? 'imperial' : 'metric'))}>
                <Icon name={s.doc.units === 'metric' ? 'check' : ''} />
                Metric units
              </button>
              {(
                [
                  ['snapObjects', 'Snap to containers'],
                  ['snapGrid', 'Grid snap'],
                  ['grid', 'Show the grid'],
                  ['showDimensions', 'Show dimensions'],
                  ['costBar', 'Show the cost bar'],
                  ['tryEdits', 'Try changes before applying them'],
                  ['liveCheck', 'Say while placing whether it fits'],
                  ['showClearances', 'Show the floor an item needs'],
                  ['showRecommended', 'Show the nearest place that fits'],
                  ['snapValid', 'Put items at the nearest place that fits'],
                  ['keepValid', 'Do not put items where they do not fit'],
                ] as const
              ).map(([k, label]) => (
                <button key={k} role="menuitemcheckbox" aria-checked={ui.settings[k]} id={`set-${k}`} onClick={() => ed.setSettings({ [k]: !ui.settings[k] })}>
                  <Icon name={ui.settings[k] ? 'check' : ''} />
                  {label}
                </button>
              ))}
              <hr />
              {(
                [
                  ['takeoff-settings', 'Takeoff settings…', 'sliders'],
                  ['data-sources', 'Data sources & integrations…', 'layers'],
                  ['about', 'About and attribution', 'info'],
                ] as const
              ).map(([m, label, icon]) => (
                <button
                  key={m}
                  role="menuitem"
                  id={`btn-${m}`}
                  onClick={() => {
                    close();
                    ed.setUi({ modal: m });
                  }}
                >
                  <Icon name={icon} />
                  {label}
                </button>
              ))}
            </>
          )}
        </Popover>
      </div>
      <button className="btn ghost icon desktop-only" aria-label="Keyboard shortcuts and help" title="Keyboard shortcuts and help" onClick={() => ed.setUi({ modal: 'help' })} id="btn-help">
        <Icon name="help" />
      </button>
      <AccountButton />
      <button className="btn ghost icon mobile-only" aria-label="Properties" onClick={onToggleRight} id="btn-toggle-right">
        <Icon name="sliders" />
      </button>
    </header>
  );
}
