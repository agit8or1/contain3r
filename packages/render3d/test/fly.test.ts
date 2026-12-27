/** Fly mode: smoothed velocity, view-following forward, straight-down look (owner request 2026-12-18). */
import { describe, expect, it } from 'vitest';
import { FLY_EASE_RATE, FLY_PITCH_LIMIT_RAD, PITCH_LIMIT_RAD, applyLook, flyEase, flyTarget } from '../src/index.js';

const S = { lookSensitivity: 1, invertY: false };

describe('fly controls', () => {
  it('forward follows the view, pitch included: looking straight down flies straight down', () => {
    const [x, y, z] = flyTarget({ forward: 1, strafe: 0, up: 0 }, 0, -Math.PI / 2, 2);
    expect(Math.abs(x)).toBeLessThan(1e-9);
    expect(y).toBeCloseTo(-2, 9);
    expect(Math.abs(z)).toBeLessThan(1e-9);
  });
  it('level forward at yaw 0 is −z; strafe right is +x; diagonal input is not faster', () => {
    const f = flyTarget({ forward: 1, strafe: 0, up: 0 }, 0, 0, 1);
    expect(f[0]).toBeCloseTo(0, 9);
    expect(f[1]).toBeCloseTo(0, 9);
    expect(f[2]).toBeCloseTo(-1, 9);
    const r = flyTarget({ forward: 0, strafe: 1, up: 0 }, 0, 0, 1);
    expect(r[0]).toBeCloseTo(1, 9);
    const d = flyTarget({ forward: 1, strafe: 1, up: 1 }, 0.7, 0.2, 3);
    expect(Math.hypot(...d)).toBeCloseTo(3, 9);
  });
  it('eases toward the target and stops cleanly', () => {
    let v: [number, number, number] = [0, 0, 0];
    v = flyEase(v, [0, 0, -2], 1 / FLY_EASE_RATE, FLY_EASE_RATE);
    expect(v[2]).toBeCloseTo(-2 * (1 - Math.exp(-1)), 9);
    for (let i = 0; i < 200; i++) v = flyEase(v, [0, 0, 0], 1 / 60);
    expect(v).toEqual([0, 0, 0]);
    // never overshoots, whatever the frame time
    expect(flyEase([0, 0, 0], [1, 0, 0], 10)[0]).toBeLessThanOrEqual(1);
  });
  it('fly may look straight down; walking keeps its limit', () => {
    expect(applyLook(0, 0, 0, 1e6, S).pitch).toBe(-PITCH_LIMIT_RAD);
    expect(applyLook(0, 0, 0, 1e6, S, FLY_PITCH_LIMIT_RAD).pitch).toBe(-FLY_PITCH_LIMIT_RAD);
    expect(FLY_PITCH_LIMIT_RAD).toBeGreaterThan(1.55);
  });
});
