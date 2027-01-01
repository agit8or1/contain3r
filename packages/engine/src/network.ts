/**
 * Network and security on the plan (directive of 2027-01-01, section 49): each device with a cable of its own from the
 * rack, and how each room lies to the nearest access point. Steel sides stop radio waves almost entirely, so they are
 * counted. Without a reach that was entered no room is said to have a signal; with one it is an approximation.
 */
import { deviceDef, isLowVoltage, openingFrame, type ContainerEntity, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { containerRect, facing, joinCut, sharedFace, type Pt } from '@contain3r/geometry';
import { ELECTRICAL_PLAN } from './electrical.js';
import { designSnapshot } from './snapshot.js';

/** copper network cable is laid up to this length between two outlets (90 m, the usual limit of structured cabling) */
export const NETWORK_MAX_MM = 90_000;
const STOREY = 2896;
const CEILING = 2400;

export interface NetworkRun { mark: string; device: DeviceEntity; place: string; lengthMm: number | null; steel: number | null; }
export type CoverState = 'reading' | 'expected' | 'doubtful' | 'not-said' | 'other-floor';
export interface RoomCover { key: string; name: string; levelId: string; from: string | null; distanceMm: number | null; steel: number | null; state: CoverState; dbm?: number; }
export interface NetworkSurvey { rack: DeviceEntity | null; runs: NetworkRun[]; cableMm: number; terminations: number; points: DeviceEntity[]; cover: RoomCover[]; }

/** Standing steel sides between two points of a level. A side that was taken out there, a door and a window do not count. */
export function steelBetween(d: Design, levelId: string, a: Pt, b: Pt): number {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === levelId);
  const gaps = es.flatMap((e) => (e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container' ? [{ host: e.hostId, f: openingFrame(d, e)!, half: e.widthMm / 2 }] : []));
  const cuts = es.flatMap((j) => {
    if (j.kind !== 'join') return [];
    const [p, q] = [d.entities[j.a], d.entities[j.b]];
    if (p?.kind !== 'container' || q?.kind !== 'container') return [];
    const [face, cut] = [sharedFace(containerRect(p), containerRect(q)), joinCut(p, q, j)];
    return face && cut ? [{ ids: [p.id, q.id], axis: face.axis, at: face.at, from: cut.from, to: cut.to }] : [];
  });
  let n = 0;
  for (const c of boxes) {
    const r = containerRect(c);
    const sides = [
      { axis: 'x' as const, at: r.minX, from: r.minY, to: r.maxY },
      { axis: 'x' as const, at: r.maxX, from: r.minY, to: r.maxY },
      { axis: 'y' as const, at: r.minY, from: r.minX, to: r.maxX },
      { axis: 'y' as const, at: r.maxY, from: r.minX, to: r.maxX },
    ];
    for (const s of sides) {
      const [u, v, p, q] = s.axis === 'x' ? [a.x, b.x, a.y, b.y] : [a.y, b.y, a.x, b.x];
      if ((u - s.at) * (v - s.at) >= 0) continue;
      const on = p + ((q - p) * (s.at - u)) / (v - u);
      if (on < s.from || on > s.to) continue;
      if (cuts.some((k) => k.ids.includes(c.id) && k.axis === s.axis && Math.abs(k.at - s.at) < 50 && on >= k.from && on <= k.to)) continue;
      // one opening in a side that two containers share goes through both
      if (gaps.some((g) => (s.axis === 'x' ? Math.abs(g.f.cx - s.at) < 150 && Math.abs(g.f.cy - on) < g.half : Math.abs(g.f.cy - s.at) < 150 && Math.abs(g.f.cx - on) < g.half))) continue;
      n++;
    }
  }
  return n;
}

export function networkSurvey(d: Design): NetworkSurvey | null {
  const devices = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && (isLowVoltage(e.type) || e.type === 'network'));
  // the outlets that come with the electrical layout are no network yet
  if (!devices.some((e) => e.type !== 'network') && !d.network) return null;
  const snap = designSnapshot(d);
  const rack = devices.find((e) => e.type === 'networkRack') ?? null;
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  const drop = (e: DeviceEntity) => (deviceDef(e.type).mount === 'ceiling' ? 0 : Math.max(0, CEILING - e.heightMm));
  const place = (e: DeviceEntity) => {
    // what hangs on a wall belongs to the side it faces: a camera outside is not in the room behind it
    const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
    const [x, y] = [e.cx + f.x * 250, e.cy + f.y * 250];
    const r = snap.rooms.find((q) => q.levelId === e.levelId && q.room.rects.some((b) => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY));
    return r?.name ?? 'Outdoors';
  };
  const runs = devices.filter((e) => e !== rack).map((e, n): NetworkRun => ({
    mark: `N${n + 1}`,
    device: e,
    place: place(e),
    lengthMm: rack ? Math.round((Math.abs(e.cx - rack.cx) + Math.abs(e.cy - rack.cy) + Math.abs((order.get(e.levelId) ?? 0) - (order.get(rack.levelId) ?? 0)) * STOREY + drop(e) + drop(rack)) * (1 + ELECTRICAL_PLAN.cableSlack)) : null,
    steel: rack && rack.levelId === e.levelId ? steelBetween(d, e.levelId, { x: rack.cx, y: rack.cy }, { x: e.cx, y: e.cy }) : null,
  }));
  const points = devices.filter((e) => e.type === 'accessPoint');
  const { openMm, behindSteelMm, readings } = d.network ?? {};
  const cover = snap.rooms.map((r): RoomCover => {
    const at = r.room.labelAt;
    const dbm = readings?.[r.key];
    const best = points.filter((p) => p.levelId === r.levelId).map((p) => ({ p, far: Math.hypot(p.cx - at.x, p.cy - at.y), steel: steelBetween(d, r.levelId, { x: p.cx, y: p.cy }, at) })).sort((x, y) => x.steel - y.steel || x.far - y.far)[0];
    const reach = !best ? undefined : best.steel === 0 ? openMm : best.steel === 1 ? behindSteelMm : 0;
    return {
      key: r.key, name: r.name, levelId: r.levelId,
      from: best ? (runs.find((x) => x.device === best.p)?.mark ?? null) : null,
      distanceMm: best ? Math.round(best.far) : null,
      steel: best ? best.steel : null,
      state: dbm !== undefined ? 'reading' : !best ? (points.length ? 'other-floor' : 'not-said') : openMm === undefined || reach === undefined ? 'not-said' : best.far <= reach ? 'expected' : 'doubtful',
      ...(dbm !== undefined ? { dbm } : {}),
    };
  });
  return { rack, runs, cableMm: runs.reduce((n, r) => n + (r.lengthMm ?? 0), 0), terminations: rack ? 2 * runs.length : 0, points, cover };
}
