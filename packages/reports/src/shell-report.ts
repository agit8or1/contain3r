/**
 * One home before and after a change of its walls, in the figures the owner's brief of 2026-12-30 asks for (section 7):
 * rooms, storage, seats, steel cut, materials, cost, and what is still open. Nothing is judged here and nothing is approved.
 */
import { formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { atSteel, boardSeams, computeTakeoffV2, designSnapshot, shellOthers, shellSurvey } from '@contain3r/engine';
import { planCost } from './costs.js';
import { serviceFits } from './checks/service-space.js';
import { storagePlan } from './checks/storage.js';
import { SEATS } from './space/score.js';

export interface ReportLine {
  what: string;
  before: string;
  after: string;
}
export interface ShellReport {
  rooms: ReportLine[];
  home: ReportLine[];
  /** only materials whose amount changes; “open”: somebody has to design or enter it */
  materials: ReportLine[];
  /** what no figure above has in it */
  open: string[];
}
const materials = (d: Design) => {
  const m = new Map<string, { label: string; unit: string; n: number; open: boolean }>();
  for (const r of computeTakeoffV2(d).records) {
    const x = m.get(r.itemKey) ?? { label: r.label, unit: r.unit, n: 0, open: false };
    if (r.required === null) x.open = true;
    else x.n += r.required;
    m.set(r.itemKey, x);
  }
  return m;
};
const figures = (d: Design) => {
  const snap = designSnapshot(d);
  const m = materials(d);
  const shell = shellSurvey(d);
  const drains = serviceFits(d).filter((f) => f.what === 'drain' && f.status !== 'not-applicable');
  return {
    snap, m, shell, drains,
    cost: planCost(d),
    floor: snap.rooms.reduce((n, r) => n + r.usableMm2, 0),
    seats: snap.rooms.reduce((n, r) => n + r.furniture.reduce((m, e) => m + (SEATS[e.type] ?? 0), 0), 0),
    storage: storagePlan(d),
  };
};

export function shellReport(before: Design, after: Design): ShellReport {
  const [a, b] = [figures(before), figures(after)];
  const area = (mm2: number) => formatArea(mm2, before.units);
  const dollars = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
  const storageWords = (x: (typeof a)['storage']) => `${formatLength(x.inside.shelfMm, before.units)} shelf, ${formatLength(x.inside.railMm, before.units)} rail, ${x.inside.drawers} drawers`;
  const others = (d: Design) => { const xs = shellOthers(d); return { failed: xs.filter((x) => x.state === 'failed').length, unverified: xs.filter((x) => x.state === 'unverified').length }; };
  const line = (what: string, x: string, y: string): ReportLine => ({ what, before: x, after: y });
  const now = new Map(b.snap.rooms.map((r) => [r.key, r]));
  const amount = (x: { n: number; unit: string; open: boolean } | undefined) => (!x ? '—' : x.open && !(x.n > 0) ? 'open' : `${Math.round(x.n).toLocaleString('en-US')} ${x.unit}${x.open ? ', part of it open' : ''}`);
  const cut = (x: typeof a) => amount(x.m.get('steel.cut-perimeter'));
  const fails = (x: typeof a) => `${x.drains.filter((f) => f.status === 'failed').length} of ${x.drains.length}`;
  return {
    rooms: [
      ...a.snap.rooms.map((r) => line(r.name || r.mark, area(r.usableMm2), now.has(r.key) ? area(now.get(r.key)!.usableMm2) : 'gone')),
      ...b.snap.rooms.filter((r) => !a.snap.rooms.some((q) => q.key === r.key)).map((r) => line(r.name || r.mark, '—', area(r.usableMm2))),
    ],
    home: [
      line('Finished floor of all rooms', area(a.floor), area(b.floor)),
      line('Seats to sit together', String(a.seats), String(b.seats)),
      line('Shelf and hanging length', storageWords(a.storage), storageWords(b.storage)),
      line('Edges of steel cut', cut(a), cut(b)),
      line('Layers fastened into the steel', String(a.shell?.attachments.filter(atSteel).length ?? 0), String(b.shell?.attachments.filter(atSteel).length ?? 0)),
      line('Layers whose support is not documented', String(a.shell?.counts.unverified ?? 0), String(b.shell?.counts.unverified ?? 0)),
      line('Other places where something goes into the steel', String(others(before).failed), String(others(after).failed)),
      line('Other places at the steel not documented', String(others(before).unverified), String(others(after).unverified)),
      line('Drains too thick for the wall behind them', fails(a), fails(b)),
      line('Estimated cost, averages', dollars(a.cost.totalCents), dollars(b.cost.totalCents)),
    ],
    materials: [...new Set([...a.m.keys(), ...b.m.keys()])].sort().flatMap((k) => {
      const [x, y] = [a.m.get(k), b.m.get(k)];
      const same = x && y && Math.abs(x.n - y.n) < 0.01 && x.open === y.open;
      return same ? [] : [line((x ?? y)!.label, amount(x), amount(y))];
    }),
    open: [
      ...(b.shell?.counts.unverified ? ['What holds the layers without the steel is not designed. It takes floor, material and money that are in none of these figures.'] : []),
      ...(b.m.get('fastener.furring-frame-screw') ? ['A second frame behind the lining is assumed and not drawn.'] : []),
      ...(b.drains.some((f) => f.status === 'unverified') ? [`${b.drains.filter((f) => f.status === 'unverified').length} drains: fittings, slope and vent in the wall.`] : []),
      ...boardSeams(after).filter((s) => s.state !== 'lands').map((s) => s.text),
      'The estimate uses one average for all interior finishing, so another framing does not change it.',
      'Structure, moisture, fire and permits are for the professionals. Nothing here is an approval.',
    ],
  };
}
