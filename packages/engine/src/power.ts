/**
 * Solar panels, battery and backup power as entered (directive of 2027-01-01, section 59). Arithmetic on figures from data
 * sheets only: what the panels bring in a year, what a roof carries and how shade falls are not worked out here.
 */
import { SOLAR_MOUNTS, isPowerDevice, type Design, type DeviceEntity, type DeviceType } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { circuits } from './electrical.js';

export interface PowerSurvey {
  devices: DeviceEntity[];
  /** all panels together: what they give in full sun by their data sheets, W, and their own area; null: not entered */
  solarWatts: number | null;
  solarMm2: number | null;
  /** tops of the highest containers, where nothing stands over them */
  roofMm2: number;
  critical: { circuit: string; watts: number | null; /** it is no longer in the panel schedule */ gone: boolean }[];
  /** all of them at once; null while one is not known */
  criticalWatts: number | null;
  /** hours the battery alone keeps them on, at most: losses and cold shorten it */
  hours: number | null;
  /** more runs on the chosen circuits than the generator gives */
  generatorShort: boolean | null;
  /** what is still to be drawn or entered */
  open: string[];
  /** for the professionals, by what was chosen */
  reviews: string[];
}
const overlap = (a: { minX: number; maxX: number; minY: number; maxY: number }, b: typeof a) => Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));

export function powerSurvey(d: Design): PowerSurvey | null {
  const p = d.power;
  const devices = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && isPowerDevice(e.type));
  // ratings and the service belong to the load calculation
  const own = Object.keys(p ?? {}).some((k) => k !== 'ratings' && k !== 'serviceAmps');
  if (!own && !devices.length) return null;
  const has = (t: DeviceType) => devices.some((e) => e.type === t);
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ r: containerRect(e), n: order.get(e.levelId) ?? 0 }] : []));
  const roofMm2 = boxes.reduce((n, b) => n + Math.max(0, (b.r.maxX - b.r.minX) * (b.r.maxY - b.r.minY) - boxes.reduce((m, o) => m + (o.n > b.n ? overlap(o.r, b.r) : 0), 0)), 0);
  const solarWatts = p?.panels && p.panelWatts ? p.panels * p.panelWatts : null;
  const solarMm2 = p?.panels && p.panelWidthMm && p.panelLengthMm ? p.panels * p.panelWidthMm * p.panelLengthMm : null;
  const names = new Set(circuits(d).map((c) => c.name));
  const critical = Object.entries(p?.critical ?? {}).map(([circuit, watts]) => ({ circuit, watts, gone: !names.has(circuit) }));
  const live = critical.filter((c) => !c.gone);
  const criticalWatts = live.length && live.every((c) => c.watts !== null) ? live.reduce((n, c) => n + c.watts!, 0) : null;
  const solar = !!(p?.mount || p?.panels);
  const stored = has('battery') || p?.batteryWh !== undefined;
  const engine = has('generator') || p?.generatorWatts !== undefined;
  const open: string[] = [];
  if (solar) {
    if (!p?.mount) open.push('where the panels are: on the roofs, on a canopy or on the ground');
    if (solarWatts === null) open.push('number and watts of the panels, from the data sheet');
    if (solarMm2 === null) open.push('number and size of the panels, from the data sheet');
    if (!has('inverter')) open.push('a place for the inverter');
  }
  if (stored && !has('battery')) open.push('a place for the battery');
  if (stored && p?.batteryWh === undefined) open.push('what the battery gives back, from the data sheet');
  if (engine && !has('generator')) open.push('a place for the generator, outdoors');
  if (engine && p?.generatorWatts === undefined) open.push('what the generator gives, from the data sheet');
  if ((stored || engine) && !has('transferSwitch')) open.push('a switch that parts the home from the grid');
  if ((stored || engine) && !live.length) open.push('which circuits stay on when the grid is down');
  if (live.some((c) => c.watts === null)) open.push(`what runs on ${live.filter((c) => c.watts === null).map((c) => c.circuit).join(', ')}`);
  const reviews: string[] = [];
  if (p?.mount) reviews.push(SOLAR_MOUNTS[p.mount].needs);
  if (p?.mount === 'roof' && solarMm2 !== null && solarMm2 > roofMm2) reviews.push('The panels together are larger than the open roofs: fewer of them, or another place.');
  if (solar) reviews.push('Shade from trees, neighbors and the home itself, and the ways that fire fighters need on a roof, are not looked at here.');
  if (stored) reviews.push('Where a battery may stand, its distance to doors, windows and sleeping rooms, and alarms beside it follow from its manual and the building department.');
  if (engine) reviews.push('A generator runs outdoors only, away from doors, windows and air inlets: its exhaust kills. Fuel, noise and distance follow from its manual and the building department.');
  if (has('evCharger')) reviews.push('The circuit of a car charger follows from its data plate, and it is a large part of the load of a home: the electrician’s load calculation has to take it in.');
  return {
    devices, solarWatts, solarMm2, roofMm2, critical, criticalWatts,
    hours: p?.batteryWh && criticalWatts ? p.batteryWh / criticalWatts : null,
    generatorShort: p?.generatorWatts !== undefined && criticalWatts !== null ? criticalWatts > p.generatorWatts : null,
    open, reviews,
  };
}
