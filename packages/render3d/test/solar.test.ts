/** Sun by place, date and clock; lighter drawing while the camera moves (graphics overhaul, phase 3). */
import { describe, expect, it } from 'vitest';
import { DEFAULT_RENDER, MOTION_START, environmentFor, isSunDate, motionAfter, normaliseRenderSettings, northFromFacing, solarDay, solarPosition, sunOf, type MotionState, type SunPlace } from '../src/index.js';

const place = (latitudeDeg: number, longitudeDeg: number, utcOffsetH: number, date: string): SunPlace => ({ latitudeDeg, longitudeDeg, utcOffsetH, date });
const h = (hour: number, minute: number) => hour + minute / 60;

describe('the sun of a place', () => {
  it('rises and sets when almanacs say, within two minutes', () => {
    for (const [p, rise, set] of [
      [place(40.7128, -74.006, -5, '2024-12-21'), h(7, 16), h(16, 31)], // New York
      [place(51.5074, -0.1278, 1, '2024-06-21'), h(4, 43), h(21, 21)], // London, summer time
      [place(-33.8688, 151.2093, 11, '2024-12-21'), h(5, 41), h(20, 5)], // Sydney, summer time
    ] as const) {
      const d = solarDay(p);
      expect(Math.abs(d.rise! - rise) * 60, p.date).toBeLessThan(2);
      expect(Math.abs(d.set! - set) * 60, p.date).toBeLessThan(2);
    }
  });
  it('stands 90° less the latitude high at noon of an equinox, 23.4° more or less at the solstices', () => {
    for (const [date, more] of [['2027-06-21', 23.44], ['2027-12-22', -23.44]] as const) {
      const p = place(30, 0, 0, date);
      const s = solarPosition(p, solarDay(p).noon);
      expect(s.elevationDeg).toBeCloseTo(60 + more, 1);
      expect(s.azimuthDeg).toBeCloseTo(180, 0);
    }
    const p = place(30, 0, 0, '2027-03-20');
    expect(Math.abs(solarPosition(p, solarDay(p).noon).elevationDeg - 60)).toBeLessThan(0.3);
  });
  it('is ahead of the clock by 16 minutes in early November and behind by 14 in February', () => {
    expect((12 - solarDay(place(0, 0, 0, '2027-11-03')).noon) * 60).toBeCloseTo(16.4, 0);
    expect((12 - solarDay(place(0, 0, 0, '2027-02-11')).noon) * 60).toBeCloseTo(-14.2, 0);
  });
  it('stands in the north at noon south of the tropics; east in the morning, west in the evening', () => {
    const p = place(-40, 0, 0, '2027-06-21');
    const noon = solarPosition(p, 12).azimuthDeg;
    expect(Math.min(noon, 360 - noon)).toBeLessThan(5);
    expect(solarPosition(p, 9).azimuthDeg).toBeLessThan(90);
    expect(solarPosition(p, 15).azimuthDeg).toBeGreaterThan(270);
  });
  it('does not set in a polar summer, does not rise in a polar winter, and the poles give numbers', () => {
    expect(solarDay(place(75, 20, 1, '2027-06-21'))).toMatchObject({ rise: null, set: null, always: 'up' });
    expect(solarDay(place(75, 20, 1, '2027-12-21'))).toMatchObject({ rise: null, set: null, always: 'down' });
    for (const lat of [-90, 90]) expect(Number.isFinite(solarPosition(place(lat, 0, 0, '2027-03-20'), 12).elevationDeg)).toBe(true);
  });
  it('takes only dates that exist', () => {
    expect(['2028-02-29', '1901-01-01', '2099-12-31'].every(isSunDate)).toBe(true);
    for (const v of ['2027-02-29', '2027-13-01', '1900-12-31', '27-01-01', '', null, 5]) expect(isSunDate(v), String(v)).toBe(false);
  });
});

describe('the sun in the settings', () => {
  const at = { ...DEFAULT_RENDER, sun: 'place' as const, sunKelvin: 0, environment: 'auto' as const, sunLatitudeDeg: 40, sunLongitudeDeg: -75, sunUtcOffsetH: -5, sunDate: '2027-06-21' };
  it('survives saving; damaged values become valid ones; older settings keep their light', () => {
    expect(normaliseRenderSettings(JSON.parse(JSON.stringify(at)))).toEqual(at);
    expect(normaliseRenderSettings({ ...at, sunDate: '2027-02-31', sunLatitudeDeg: 200, sunClock: 'x' })).toMatchObject({ sunDate: DEFAULT_RENDER.sunDate, sunLatitudeDeg: 90, sunClock: DEFAULT_RENDER.sunClock });
    const old: Record<string, unknown> = { ...DEFAULT_RENDER };
    for (const k of ['sunLatitudeDeg', 'sunLongitudeDeg', 'sunUtcOffsetH', 'sunDate', 'sunClock', 'lighterMoving']) delete old[k];
    expect(normaliseRenderSettings(old)).toEqual(DEFAULT_RENDER);
  });
  it('gives no light and an evening sky once it is down', () => {
    expect(sunOf({ ...at, sunClock: 12 }).intensity).toBeGreaterThan(1);
    expect(sunOf({ ...at, sunClock: 23 }).intensity).toBe(0);
    expect([environmentFor({ ...at, sunClock: 12 }), environmentFor({ ...at, sunClock: 23 })]).toEqual(['day', 'dusk']);
  });
  it('turns with the plan: where its top faces east, the noon sun in the south is at its right', () => {
    const up = sunOf({ ...at, sunClock: 12 }).dir;
    expect(up[2]).toBeGreaterThan(0.2); // south is down the plan
    const east = sunOf({ ...at, sunClock: 12, northDeg: northFromFacing(90) }).dir;
    expect(east[0]).toBeGreaterThan(0.2);
    expect([northFromFacing(0), northFromFacing(90), northFromFacing(359.6)]).toEqual([0, 270, 0]);
  });
});

describe('while the camera moves', () => {
  const run = (ms: readonly number[], from: MotionState = MOTION_START) => ms.reduce(motionAfter, from);
  it('leaves everything on where frames are quick, or slow only now and then', () => {
    expect(run(Array(100).fill(16.7)).level).toBe(0);
    expect(run(Array(40).fill([60, 60, 16]).flat()).level).toBe(0);
  });
  it('goes one step down after three slow frames in a row, two at most, and stays there', () => {
    expect([2, 3, 5, 6, 50].map((n) => run(Array(n).fill(60)).level)).toEqual([0, 1, 1, 2, 2]);
    expect(run(Array(50).fill(10), run(Array(3).fill(60))).level).toBe(1);
  });
});
