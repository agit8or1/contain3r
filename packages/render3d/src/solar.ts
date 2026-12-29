/**
 * Where the sun stands for a place, a date and a time on the clock (graphics overhaul, phase 3). The formulas
 * are those of the solar calculator of NOAA (after Meeus, Astronomical Algorithms), good to a small part of a
 * degree for the years 1901 to 2099: far finer than a drawing needs. What stands around the home, hills and
 * the weather are not in it. Pure.
 */
const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const tan = (deg: number) => Math.tan(deg * RAD);
const turn = (deg: number) => ((deg % 360) + 360) % 360;
const arc = (v: number) => Math.max(-1, Math.min(1, v));

export interface SunPlace {
  /** degrees, north positive */
  latitudeDeg: number;
  /** degrees, east positive */
  longitudeDeg: number;
  /** the clock, hours ahead of UTC; summer time counts (Eastern: -5, in summer -4) */
  utcOffsetH: number;
  /** YYYY-MM-DD */
  date: string;
}

/** A date that exists, from 1901 to 2099, as YYYY-MM-DD. */
export function isSunDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v && t.getUTCFullYear() >= 1901 && t.getUTCFullYear() <= 2099;
}

/** Declination (degrees) and equation of time (minutes) at an hour of the clock. */
function sunAt(p: SunPlace, hour: number): { declination: number; equation: number } {
  const julian = Date.parse(`${p.date}T00:00:00Z`) / 86_400_000 + 2_440_587.5 + (hour - p.utcOffsetH) / 24;
  const t = (julian - 2_451_545) / 36_525;
  const L = turn(280.46646 + t * (36_000.76983 + t * 0.0003032));
  const M = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre = sin(M) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sin(2 * M) * (0.019993 - 0.000101 * t) + sin(3 * M) * 0.000289;
  const node = 125.04 - 1934.136 * t;
  const longitude = L + centre - 0.00569 - 0.00478 * sin(node);
  const tilt = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(node);
  const y = tan(tilt / 2) ** 2;
  const equation = (4 / RAD) * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));
  return { declination: Math.asin(arc(sin(tilt) * sin(longitude))) / RAD, equation };
}

/** The middle of the sun at an hour of the clock (0 to 24): degrees above the horizon without refraction, and clockwise from true north. */
export function solarPosition(p: SunPlace, hour: number): { elevationDeg: number; azimuthDeg: number } {
  const { declination, equation } = sunAt(p, hour);
  const h = 15 * (hour - p.utcOffsetH) + p.longitudeDeg + equation / 4 - 180;
  const up = sin(p.latitudeDeg) * sin(declination) + cos(p.latitudeDeg) * cos(declination) * cos(h);
  const east = -cos(declination) * sin(h);
  const north = cos(p.latitudeDeg) * sin(declination) - sin(p.latitudeDeg) * cos(declination) * cos(h);
  return { elevationDeg: Math.asin(arc(up)) / RAD, azimuthDeg: turn(Math.atan2(east, north) / RAD) };
}

export interface SunDay {
  /** hours of the clock; under 0 or over 24 where the clock is far from the sun */
  noon: number;
  rise: number | null;
  set: number | null;
  /** without rise and set: the sun stays up all day, or down */
  always: 'up' | 'down' | null;
}
/** Sunrise, highest sun and sunset over a flat horizon, with the usual 0.833° for refraction and the sun's radius. */
export function solarDay(p: SunPlace): SunDay {
  const noonFor = (hour: number) => 12 - (p.longitudeDeg + sunAt(p, hour).equation / 4) / 15 + p.utcOffsetH;
  const noon = noonFor(noonFor(12));
  /** cosine of the hour angle at the horizon, with the declination of an hour */
  const edge = (hour: number) => {
    const { declination } = sunAt(p, hour);
    return (sin(-0.833) - sin(p.latitudeDeg) * sin(declination)) / (cos(p.latitudeDeg) * cos(declination));
  };
  const at = (side: 1 | -1): number | null => {
    let hour = noon;
    for (let i = 0; i < 4; i++) {
      const c = edge(hour);
      if (!(Math.abs(c) <= 1)) return null;
      hour = noonFor(hour) + (side * Math.acos(c)) / RAD / 15;
    }
    return hour;
  };
  const [rise, set] = [at(-1), at(1)];
  if (rise === null || set === null) return { noon, rise: null, set: null, always: solarPosition(p, noon).elevationDeg > -0.833 ? 'up' : 'down' };
  return { noon, rise, set, always: null };
}
