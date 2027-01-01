/**
 * The home on its lot (cost directive, sections 37 and 38): what is free to build on by the limits entered, whether the
 * home keeps them, where else it would, and how far a crane would have to reach. Measures of the drawing and the entries
 * only: whether a lot can be built on is for the building department, a lift for the crane company.
 */
import { LOT_THINGS, containerLabel, lotArea, type ContainerEntity, type Design, type LotEdge, type LotPt, type LotThing, type Property } from '@contain3r/model/v4';
import { containerRect, roofSurvey, unionArea, type Rect } from '@contain3r/geometry';

export const lotTurn = (d: Design): number => (typeof d.conditions?.facingDeg?.value === 'number' ? d.conditions.facingDeg.value : 0);
/** from the plan to the lot: the top of the plan faces `turnDeg` clockwise from north */
export function onLot(home: LotPt, turnDeg: number): (x: number, y: number) => LotPt {
  const [s, c] = [Math.sin((turnDeg * Math.PI) / 180), Math.cos((turnDeg * Math.PI) / 180)];
  return (x, y) => ({ e: home.e + x * c - y * s, n: home.n - x * s - y * c });
}
const inside = (c: readonly LotPt[], p: LotPt) => {
  let r = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [a, b] = [c[i]!, c[j]!];
    if (a.n > p.n !== b.n > p.n && p.e < ((b.e - a.e) * (p.n - a.n)) / (b.n - a.n) + a.e) r = !r;
  }
  return r;
};
const toSeg = (p: LotPt, a: LotPt, b: LotPt) => {
  const [e, n] = [b.e - a.e, b.n - a.n];
  const t = Math.max(0, Math.min(1, ((p.e - a.e) * e + (p.n - a.n) * n) / (e * e + n * n || 1)));
  return Math.hypot(p.e - a.e - t * e, p.n - a.n - t * n);
};
const side = (a: LotPt, b: LotPt, p: LotPt) => (b.e - a.e) * (p.n - a.n) - (b.n - a.n) * (p.e - a.e);
const segSeg = (a: LotPt, b: LotPt, p: LotPt, q: LotPt) =>
  side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0 ? 0 : Math.min(toSeg(a, p, q), toSeg(b, p, q), toSeg(p, a, b), toSeg(q, a, b));
const sides = (c: readonly LotPt[]) => c.map((p, i) => [p, c[(i + 1) % c.length]!] as const);
const polyPoly = (a: readonly LotPt[], b: readonly LotPt[]) =>
  inside(a, b[0]!) || inside(b, a[0]!) ? 0 : Math.min(...sides(a).flatMap(([p, q]) => sides(b).map(([r, s]) => segSeg(p, q, r, s))));
const shapeOf = (t: LotThing): LotPt[] => {
  const [w, h] = [(t.widthMm ?? 2) / 2, (t.depthMm ?? 2) / 2];
  return [{ e: t.at.e - w, n: t.at.n - h }, { e: t.at.e + w, n: t.at.n - h }, { e: t.at.e + w, n: t.at.n + h }, { e: t.at.e - w, n: t.at.n + h }];
};
export const thingShape = shapeOf;

export interface EdgeCheck { index: number; edge: LotEdge; lengthMm: number; needMm: number | null; haveMm: number; ok: boolean | null }
export interface ThingCheck { thing: LotThing; haveMm: number; needMm: number; ok: boolean }
export interface PropertyCheck {
  lotMm2: number;
  /** inside every setback entered and clear of what blocks; null while a setback is not entered */
  freeMm2: number | null;
  homeMm2: number;
  coverPct: number;
  /** some of the home lies outside the lot */
  outside: boolean;
  edges: EdgeCheck[];
  things: ThingCheck[];
  heightMm: number | null;
  /** what the entries say is not kept */
  problems: string[];
  /** not entered, or entered without a document */
  open: string[];
  turnDeg: number;
  turnKnown: boolean;
}

const homeRects = (d: Design): { c: ContainerEntity; r: Rect; level: number }[] => {
  const at = new Map(d.levels.map((l, i) => [l.id, i]));
  return Object.values(d.entities).flatMap((c) => (c.kind === 'container' ? [{ c, r: containerRect(c), level: at.get(c.levelId) ?? 0 }] : []));
};
const quad = (f: (x: number, y: number) => LotPt, r: Rect) => [f(r.minX, r.minY), f(r.maxX, r.minY), f(r.maxX, r.maxY), f(r.minX, r.maxY)];
const limits = (p: Property) => p.corners.map((_, i) => p.setbacks?.[p.edges[i]!] ?? null);
const blocking = (p: Property) => p.things.filter((t) => LOT_THINGS[t.kind].blocks);

/** how much room is left where it is tightest, beyond what is asked; below 0 a limit is not kept */
function slack(p: Property, quads: readonly (readonly LotPt[])[]): number {
  const need = limits(p);
  const edges = sides(p.corners);
  let least = Infinity;
  for (const q of quads) {
    if (!q.every((x) => inside(p.corners, x))) return -Infinity;
    for (const [i, [a, b]] of edges.entries()) for (const [u, v] of sides(q)) least = Math.min(least, segSeg(a, b, u, v) - (need[i] ?? 0));
    for (const t of blocking(p)) { const g = polyPoly(shapeOf(t), q); least = Math.min(least, g > 0 ? g - (t.awayMm ?? 0) : -1); }
    if (least < 0) return least;
  }
  return least;
}

/** the free ground, counted in squares: an area for planning, not a survey */
export function freeCells(p: Property): { cellMm: number; cells: LotPt[] } {
  const [es, ns] = [p.corners.map((c) => c.e), p.corners.map((c) => c.n)];
  const box = { e0: Math.min(...es), e1: Math.max(...es), n0: Math.min(...ns), n1: Math.max(...ns) };
  const cellMm = Math.max(304.8, Math.max(box.e1 - box.e0, box.n1 - box.n0) / 150);
  const need = limits(p);
  const edges = sides(p.corners);
  const blocks = blocking(p).map((t) => ({ q: shapeOf(t), away: t.awayMm ?? 0 }));
  const cells: LotPt[] = [];
  for (let e = box.e0 + cellMm / 2; e < box.e1; e += cellMm)
    for (let n = box.n0 + cellMm / 2; n < box.n1; n += cellMm) {
      const x = { e, n };
      if (inside(p.corners, x) && edges.every(([a, b], i) => toSeg(x, a, b) >= (need[i] ?? 0)) && blocks.every((b) => !inside(b.q, x) && Math.min(...sides(b.q).map(([u, v]) => toSeg(x, u, v))) >= b.away)) cells.push(x);
    }
  return { cellMm, cells };
}

const ft = (mm: number) => `${Math.round((mm / 304.8) * 10) / 10} ft`;
export function propertyCheck(d: Design): PropertyCheck | null {
  const p = d.property;
  if (!p) return null;
  const turnDeg = lotTurn(d);
  const f = onLot(p.home, turnDeg);
  const boxes = homeRects(d);
  const quads = boxes.map((b) => quad(f, b.r));
  const need = limits(p);
  const edges = sides(p.corners).map(([a, b], i): EdgeCheck => {
    const haveMm = quads.length ? Math.min(...quads.flatMap((q) => sides(q).map(([u, v]) => segSeg(a, b, u, v)))) : Infinity;
    const needMm = need[i] ?? null;
    return { index: i, edge: p.edges[i]!, lengthMm: Math.hypot(b.e - a.e, b.n - a.n), needMm, haveMm, ok: needMm === null || !quads.length ? null : haveMm >= needMm - 1 };
  });
  const outside = quads.some((q) => !q.every((x) => inside(p.corners, x)) || p.corners.some((x) => inside(q, x)));
  const things = blocking(p).map((thing): ThingCheck => {
    const haveMm = quads.length ? Math.min(...quads.map((q) => polyPoly(shapeOf(thing), q))) : Infinity;
    return { thing, haveMm, needMm: thing.awayMm ?? 0, ok: haveMm > 0 && haveMm >= (thing.awayMm ?? 0) - 1 };
  });
  const lotMm2 = lotArea(p.corners);
  const homeMm2 = unionArea(boxes.map((b) => b.r));
  const coverPct = (homeMm2 / lotMm2) * 100;
  const [floor, grade] = [d.conditions?.floorFt?.value, d.conditions?.gradeFt?.value];
  const top = Math.max(0, ...roofSurvey(d).parts.map((x) => x.topMm));
  const heightMm = boxes.length && typeof floor === 'number' && typeof grade === 'number' ? top + (floor - grade) * 304.8 : null;
  const missing = [...new Set(p.edges)].filter((e) => p.setbacks?.[e] === undefined);
  const entered = d.conditions?.lotSf?.value;
  const problems = [
    ...(outside ? ['Part of the home lies outside the lot.'] : []),
    ...edges.filter((e) => e.ok === false && !outside).map((e) => `The home is ${ft(e.haveMm)} from side ${e.index + 1} (${e.edge}); ${ft(e.needMm!)} is asked.`),
    ...things.filter((t) => !t.ok).map((t) => `${LOT_THINGS[t.thing.kind].label}${t.thing.note ? ` (${t.thing.note})` : ''}: ${t.haveMm <= 0 ? 'the home stands on it' : `${ft(t.haveMm)} away, ${ft(t.needMm)} is asked`}.`),
    ...(p.maxCoverPct !== undefined && coverPct > p.maxCoverPct ? [`The home covers ${coverPct.toFixed(1)}% of the lot; ${p.maxCoverPct}% is allowed.`] : []),
    ...(p.maxHeightMm !== undefined && heightMm !== null && heightMm > p.maxHeightMm ? [`The containers reach ${ft(heightMm)} above the ground; ${ft(p.maxHeightMm)} is allowed.`] : []),
    ...(typeof entered === 'number' && Math.abs(entered * 92903.04 - lotMm2) > lotMm2 * 0.02 ? [`The corners enclose ${Math.round(lotMm2 / 92903.04).toLocaleString('en-US')} sq ft, the lot size entered is ${entered.toLocaleString('en-US')}.`] : []),
  ];
  const own = (what: string, s: string | undefined) => (s === undefined || s === 'own' ? [`${what}: entered without a document`] : []);
  const open = [
    ...own('Corners of the lot', p.source),
    ...(missing.length ? [`Setback not entered for: ${missing.join(', ')}`] : own('Setbacks', p.setbackSource)),
    ...(p.maxCoverPct === undefined ? ['Largest share of the lot that may be covered: not entered'] : []),
    ...(p.maxHeightMm === undefined ? ['Largest height: not entered'] : heightMm === null ? ['Height of the home above the ground: floor and ground elevation are not entered'] : []),
    ...((p.maxCoverPct !== undefined || p.maxHeightMm !== undefined) ? own('Limits of cover and height', p.limitSource) : []),
    ...(d.conditions?.facingDeg ? [] : ['Which way the home faces: not entered, drawn with the top of the plan to the north']),
    ...(p.things.some((t) => t.kind === 'easement') || d.conditions?.easements ? [] : ['Easements: none entered, and nobody has said that there are none']),
    ...p.things.filter((t) => t.source === 'own').map((t) => `${LOT_THINGS[t.kind].label}${t.note ? ` (${t.note})` : ''}: entered without a document`),
  ];
  const { cellMm, cells } = missing.length ? { cellMm: 0, cells: [] } : freeCells(p);
  return { lotMm2, freeMm2: missing.length ? null : cells.length * cellMm * cellMm, homeMm2, coverPct, outside, edges, things, heightMm, problems, open, turnDeg, turnKnown: !!d.conditions?.facingDeg, };
}

export interface HomePlace { home: LotPt; turnDeg: number; /** room left beyond every limit where it is tightest */ spareMm: number; movedMm: number }
/** Places for the same home that keep every limit entered, one for each quarter turn: that nearest to where it stands. */
export function homePlaces(d: Design): HomePlace[] {
  const p = d.property;
  const boxes = homeRects(d);
  if (!p || !boxes.length) return [];
  const [es, ns] = [p.corners.map((c) => c.e), p.corners.map((c) => c.n)];
  const [e0, e1, n0, n1] = [Math.min(...es), Math.max(...es), Math.min(...ns), Math.max(...ns)];
  const turn = lotTurn(d);
  const box = boxes.reduce((a, b) => ({ minX: Math.min(a.minX, b.r.minX), maxX: Math.max(a.maxX, b.r.maxX), minY: Math.min(a.minY, b.r.minY), maxY: Math.max(a.maxY, b.r.maxY) }), boxes[0]!.r);
  const mid = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2] as const;
  const now = onLot(p.home, turn)(...mid);
  const step = Math.max(304.8, Math.max(e1 - e0, n1 - n0) / 60);
  return [0, 90, 180, 270].flatMap((q) => {
    const turnDeg = (turn + q) % 360;
    const off = onLot({ e: 0, n: 0 }, turnDeg)(...mid);
    const all: LotPt[] = [...(q ? [] : [now])];
    for (let e = e0 + step / 2; e < e1; e += step) for (let n = n0 + step / 2; n < n1; n += step) all.push({ e, n });
    const far = (c: LotPt) => Math.hypot(c.e - now.e, c.n - now.n);
    for (const c of all.sort((a, b) => far(a) - far(b) || a.e - b.e || a.n - b.n)) {
      const home = { e: c.e - off.e, n: c.n - off.n };
      const f = onLot(home, turnDeg);
      const spareMm = slack(p, boxes.map((b) => quad(f, b.r)));
      if (spareMm >= 0) return [{ home, turnDeg, spareMm, movedMm: far(c) }];
    }
    return [];
  });
}

export interface Lift { id: string; label: string; level: number; reachMm: number; /** it swings over or past a container already set on its way in a straight line */ over: string[] }
export interface CraneStand { thing: LotThing; lifts: Lift[]; farthestMm: number; /** stands on the home itself */ onHome: boolean }
/** From each place for a crane: the reach to the middle of every container, floor by floor and the farthest first. */
export function craneStands(d: Design): CraneStand[] {
  const p = d.property;
  if (!p) return [];
  const f = onLot(p.home, lotTurn(d));
  const boxes = homeRects(d).map((b) => ({ ...b, q: quad(f, b.r), m: f((b.r.minX + b.r.maxX) / 2, (b.r.minY + b.r.maxY) / 2) }));
  return p.things.filter((t) => t.kind === 'crane').map((thing) => {
    const reach = (m: LotPt) => Math.hypot(m.e - thing.at.e, m.n - thing.at.n);
    const order = [...boxes].sort((a, b) => a.level - b.level || reach(b.m) - reach(a.m) || (a.c.id < b.c.id ? -1 : 1));
    const lifts = order.map((b, i): Lift => ({
      id: b.c.id, label: containerLabel(b.c), level: b.level, reachMm: reach(b.m),
      over: order.slice(0, i).filter((o) => o.level === b.level && sides(o.q).some(([u, v]) => segSeg(thing.at, b.m, u, v) === 0)).map((o) => o.c.id),
    }));
    return { thing, lifts, farthestMm: Math.max(0, ...lifts.map((l) => l.reachMm)), onHome: boxes.some((b) => polyPoly(shapeOf(thing), b.q) === 0) };
  });
}
