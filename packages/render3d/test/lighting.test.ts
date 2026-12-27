import { describe, expect, it } from 'vitest';
import { DEFAULT_RENDER, DEFAULT_VIEW3D, LIGHT_PRESETS, SURROUNDINGS, SURROUNDINGS_LABELS, VIEW_STYLES, effectiveQuality, normaliseRenderSettings, styleOf, sunOf, withLightPreset, withViewStyle, type LightPresetId } from '../src/index.js';
import { halton } from '../../../apps/web/src/view3d/accumulate.js';

describe('light', () => {
  it('the default is a late golden afternoon: sun at 315°, 38° high', () => {
    const s = sunOf(DEFAULT_RENDER);
    expect([s.azimuthDeg, s.elevationDeg, DEFAULT_RENDER.sunIntensity, DEFAULT_RENDER.ambient]).toEqual([315, 38, 1, 0.4]);
  });
  it('every preset gives valid settings that survive saving', () => {
    for (const id of Object.keys(LIGHT_PRESETS) as LightPresetId[]) {
      const s = withLightPreset(DEFAULT_RENDER, id);
      expect(s.preset, id).toBe(id);
      expect(normaliseRenderSettings(JSON.parse(JSON.stringify(s))), id).toEqual(s);
      const d = sunOf(s).dir;
      expect(Math.hypot(...d), id).toBeCloseTo(1, 5);
    }
  });
  it('by time of day the sun is lower in the evening', () => {
    const at = (timeOfDay: number) => sunOf({ ...DEFAULT_RENDER, sun: 'time', timeOfDay }).elevationDeg;
    expect(at(18)).toBeLessThan(at(12));
  });
  it('damaged or old stored settings become valid ones', () => {
    for (const raw of [null, 'x', 7, [], { quality: 'nope', ambient: 'NaN', sunAzimuthDeg: 1e9, surroundings: '../x', style: 5 }]) {
      const s = normaliseRenderSettings(raw);
      expect(normaliseRenderSettings(s)).toEqual(s);
      expect(SURROUNDINGS).toContain(s.surroundings);
      expect(VIEW_STYLES).toContain(styleOf(s));
      expect(Number.isFinite(s.ambient) && Number.isFinite(s.sunAzimuthDeg)).toBe(true);
    }
    // from before styles existed: the mode is kept
    expect(styleOf(normaliseRenderSettings({ mode: 'presentation' }))).toBe('presentation');
  });
  it('every surroundings has a name', () => {
    for (const s of SURROUNDINGS) expect(SURROUNDINGS_LABELS[s]).toBeTruthy();
  });
});

describe('view styles', () => {
  const start = { render: { ...DEFAULT_RENDER }, view3d: { ...DEFAULT_VIEW3D, hidden: ['furniture'] as string[], wallOpacity: 1 }, structure3d: false };
  it('leaving a style puts back what it changed, and nothing else', () => {
    for (const id of VIEW_STYLES) {
      const on = withViewStyle(start, id);
      expect(styleOf(on.render), id).toBe(id);
      const off = withViewStyle(on, 'realistic');
      expect(off.view3d, id).toEqual(start.view3d);
      expect(off.structure3d, id).toBe(false);
    }
  });
  it('the photorealistic preview uses the highest quality on any computer', () => {
    const { render } = withViewStyle(start, 'photoreal');
    expect(effectiveQuality(render, { renderer: 'SwiftShader', maxTextureSize: 4096, mobile: false } as never)).toBe('ultra');
  });
});

it('halton points stay in 0..1 and average to the middle', () => {
  for (const b of [2, 3, 5, 7]) {
    const v = Array.from({ length: 256 }, (_, i) => halton(i + 1, b));
    expect(v.every((x) => x > 0 && x < 1)).toBe(true);
    expect(v.reduce((a, x) => a + x, 0) / 256).toBeCloseTo(0.5, 1);
  }
});
