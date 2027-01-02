/**
 * Machines and pipes that quiet rooms hear (cost directive, section 54), by place only: outdoor units near a bedroom, air
 * handlers in it, and drains that pass under or over it. No loudness is given: that is in the data of the machine.
 */
import type { Design } from '@contain3r/model/v4';
import type { Pt, Rect } from '@contain3r/geometry';
import { hvacPlan } from './hvac.js';
import { plumbingPlan } from './plumbing.js';
import { designSnapshot } from './snapshot.js';
import { roomKind } from './electrical.js';

/** an outdoor unit nearer than this to a bedroom is named: a distance to look at, no limit of any rule */
export const UNIT_NEAR_MM = 3000;
export interface NoiseSource { what: 'outdoor-unit' | 'air-handler' | 'drain'; id: string; mark: string; room: string; roomKey: string; /** from the room, mm; 0 in it */ distanceMm: number; text: string; help: string }

const away = (r: Rect, p: Pt) => Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minY - p.y, 0, p.y - r.maxY));
/** how far a straight piece of pipe runs inside a room, mm; pipes run along the axes */
const inside = (r: Rect, a: Pt, b: Pt) => {
  const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const w = Math.min(x1, r.maxX) - Math.max(x0, r.minX);
  const h = Math.min(y1, r.maxY) - Math.max(y0, r.minY);
  return w < 0 || h < 0 ? 0 : Math.hypot(w, h);
};
export function noiseSources(d: Design): NoiseSource[] {
  const quiet = designSnapshot(d).rooms.filter((r) => roomKind(r.room, r.furniture) === 'bedroom');
  if (!quiet.length) return [];
  const out: NoiseSource[] = [];
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  for (const u of hvacPlan(d).units) {
    if (u.type !== 'heatPump' && u.type !== 'miniSplit') continue;
    for (const q of quiet) {
      if (u.levelId !== q.room.levelId) continue;
      const mm = Math.min(...q.room.rects.map((r) => away(r, u.at)));
      if (u.type === 'heatPump' && mm <= UNIT_NEAR_MM) out.push({ what: 'outdoor-unit', id: u.id, mark: u.mark, room: q.name, roomKey: q.room.key, distanceMm: mm, text: `Outdoor unit ${u.mark} stands near ${q.name}.`, help: 'Stand it on the ground on rubber feet, not on a bracket at the container, and away from the bedroom window. Its loudness is on its data sheet.' });
      if (u.type === 'miniSplit' && mm === 0) out.push({ what: 'air-handler', id: u.id, mark: u.mark, room: q.name, roomKey: q.room.key, distanceMm: 0, text: `Indoor unit ${u.mark} blows in ${q.name}.`, help: 'Compare its loudness at low speed on the data sheet, and keep it off the wall at the head of the bed.' });
    }
  }
  const seen = new Set<string>();
  for (const r of plumbingPlan(d).runs) {
    if (r.system !== 'drain') continue;
    for (const q of quiet) {
      const up = (level.get(r.levelId) ?? 0) - (level.get(q.room.levelId) ?? 0);
      // the drains of a floor lie under it: in the ceiling of the rooms below
      if (up !== 1) continue;
      const mm = r.pts.slice(1).reduce((t, p, i) => t + q.room.rects.reduce((s, b) => s + inside(b, r.pts[i]!, p), 0), 0);
      const key = `${q.room.key}|${r.fixture ?? 'main'}`;
      if (mm < 300 || seen.has(key)) continue;
      seen.add(key);
      out.push({ what: 'drain', id: key, mark: r.fixture ?? 'main', room: q.name, roomKey: q.room.key, distanceMm: 0, text: `The drain ${r.fixture ? `of ${r.fixture}` : 'of the floor above'} runs over the ceiling of ${q.name}.`, help: 'Lead it round the bedroom, or use cast iron pipe or a wrapped pipe with hangers that do not touch the steel.' });
    }
  }
  return out.sort((a, b) => (a.room < b.room ? -1 : a.room > b.room ? 1 : a.distanceMm - b.distanceMm || (a.id < b.id ? -1 : 1)));
}
