import type { ReactNode } from 'react';
import { DEFAULT_RENDER, LIGHT_PRESETS, RENDER_LIMITS, SURROUNDINGS, SURROUNDINGS_LABELS, withLightPreset, type LightPresetId, type RenderSettings } from '@contain3r/render3d';
import { useEditor, useUi } from './hooks';
import { Icon } from './Icons';

/** Lighting and quality of the 3D view, shown in Properties while nothing is selected. View settings only: never the design. */
export function ScenePanel() {
  const ed = useEditor();
  const { ui } = useUi();
  const r = ui.settings.render;
  const set = (p: Partial<RenderSettings>, custom = false) => ed.setSettings({ render: { ...r, ...p, ...(custom ? { preset: 'custom' as const } : {}) } });
  const slider = (id: string, label: string, k: 'sunAzimuthDeg' | 'sunElevationDeg' | 'sunIntensity' | 'ambient', step: number, unit: string, digits: number) => {
    const [min, max] = RENDER_LIMITS[k];
    const put = (v: number) => Number.isFinite(v) && set({ [k]: Math.min(max, Math.max(min, v)), ...(k.startsWith('sunA') || k.startsWith('sunE') ? { sun: 'manual' as const } : {}) }, true);
    return (
      <div className="slide">
        <label htmlFor={id}>{label}</label>
        <input id={id} type="range" min={min} max={max} step={step} value={r[k]} onChange={(e) => put(Number(e.target.value))} />
        <span className="num">
          <input aria-label={`${label}, value`} id={`${id}-n`} type="number" min={min} max={max} step={step} value={Number(r[k].toFixed(digits))} onChange={(e) => e.target.value !== '' && put(Number(e.target.value))} />
          {unit}
        </span>
      </div>
    );
  };
  const pick = <T extends string>(id: string, label: string, value: T, options: readonly (readonly [T, string])[], on: (v: T) => void) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
  const plain = r.mode === 'design';
  const low = r.quality === 'low';
  const tick = (id: string, label: string, k: 'shadows' | 'reflections' | 'indirect', hint: string, why: string | null): ReactNode => (
    <label className={`tick${why ? ' off' : ''}`} title={why ?? hint}>
      <input type="checkbox" id={id} checked={r[k] && !why} disabled={!!why} onChange={(e) => set({ [k]: e.target.checked })} /> {label}
      {why && <span className="fine"> {why}</span>}
    </label>
  );
  const head = (title: string, id: string, reset: () => void) => (
    <h2 className="with-tool">
      {title}
      <button className="btn ghost icon" id={id} aria-label={`Reset ${title.toLowerCase()}`} title={`Reset ${title.toLowerCase()}`} onClick={reset}>
        <Icon name="rotate" />
      </button>
    </h2>
  );
  const d = DEFAULT_RENDER;
  return (
    <>
      <div className="section" id="scene-lighting">
        {head('Lighting', 'scene-light-reset', () => ed.setSettings({ render: { ...withLightPreset(r, 'golden'), northDeg: d.northDeg, surroundings: d.surroundings } }))}
        {pick('scene-surroundings', 'Environment', r.surroundings, SURROUNDINGS.map((s) => [s, SURROUNDINGS_LABELS[s]] as const), (v) => set({ surroundings: v }))}
        {pick('scene-light', 'Light', r.preset, [...(Object.keys(LIGHT_PRESETS) as LightPresetId[]).map((k) => [k, LIGHT_PRESETS[k].label] as const), ['custom', 'Custom'] as const], (v) => (v === 'custom' ? set({ preset: v }) : ed.setSettings({ render: withLightPreset(r, v) })))}
        {slider('scene-azimuth', 'Sun direction', 'sunAzimuthDeg', 1, '°', 0)}
        {slider('scene-elevation', 'Sun height', 'sunElevationDeg', 1, '°', 0)}
        {slider('scene-sun', 'Intensity', 'sunIntensity', 0.05, '', 2)}
        {slider('scene-ambient', 'Ambient', 'ambient', 0.05, '', 2)}
      </div>
      <div className="section" id="scene-quality">
        {head('Quality', 'scene-quality-reset', () => set({ quality: d.quality, antialias: d.antialias, textureQuality: d.textureQuality, shadows: true, reflections: true, indirect: true, ambientOcclusion: true }))}
        {pick('scene-render-quality', 'Render quality', r.quality, [['auto', 'Automatic for this computer'], ['low', 'Performance'], ['medium', 'Balanced'], ['high', 'High (photoreal)'], ['ultra', 'Ultra']], (v) => set({ quality: v }))}
        {pick('scene-aa', 'Anti-aliasing', r.antialias, [['auto', 'Automatic'], ['msaa', 'MSAA'], ['taa', 'TAA (high)']], (v) => set({ antialias: v }))}
        {pick('scene-textures', 'Textures', r.textureQuality, [['auto', 'Automatic'], ['low', 'Low'], ['high', 'High'], ['ultra', 'Ultra']], (v) => set({ textureQuality: v }))}
        {tick('scene-shadows', 'Shadows', 'shadows', 'Shadows of the sun', null)}
        {tick('scene-reflections', 'Reflections', 'reflections', 'The sky and surroundings mirrored in glass, metal and gloss', plain ? 'not in Design' : low ? 'from Balanced quality' : null)}
        {tick('scene-gi', 'Global illumination', 'indirect', 'Indirect light: sky light through windows and doors, with one bounce inside each room (an approximation, not a light study)', plain ? 'not in Design' : low ? 'from Balanced quality' : null)}
        {(ui.view === '2d' || plain) && <p className="fine">{ui.view === '2d' ? 'These settings show in the 3D view.' : 'The Design style draws flat colours; choose Realistic above the 3D view to see all of these.'}</p>}
      </div>
    </>
  );
}
