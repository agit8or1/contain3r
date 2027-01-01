/**
 * One register of the places where a service has to pass the steel or the floor of a container (directive of
 * 2026-12-31, section 15). Each is a crossing that what is drawn needs, not a hole: its place is where the drawing puts
 * the fixture or the way out, and size, sleeve and closing are for the trades and the engineer. Nothing is added to the
 * design. The marks are those of the drawings of each trade, so that a crossing is found on them.
 */
import { formatLength, type ContainerEntity, type Design, type PenetrationKind } from '@contain3r/model/v4';
import { containerRect, containsPt, type Pt, type Rect } from '@contain3r/geometry';
import { hvacPlan } from './hvac.js';
import { plumbingPlan } from './plumbing.js';
import { utilityEntries } from './utilities.js';

export const CROSSING_SERVICES = {
  drain: 'Drain', cold: 'Cold water', hot: 'Hot water', gas: 'Gas into the home', power: 'Power into the home', outdoor: 'Outdoor light or outlet',
  lineset: 'Refrigerant lines, power and control', condensate: 'Condensate drain', exhaust: 'Exhaust air', intake: 'Outside air taken in',
} as const;
export type CrossingService = keyof typeof CROSSING_SERVICES;
export type CrossingSide = 'N' | 'E' | 'S' | 'W';
export const CROSSING_SIDES: Readonly<Record<CrossingSide, string>> = { N: 'north side', E: 'east side', S: 'south side', W: 'west side' };

export interface Crossing {
  /** the same as long as what needs it stays in the design */
  id: string;
  /** on the drawings: the mark of the fixture or unit, and a letter for the service */
  mark: string;
  trade: Exclude<PenetrationKind, 'roof'>;
  service: CrossingService;
  /** what needs it */
  of: string;
  levelId: string;
  through: 'floor' | 'wall';
  /** null: nothing in the design says where */
  at: Pt | null;
  containerId: string | null;
  side: CrossingSide | null;
  /** from the west end and from the north side of the container, outside faces, mm; along a wall only one of them */
  fromWestMm: number | null;
  fromNorthMm: number | null;
  /** above the floor; null: nobody has decided it */
  heightMm: number | null;
  /** of the pipe as usual for the fixture, in; null: not decided. The hole is larger. */
  pipeIn: number | null;
  /** what is close to it in the steel, as far as the program knows the steel */
  near: string[];
  /** the marks it could share a hole with, if both trades agree */
  shares: string[];
}

/** Planning distances of this program, not from a code or a maker. */
export const CROSSING_NEAR = {
  /** a corner post and its casting */
  cornerMm: 304.8,
  /** a bottom side or end rail, for what goes down through the floor */
  railMm: 152.4,
  /** lines and drain of one unit leave together when they come out this close */
  shareMm: 609.6,
} as const;
/** a way out is drawn a little outside the wall */
const WALL_MM = 450;

/** to the inch or the centimetre: the place is a proposal, and no closer than that */
export const crossingPlace = (mm: number, d: Pick<Design, 'units'>) => { const step = d.units === 'metric' ? 10 : 25.4; return formatLength(Math.round(mm / step) * step, d.units); };
const sideOf = (r: Rect, p: Pt): { side: CrossingSide; gap: number } =>
  ([['N', Math.abs(p.y - r.minY)], ['S', Math.abs(p.y - r.maxY)], ['W', Math.abs(p.x - r.minX)], ['E', Math.abs(p.x - r.maxX)]] as const)
    .map(([side, gap]) => ({ side, gap }))
    .sort((a, b) => a.gap - b.gap)[0]!;
const off = (r: Rect, p: Pt) => Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minY - p.y, 0, p.y - r.maxY));

export function passageRegister(d: Design): Crossing[] {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container').map((c) => ({ c, r: containerRect(c) }));
  if (!boxes.length) return [];
  const out: Crossing[] = [];
  const add = (x: Pick<Crossing, 'id' | 'mark' | 'trade' | 'service' | 'of' | 'levelId' | 'through' | 'at'> & Partial<Pick<Crossing, 'heightMm' | 'pipeIn'>>) => {
    const here = x.at ? boxes.filter((b) => b.c.levelId === x.levelId) : [];
    const p = x.at!;
    const box = x.through === 'floor' ? here.find((b) => containsPt(b.r, p)) : here.map((b) => ({ ...b, away: off(b.r, p), gap: sideOf(b.r, p).gap })).filter((b) => b.away <= WALL_MM && b.gap <= WALL_MM).sort((a, b) => a.away - b.away || a.gap - b.gap)[0];
    const side = box && x.through === 'wall' ? sideOf(box.r, p).side : null;
    const [w, n] = box ? [Math.round(Math.min(Math.max(p.x - box.r.minX, 0), box.r.maxX - box.r.minX)), Math.round(Math.min(Math.max(p.y - box.r.minY, 0), box.r.maxY - box.r.minY))] : [null, null];
    const near: string[] = [];
    if (box && w !== null && n !== null) {
      const [ew, ns] = [Math.min(w, box.r.maxX - box.r.minX - w), Math.min(n, box.r.maxY - box.r.minY - n)];
      const corner = x.through === 'floor' ? Math.max(ew, ns) : side === 'N' || side === 'S' ? ew : ns;
      if (corner < CROSSING_NEAR.cornerMm) near.push(`corner post, ${crossingPlace(corner, d)} away`);
      else if (x.through === 'floor' && Math.min(ew, ns) < CROSSING_NEAR.railMm) near.push(`bottom rail, ${crossingPlace(Math.min(ew, ns), d)} from the outside face`);
    }
    out.push({ heightMm: null, pipeIn: null, ...x, containerId: box?.c.id ?? null, side, fromWestMm: side === 'W' || side === 'E' ? null : w, fromNorthMm: side === 'N' || side === 'S' ? null : n, near, shares: [] });
  };

  const water = plumbingPlan(d);
  for (const f of water.fixtures) {
    const each = (service: 'drain' | 'cold' | 'hot', letter: string, pipeIn: number | null) => add({ id: `${service}:${f.id}`, mark: `${f.mark}-${letter}`, trade: 'plumbing', service, of: f.label, levelId: f.levelId, through: 'floor', at: f.at, pipeIn });
    // a dishwasher drains into the sink beside it
    if (f.drainIn > 0 && f.type !== 'dishwasher') each('drain', 'D', f.drainIn);
    if (f.cold) each('cold', 'C', null);
    if (f.hot) each('hot', 'H', null);
  }
  const base = d.levels[0]?.id ?? '';
  for (const s of utilityEntries(d)) {
    if (s.utility === 'power') add({ id: 'power', mark: 'E-IN', trade: 'electrical', service: 'power', of: 'Panel', levelId: base, through: 'wall', at: s.at });
    if (s.utility === 'gas') add({ id: 'gas', mark: 'G-IN', trade: 'plumbing', service: 'gas', of: 'Gas appliances', levelId: base, through: 'wall', at: s.at });
  }
  es.filter((e) => e.kind === 'device' && (e.type === 'outletOutdoor' || e.type === 'lightOutdoor')).forEach((e, i) => {
    if (e.kind === 'device') add({ id: `outdoor:${e.id}`, mark: `O${i + 1}`, trade: 'electrical', service: 'outdoor', of: e.type === 'lightOutdoor' ? 'Outdoor light' : 'Outdoor outlet', levelId: e.levelId, through: 'wall', at: { x: e.cx, y: e.cy }, heightMm: e.heightMm });
  });
  const air = hvacPlan(d);
  const unit = new Map(air.units.map((u) => [u.mark, u]));
  const LETTER = { exhaust: 'X', condensate: 'W', intake: 'I' } as const;
  // the lines of an indoor unit leave where its condensate does: no other way out is drawn for them
  for (const r of air.runs) {
    if (r.system !== 'lineset') continue;
    const u = unit.get(r.from);
    const e = air.ends.find((x) => x.mark === r.from && x.what === 'condensate');
    add({ id: `lineset:${u?.id ?? r.from}`, mark: `${r.from}-L`, trade: 'hvac', service: 'lineset', of: u?.label ?? 'Indoor unit', levelId: r.levelId, through: 'wall', at: e?.at ?? null });
  }
  for (const e of air.ends) add({ id: `${e.what}:${unit.get(e.mark)?.id ?? e.mark}`, mark: `${e.mark}-${LETTER[e.what]}`, trade: 'hvac', service: e.what, of: unit.get(e.mark)?.label ?? 'Unit', levelId: e.levelId, through: 'wall', at: e.at });
  for (const x of out) {
    if (x.service !== 'lineset' || !x.at) continue;
    for (const y of out) {
      if (y.service !== 'condensate' || !y.at || y.containerId !== x.containerId || y.side !== x.side || Math.hypot(y.at.x - x.at.x, y.at.y - x.at.y) > CROSSING_NEAR.shareMm) continue;
      if (y.shares.length || x.shares.length) continue;
      x.shares.push(y.mark);
      y.shares.push(x.mark);
    }
  }
  return out;
}
/** holes if every crossing has its own, and if those that can share one do */
export const crossingHoles = (xs: readonly Crossing[]) => ({ most: xs.length, least: xs.length - xs.filter((x) => x.service === 'lineset' && x.shares.length).length });
