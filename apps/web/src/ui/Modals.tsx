import { RenderPanel } from '../view3dLoader';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { storedBeforeRepairs } from '@contain3r/editor-core';
import { beforeRepairsFile } from '../editor';
import { checkDesign, designReadiness, layOutElectrical, layOutHvac, makeBuildPlans, planAnswer, planState } from '../buildPlans';
import { DialogPanel } from '../dialogsLoader';
import { download } from '../export';
import { ServerPanel } from '../serverPanelsLoader';
import { WizardPanel } from '../wizardLoader';
import { useEditor, useStore, useUi } from './hooks';

function Dialog({ title, onClose, wide, children, id }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode; id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // the latest onClose, so the effect (initial focus, key trap) runs once per dialog, not per render
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onClose = () => closeRef.current();
    const prev = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>('button, input, select, a') ?? ref.current)?.focus();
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
      <div className={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} ref={ref} id={id} tabIndex={-1}>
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
  const [kept, setKept] = useState<Readonly<Record<string, string>>>({});
  useEffect(() => {
    let here = true;
    void Promise.all(ui.projects.map(async (p) => [p.id, await storedBeforeRepairs(ed.repo, p.id).catch(() => null)] as const)).then((all) => {
      if (here) setKept(Object.fromEntries(all.flatMap(([id, text]) => (text ? [[id, text]] : []))));
    });
    return () => {
      here = false;
    };
  }, [ed, ui.projects]);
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
                {kept[p.id] && (
                  <button className="btn small" title="This project was opened with repairs. This saves it to a file as it was before." onClick={() => download(beforeRepairsFile(p.name), new Blob([kept[p.id]!], { type: 'application/json' }))}>
                    Before repairs
                  </button>
                )}{' '}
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

function AboutDialog() {
  const ed = useEditor();
  return (
    <Dialog title="About Contain3r" onClose={() => ed.setUi({ modal: null })} wide id="about-modal">
      <DialogPanel name="AboutContent" />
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
      <ServerPanel name="ServerContent" />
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
      <ServerPanel name="DataSourcesContent" />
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
      <ServerPanel name="ProductSearchContent" />
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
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
      <DialogPanel name="TakeoffSettingsContent" />
    </Dialog>
  );
}

export function Modals() {
  const { ui } = useUi();
  const ed = useEditor();
  return (
    <>
      {ui.modal === 'projects' && <ProjectsDialog />}
      {ui.modal === 'samples' && (
        <Dialog title="Sample designs" onClose={() => ed.setUi({ modal: null })} wide id="samples-modal">
          <DialogPanel name="SamplesContent" />
        </Dialog>
      )}
      {ui.modal === 'build-plans' && (
        <Dialog title="Build plans" onClose={() => ed.setUi({ modal: null })} id="build-plans-modal">
          <DialogPanel name="BuildPlansContent" actions={{ make: (parts, checks, precision, paper, step, stopped) => makeBuildPlans(ed, parts, checks, precision, paper, step, stopped), layOut: () => layOutElectrical(ed), layOutHvac: () => layOutHvac(ed), check: (c) => checkDesign(ed, c), state: (c) => planState(ed, c), effect: (m, c) => planAnswer(ed, m, c) }} />
        </Dialog>
      )}
      {ui.modal === 'readiness' && (
        <Dialog title="What do I need to finish?" onClose={() => ed.setUi({ modal: null })} wide id="readiness-modal">
          <DialogPanel name="ReadinessContent" actions={{ load: (reviews) => designReadiness(ed, reviews) }} />
        </Dialog>
      )}
      {ui.modal === 'optimize' && (
        <Dialog title="Optimize Design" onClose={() => ed.setUi({ modal: null })} wide id="optimize-modal">
          <DialogPanel name="OptimizeContent" />
        </Dialog>
      )}
      {ui.modal === 'space' && (
        <Dialog title="A better use of the floor" onClose={() => ed.setUi({ modal: null })} wide id="space-modal">
          <DialogPanel name="SpaceContent" />
        </Dialog>
      )}
      {ui.modal === 'storage-unit' && (
        <Dialog title="Add a storage container or a secure room" onClose={() => ed.setUi({ modal: null })} wide id="storage-unit-modal">
          <DialogPanel name="StorageUnitContent" />
        </Dialog>
      )}
      {ui.modal === 'change' && (
        <Dialog title="Change this home" onClose={() => ed.setUi({ modal: null })} wide id="change-modal">
          <DialogPanel name="ChangeContent" />
        </Dialog>
      )}
      {ui.modal === 'showers' && (
        <Dialog title="A bigger shower" onClose={() => ed.setUi({ modal: null })} wide id="showers-modal">
          <DialogPanel name="ShowersContent" />
        </Dialog>
      )}
      {ui.modal === 'courtyard' && (
        <Dialog title="Width of the courtyard" onClose={() => ed.setUi({ modal: null })} wide id="courtyard-modal">
          <DialogPanel name="CourtyardContent" />
        </Dialog>
      )}
      {ui.modal === 'floors' && (
        <Dialog title="Ways to join the upper floor" onClose={() => ed.setUi({ modal: null })} wide id="floors-modal">
          <DialogPanel name="FloorWaysContent" />
        </Dialog>
      )}
      {ui.modal === 'roofs' && (
        <Dialog title="Compare roofs" onClose={() => ed.setUi({ modal: null })} wide id="roofs-modal">
          <DialogPanel name="RoofsContent" />
        </Dialog>
      )}
      {ui.modal === 'explorer' && (
        <Dialog title="Where the money goes" onClose={() => ed.setUi({ modal: null })} wide id="explorer-modal">
          <DialogPanel name="ExplorerContent" />
        </Dialog>
      )}
      {ui.modal === 'export' && (
        <Dialog title="Files for other programs" onClose={() => ed.setUi({ modal: null })} id="export-modal">
          <DialogPanel name="ExportContent" />
        </Dialog>
      )}
      {ui.modal === 'schedule' && (
        <Dialog title="Order of the work and time" onClose={() => ed.setUi({ modal: null })} wide id="schedule-modal">
          <DialogPanel name="ScheduleContent" />
        </Dialog>
      )}
      {ui.modal === 'find' && (
        <Dialog title="Find" onClose={() => ed.setUi({ modal: null })} id="find-modal">
          <DialogPanel name="FindContent" />
        </Dialog>
      )}
      {ui.modal === 'dashboard' && (
        <Dialog title="Project at a glance" onClose={() => ed.setUi({ modal: null })} wide id="dashboard-modal">
          <DialogPanel name="DashboardContent" />
        </Dialog>
      )}
      {ui.modal === 'foundations' && (
        <Dialog title="Compare foundations" onClose={() => ed.setUi({ modal: null })} wide id="foundations-modal">
          <DialogPanel name="FoundationsContent" />
        </Dialog>
      )}
      {ui.modal === 'property' && (
        <Dialog title="Lot and site plan" onClose={() => ed.setUi({ modal: null })} wide id="property-modal">
          <DialogPanel name="PropertyContent" />
        </Dialog>
      )}
      {ui.modal === 'steps' && (
        <Dialog title="From idea to build plans" onClose={() => ed.setUi({ modal: null })} wide id="steps-modal">
          <DialogPanel name="StepsContent" />
        </Dialog>
      )}
      {ui.modal === 'versions' && (
        <Dialog title="Compare two versions" onClose={() => ed.setUi({ modal: null })} wide id="versions-modal">
          <DialogPanel name="VersionsContent" />
        </Dialog>
      )}
      {ui.modal === 'wizard' && (
        <Dialog title="Design wizard" onClose={() => ed.setUi({ modal: null })} id="wizard-modal">
          <WizardPanel />
        </Dialog>
      )}
      {ui.modal === 'render' && (
        <Dialog title="Render" onClose={() => ed.setUi({ modal: null })} wide id="render-modal">
          <RenderPanel />
        </Dialog>
      )}
      {ui.modal === 'help' && (
        <Dialog title="Keyboard shortcuts" onClose={() => ed.setUi({ modal: null })} id="help-modal">
          <DialogPanel name="HelpContent" />
        </Dialog>
      )}
      {ui.modal === 'about' && <AboutDialog />}
      {ui.modal === 'server' && <ServerDialog />}
      {ui.modal === 'allowances' && (
        <Dialog title="Allowances: published average prices" onClose={() => ed.setUi({ modal: null })} wide id="allowances-modal">
          <DialogPanel name="AllowancesContent" />
        </Dialog>
      )}
      {ui.modal === 'takeoff-settings' && <TakeoffSettingsDialog />}
      {ui.modal === 'data-sources' && <DataSourcesDialog />}
      {ui.modal === 'product-search' && <ProductSearchDialog />}
      {ui.notice && <NoticeDialog />}
    </>
  );
}
