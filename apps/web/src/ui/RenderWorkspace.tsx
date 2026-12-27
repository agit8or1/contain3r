import { useEffect, useMemo, useRef, useState } from 'react';
import { roomLabel } from '@contain3r/engine';
import type { Viewpoint } from '@contain3r/model/v4';
import { CAMERA_PRESETS, CAMERA_PRESET_LABELS, LIGHT_PRESETS, SURROUNDINGS, SURROUNDINGS_LABELS, VIEW_STYLES, VIEW_STYLE_INFO, roomViews, styleOf, withLightPreset, withViewStyle, type CameraPreset, type LightPresetId, type Quality, type RenderSettings, type SurroundingsId, type ViewStyleId } from '@contain3r/render3d';
import { download } from '../format';
import { safeFileName } from '../export';
import { openStudio, type Studio, type StudioView } from '../view3d/pictures';
import { useEditor, useStore, useUi, useView3D } from './hooks';

const SIZES = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [7680, 4320],
  [2048, 2048],
  [1080, 1350],
] as const;
const SAMPLES = [
  [8, 'Draft (8 samples)'],
  [32, 'Good (32 samples)'],
  [96, 'Best (96 samples)'],
  [256, 'Finest (256 samples)'],
] as const;
type Format = 'png' | 'jpeg' | 'webp';
interface Shot {
  name: string;
  url: string;
  blob: Blob;
  w: number;
  h: number;
  seconds: number;
}

/** Pictures of the design at any size: pick views, light and quality; each is refined sample by sample and can be cancelled. */
export function RenderWorkspace() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const v3 = useView3D();
  const live = v3.current?.vp ?? null;
  const [size, setSize] = useState('1920x1080');
  const [custom, setCustom] = useState({ w: 2400, h: 1600 });
  const [clear, setClear] = useState(false);
  const [time, setTime] = useState(ui.settings.render.timeOfDay);
  const [samples, setSamples] = useState(32);
  const [detail, setDetail] = useState<Quality>('ultra');
  const [format, setFormat] = useState<Format>('png');
  const [style, setStyle] = useState<ViewStyleId>(() => (styleOf(ui.settings.render) === 'design' ? 'photoreal' : styleOf(ui.settings.render)));
  const [light, setLight] = useState<LightPresetId | 'custom' | 'time'>(ui.settings.render.preset);
  const [around, setAround] = useState<SurroundingsId>(ui.settings.render.surroundings);
  const points: Viewpoint[] = useMemo(() => s.doc.walkthrough?.viewpoints ?? [], [s.doc]);
  const rooms = useMemo(() => {
    const seen = new Map<string, number>();
    return roomViews(s.doc).map((r) => {
      const label = roomLabel(r.room, r.furniture);
      const n = (seen.get(label) ?? 0) + 1;
      seen.set(label, n);
      return { ...r, name: n > 1 ? `${label} ${n}` : label };
    });
  }, [s.doc]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set([live ? 'current' : 'iso']));
  const [job, setJob] = useState<{ view: string; n: number; of: number; done: number; total: number; left: number | null } | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      stop.current?.abort();
      for (const u of urls.current) URL.revokeObjectURL(u);
    },
    [],
  );
  const views: { id: string; label: string; view: StudioView | null }[] = [
    { id: 'current', label: 'The 3D view as it is now', view: live ? { kind: 'camera', position: live.camera.position.toArray(), target: live.lookTarget() } : null },
    ...CAMERA_PRESETS.map((p: CameraPreset) => ({ id: p, label: p === 'iso' ? 'Whole home' : CAMERA_PRESET_LABELS[p], view: { kind: 'preset' as const, preset: p } })),
    { id: 'dollhouse', label: 'Dollhouse (roof off)', view: { kind: 'dollhouse' } },
    ...rooms.map((r) => ({
      id: r.id,
      label: r.name,
      view: { kind: 'viewpoint' as const, viewpoint: { id: r.id, name: r.name, levelId: r.levelId, x: r.from.x, y: r.from.y, yawDeg: (Math.atan2(-(r.to.x - r.from.x), -(r.to.y - r.from.y)) * 180) / Math.PI, pitchDeg: -6 } as Viewpoint },
    })),
    ...points.map((v) => ({ id: v.id, label: `Saved view: ${v.name}`, view: { kind: 'viewpoint' as const, viewpoint: v } })),
  ];
  const toggle = (id: string) =>
    setPicked((x) => {
      const n = new Set(x);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const [w, h] = size === 'custom' ? [custom.w, custom.h] : (size.split('x').map(Number) as [number, number]);
  const okSize = [w, h].every((x) => Number.isInteger(x) && x >= 64 && x <= 8192);
  const transparent = clear && format !== 'jpeg';

  const run = async () => {
    const list = views.filter((v) => picked.has(v.id) && v.view);
    if (!list.length) return;
    const ac = (stop.current = new AbortController());
    setErr(null);
    let studio: Studio | null = null;
    try {
      setJob({ view: 'Loading materials and models…', n: 0, of: list.length, done: 0, total: 1, left: null });
      const state = withViewStyle(ui.settings, style);
      let render: RenderSettings = { ...state.render, surroundings: around, quality: detail };
      if (light === 'time') render = { ...render, sun: 'time', timeOfDay: time };
      else if (light !== 'custom') render = withLightPreset(render, light);
      studio = await openStudio(s.doc, render, state.view3d);
      for (const [i, v] of list.entries()) {
        const t0 = performance.now();
        const canvas = await studio.picture(v.view!, { width: w, height: h, samples, transparent, signal: ac.signal, onProgress: (done, total) => setJob({ view: v.label, n: i + 1, of: list.length, done, total, left: done > 2 ? (((performance.now() - t0) / done) * (total - done + total * (list.length - i - 1))) / 1000 : null }) });
        const type = `image/${format}`;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.92));
        if (!blob || blob.type !== type) throw new Error(`This browser cannot write a ${format.toUpperCase()} picture of ${w} × ${h}.`);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        const name = `${safeFileName(s.doc.name || 'design')}-${safeFileName(v.label)}-${w}x${h}.${format === 'jpeg' ? 'jpg' : format}`;
        setShots((x) => [{ name, url, blob, w, h, seconds: (performance.now() - t0) / 1000 }, ...x]);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message);
    } finally {
      studio?.dispose();
      stop.current = null;
      setJob(null);
    }
  };
  const field = (id: string, label: string, value: string, options: readonly (readonly [string, string])[], on: (v: string) => void) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value} disabled={!!job} onChange={(e) => on(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
  const n = views.filter((v) => picked.has(v.id) && v.view).length;
  return (
    <div className="render-ws">
      <div>
        <h3>Views</h3>
        <div className="view-list">
          {views.map((v) => (
            <label key={v.id} className={`tick${v.view ? '' : ' off'}`}>
              <input type="checkbox" id={`shot-${v.id}`} checked={picked.has(v.id) && !!v.view} disabled={!v.view || !!job} onChange={() => toggle(v.id)} /> {v.label}
              {!v.view && <span className="fine"> open the 3D view first</span>}
            </label>
          ))}
        </div>
        {!points.length && <p className="fine">Save views while walking (Walk, then Tours) to have them here.</p>}
        <h3>Picture</h3>
        {field('shot-size', 'Size', size, [...SIZES.map(([a, b]) => [`${a}x${b}`, `${a} × ${b}`] as const), ['custom', 'Custom…'] as const], setSize)}
        {size === 'custom' && (
          <div className="field">
            <span>Width × height</span>
            <div className="row">
              {(['w', 'h'] as const).map((k) => (
                <input key={k} id={`shot-${k}`} className="input" type="number" min={64} max={8192} aria-label={k === 'w' ? 'Width in pixels' : 'Height in pixels'} value={custom[k]} disabled={!!job} onChange={(e) => setCustom({ ...custom, [k]: Math.round(Number(e.target.value)) })} />
              ))}
            </div>
            {!okSize && <span className="fine">64 to 8192 pixels each way.</span>}
          </div>
        )}
        {field('shot-samples', 'Refinement', String(samples), SAMPLES.map(([k, l]) => [String(k), l] as const), (v) => setSamples(Number(v)))}
        {field('shot-detail', 'Detail', style === 'photoreal' ? 'ultra' : detail, style === 'photoreal' ? [['ultra', 'Ultra (always, in this style)']] : [['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium: slower computers']], (v) => setDetail(v as Quality))}
        {field('shot-format', 'File', format, [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']], (v) => setFormat(v as Format))}
        {field('shot-style', 'Style', style, VIEW_STYLES.filter((x) => x !== 'design' && x !== 'section').map((x) => [x, VIEW_STYLE_INFO[x].label] as const), (v) => setStyle(v as ViewStyleId))}
        {field('shot-light', 'Light', light, [...(Object.keys(LIGHT_PRESETS) as LightPresetId[]).map((k) => [k, LIGHT_PRESETS[k].label] as const), ['time', 'By time of day'] as const, ['custom', 'As set now'] as const], (v) => setLight(v as LightPresetId | 'custom' | 'time'))}
        {light === 'time' && (
          <div className="field">
            <label htmlFor="shot-time">Time</label>
            <input id="shot-time" className="input" type="time" step={900} disabled={!!job} value={`${String(Math.floor(time)).padStart(2, '0')}:${String(Math.round((time % 1) * 60)).padStart(2, '0')}`} onChange={(e) => e.target.value && setTime(Number(e.target.value.slice(0, 2)) + Number(e.target.value.slice(3, 5)) / 60)} />
          </div>
        )}
        {field('shot-around', 'Environment', around, SURROUNDINGS.map((k) => [k, SURROUNDINGS_LABELS[k]] as const), (v) => setAround(v as SurroundingsId))}
        <label className={`tick${format === 'jpeg' ? ' off' : ''}`}>
          <input type="checkbox" id="shot-clear" checked={transparent} disabled={format === 'jpeg' || !!job} onChange={(e) => setClear(e.target.checked)} /> Transparent background
          {format === 'jpeg' && <span className="fine"> PNG or WebP only</span>}
        </label>
        <div className="row">
          {job ? (
            <button className="btn" id="shot-cancel" onClick={() => stop.current?.abort()}>
              Cancel
            </button>
          ) : (
            <button className="btn primary" id="shot-run" disabled={!n || !okSize} onClick={() => void run()}>
              {n > 1 ? `Render ${n} pictures` : 'Render'}
            </button>
          )}
          <button className="btn" onClick={() => ed.setUi({ modal: null })}>
            Close
          </button>
        </div>
      </div>
      <div className="shots" aria-live="polite">
        {job && (
          <div className="note" id="shot-progress">
            {job.n ? `${job.n} of ${job.of}: ` : ''}
            {job.view}
            {job.left !== null && ` (about ${job.left < 90 ? `${Math.max(1, Math.round(job.left))} s` : `${Math.round(job.left / 60)} min`} left)`}
            <progress max={job.total} value={job.done} />
          </div>
        )}
        {err && (
          <div className="note bad" role="alert" id="shot-error">
            {err}
          </div>
        )}
        {shots.map((x) => (
          <figure key={x.url} className="shot">
            <img src={x.url} alt={x.name} />
            <figcaption>
              <span>
                {x.w} × {x.h}, {(x.blob.size / 1e6).toFixed(1)} MB, {x.seconds.toFixed(0)} s
              </span>
              <button className="btn small" onClick={() => download(x.name, x.blob)}>
                Save
              </button>
            </figcaption>
          </figure>
        ))}
        {shots.length > 1 && (
          <button className="btn" id="shot-save-all" onClick={() => shots.forEach((x, i) => setTimeout(() => download(x.name, x.blob), i * 300))}>
            Save all {shots.length}
          </button>
        )}
        {!job && !shots.length && !err && <p className="fine">Pictures appear here. They are illustrations: colours, plants and surroundings are not a specification, and nothing here changes the design or its costs.</p>}
      </div>
    </div>
  );
}
