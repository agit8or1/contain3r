import { useState, type ReactNode } from 'react';
import { assetUrl } from '../version';
import {
  CONTAINER_SPECS,
  FURNITURE_CATEGORIES,
  DEVICE_DEFS,
  DEVICE_GROUPS,
  DEVICE_TYPES,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  SITE_TYPES,
  WALL_DEFS,
  formatFtIn,
  formatLength,
  type DeviceGroup,
  type Entity,
  type FurnitureType,
  type OpeningType,
  type OutdoorType,
  type SpecId,
  type WallType,
} from '@contain3r/model/v4';
import { makeDevice, makeContainer, makeFreeOpening, makeFurniture, makeOutdoor, makeWall } from '@contain3r/editor-core';
import { Icon } from './Icons';
import { layOutElectrical, layOutHvac } from '../buildPlans';
import { useEditor, usePlan, useStore, useUi, useView3D } from './hooks';

type Tab = 'containers' | 'openings' | 'walls' | 'furniture' | 'electrical' | 'outdoor';

interface Item {
  id: string;
  make: () => Entity;
  label: string;
  sub?: string;
}
function PaletteItem({ make, label, sub, id }: Item) {
  const ed = useEditor();
  const plan = usePlan();
  const v3 = useView3D();
  const { ui } = useUi();
  const active = ui.tool.kind === 'place' && ui.tool.template.kind === make().kind && (ui.tool.template as { type?: string; spec?: string }).type === (make() as { type?: string }).type && (ui.tool.template as { spec?: string }).spec === (make() as { spec?: string }).spec;
  const remember = () => ed.setSettings({ recents: [id, ...ui.settings.recents.filter((x) => x !== id)].slice(0, 12) });
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const tpl = make();
    remember();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    ed.setTool({ kind: 'place', template: tpl, viaDrag: true });
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) moved = true;
      if (moved) {
        plan.current?.dragOver(ev.clientX, ev.clientY);
        v3.current?.ia.dragOver(ev.clientX, ev.clientY);
      }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (moved) {
        const placed = !!plan.current?.dropAt(ev.clientX, ev.clientY, ev.shiftKey) || !!v3.current?.ia.dropAt(ev.clientX, ev.clientY, ev.shiftKey);
        if (!placed) {
          ed.setTool({ kind: 'select' });
          plan.current?.clearTransient();
          v3.current?.ia.clearGhost();
        }
      } else {
        ed.setTool({ kind: 'place', template: tpl, viaDrag: false });
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const p = plan.current;
    const c3 = v3.current;
    const canvas = p?.canvas ?? c3?.vp.canvas;
    if (!canvas) return;
    remember();
    ed.setTool({ kind: 'place', template: make(), viaDrag: false });
    const r = canvas.getBoundingClientRect();
    if (p) p.dropAt(r.left + r.width / 2, r.top + r.height / 2, false);
    else c3?.ia.dropAt(r.left + r.width / 2, r.top + r.height / 2, false);
  };
  const fav = ui.settings.favourites.includes(id);
  const [noPicture, setNoPicture] = useState(false);
  return (
    <div className="pal-card">
      <button type="button" className="pal-item" aria-pressed={active} onPointerDown={onPointerDown} onKeyDown={onKeyDown} id={id} title={`${label}. Drag onto the plan, or click then click the plan. Enter adds at the centre.`}>
        <span className="pic">{noPicture ? <Icon name="cube" /> : <img src={assetUrl(`thumbs/${id}.webp`)} alt="" loading="lazy" draggable={false} onError={() => setNoPicture(true)} />}</span>
        <span className="name">{label}</span>
        {sub && <span className="dims">{sub}</span>}
      </button>
      <button type="button" className="fav" aria-pressed={fav} aria-label={fav ? `Remove ${label} from favourites` : `Add ${label} to favourites`} title={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => ed.setSettings({ favourites: fav ? ui.settings.favourites.filter((x) => x !== id) : [...ui.settings.favourites, id] })}>
        <Icon name="star" />
      </button>
    </div>
  );
}

export function Library() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const [tab, setTab] = useState<Tab>('containers');
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<'all' | 'fav' | 'recent'>('all');
  const L = s.activeLevelId;
  const u = s.doc.units;
  const len = (mm: number) => (u === 'metric' ? formatLength(mm, u) : formatFtIn(mm));
  const tabs: [Tab, string][] = [
    ['containers', 'Containers'],
    ['openings', 'Openings'],
    ['walls', 'Walls'],
    ['furniture', 'Furniture'],
    ['electrical', 'Electrical'],
    ['outdoor', 'Outdoor'],
  ];
  // every item of the library, for search, favourites and recents
  const all: Item[] = [
    ...(['10std', '10hc', '20std', '20hc', '40std', '40hc', '45std', '45hc'] as const).map((id) => ({ id: `pal-${id}`, make: () => makeContainer(id, { levelId: L, cx: 0, cy: 0 }), label: CONTAINER_SPECS[id].label, sub: len(CONTAINER_SPECS[id].external.lengthMm) })),
    { id: 'pal-custom', make: () => makeContainer('custom', { levelId: L, cx: 0, cy: 0 }), label: 'Custom size container' },
    ...(Object.keys(OPENING_DEFS) as OpeningType[]).map((t) => ({ id: `pal-${t}`, make: () => makeFreeOpening(t, { levelId: L, cx: 0, cy: 0 }), label: OPENING_DEFS[t].label, sub: `${len(OPENING_DEFS[t].widthMm)} × ${len(OPENING_DEFS[t].heightMm)}` })),
    ...(Object.keys(WALL_DEFS) as WallType[]).map((t) => ({ id: `pal-wall-${t}`, make: () => makeWall(t, L, -1219.2, 0, 1219.2, 0), label: WALL_DEFS[t].label })),
    ...(Object.keys(FURNITURE_DEFS) as FurnitureType[]).map((t) => ({ id: `pal-${t}`, make: () => makeFurniture(t, { levelId: L, cx: 0, cy: 0 }), label: FURNITURE_DEFS[t].label, sub: `${len(FURNITURE_DEFS[t].widthMm)} × ${len(FURNITURE_DEFS[t].depthMm)}` })),
    ...DEVICE_TYPES.map((t) => ({ id: `pal-${t}`, make: () => makeDevice(t, { levelId: L, cx: 0, cy: 0 }), label: DEVICE_DEFS[t].label })),
    ...(Object.keys(OUTDOOR_DEFS) as OutdoorType[]).map((t) => ({ id: `pal-${t}`, make: () => makeOutdoor(t, { levelId: L, cx: 0, cy: 0 }), label: OUTDOOR_DEFS[t].label, sub: `${len(OUTDOOR_DEFS[t].widthMm)} × ${len(OUTDOOR_DEFS[t].depthMm)}` })),
  ];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const listed = words.length
    ? all.filter((i) => words.every((w) => `${i.label} ${i.sub ?? ''}`.toLowerCase().includes(w)))
    : only === 'fav'
      ? ui.settings.favourites.flatMap((id) => all.find((i) => i.id === id) ?? [])
      : only === 'recent'
        ? ui.settings.recents.flatMap((id) => all.find((i) => i.id === id) ?? [])
        : null;
  let body: ReactNode;
  if (listed)
    body = (
      <div className="section">
        <h2>{words.length ? `${listed.length} found` : only === 'fav' ? 'Favourites' : 'Recently placed'}</h2>
        {listed.length ? (
          <div className="palette">
            {listed.map((i) => (
              <PaletteItem key={i.id} {...i} />
            ))}
          </div>
        ) : (
          <p className="fine">{words.length ? 'Nothing in the library matches.' : only === 'fav' ? 'Mark items with the star to keep them here.' : 'Items you place show up here.'}</p>
        )}
      </div>
    );
  else if (tab === 'containers') {
    const groups: [string, SpecId[]][] = [
      ["10' and 20'", ['10std', '10hc', '20std', '20hc']],
      ["40' and 45'", ['40std', '40hc', '45std', '45hc']],
    ];
    body = (
      <>
        {groups.map(([title, ids]) => (
          <div className="section" key={title}>
            <h2>{title}</h2>
            <div className="palette">
              {ids.map((id) => {
                const sp = CONTAINER_SPECS[id];
                return (
                  <PaletteItem
                    key={id}
                    id={`pal-${id}`}
                    make={() => makeContainer(id, { levelId: L, cx: 0, cy: 0 })}
                    label={sp.label}
                    sub={`${len(sp.external.lengthMm)} × ${len(sp.external.widthMm)} × ${len(sp.external.heightMm)}${sp.designation === 'market' ? ' · non-ISO height' : ''}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
        <div className="section">
          <h2>Storage and secure room</h2>
          <button className="btn" id="btn-storage-unit" onClick={() => ed.setUi({ modal: 'storage-unit' })}>
            Add storage or a secure room…
          </button>
          <p className="fine">A 20 or 40 ft container with shelves or a gun safe, joined to the home or set apart from it.</p>
        </div>
        <div className="section">
          <h2>Custom</h2>
          <div className="palette">
            <PaletteItem id="pal-custom" make={() => makeContainer('custom', { levelId: L, cx: 0, cy: 0 })} label="Custom size container" sub="Edit length, width and height after placing" />
          </div>
        </div>
        <div className="section">
          <p className="fine">
            External sizes per ISO 668. Containers snap to each other&apos;s faces and corners (castings) and to the
            ½-ft grid. Stack and combine from the properties panel.
          </p>
        </div>
      </>
    );
  } else if (tab === 'openings') {
    body = (
      <div className="section">
        <h2>Doors and windows</h2>
        <div className="palette">
          {(Object.keys(OPENING_DEFS) as OpeningType[]).sort((x, y) => (OPENING_DEFS[x].kind === OPENING_DEFS[y].kind ? 0 : OPENING_DEFS[x].kind === 'door' ? -1 : 1)).map((t) => {
            const d = OPENING_DEFS[t];
            return <PaletteItem key={t} id={`pal-${t}`} make={() => makeFreeOpening(t, { levelId: L, cx: 0, cy: 0 })} label={d.label} sub={`${len(d.widthMm)} wide × ${len(d.heightMm)} high${d.sillMm ? `, sill ${len(d.sillMm)}` : ''}`} />;
          })}
        </div>
        <p className="fine">Drop near a container wall to attach; drag along the wall to slide it.</p>
      </div>
    );
  } else if (tab === 'walls') {
    body = (
      <div className="section">
        <h2>Interior walls</h2>
        <div className="palette">
          {(Object.keys(WALL_DEFS) as WallType[]).map((t) => (
            <PaletteItem key={t} id={`pal-wall-${t}`} make={() => makeWall(t, L, -1219.2, 0, 1219.2, 0)} label={WALL_DEFS[t].label} sub={`8'-0" long, edit after placing`} />
          ))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" aria-pressed={ui.tool.kind === 'wall'} onClick={() => ed.setTool(ui.tool.kind === 'wall' ? { kind: 'select' } : { kind: 'wall' })} id="btn-draw-wall">
            <Icon name="wall" /> Draw walls <span className="kbd">W</span>
          </button>
          <button className="btn" aria-pressed={ui.tool.kind === 'cut'} onClick={() => ed.setTool({ kind: ui.tool.kind === 'cut' ? 'select' : 'cut' })} id="btn-cut-wall">
            Cut out wall <span className="kbd">X</span>
          </button>
        </div>
        <p className="fine">Cut out: drag along any wall, also a container’s steel wall, to remove that section.</p>
        <p className="fine">Draw: drag from one end to the other, or click the start and then the end (straight; hold Shift for 15° steps, Ctrl+Shift for any angle). Esc stops.
        </p>
        <p className="fine">
          Resize: click a wall, then drag the round handle at either end; walls that meet there follow (hold Alt to move one alone). Drag the wall itself to move it, or type its
          length in Properties.</p>
      </div>
    );
  } else if (tab === 'furniture') {
    body = FURNITURE_CATEGORIES.map((cat) => (
      <div className="section" key={cat} data-furn-cat={cat}>
        <h2>{cat}</h2>
        <div className="palette">
          {(Object.keys(FURNITURE_DEFS) as FurnitureType[])
            .filter((t) => FURNITURE_DEFS[t].category === cat)
            .map((t) => {
              const d = FURNITURE_DEFS[t];
              return <PaletteItem key={t} id={`pal-${t}`} make={() => makeFurniture(t, { levelId: L, cx: 0, cy: 0 })} label={d.label} sub={`${len(d.widthMm)} × ${len(d.depthMm)}`} />;
            })}
        </div>
      </div>
    ));
  } else if (tab === 'electrical') {
    const groups = (Object.keys(DEVICE_GROUPS) as DeviceGroup[]).map((g) => (
      <div className="section" key={g}>
        <h2>{DEVICE_GROUPS[g]}</h2>
        <div className="palette">
          {DEVICE_TYPES.filter((t) => DEVICE_DEFS[t].group === g).map((t) => (
            <PaletteItem key={t} id={`pal-${t}`} make={() => makeDevice(t, { levelId: L, cx: 0, cy: 0 })} label={DEVICE_DEFS[t].label} sub={DEVICE_DEFS[t].mount === 'ceiling' ? 'On the ceiling' : `On a wall, ${len(DEVICE_DEFS[t].heightMm)} up`} />
          ))}
        </div>
      </div>
    ));
    body = (
      <>
        <div className="section">
          <button className="btn" id="btn-electrical-layout" onClick={() => void layOutElectrical(ed).then((n) => ed.toast(`${n} electrical devices placed`), (e: Error) => ed.toast(e.message))}>
            Lay out electrical
          </button>{' '}
          <button className="btn" id="btn-hvac-layout" onClick={() => void layOutHvac(ed).then((n) => ed.toast(`${n} heating, cooling and hot water units placed`), (e: Error) => ed.toast(e.message))}>
            Lay out heating and cooling
          </button>
          <p className="fine">Places outlets, switches, lights, alarms and a panel, or indoor and outdoor units, range hoods and a water heater, as planning layouts for the trades to check. Devices you placed or changed stay.</p>
        </div>
        {groups}
      </>
    );
  } else {
    body = (
      <div className="section">
        <h2>Outdoor and structure</h2>
        <div className="palette">
          {(Object.keys(OUTDOOR_DEFS) as OutdoorType[])
            .filter((t) => OUTDOOR_DEFS[t].kind !== 'site')
            .map((t) => {
              const d = OUTDOOR_DEFS[t];
              return <PaletteItem key={t} id={`pal-${t}`} make={() => makeOutdoor(t, { levelId: L, cx: 0, cy: 0 })} label={d.label} sub={`${len(d.widthMm)} × ${len(d.depthMm)}, resizable`} />;
            })}
        </div>
        <h2 id="site-catalog">Site and landscaping</h2>
        <div className="palette">
          {SITE_TYPES.map((t) => {
            const d = OUTDOOR_DEFS[t];
            return <PaletteItem key={t} id={`pal-${t}`} make={() => makeOutdoor(t, { levelId: L, cx: 0, cy: 0 })} label={d.label} sub={`${len(d.widthMm)} × ${len(d.depthMm)}, drawn only`} />;
          })}
        </div>
      </div>
    );
  }
  return (
    <aside className="left" aria-label="Library" id="left-panel">
      <div className="tabs cats" role="tablist" aria-label="Library categories">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={!listed && tab === k} onClick={() => {
              setTab(k);
              setQuery('');
              setOnly('all');
            }} id={`tab-${k}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="lib-find">
        <label className="search">
          <Icon name="search" />
          <span className="sr-only">Search the library</span>
          <input id="lib-search" type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button className="btn icon" id="lib-fav" aria-label="Favourites" title="Favourites" aria-pressed={!words.length && only === 'fav'} onClick={() => setOnly((o) => (o === 'fav' ? 'all' : 'fav'))}>
          <Icon name="star" />
        </button>
        <button className="btn icon" id="lib-recent" aria-label="Recently placed" title="Recently placed" aria-pressed={!words.length && only === 'recent'} onClick={() => setOnly((o) => (o === 'recent' ? 'all' : 'recent'))}>
          <Icon name="rotate" />
        </button>
      </div>
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {body}
      </div>
      <div className="section">
        <div className="note warn">
          <b>Engineering required.</b> Cutting container walls, stacking, foundations and anchorage must be designed by a
          licensed engineer. Contain3r screens geometry only; it does not approve designs or permits.
        </div>
      </div>
    </aside>
  );
}
