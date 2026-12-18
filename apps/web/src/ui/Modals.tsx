import { DataSourcesContent, ProductSearchContent } from './DataSources';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ALLOWANCE_DISCLAIMER, ALLOWANCE_KEYS, MARKET_AVERAGES, SAMPLE_DESIGNS, allowanceSourceText } from '@contain3r/model/v4';
import { resetAllowances, setAllowanceRate } from '@contain3r/editor-core';
import { download, money } from '../export';
import { AboutContent } from './About';
import { ServerContent } from './Server';
import { TakeoffSettingsContent } from './TakeoffSettings';
import { useEditor, useStore, useUi } from './hooks';

function Dialog({ title, onClose, wide, children, id }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode; id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // the latest onClose, so the effect (initial focus, key trap) runs once per dialog, not per render
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onClose = () => closeRef.current();
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, input, select, a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button, input, select, a, [tabindex="0"]')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f.at(-1)!.focus();
        } else if (!e.shiftKey && document.activeElement === f.at(-1)) {
          e.preventDefault();
          f[0]!.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} ref={ref} id={id}>
        <h2 id={`${id}-title`}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function ProjectsDialog() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const close = () => ed.setUi({ modal: null });
  return (
    <Dialog title="Projects" onClose={close} wide id="projects-modal">
      {!ui.persistent && <div className="note bad">This browser does not allow storage here, so projects are not kept after you close the page. Save to a file to keep your work.</div>}
      <table className="qty projects-table">
        <thead>
          <tr>
            <th>Name</th>
            <th className="n">Containers</th>
            <th className="n">Levels</th>
            <th>Last change</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {ui.projects.map((p) => (
            <tr key={p.id} className={p.id === s.doc.id ? 'current' : ''}>
              <td>{p.name}</td>
              <td className="n">{p.containers}</td>
              <td className="n">{p.levels}</td>
              <td>{new Date(p.updatedAt).toLocaleString()}</td>
              <td className="n">
                <button className="btn small" onClick={() => void ed.openProject(p.id)} disabled={p.id === s.doc.id}>
                  Open
                </button>{' '}
                <button
                  className="btn small danger"
                  aria-label={`Delete ${p.name}`}
                  onClick={() => {
                    if (window.confirm(`Delete "${p.name}" from this browser? This cannot be undone. Save it to a file first if you may need it.`)) void ed.deleteProject(p.id);
                  }}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">Projects are stored in this browser (IndexedDB) and saved automatically. Use File → Save to file for backups or to move a design to another computer.</p>
      <div className="actions">
        <button className="btn" onClick={() => void ed.newProject()} id="btn-new-project">
          New design
        </button>
        <button className="btn primary" onClick={close}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

/** Storeys and containers of each sample (built once, on first opening of the list). */
let sampleFacts: Map<string, { storeys: number; boxes: number }> | null = null;
function factsOfSamples() {
  if (sampleFacts) return sampleFacts;
  sampleFacts = new Map();
  for (const x of SAMPLE_DESIGNS) {
    const d = x.build();
    const lv = new Set<string>();
    let boxes = 0;
    for (const e of Object.values(d.entities))
      if (e.kind === 'container') {
        boxes++;
        lv.add(e.levelId);
      }
    sampleFacts.set(x.id, { storeys: lv.size, boxes });
  }
  return sampleFacts;
}
type SampleFilter = 'all' | 'one' | 'multi';

function SamplesDialog() {
  const ed = useEditor();
  const close = () => ed.setUi({ modal: null });
  const [filter, setFilter] = useState<SampleFilter>('all');
  const facts = factsOfSamples();
  const shown = SAMPLE_DESIGNS.filter((x) => {
    const n = facts.get(x.id)?.storeys ?? 1;
    return filter === 'all' || (filter === 'one' ? n <= 1 : n >= 2);
  });
  const label: Record<SampleFilter, string> = { all: `All (${SAMPLE_DESIGNS.length})`, one: 'One storey', multi: 'Two storeys or more' };
  return (
    <Dialog title="Sample designs" onClose={close} wide id="samples-modal">
      <p className="fine">
        Furnished layouts to explore the editor, quantities and the 3D walkthrough. Opening one creates a new project with a copy of it; your current project stays saved. Joins,
        cantilevers, stairs and decks in the samples are drawings, not engineered designs.
      </p>
      <div className="seg" role="group" aria-label="Show samples" id="samples-filter">
        {(['all', 'one', 'multi'] as const).map((f) => (
          <button key={f} className="btn small" id={`samples-filter-${f}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {label[f]}
          </button>
        ))}
      </div>
      <ul className="sample-list">
        {shown.map((x) => (
          <li key={x.id}>
            <div>
              <strong>{x.name}</strong>
              <div className="fine">{x.description}</div>
              <div className="fine sample-facts">
                {facts.get(x.id)!.storeys === 1 ? 'One storey' : `${facts.get(x.id)!.storeys} storeys`} · {facts.get(x.id)!.boxes} container{facts.get(x.id)!.boxes === 1 ? '' : 's'}
              </div>
            </div>
            <button className="btn small" onClick={() => void ed.openSample(x.id)} id={`sample-${x.id}`} aria-label={`Open sample: ${x.name}`}>
              Open
            </button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button className="btn primary" onClick={close}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function HelpDialog() {
  const ed = useEditor();
  const rows: [string, string][] = [
    ['Click / Shift+click', 'Select / add to selection'],
    ['Drag on empty space', 'Box select'],
    ['Drag an item', 'Move with snapping (faces, corners, ½-ft grid)'],
    ['Shift while dragging', 'Constrain to horizontal/vertical'],
    ['Arrow keys', 'Nudge 1" (Shift: 1 ft) — metric: 10 mm / 100 mm'],
    ['R / Shift+R', 'Rotate 90° clockwise / counter-clockwise'],
    ['D', 'Duplicate'],
    ['Delete / Backspace', 'Delete'],
    ['Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)', 'Undo / redo'],
    ['Ctrl+A', 'Select all on this level'],
    ['Ctrl+G / Ctrl+Shift+G', 'Group / ungroup'],
    ['[ and ]', 'Select previous / next item (keyboard selection)'],
    ['W', 'Draw walls'],
    ['PageUp / PageDown', 'Level above / below'],
    ['Space+drag, middle drag, 1 finger', 'Pan'],
    ['Wheel, pinch, + / −', 'Zoom'],
    ['F or 0', 'Zoom to fit'],
    ['Shift+F', '3D: frame the selection (all when nothing is selected)'],
    ['1 / 2 / 3', '2D plan / 3D view / split'],
    ['4 / 5', '3D camera: 3D view / top (north up)'],
    ['6 / 7', '3D camera: front (south) / back (north)'],
    ['8 / 9', '3D camera: left (west) / right (east)'],
    ['Ctrl+S', 'Save to file (projects also save automatically)'],
    ['Esc', 'Cancel / deselect'],
  ];
  return (
    <Dialog title="Keyboard shortcuts" onClose={() => ed.setUi({ modal: null })} id="help-modal">
      <table className="qty">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>
                <span className="kbd">{k}</span>
              </td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function AboutDialog() {
  const ed = useEditor();
  return (
    <Dialog title="About Contain3r" onClose={() => ed.setUi({ modal: null })} wide id="about-modal">
      <AboutContent />
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function ServerDialog() {
  const ed = useEditor();
  return (
    <Dialog title="Server, suppliers and catalog" onClose={() => ed.setUi({ modal: null })} wide id="server-modal">
      <ServerContent />
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function DataSourcesDialog() {
  const ed = useEditor();
  return (
    <Dialog title="Data Sources & Integrations" onClose={() => ed.setUi({ modal: null })} wide id="data-sources-modal">
      <DataSourcesContent />
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function ProductSearchDialog() {
  const ed = useEditor();
  return (
    <Dialog title="Product search" onClose={() => ed.setUi({ modal: null })} wide id="product-search-modal">
      <ProductSearchContent />
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function AllowancesDialog() {
  const ed = useEditor();
  const s = useStore();
  const [bad, setBad] = useState<string | null>(null);
  return (
    <Dialog title="Allowances: published average prices" onClose={() => ed.setUi({ modal: null })} wide id="allowances-modal">
      <div className="note warn" id="allowances-disclaimer">
        <b>NOT an estimate or a quote.</b> {ALLOWANCE_DISCLAIMER}
      </div>
      <table className="qty" style={{ marginTop: 10 }} id="allowances-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Unit</th>
            <th className="n">Rate ($)</th>
            <th>Source</th>
            <th>Typical range and sources</th>
          </tr>
        </thead>
        <tbody>
          {ALLOWANCE_KEYS.map((k) => {
            const a = s.doc.allowances[k]!;
            return (
              <tr key={k}>
                <td>{a.label}</td>
                <td>{a.unit}</td>
                <td className="n">
                  <input
                    className="input"
                    style={{ width: 110, textAlign: 'right' }}
                    data-key={k}
                    aria-label={`${a.label} rate in dollars per ${a.unit}`}
                    aria-invalid={bad === k}
                    defaultValue={(a.rateCents / 100).toFixed(2)}
                    key={`${k}:${a.rateCents}`}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(/[$,\s]/g, ''));
                      if (!e.target.value.trim() || !Number.isFinite(v) || v < 0) return setBad(k);
                      setBad(null);
                      const cents = Math.round(v * 100);
                      if (cents !== a.rateCents) ed.run(setAllowanceRate(k, cents));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      e.stopPropagation();
                    }}
                  />
                </td>
                <td>
                  <span className={`tag${a.source === 'user' ? ' user' : ''}`} data-role="source">
                    {allowanceSourceText(a)}
                  </span>
                </td>
                <td className="fine" data-role="market">
                  {MARKET_AVERAGES[k] && (
                    <details>
                      <summary>
                        ${MARKET_AVERAGES[k]!.low.toLocaleString('en-US')}–${MARKET_AVERAGES[k]!.high.toLocaleString('en-US')} per {a.unit}, middle $
                        {MARKET_AVERAGES[k]!.mid.toLocaleString('en-US')}
                        {MARKET_AVERAGES[k]!.weak ? ` (${MARKET_AVERAGES[k]!.weak})` : ''}
                      </summary>
                      <div>{MARKET_AVERAGES[k]!.includes}</div>
                      <div>{MARKET_AVERAGES[k]!.method}</div>
                      <ul>
                        {MARKET_AVERAGES[k]!.sources.map((src) => (
                          <li key={src.url + src.title}>
                            <a href={src.url} target="_blank" rel="noopener noreferrer">
                              {src.title}
                            </a>{' '}
                            ({src.date})
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="fine">10&apos; and 45&apos; containers, custom sizes and wall removals have no allowance and are shown as &quot;No price&quot;. Rates: {money(0)} or more.</p>
      <div className="actions">
        <button
          className="btn"
          id="allowances-reset"
          onClick={() => {
            if (window.confirm('Reset every allowance to the published average prices? Your own rates are replaced.')) ed.run(resetAllowances());
          }}
        >
          Reset to published averages
        </button>
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

function NoticeDialog() {
  const ed = useEditor();
  const { ui } = useUi();
  const n = ui.notice!;
  return (
    <Dialog title={n.title} onClose={() => ed.setUi({ notice: null })} id="notice-modal">
      <div className={`note ${n.tone === 'bad' ? 'bad' : n.tone === 'warn' ? 'warn' : ''}`}>{n.body}</div>
      {n.items && (
        <ul id="notice-items">
          {n.items.map((i, k) => (
            <li key={k}>{i}</li>
          ))}
        </ul>
      )}
      <div className="actions">
        {n.download && (
          <button className="btn" onClick={() => download(n.download!.name, new Blob([n.download!.text], { type: 'application/json' }))}>
            Download raw data
          </button>
        )}
        <button className="btn primary" onClick={() => ed.setUi({ notice: null })}>
          OK
        </button>
      </div>
    </Dialog>
  );
}

function TakeoffSettingsDialog() {
  const ed = useEditor();
  return (
    <Dialog title="Takeoff settings: assemblies, waste and ratios" id="takeoff-settings-modal" wide onClose={() => ed.setUi({ modal: null })}>
      <TakeoffSettingsContent />
    </Dialog>
  );
}

export function Modals() {
  const { ui } = useUi();
  return (
    <>
      {ui.modal === 'projects' && <ProjectsDialog />}
      {ui.modal === 'samples' && <SamplesDialog />}
      {ui.modal === 'help' && <HelpDialog />}
      {ui.modal === 'about' && <AboutDialog />}
      {ui.modal === 'server' && <ServerDialog />}
      {ui.modal === 'allowances' && <AllowancesDialog />}
      {ui.modal === 'takeoff-settings' && <TakeoffSettingsDialog />}
      {ui.modal === 'data-sources' && <DataSourcesDialog />}
      {ui.modal === 'product-search' && <ProductSearchDialog />}
      {ui.notice && <NoticeDialog />}
    </>
  );
}
