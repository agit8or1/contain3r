/** Walkthrough controls: settings, walker parameters, mouse look and the on-screen joystick. */
import { describe, expect, it } from 'vitest';
import {
  CollisionWorld,
  DEFAULT_WALK,
  DEFAULT_WALK_SETTINGS,
  HEAD_ABOVE_EYE_MM,
  PITCH_LIMIT_RAD,
  REDUCED_MOTION_MAX_SPEED_MPS,
  WALK_LIMITS,
  applyLook,
  blockedAt,
  normaliseWalkSettings,
  partCollider,
  resolve,
  stickInput,
  walkParamsFor,
  walkStep,
} from '../src/index.js';

describe('walk settings', () => {
  it('defaults match the walker defaults (eye 1.6 m, 1.4 m/s)', () => {
    const p = walkParamsFor(DEFAULT_WALK_SETTINGS, false);
    expect(p).toEqual(DEFAULT_WALK);
  });

  it('normalises stored values: clamps numbers, drops junk, defaults bad types', () => {
    expect(normaliseWalkSettings(null)).toEqual(DEFAULT_WALK_SETTINGS);
    expect(normaliseWalkSettings('x')).toEqual(DEFAULT_WALK_SETTINGS);
    const s = normaliseWalkSettings({
      eyeMm: 99999,
      speedMps: -4,
      fovDeg: Number.NaN,
      lookSensitivity: '2',
      invertY: 1,
      reducedMotion: 'on',
      touch: 'sometimes',
      extra: true,
    });
    expect(s).toEqual({
      ...DEFAULT_WALK_SETTINGS,
      eyeMm: WALK_LIMITS.eyeMm[1],
      speedMps: WALK_LIMITS.speedMps[0],
      reducedMotion: 'on',
    });
    expect(Object.keys(s)).not.toContain('extra');
  });

  it('auto follows the system, on and off override it', () => {
    expect(resolve('auto', true)).toBe(true);
    expect(resolve('auto', false)).toBe(false);
    expect(resolve('on', false)).toBe(true);
    expect(resolve('off', true)).toBe(false);
  });

  it('eye height sets the body height used for headroom', () => {
    const low = walkParamsFor({ ...DEFAULT_WALK_SETTINGS, eyeMm: 1100 }, false);
    expect(low.eyeMm).toBe(1100);
    expect(low.heightMm).toBe(1100 + HEAD_ABOVE_EYE_MM);
    // a beam from 1.4 m to 2.4 m: the seated-height walker passes under it, the standing one does not
    const w = new CollisionWorld();
    w.set('beam', [
      partCollider(
        'beam',
        { bucket: 'wall', cx: 0, cz: 0, y0: 1400, sx: 4000, sy: 1000, sz: 300, rotY: 0, color: 0 } as never,
        0,
      ),
    ]);
    expect(blockedAt(w, 0, 0, 0, low)).toBeNull();
    expect(blockedAt(w, 0, 0, 0, DEFAULT_WALK)).not.toBeNull();
  });

  it('speed sets the walking pace; reduced motion caps it, removes running and eases starts', () => {
    const fast = walkParamsFor({ ...DEFAULT_WALK_SETTINGS, speedMps: 2.5 }, false);
    expect(fast.speed).toBe(2500);
    const calm = walkParamsFor({ ...DEFAULT_WALK_SETTINGS, speedMps: 2.5 }, true);
    expect(calm.speed).toBe(REDUCED_MOTION_MAX_SPEED_MPS * 1000);
    expect(calm.runFactor).toBe(1);
    expect(calm.accel).toBeLessThan(DEFAULT_WALK.accel);
    // on open ground, 4 s of walking with Shift held covers about speed × time
    const w = new CollisionWorld();
    const go = (p: typeof fast) => {
      let s = { x: 0, z: 0, feet: 0, vx: 0, vz: 0, vy: 0, grounded: true };
      for (let i = 0; i < 240; i++) s = walkStep(w, s, { forward: 1, strafe: 0, run: true, yaw: 0 }, 1 / 60, p);
      return -s.z;
    };
    expect(go(calm)).toBeGreaterThan(3000);
    expect(go(calm)).toBeLessThan(4000);
    expect(go(fast)).toBeGreaterThan(4 * 2500 * fast.runFactor * 0.9);
  });
});

describe('mouse look', () => {
  it('turns by sensitivity, inverts on request and clamps the pitch', () => {
    const a = applyLook(0, 0, 100, 0, { lookSensitivity: 1, invertY: false });
    const b = applyLook(0, 0, 100, 0, { lookSensitivity: 2, invertY: false });
    expect(b.yaw).toBeCloseTo(2 * a.yaw, 9);
    expect(a.yaw).toBeLessThan(0); // moving right turns right
    const up = applyLook(0, 0, 0, -50, { lookSensitivity: 1, invertY: false });
    expect(up.pitch).toBeGreaterThan(0); // moving up looks up
    expect(applyLook(0, 0, 0, -50, { lookSensitivity: 1, invertY: true }).pitch).toBeCloseTo(-up.pitch, 9);
    expect(applyLook(0, 0, 0, -1e6, { lookSensitivity: 3, invertY: false }).pitch).toBe(PITCH_LIMIT_RAD);
    expect(applyLook(0, 0, 0, 1e6, { lookSensitivity: 3, invertY: false }).pitch).toBe(-PITCH_LIMIT_RAD);
  });
});

describe('joystick', () => {
  it('rests in the dead zone, points where the thumb is and is capped at the rim', () => {
    expect(stickInput(5, 5, 60)).toEqual({ forward: 0, strafe: 0 });
    expect(stickInput(0, 0, 0)).toEqual({ forward: 0, strafe: 0 });
    const up = stickInput(0, -60, 60);
    expect(up.forward).toBeCloseTo(1, 9);
    expect(up.strafe).toBe(0);
    const right = stickInput(200, 0, 60);
    expect(right).toEqual({ forward: 0, strafe: 1 });
    const half = stickInput(0, 60 * (0.15 + 0.85 / 2), 60);
    expect(half.forward).toBeCloseTo(-0.5, 9);
    const diag = stickInput(60, -60, 60);
    expect(Math.hypot(diag.forward, diag.strafe)).toBeCloseTo(1, 9);
    expect(diag.forward).toBeCloseTo(diag.strafe, 9);
  });
});
