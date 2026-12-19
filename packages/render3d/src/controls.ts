/**
 * Walkthrough controls (pure): the user's walk settings, the walker parameters they give, mouse
 * look and the on-screen joystick. The viewport applies them; nothing here touches the DOM.
 */
import { DEFAULT_WALK, type WalkParams } from './walk.js';

export type Tristate = 'auto' | 'on' | 'off';

export interface WalkSettings {
  /** eye above the floor, mm (a standing adult 1,600; seated or a child lower) */
  eyeMm: number;
  /** walking speed, metres per second */
  speedMps: number;
  /** vertical field of view in walk and fly, degrees */
  fovDeg: number;
  /** multiplier on mouse and touch look */
  lookSensitivity: number;
  /** moving the mouse up looks down */
  invertY: boolean;
  /** 'auto' follows the system's prefers-reduced-motion */
  reducedMotion: Tristate;
  /** on-screen joystick: 'auto' shows it on touch screens */
  touch: Tristate;
}

export const DEFAULT_WALK_SETTINGS: Readonly<WalkSettings> = Object.freeze({
  eyeMm: DEFAULT_WALK.eyeMm,
  speedMps: DEFAULT_WALK.speed / 1000,
  fovDeg: 60,
  lookSensitivity: 1,
  invertY: false,
  reducedMotion: 'auto',
  touch: 'auto',
});

export const WALK_LIMITS = Object.freeze({
  eyeMm: [1000, 2000] as const,
  speedMps: [0.3, 3] as const,
  fovDeg: [40, 100] as const,
  lookSensitivity: [0.2, 3] as const,
});

/** Head above the eye (the body height used for headroom is eye + this). */
export const HEAD_ABOVE_EYE_MM = DEFAULT_WALK.heightMm - DEFAULT_WALK.eyeMm;
/** Reduced motion: walking speed cap (m/s), no running, gentler starts and stops. */
export const REDUCED_MOTION_MAX_SPEED_MPS = 1;
export const REDUCED_MOTION_ACCEL = 4;
/** Look: radians per pixel at sensitivity 1. */
export const LOOK_RAD_PER_PX = 0.004;
export const PITCH_LIMIT_RAD = 1.4;

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, d: number, lim: readonly [number, number]) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lim) : d;
const tri = (v: unknown, d: Tristate): Tristate => (v === 'auto' || v === 'on' || v === 'off' ? v : d);

/** Settings from storage or the UI: unknown keys dropped, numbers clamped, bad values defaulted. */
export function normaliseWalkSettings(raw: unknown): WalkSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_WALK_SETTINGS;
  return {
    eyeMm: num(r.eyeMm, d.eyeMm, WALK_LIMITS.eyeMm),
    speedMps: num(r.speedMps, d.speedMps, WALK_LIMITS.speedMps),
    fovDeg: num(r.fovDeg, d.fovDeg, WALK_LIMITS.fovDeg),
    lookSensitivity: num(r.lookSensitivity, d.lookSensitivity, WALK_LIMITS.lookSensitivity),
    invertY: typeof r.invertY === 'boolean' ? r.invertY : d.invertY,
    reducedMotion: tri(r.reducedMotion, d.reducedMotion),
    touch: tri(r.touch, d.touch),
  };
}

/** Resolve a tristate against what the system reports. */
export const resolve = (t: Tristate, system: boolean) => (t === 'auto' ? system : t === 'on');

/** Walker parameters for the settings. */
export function walkParamsFor(s: WalkSettings, reducedMotion: boolean, base: WalkParams = DEFAULT_WALK): WalkParams {
  const speed = (reducedMotion ? Math.min(s.speedMps, REDUCED_MOTION_MAX_SPEED_MPS) : s.speedMps) * 1000;
  return {
    ...base,
    eyeMm: s.eyeMm,
    heightMm: s.eyeMm + HEAD_ABOVE_EYE_MM,
    speed,
    runFactor: reducedMotion ? 1 : base.runFactor,
    accel: reducedMotion ? REDUCED_MOTION_ACCEL : base.accel,
  };
}

/** New yaw and pitch after a look movement of (dx, dy) pixels (or pointer-lock movement units). */
export function applyLook(
  yaw: number,
  pitch: number,
  dxPx: number,
  dyPx: number,
  s: Pick<WalkSettings, 'lookSensitivity' | 'invertY'>,
  limit = PITCH_LIMIT_RAD,
): { yaw: number; pitch: number } {
  const k = LOOK_RAD_PER_PX * s.lookSensitivity;
  const dy = s.invertY ? -dyPx : dyPx;
  return { yaw: yaw - dxPx * k, pitch: Math.max(-limit, Math.min(limit, pitch - dy * k)) };
}

/** Fly mode may look straight down (overhead views) or up; walking keeps the 80° limit. */
export const FLY_PITCH_LIMIT_RAD = Math.PI / 2 - 0.01;
/** Fly easing rate (1/s): the speed reaches 63 % of the keys' target in 1/rate seconds. */
export const FLY_EASE_RATE = 8;
export const FLY_EASE_RATE_REDUCED = 3;
/** Fly speed multiplier set with the mouse wheel. */
export const FLY_SPEED_MUL = Object.freeze({ min: 0.1, max: 10, step: 1.25 });
export type Vec3 = readonly [number, number, number];

/**
 * Smoothed flight: the velocity eases toward the target velocity (from the keys) instead of
 * jumping to it, so starts and stops glide. Below 1 mm/s a component is zero (the loop can stop).
 */
export function flyEase(v: Vec3, target: Vec3, dt: number, rate = FLY_EASE_RATE): [number, number, number] {
  const a = 1 - Math.exp(-rate * Math.max(0, dt));
  const out = v.map((x, i) => {
    const n = x + (target[i]! - x) * a;
    return Math.abs(n) < 1e-3 && target[i] === 0 ? 0 : n;
  });
  return [out[0]!, out[1]!, out[2]!];
}

/**
 * The fly target velocity (m/s, world x y z) from movement input: forward follows the view,
 * pitch included (look down and fly forward to descend), strafe stays level, up is world up.
 */
export function flyTarget(input: { forward: number; strafe: number; up: number }, yaw: number, pitch: number, speed: number): [number, number, number] {
  const cp = Math.cos(pitch);
  const fx = -Math.sin(yaw) * cp;
  const fy = Math.sin(pitch);
  const fz = -Math.cos(yaw) * cp;
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  let x = fx * input.forward + rx * input.strafe;
  let y = fy * input.forward + input.up;
  let z = fz * input.forward + rz * input.strafe;
  const n = Math.hypot(x, y, z);
  if (n > 1) {
    x /= n;
    y /= n;
    z /= n;
  }
  return [x * speed, y * speed, z * speed];
}

/**
 * On-screen joystick: the thumb's offset (dx right, dy down, px) from the centre of a stick of
 * `radius` px gives forward and strafe in −1…1. A dead zone keeps a resting thumb still; past it,
 * the input rises linearly to full at the rim and is capped there.
 */
export function stickInput(
  dx: number,
  dy: number,
  radius: number,
  deadZone = 0.15,
): { forward: number; strafe: number } {
  if (!(radius > 0)) return { forward: 0, strafe: 0 };
  const m = Math.hypot(dx, dy) / radius;
  if (m <= deadZone) return { forward: 0, strafe: 0 };
  const mag = Math.min(1, (m - deadZone) / (1 - deadZone));
  const ux = dx / radius / m;
  const uy = dy / radius / m;
  const z = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);
  return { forward: z(-uy * mag), strafe: z(ux * mag) };
}
