/** The register of crossings with what is settled for each, and what does not go together (cost directive, section 60). */
import type { CrossingEntry, Design } from '@contain3r/model/v4';
import { CROSSING_NEAR, CROSSING_SERVICES, passageRegister, type Crossing, type CrossingService } from './passage-register.js';

/** to the next 50 mm: a place that is a little off is the same place */
export const crossingSpot = (x: Crossing): string => (x.at ? `${x.containerId ?? '-'} ${x.side ?? x.through} ${x.fromWestMm === null ? '-' : Math.round(x.fromWestMm / 50)} ${x.fromNorthMm === null ? '-' : Math.round(x.fromNorthMm / 50)}` : 'open');
/** services that can go through one hole, if both trades agree; no other two can */
const TOGETHER: readonly (readonly [CrossingService, CrossingService])[] = [['lineset', 'condensate'], ['cold', 'hot'], ['outdoor', 'power']];
export const canShare = (a: CrossingService, b: CrossingService): boolean => a === b ? a !== 'drain' && a !== 'gas' && a !== 'exhaust' : TOGETHER.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const WET = new Set<CrossingService>(['cold', 'hot', 'drain', 'condensate']);
const whyNot = (a: CrossingService, b: CrossingService): string => {
  const has = (x: CrossingService) => a === x || b === x;
  if (has('gas')) return 'a gas pipe has a hole and a sleeve of its own';
  if ((has('power') || has('outdoor')) && (WET.has(a) || WET.has(b))) return 'cables and water do not share a hole';
  if (has('intake') && (has('exhaust') || has('drain'))) return 'outside air is not taken in beside what goes out';
  return 'each is closed in its own way';
};
export interface SettledCrossing { x: Crossing; entry: CrossingEntry; /** what does not fit */ problems: string[]; /** not entered yet */ open: string[] }
export interface CrossingBook { list: SettledCrossing[]; /** entries whose crossing the design no longer has */ gone: string[]; settled: number; problems: number }
export function crossingBook(d: Design, register: readonly Crossing[] = passageRegister(d)): CrossingBook {
  const entries = d.crossings ?? {};
  const list = register.map((x): SettledCrossing => {
    const entry = entries[x.id] ?? {};
    const problems: string[] = [];
    if (entry.holeIn !== undefined && x.pipeIn !== null && entry.holeIn <= x.pipeIn) problems.push(`the hole of ${entry.holeIn} in is no larger than the pipe of ${x.pipeIn} in`);
    if (entry.place !== undefined && entry.place !== crossingSpot(x)) problems.push('its place has changed since this was entered');
    if (entry.hole) for (const y of register) {
      if (y.id === x.id || entries[y.id]?.hole !== entry.hole) continue;
      if (!canShare(x.service, y.service)) problems.push(`not through one hole with ${y.mark} (${CROSSING_SERVICES[y.service].toLowerCase()}): ${whyNot(x.service, y.service)}`);
      else if (!x.at || !y.at || x.levelId !== y.levelId || x.containerId !== y.containerId || x.side !== y.side || Math.hypot(x.at.x - y.at.x, x.at.y - y.at.y) > CROSSING_NEAR.shareMm) problems.push(`${y.mark} has the same hole entered, and is in another place`);
    }
    const open = [entry.holeIn === undefined && 'size of the hole', !entry.sleeve && 'sleeve', !entry.water && 'water', !entry.air && 'air', !entry.rust && 'rust', !entry.fire && 'fire protection', (!entry.state || entry.state === 'open' || entry.state === 'planned') && 'the engineer’s word'].filter((s): s is string => !!s);
    return { x, entry, problems, open };
  });
  const here = new Set(register.map((x) => x.id));
  return { list, gone: Object.keys(entries).filter((k) => !here.has(k)), settled: list.filter((x) => !x.open.length && !x.problems.length).length, problems: list.filter((x) => x.problems.length).length };
}
