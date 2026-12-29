/**
 * The ceiling plan (directive 2026-12-27 part 2, reflected ceiling plans and lighting): what hangs on the ceilings,
 * which switches work which lights, and how far each thing is from the finished walls. Places are those of the
 * design; no lighting level, load, box or fixing is worked out here.
 */
import { FINISHES, deviceDef, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { containsPt, facing, type Pt } from '@contain3r/geometry';
import { designSnapshot, type SnapRoom } from '@contain3r/engine';

export interface CeilingThing {
  id: string;
  /** on the plan and in the list: “a2” is the second light worked by the switches “a” */
  mark: string;
  label: string;
  levelId: string;
  room: string;
  /** to the finished wall or the edge of the room on the west and on the north; null where the room has no finished outline there */
  westMm: number | null;
  northMm: number | null;
  /** lights and the fans on their circuit: how many switches of the room are on it; null for what needs none */
  switches: number | null;
}
export interface CeilingRoom {
  room: SnapRoom;
  heightMm: number;
  /** null: not chosen in this design */
  finish: string | null;
  things: CeilingThing[];
}
export interface CeilingPlan {
  rooms: CeilingRoom[];
  /** mark of each device on the plan, switches included */
  marks: ReadonlyMap<string, string>;
}

// without i, l and o, which read as figures
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';
const letter = (n: number): string => (n < LETTERS.length ? LETTERS[n]! : letter(Math.floor(n / LETTERS.length) - 1) + LETTERS[n % LETTERS.length]!);

/** From a point to where the room ends in one direction, over all rectangles the room is made of. */
function toEdge(r: SnapRoom, p: Pt, axis: 'x' | 'y'): number | null {
  const rects = r.finished?.rects ?? [];
  let at = p[axis];
  let found = false;
  for (;;) {
    const q = { ...p, [axis]: at };
    const lo = Math.min(...rects.filter((x) => containsPt(x, q, 1)).map((x) => (axis === 'x' ? x.minX : x.minY)));
    if (!Number.isFinite(lo)) return found ? p[axis] - at : null;
    found = true;
    if (at - lo < 1) return p[axis] - lo;
    at = lo;
  }
}

export function ceilingPlan(d: Design): CeilingPlan {
  const rooms = designSnapshot(d).rooms;
  const devices = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device').sort((a, b) => a.cy - b.cy || a.cx - b.cx || (a.id < b.id ? -1 : 1));
  const inRoom = (e: DeviceEntity) => {
    // a thing on a wall belongs to the room it faces
    const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
    return rooms.find((r) => r.levelId === e.levelId && r.room.rects.some((q) => containsPt(q, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 }, 1)));
  };
  const by = new Map<string, DeviceEntity[]>();
  for (const e of devices) {
    const r = inRoom(e);
    if (r) by.set(r.key, [...(by.get(r.key) ?? []), e]);
  }
  const marks = new Map<string, string>();
  let group = 0;
  let other = 0;
  const out = rooms.map((room): CeilingRoom => {
    const here = by.get(room.key) ?? [];
    const switched = here.filter((e) => deviceDef(e.type).group === 'light' || e.type === 'exhaustFan');
    const things: CeilingThing[] = [];
    const add = (e: DeviceEntity, mark: string, switches: number | null) => {
      marks.set(e.id, mark);
      const up = deviceDef(e.type).mount === 'ceiling';
      things.push({ id: e.id, mark, label: deviceDef(e.type).label, levelId: e.levelId, room: room.name, westMm: up ? toEdge(room, { x: e.cx, y: e.cy }, 'x') : null, northMm: up ? toEdge(room, { x: e.cx, y: e.cy }, 'y') : null, switches });
    };
    for (const circuit of new Set(switched.map((e) => e.circuit))) {
      const m = letter(group++);
      const s = here.filter((e) => deviceDef(e.type).group === 'switch' && e.circuit === circuit);
      for (const e of s) marks.set(e.id, m);
      switched.filter((e) => e.circuit === circuit).forEach((e, n) => add(e, `${m}${n + 1}`, s.length));
    }
    for (const e of here) if (deviceDef(e.type).mount === 'ceiling' && !marks.has(e.id)) add(e, String(++other), null);
    const finishes = new Set(room.room.containerIds.flatMap((id) => { const c = d.entities[id]; const f = c?.kind === 'container' ? c.finishes?.ceiling : undefined; return f ? [FINISHES[f.id].label] : []; }));
    return { room, heightMm: room.ceilingMm, finish: finishes.size ? [...finishes].join(', ') : null, things };
  });
  return { rooms: out, marks };
}
