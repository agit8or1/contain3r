/**
 * The same home turned and mirrored on its lot (cost directive, section 51): how much glass and door looks at the low sun
 * of morning and afternoon. Geometry only: no weather, no trees and no shade of its own roofs, which the shade check has.
 */
import type { Design } from '@contain3r/model/v4';
import { loadInputs } from './hvac.js';

export const COMPASS = ['north', 'east', 'south', 'west'] as const;
export type Compass = (typeof COMPASS)[number];
export interface Turning {
  /** where the top of the plan faces, clockwise from true north */
  facingDeg: number;
  /** turned from the way it stands, or from the top of the plan facing north where that is not entered */
  turnDeg: number;
  mirrored: boolean;
  sf: Record<Compass, number>;
  /** east and west together: the sun that comes in under a roof */
  lowSunSf: number;
}
export interface Turnings { known: boolean; now: Turning; all: Turning[] }
/** Every eighth of a turn, as drawn and mirrored left to right; least low sun first. Null without windows outdoors. */
export function turnings(d: Design): Turnings | null {
  const sides = { North: 0, East: 0, South: 0, West: 0 };
  for (const r of loadInputs(d)) for (const k of Object.keys(sides) as (keyof typeof sides)[]) sides[k] += r.outsideOpenings[k] / 92903.04;
  if (!Object.values(sides).some((v) => v > 0)) return null;
  const at = d.conditions?.facingDeg?.value;
  const base = typeof at === 'number' ? at : 0;
  const look = (turnDeg: number, mirrored: boolean): Turning => {
    const facingDeg = (base + turnDeg) % 360;
    const sf: Record<Compass, number> = { north: 0, east: 0, south: 0, west: 0 };
    for (const [k, deg] of [['North', 0], ['East', mirrored ? 270 : 90], ['South', 180], ['West', mirrored ? 90 : 270]] as const) {
      // a side between two directions looks at both, by half at 45°
      const a = ((facingDeg + deg) % 360) / 90;
      const i = Math.floor(a);
      sf[COMPASS[i % 4]!] += sides[k] * (1 - (a - i));
      sf[COMPASS[(i + 1) % 4]!] += sides[k] * (a - i);
    }
    return { facingDeg, turnDeg, mirrored, sf, lowSunSf: sf.east + sf.west };
  };
  const all = [false, true].flatMap((m) => Array.from({ length: 8 }, (_, i) => look(i * 45, m)));
  const r = (v: number) => Math.round(v * 10);
  return { known: typeof at === 'number', now: all[0]!, all: [...all].sort((a, b) => r(a.lowSunSf) - r(b.lowSunSf) || r(a.sf.west) - r(b.sf.west) || Number(a.mirrored) - Number(b.mirrored) || a.turnDeg - b.turnDeg) };
}
export const turnName = (t: Turning): string => `${t.turnDeg ? `turned ${t.turnDeg}° clockwise` : 'not turned'}${t.mirrored ? ', mirrored' : ''}`;
