/** Camera presets and transitions (realistic-renderer directive §11). */
import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS, CAMERA_PRESET_KEYS, ease, framedView, presetForKey, lerpView, presetView, screenshotScale, transitionMs, type BoxM, type V3 } from '../src/index.js';

const box: BoxM = { min: [-6, 0, -3], max: [6, 6, 3] };
const len = (v: V3) => Math.hypot(...v);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

describe('still pictures', () => {
  it.each([[[0.55, 0.5, 0.9]], [[-0.55, 0.5, -0.9]], [[0, 1, 0]], [[0.4, 1.15, 0.75]]] as [V3][])('from %j every corner is in the picture and one touches its margin', (dir) => {
    for (const aspect of [1.6, 0.7]) {
      const v = framedView(dir, box, 45, aspect, 0.94);
      const f = sub(v.target, v.position).map((x) => x / len(sub(v.target, v.position))) as V3;
      const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const r0 = cross(f, v.up);
      const right = r0.map((x) => x / len(r0)) as V3;
      const up = cross(right, f);
      let most = 0;
      const us: number[] = [];
      const vs: number[] = [];
      for (const x of [-6, 6]) for (const y of [0, 6]) for (const z of [-3, 3]) {
        const q = sub([x, y, z], v.position);
        const depth = dot(q, f) * Math.tan((45 * Math.PI) / 360);
        expect(depth).toBeGreaterThan(0);
        us.push(dot(q, right) / depth);
        vs.push(dot(q, up) / depth);
        most = Math.max(most, Math.abs(dot(q, right)) / depth / aspect, Math.abs(dot(q, up)) / depth);
      }
      expect(most).toBeCloseTo(0.94, 6);
      // centred both ways
      for (const a of [us, vs]) expect(Math.abs(Math.min(...a) + Math.max(...a))).toBeLessThan(0.02);
    }
  });
});

describe('camera presets', () => {
  it('every preset looks at the centre from outside the bounding sphere', () => {
    const r = len(sub(box.max, box.min)) / 2;
    for (const p of CAMERA_PRESETS) {
      const v = presetView(p, box, 50, 16 / 9);
      expect(v.target).toEqual([0, 3, 0]);
      expect(len(sub(v.position, v.target))).toBeGreaterThan(r * 1.5);
      expect(v.distance).toBeCloseTo(len(sub(v.position, v.target)), 6);
    }
  });

  it('directions: top from above with north up, front from the south (+z), right from the east (+x)', () => {
    const top = presetView('top', box, 50, 1);
    expect(top.position[0]).toBeCloseTo(0, 6);
    expect(top.position[2]).toBeCloseTo(0, 6);
    expect(top.up).toEqual([0, 0, -1]);
    expect(presetView('front', box, 50, 1).position[2]).toBeGreaterThan(5);
    expect(presetView('back', box, 50, 1).position[2]).toBeLessThan(-5);
    expect(presetView('right', box, 50, 1).position[0]).toBeGreaterThan(5);
    expect(presetView('left', box, 50, 1).position[0]).toBeLessThan(-5);
    const iso = presetView('iso', box, 50, 1);
    expect(iso.position[1]).toBeGreaterThan(3);
  });

  it('frames for the narrower field of view: a tall narrow window moves the camera back', () => {
    expect(presetView('iso', box, 50, 0.5).distance).toBeGreaterThan(presetView('iso', box, 50, 2).distance);
    expect(presetView('iso', box, 30, 1).distance).toBeGreaterThan(presetView('iso', box, 60, 1).distance);
    // a degenerate box still gives a usable view
    const v = presetView('front', { min: [1, 1, 1], max: [1, 1, 1] }, 50, 1);
    expect(Number.isFinite(v.distance) && v.distance > 1).toBe(true);
  });
});

describe('transitions', () => {
  const a = presetView('front', box, 50, 1);
  const b = presetView('right', box, 50, 1);
  it('eases from the first view to the second, orbiting at a steady distance', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5, 6);
    expect(lerpView(a, b, 0).position.map((x) => +x.toFixed(6))).toEqual(a.position.map((x) => +x.toFixed(6)));
    expect(lerpView(a, b, 1).position.map((x) => +x.toFixed(6))).toEqual(b.position.map((x) => +x.toFixed(6)));
    for (const t of [0.25, 0.5, 0.75]) {
      const m = lerpView(a, b, t);
      expect(len(sub(m.position, m.target))).toBeCloseTo(a.distance, 3);
    }
  });
  it('opposite views pass over the top, never through the model', () => {
    const back = presetView('back', box, 50, 1);
    const m = lerpView(a, back, 0.5);
    expect(m.position[1] - m.target[1]).toBeGreaterThan(a.distance * 0.9);
  });
  it('duration: none with reduced motion or no move; capped', () => {
    expect(transitionMs(a, b, true)).toBe(0);
    expect(transitionMs(a, a, false)).toBe(0);
    expect(transitionMs(a, b, false)).toBeGreaterThan(300);
    expect(transitionMs(a, { ...b, position: [1e4, 0, 0] }, false)).toBe(900);
  });
  it('screenshot scale fits the GPU limit', () => {
    expect(screenshotScale(4, 1600, 900, 16384)).toBe(4);
    expect(screenshotScale(4, 1600, 900, 4096)).toBe(2);
    expect(screenshotScale(3, 5000, 900, 4096)).toBe(1);
    expect(screenshotScale(0, 100, 100, 4096)).toBe(1);
  });
});

describe('camera preset keys', () => {
  it('each preset has its own digit 4–9, clear of the 1–3 view keys, and maps back', () => {
    const keys = CAMERA_PRESETS.map((p) => CAMERA_PRESET_KEYS[p]);
    expect(new Set(keys).size).toBe(CAMERA_PRESETS.length);
    for (const p of CAMERA_PRESETS) {
      expect(CAMERA_PRESET_KEYS[p]).toMatch(/^[4-9]$/);
      expect(presetForKey(CAMERA_PRESET_KEYS[p])).toBe(p);
    }
    for (const k of ['0', '1', '2', '3', 'f', 'F', 't', '', 'Numpad5']) expect(presetForKey(k)).toBeNull();
  });
});
