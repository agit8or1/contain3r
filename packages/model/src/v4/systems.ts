/**
 * Network and security, and solar, battery and backup power (directive of 2027-01-01, sections 49 and 59): what a person
 * enters from data sheets and from measuring. The program makes up none of it: what is absent is not known.
 */
export interface NetworkPlan {
  /** how far an access point was found or said to reach in the open, and behind one steel wall, mm */
  openMm?: number;
  behindSteelMm?: number;
  /** data sheet, or who measured it and how */
  source?: string;
  /** signal measured in a room, by the key of the room, dBm */
  readings?: Record<string, number>;
}
export const SOLAR_MOUNTS = {
  roof: { label: 'On the container roofs', needs: 'Whether the roofs carry the panels, their rails, snow beside them and wind that lifts them is for a structural engineer. Each fastening through a steel roof needs a detail that keeps rain out.' },
  canopy: { label: 'On a canopy of its own', needs: 'The canopy, its bracing against wind from below and its footings are designed by an engineer; it loads the containers only where it stands on them.' },
  ground: { label: 'On the ground', needs: 'Footings by the soil and the wind, a trench for the cables, and the distance to the lines of the lot.' },
} as const;
export type SolarMount = keyof typeof SOLAR_MOUNTS;
export interface PowerPlan {
  mount?: SolarMount;
  panels?: number;
  /** of one panel, from its data sheet */
  panelWatts?: number;
  panelWidthMm?: number;
  panelLengthMm?: number;
  /** what the battery gives back, from its data sheet, Wh */
  batteryWh?: number;
  generatorWatts?: number;
  source?: string;
  /** circuits to keep on when the grid is down, by name: what runs on each on average, watts; null: not known */
  critical?: Record<string, number | null>;
  /** what equipment takes by its data plate, W, by the id of what is drawn */
  ratings?: Record<string, number>;
  /** the service the utility or the electrician named, A */
  serviceAmps?: number;
}
/** ranges that keep slips of the pen out; they say nothing about a product */
export const SYSTEM_RANGES = {
  openMm: [1000, 200_000],
  behindSteelMm: [0, 200_000],
  panels: [1, 2000],
  panelWatts: [10, 2000],
  panelWidthMm: [200, 3000],
  panelLengthMm: [200, 4000],
  batteryWh: [100, 1_000_000],
  generatorWatts: [500, 500_000],
  serviceAmps: [30, 1200],
} as const;
export type SystemFigure = keyof typeof SYSTEM_RANGES;
export const READING_RANGE = [-120, 0] as const;
export const MAX_CRITICAL_WATTS = 50_000;
const within = (v: unknown, [lo, hi]: readonly [number, number]): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const systemFigureOk = (k: SystemFigure, v: unknown): v is number => within(v, SYSTEM_RANGES[k]) && (k !== 'panels' || Number.isInteger(v));
export const readingOk = (v: unknown): v is number => within(v, READING_RANGE);
export const wattsOk = (v: unknown): v is number | null => v === null || within(v, [0, MAX_CRITICAL_WATTS]);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const KEY = 200;
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : undefined);

const NETWORK_FIGURES = ['openMm', 'behindSteelMm'] as const;
const POWER_FIGURES = ['panels', 'panelWatts', 'panelWidthMm', 'panelLengthMm', 'batteryWh', 'generatorWatts', 'serviceAmps'] as const;
/** What can be used of a stored plan; `bad` names what was left out. */
export function parseNetwork(v: unknown): { network?: NetworkPlan; bad: string[] } {
  if (!isObject(v)) return { bad: ['network'] };
  const bad: string[] = [];
  const out: NetworkPlan = {};
  for (const k of NETWORK_FIGURES) if (systemFigureOk(k, v[k])) out[k] = v[k]; else if (v[k] !== undefined) bad.push(`network.${k}`);
  const source = text(v.source);
  if (source) out.source = source;
  if (isObject(v.readings)) {
    const readings = Object.entries(v.readings).filter((e): e is [string, number] => e[0].length <= KEY && readingOk(e[1]));
    if (readings.length !== Object.keys(v.readings).length) bad.push('network.readings');
    if (readings.length) out.readings = Object.fromEntries(readings);
  } else if (v.readings !== undefined) bad.push('network.readings');
  return { ...(Object.keys(out).length ? { network: out } : {}), bad };
}
export function parsePower(v: unknown): { power?: PowerPlan; bad: string[] } {
  if (!isObject(v)) return { bad: ['power'] };
  const bad: string[] = [];
  const out: PowerPlan = {};
  if (typeof v.mount === 'string' && Object.hasOwn(SOLAR_MOUNTS, v.mount)) out.mount = v.mount as SolarMount;
  else if (v.mount !== undefined) bad.push('power.mount');
  for (const k of POWER_FIGURES) if (systemFigureOk(k, v[k])) out[k] = v[k]; else if (v[k] !== undefined) bad.push(`power.${k}`);
  const source = text(v.source);
  if (source) out.source = source;
  if (isObject(v.critical)) {
    const list = Object.entries(v.critical).filter((e): e is [string, number | null] => e[0].length <= KEY && wattsOk(e[1]));
    if (list.length !== Object.keys(v.critical).length) bad.push('power.critical');
    if (list.length) out.critical = Object.fromEntries(list);
  } else if (v.critical !== undefined) bad.push('power.critical');
  if (isObject(v.ratings)) {
    const list = Object.entries(v.ratings).filter((e): e is [string, number] => e[0].length <= KEY && e[1] !== null && wattsOk(e[1]));
    if (list.length !== Object.keys(v.ratings).length) bad.push('power.ratings');
    if (list.length) out.ratings = Object.fromEntries(list);
  } else if (v.ratings !== undefined) bad.push('power.ratings');
  return { ...(Object.keys(out).length ? { power: out } : {}), bad };
}
