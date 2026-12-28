/**
 * Camera presets and transitions (realistic-renderer directive §11). Pure: positions in metres in
 * scene space (x east, y up, z = plan y, so north is −z). The viewport animates between views.
 */

export type CameraPreset = 'iso' | 'top' | 'front' | 'back' | 'left' | 'right';
export const CAMERA_PRESETS: readonly CameraPreset[] = ['iso', 'top', 'front', 'back', 'left', 'right'];
export const CAMERA_PRESET_LABELS: Readonly<Record<CameraPreset, string>> = {
  iso: '3D',
  top: 'Top',
  front: 'Front (south)',
  back: 'Back (north)',
  left: 'Left (west)',
  right: 'Right (east)',
};

/**
 * Keyboard shortcuts for the presets (§11): 1–3 already switch plan / 3D / split, so the views
 * take the next six digits, on the main row and the number pad alike.
 */
export const CAMERA_PRESET_KEYS: Readonly<Record<CameraPreset, string>> = {
  iso: '4',
  top: '5',
  front: '6',
  back: '7',
  left: '8',
  right: '9',
};

/** The preset a key press asks for, or null. `key` is KeyboardEvent.key. */
export function presetForKey(key: string): CameraPreset | null {
  for (const p of CAMERA_PRESETS) if (CAMERA_PRESET_KEYS[p] === key) return p;
  return null;
}

export type V3 = [number, number, number];
export interface BoxM {
  min: V3;
  max: V3;
}
export interface CameraView {
  position: V3;
  target: V3;
  /** camera up; the top view keeps north up */
  up: V3;
}

/** Direction from the target to the camera for each preset (unit length). */
const DIRS: Readonly<Record<CameraPreset, V3>> = {
  iso: norm([0.55, 0.62, 0.9]),
  top: [0, 1, 0],
  front: norm([0, 0.12, 1]),
  back: norm([0, 0.12, -1]),
  left: norm([-1, 0.12, 0]),
  right: norm([1, 0.12, 0]),
};

function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * The view of a preset that frames the box: the camera on the preset's direction, far enough for
 * the box's bounding sphere to fit the narrower of the vertical and horizontal fields of view,
 * with a margin. Orthographic cameras use `frameHeight` to size their frustum.
 */
export function presetView(preset: CameraPreset, box: BoxM, fovDeg: number, aspect: number, margin = 1.12): CameraView & { distance: number; frameHeight: number } {
  const c: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const r = Math.max(1, Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) / 2);
  const vHalf = (Math.max(10, Math.min(120, fovDeg)) * Math.PI) / 360;
  const hHalf = Math.atan(Math.tan(vHalf) * Math.max(0.2, aspect));
  const distance = (r * margin) / Math.sin(Math.min(vHalf, hHalf));
  const d = DIRS[preset];
  return {
    position: [c[0] + d[0] * distance, c[1] + d[1] * distance, c[2] + d[2] * distance],
    target: c,
    up: preset === 'top' ? [0, 0, -1] : [0, 1, 0],
    distance,
    frameHeight: (2 * r * margin) / Math.min(1, Math.max(0.2, aspect)),
  };
}

/** Smooth start and stop (smootherstep), 0…1 → 0…1. */
export const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (6 * x - 15) + 10);
};

/**
 * A view between two views. The camera keeps its distance from the target on the way (orbits
 * rather than cutting through the model), interpolating direction and distance.
 */
export function lerpView(a: CameraView, b: CameraView, t: number): CameraView {
  const k = ease(t);
  const mix = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  const target = mix(a.target, b.target);
  const off = (v: CameraView): V3 => [v.position[0] - v.target[0], v.position[1] - v.target[1], v.position[2] - v.target[2]];
  const oa = off(a);
  const ob = off(b);
  const la = Math.hypot(...oa) || 1e-6;
  const lb = Math.hypot(...ob) || 1e-6;
  let dir = norm(mix(norm(oa), norm(ob)));
  // opposite directions: go over the top instead of through the target
  if (Math.hypot(...mix(norm(oa), norm(ob))) < 1e-3) dir = norm([0, 1, 0]);
  const len = la + (lb - la) * k;
  return { target, position: [target[0] + dir[0] * len, target[1] + dir[1] * len, target[2] + dir[2] * len], up: k < 0.5 ? a.up : b.up };
}

/** Transition length: short for small moves, none with reduced motion. */
export function transitionMs(a: CameraView, b: CameraView, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const moved = Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1], a.position[2] - b.position[2]);
  return moved < 0.01 ? 0 : Math.round(Math.min(900, 350 + moved * 8));
}

/** Largest screenshot scale the GPU allows for a viewport (whole steps, 1…4). */
export function screenshotScale(want: number, widthPx: number, heightPx: number, maxSizePx: number): number {
  let s = Math.max(1, Math.min(4, Math.floor(want)));
  while (s > 1 && (widthPx * s > maxSizePx || heightPx * s > maxSizePx)) s--;
  return s;
}

/**
 * A view from any direction that fills the frame with the box: aimed so its picture is centred, from
 * the nearest distance at which all eight corners are inside, `fill` of the way to the edges. For still pictures (build plans).
 */
/**
 * The shape (width over height) of a picture that a box seen from a direction fills both ways, within what fits on
 * a page.
 */
export function framedShape(dir: V3, box: BoxM, fovDeg: number, least = 0.6, most = 2.4): number {
  let shape = 1.6;
  for (let i = 0; i < 6; i++) {
    const v = framedView(dir, box, fovDeg, shape, 1);
    const d = norm([v.position[0] - v.target[0], v.position[1] - v.target[1], v.position[2] - v.target[2]]);
    const down = Math.hypot(d[0], d[2]) < 1e-6;
    const right: V3 = down ? [1, 0, 0] : norm([d[2], 0, -d[0]]);
    const up: V3 = down ? [0, 0, -1] : [d[1] * right[2] - d[2] * right[1], d[2] * right[0] - d[0] * right[2], d[0] * right[1] - d[1] * right[0]];
    const seen = (axis: V3) => {
      const a = [box.min[0], box.max[0]].flatMap((x) => [box.min[1], box.max[1]].flatMap((y) => [box.min[2], box.max[2]].map((z) => {
        const q: V3 = [x - v.position[0], y - v.position[1], z - v.position[2]];
        return (q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2]) / -(q[0] * d[0] + q[1] * d[1] + q[2] * d[2]);
      })));
      return Math.max(...a) - Math.min(...a);
    };
    shape = Math.min(most, Math.max(least, seen(right) / Math.max(1e-6, seen(up))));
  }
  return shape;
}
export function framedView(dir: V3, box: BoxM, fovDeg: number, aspect: number, fill = 0.94): CameraView {
  const d = norm(dir);
  const c: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const down = Math.hypot(d[0], d[2]) < 1e-6;
  // right and up of the picture; straight down keeps north up
  const right: V3 = down ? [1, 0, 0] : norm([d[2], 0, -d[0]]);
  const up: V3 = [d[1] * right[2] - d[2] * right[1], d[2] * right[0] - d[0] * right[2], d[0] * right[1] - d[1] * right[0]];
  const tv = Math.tan((fovDeg * Math.PI) / 360) * fill;
  const th = tv * aspect;
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const corners = [box.min[0], box.max[0]].flatMap((x) => [box.min[1], box.max[1]].flatMap((y) => [box.min[2], box.max[2]].map((z): V3 => [x, y, z])));
  const rel = (p: V3): V3 => [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  let dist = 1;
  const fit = () => {
    dist = Math.max(1, ...corners.map(rel).map((q) => dot(q, d) + Math.max(Math.abs(dot(q, right)) / th, Math.abs(dot(q, up)) / tv)));
  };
  fit();
  // the near corners spread out in perspective: move the aim until the picture is centred, and close in
  for (let i = 0; i < 24; i++) {
    const seen = (axis: V3) => {
      const a = corners.map(rel).map((q) => dot(q, axis) / (dist - dot(q, d)));
      return ((Math.min(...a) + Math.max(...a)) / 2) * dist;
    };
    const [r, u] = [seen(right), seen(up)];
    for (let k = 0; k < 3; k++) c[k]! += right[k]! * r + up[k]! * u;
    fit();
  }
  return { position: [c[0] + d[0] * dist, c[1] + d[1] * dist, c[2] + d[2] * dist], target: c, up: down ? [0, 0, -1] : [0, 1, 0] };
}
