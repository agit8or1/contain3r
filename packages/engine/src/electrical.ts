/**
 * Electrical planning (owner request 2026-12-22): lays out outlets, switches, lights, alarms and the
 * panel of a furnished design, names the circuits, and measures them for the panel schedule and the
 * material list.
 *
 * These are PLANNING conventions (PLAN below), chosen to give an electrician a complete starting
 * drawing. They are not a statement of any code: no edition or jurisdiction is applied, loads are
 * not calculated, and breaker and wire sizes are the usual ones for such circuits. A licensed
 * electrician designs, sizes and approves the installation.
 */
import { DEVICE_DEFS, OPENING_DEFS, deviceDef, isHouseWiring, withinReach, furnitureFront, type Design, type DeviceEntity, type DeviceType, type Entity, type FurnitureEntity, type Rotation } from '@contain3r/model/v4';
import { containerRect, containsPt, detectRooms, detectSpaces, facing, furnitureRect, interiorRect, nearestRun, roomAt, openingHost, openingPlacement, runPoint, wallObstacle, runsClearOfPockets, type Pt, type Room, type WallRunPiece } from '@contain3r/geometry';
import { roomMix } from './room-use.js';
import { placeTest } from './device-places.js';
import { designSnapshot } from './snapshot.js';

export const ELECTRICAL_NOTICE =
  'Preliminary electrical plan. Placement, circuits, breakers and wire sizes follow common planning practice, not a code edition; no load calculation was made. A licensed electrician must design, size and approve the work.';

/** planning conventions of the layout, mm unless named otherwise */
export const ELECTRICAL_PLAN = {
  outletSpacing: 3658,
  shortestWall: 610,
  counterSpacing: 1219,
  switchFromDoor: 150,
  lightSpacing: 2400,
  outletsPerCircuit: 10,
  lightsPerCircuit: 12,
  /** added to measured cable for bends, boxes and slack */
  cableSlack: 0.15,
} as const;

export type RoomKind = 'bathroom' | 'bedroom' | 'kitchen' | 'laundry' | 'theater' | 'living' | 'other';
/** nothing is placed on the wall behind these */
const NO_OUTLET = new Set<string>(['toilet', 'shower', 'bathtub', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge', 'tubFreestanding', 'bathtubShower', 'sinkLaundry', 'sinkUtility', 'sinkBar', 'sauna', 'stove', 'fridge', 'closet', 'pantry', 'counter', 'counterMedium', 'counterSmall', 'sink', 'dishwasher', 'vanity', 'vanityDouble', 'vanitySmall', 'theaterScreen', 'waterHeater', 'hvac']);

/** uses a person chose that settle it, whatever stands in the room */
const SAID: Readonly<Partial<Record<string, RoomKind>>> = { bathroom: 'bathroom', bedroom: 'bedroom', guest: 'bedroom', multi: 'living', kitchen: 'kitchen', laundry: 'laundry' };

export function roomKind(room: Room, furniture: readonly FurnitureEntity[]): RoomKind {
  const has = (f: (t: string) => boolean) => furniture.some((x) => f(x.type));
  if (room.tag.sort === 'theater') return 'theater';
  const said = SAID[room.tag.use];
  if (said) return said;
  const mix = roomMix(furniture, room.areaMm2);
  if (mix.bath) return 'bathroom';
  if (mix.beds && !mix.openBeds) return 'bedroom';
  if (has((t) => t === 'theaterSeats' || t === 'theaterScreen')) return 'theater';
  if (has((t) => t === 'stove')) return 'kitchen';
  if (['living', 'dining', 'great'].includes(room.tag.use) || mix.openBeds || has((t) => t === 'sofa' || t === 'loveseat')) return 'living';
  if (room.tag.use === 'utility' || has((t) => t === 'washer' || t === 'dryer')) return 'laundry';
  return 'other';
}

/** The room's own name, else what its furniture makes it. */
export const roomLabel = (r: Room, furniture: readonly FurnitureEntity[]) => roomName(r, roomKind(r, furniture));
const roomName = (r: Room, kind: RoomKind) => r.tag.name || { bathroom: 'Bathroom', bedroom: 'Bedroom', kitchen: 'Kitchen', laundry: 'Laundry', theater: 'Theater', living: 'Living', other: 'Room' }[kind];

/** The room a point is in, by the room's exact floor (a point in a wall: the nearest room). */
export const roomOf = (rooms: readonly Room[], levelId: string, p: Pt): Room | null => roomAt(rooms, levelId, p);

/** where the layout looks for a place along the wall when the first one is taken, in a window or behind a cupboard, mm */
const SHIFTS = [0, ...Array.from({ length: 24 }, (_, i) => (i + 1) * 100).flatMap((s) => [s, -s])];

/**
 * The devices of a full layout. Deterministic: the same design gives the same devices and ids. A device is
 * named after what it serves (an appliance, a door) or where it is on its wall or ceiling, so an edit
 * elsewhere in the home does not rename it.
 */
export function electricalLayout(d: Design): DeviceEntity[] {
  const P = ELECTRICAL_PLAN;
  const out: DeviceEntity[] = [];
  const { rooms } = detectRooms(d, detectSpaces(d));
  const all = Object.values(d.entities);
  const names = new Map(designSnapshot(d).rooms.map((r) => [r.key, r.name]));
  const used = new Set<string>();
  const put = (type: DeviceType, levelId: string, p: Pt, rot: Rotation, circuit?: string, heightMm: number = DEVICE_DEFS[type].heightMm, serves?: string) => {
    const stem = `elec-${type}-${serves ?? placeName(all, levelId, p)}`;
    let id = stem;
    for (let n = 2; used.has(id) || (d.entities[id] && !(d.entities[id]!.kind === 'device' && (d.entities[id] as DeviceEntity).auto)); n++) id = `${stem}-${n}`;
    used.add(id);
    const e: DeviceEntity = { id, levelId, kind: 'device', type, cx: Math.round(p.x), cy: Math.round(p.y), rot, heightMm, ...(circuit ? { circuit } : {}), auto: true };
    out.push(e);
    return e;
  };
  // numbered circuits that fill up to a count of devices
  const fill = new Map<string, { i: number; n: number }>();
  const shared = (name: string, max: number, add = 1) => {
    const c = fill.get(name) ?? { i: 1, n: 0 };
    if (c.n && c.n + add > max) {
      c.i++;
      c.n = 0;
    }
    c.n += add;
    fill.set(name, c);
    return `${name} ${c.i}`;
  };
  const once = new Map<string, number>();
  const own = (name: string) => {
    const k = (once.get(name) ?? 0) + 1;
    once.set(name, k);
    return k === 1 ? name : `${name} ${k}`;
  };
  let outdoorOutlets = 0;
  let panel: DeviceEntity | null = null;
  let thermostat = false;

  for (const level of d.levels) {
    const L = level.id;
    const runs = runsClearOfPockets(d, L);
    const boxes = all.filter((e) => e.kind === 'container' && e.levelId === L);
    if (!boxes.length) continue;
    const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === L);
    const rects = new Map(furniture.map((f) => [f.id, furnitureRect(f)]));
    const walls = all.flatMap((e) => (e.kind === 'wall' && e.levelId === L ? [wallObstacle(e, 0)] : []));
    const stairs = all.flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' && (e.levelId === L || d.levels[d.levels.indexOf(level) - 1]?.id === e.levelId) ? [{ minX: e.cx - e.widthMm, maxX: e.cx + e.widthMm, minY: e.cy - e.widthMm, maxY: e.cy + e.widthMm }] : []));
    const here = rooms.filter((r) => r.levelId === L);
    const inRoom = new Map<string, FurnitureEntity[]>(here.map((r) => [r.key, []]));
    for (const f of furniture) {
      const r = roomOf(here, L, { x: f.cx, y: f.cy });
      if (r) inRoom.get(r.key)!.push(f);
    }
    const runsOf = new Map<string, WallRunPiece[]>(here.map((r) => [r.key, []]));
    for (const w of runs) {
      const p = runPoint(w, (w.from + w.to) / 2);
      const f = facing(w.rot);
      const r = roomOf(here, L, { x: p.x + f.x * 150, y: p.y + f.y * 150 });
      if (r) runsOf.get(r.key)!.push(w);
    }
    /** the furniture that stands against the wall at a place */
    const against = (w: WallRunPiece, t: number, depth = 250) => {
      const p = runPoint(w, t);
      const f = facing(w.rot);
      const q = { x: p.x + f.x * depth, y: p.y + f.y * depth };
      return furniture.filter((x) => containsPt(rects.get(x.id)!, q));
    };
    const taken = (p: Pt, min: number) => out.some((e) => e.levelId === L && deviceDef(e.type).mount === 'wall' && Math.hypot(e.cx - p.x, e.cy - p.y) < min);
    const test = placeTest(d, L);
    /** what hangs from the ceiling: laid out here, or there already (an alarm is added to lights that stay) */
    const overhead = () => [...out, ...all].filter((e): e is DeviceEntity => e.kind === 'device' && e.levelId === L && e.type !== 'smokeAlarm' && deviceDef(e.type).mount === 'ceiling');
    /** Beside the middle of a room, where its light is: on whichever side the ceiling of this room still is, clear of what hangs there. */
    const alarmAt = (room: Room, aside: number): Pt => {
      const c = room.labelAt;
      const on = (p: Pt) => roomOf(here, L, p) === room && !test({ type: 'smokeAlarm', cx: Math.round(p.x), cy: Math.round(p.y), rot: 0, heightMm: DEVICE_DEFS.smokeAlarm.heightMm });
      const clear = (p: Pt) => overhead().every((e) => { const [w, , deep] = deviceDef(e.type).size; return Math.hypot(e.cx - p.x, e.cy - p.y) > Math.max(w, deep) / 2 + 170; });
      const spots = [1, 0.5, 1.4, 1.8].flatMap((k) => [[aside, 300], [-aside, 300], [aside, -300], [-aside, -300]].map(([x, y]) => ({ x: c.x + k * x!, y: c.y + k * y! })));
      const good = spots.find((p) => on(p) && clear(p));
      if (good) return good;
      // a small room under a wide fan: anywhere on its ceiling, off the walls, as near as it gets
      const b = room.bounds;
      const all300: Pt[] = [];
      for (let x = b.minX + 300; x <= b.maxX - 300; x += 100) for (let y = b.minY + 300; y <= b.maxY - 300; y += 100) all300.push({ x, y });
      return all300.sort((p, q) => dist(p, c) - dist(q, c)).find((p) => on(p) && clear(p)) ?? spots.find(on) ?? { x: c.x, y: c.y };
    };
    /** the nearest place to `t` on a wall where a device can be built, seen and reached */
    const placeOn = (type: DeviceType, w: WallRunPiece, t: number, heightMm: number = DEVICE_DEFS[type].heightMm): number | null => {
      const half = DEVICE_DEFS[type].size[0] / 2;
      const ok = (x: number) => {
        const p = runPoint(w, x);
        return x - half >= w.from && x + half <= w.to && !test({ type, cx: Math.round(p.x), cy: Math.round(p.y), rot: w.rot, heightMm }) && !out.some((e) => e.levelId === L && deviceDef(e.type).mount === 'wall' && Math.hypot(e.cx - p.x, e.cy - p.y) < 90 && Math.abs(e.heightMm - heightMm) < 150);
      };
      const s = SHIFTS.find((x) => ok(t + x));
      return s === undefined ? null : t + s;
    };
    /** there, or at `t` itself when the wall has no such place: the checks say so */
    const putOn = (type: DeviceType, w: WallRunPiece, t: number, circuit?: string, heightMm: number = DEVICE_DEFS[type].heightMm, serves?: string) => put(type, L, runPoint(w, placeOn(type, w, t, heightMm) ?? t), w.rot, circuit, heightMm, serves);
    const spotFor = (w: WallRunPiece, t0: number, ok: (t: number) => boolean): number | null => {
      for (const s of [0, 200, -200, 400, -400, 600, -600, 900, -900, 1200, -1200]) {
        const t = t0 + s;
        if (t > w.from + 80 && t < w.to - 80 && ok(t)) return t;
      }
      return null;
    };
    /** the wall behind an item: the one its back is to, else the nearest */
    const behind = (f: FurnitureEntity, max = 1500) => {
      const front = furnitureFront(f.type, f.rot);
      const c = { x: f.cx, y: f.cy };
      const back = runs.filter((w) => facing(w.rot).x === front.x && facing(w.rot).y === front.y);
      return nearestRun(back, c, max) ?? nearestRun(runs, c, max);
    };

    for (const room of here) {
      const fs = inRoom.get(room.key)!;
      const rs = runsOf.get(room.key)!;
      const kind = roomKind(room, fs);
      const name = names.get(room.key) ?? roomName(room, kind);
      if (!rs.length) continue;
      let bath = kind === 'bathroom' ? own(`${name} outlets`) : '';

      /* fixtures and appliances with outlets of their own */
      let counters = 0;
      for (const f of fs) {
        const b = behind(f);
        const at = b ? runPoint(b.run, b.t) : null;
        if (f.type.startsWith('counter') || f.type === 'sink') {
          if (b && at && !taken(at, P.counterSpacing * 0.7)) putOn('outletGfci', b.run, b.t, `Kitchen counter ${1 + (counters++ % 2)}`, undefined, f.id);
        } else if (f.type === 'island') put('outletFloor', L, { x: f.cx, y: f.cy }, f.rot, 'Kitchen counter 2', undefined, f.id);
        else if (!b || !at) continue;
        else if (f.type === 'stove') putOn(d.energy?.range === 'gas' ? 'outletAppliance' : 'outletRange', b.run, b.t, own('Range'), undefined, f.id);
        else if (f.type === 'fridge') putOn('outletAppliance', b.run, b.t, own('Refrigerator'), 1219, f.id);
        else if (f.type === 'dishwasher') putOn('outletAppliance', b.run, b.t, own('Dishwasher'), 450, f.id);
        else if (f.type === 'washer') putOn('outletAppliance', b.run, b.t, own('Washer'), 1067, f.id);
        else if (f.type === 'hvac') putOn('connection240', b.run, b.t, own('Heating and cooling'), undefined, f.id);
        else if (f.type === 'dryer') putOn(d.energy?.dryer === 'gas' ? 'outletAppliance' : 'outletDryer', b.run, b.t, own('Dryer'), undefined, f.id);
        else if (f.type === 'waterHeater') {
          // one that burns gas gets no 240 V circuit: what its controls need is on its data plate
          if (d.energy?.water !== 'gas') putOn('connection240', b.run, b.t, own('Water heater'), undefined, f.id);
        }
        else if (f.type === 'sauna') putOn('connection240', b.run, b.t, own('Sauna'), undefined, f.id);
        else if (f.type.startsWith('vanity')) {
          putOn('wallLight', b.run, b.t, shared('Lights', P.lightsPerCircuit), undefined, f.id);
          const r = rects.get(f.id)!;
          const half = (b.run.horiz ? r.maxX - r.minX : r.maxY - r.minY) / 2;
          for (const s of f.type === 'vanityDouble' ? [half - 80, 80 - half] : [half - 80]) {
            const t = Math.max(b.run.from + 60, Math.min(b.run.to - 60, b.t + s));
            // a basin outside a bathroom has a circuit as well
            putOn('outletGfci', b.run, t, (bath ||= own(`${name} basin outlets`)), undefined, f.id);
          }
        } else if (f.type === 'tvStand' || f.type === 'theaterScreen') {
          putOn('network', b.run, Math.min(b.run.to - 60, b.t + 200), undefined, undefined, f.id);
          putOn('outlet', b.run, b.t, f.type === 'theaterScreen' ? own('Theater equipment') : shared('General outlets', P.outletsPerCircuit), undefined, f.id);
        }
      }

      /* outlets along the walls */
      if (kind !== 'bathroom')
        for (const w of rs) {
          const len = w.to - w.from;
          if (len < P.shortestWall) continue;
          const k = Math.ceil(len / P.outletSpacing);
          for (let i = 0; i < k; i++) {
            const t = spotFor(w, w.from + (len * (i + 0.5)) / k, (x) => !against(w, x).some((f) => NO_OUTLET.has(f.type)) && !w.windows.some((v) => v.sillMm < 500 && x > v.from - 60 && x < v.to + 60) && !taken(runPoint(w, x), 600));
            if (t !== null) putOn('outlet', w, t, kind === 'laundry' ? 'Laundry outlets' : shared('General outlets', P.outletsPerCircuit));
          }
        }

      /* switches beside the ways in */
      const ways: { w: WallRunPiece; t: number; door: string }[] = [];
      for (const w of rs)
        for (const [door, t] of [
          [w.fromDoor, w.from + P.switchFromDoor],
          [w.toDoor, w.to - P.switchFromDoor],
        ] as const)
          if (door && w.to - w.from > 2 * P.switchFromDoor && !against(w, t, 300).some((f) => ['closet', 'fridge', 'pantry', 'shower', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge', 'sauna', 'theaterScreen'].includes(f.type)) && !ways.some((x) => x.door === door)) ways.push({ w, t, door });
      // hinged and sliding doors first, then ways through removed walls
      ways.sort((a, b) => Number(d.entities[b.door]?.kind === 'opening') - Number(d.entities[a.door]?.kind === 'opening'));
      if (!ways.length) {
        const w = [...rs].sort((a, b) => b.to - b.from - (a.to - a.from))[0]!;
        ways.push({ w, t: w.from + P.switchFromDoor, door: '' });
      }

      /* ceiling lights: a grid over the room, off walls, stairs and the wet places' glass */
      const b = room.bounds;
      const pitch = kind === 'bedroom' || kind === 'other' ? 3400 : P.lightSpacing;
      const nx = Math.max(1, Math.round((b.maxX - b.minX) / pitch));
      const ny = Math.max(1, Math.round((b.maxY - b.minY) / pitch));
      // off the seam between two containers: the beam or the walls stand there
      const offSeam = (p: Pt) => {
        const box = boxes.find((c) => c.kind === 'container' && containsPt(containerRect(c), p));
        if (box?.kind !== 'container') return false;
        const r = interiorRect(box);
        p.x = Math.max(r.minX + 400, Math.min(r.maxX - 400, p.x));
        p.y = Math.max(r.minY + 400, Math.min(r.maxY - 400, p.y));
        return true;
      };
      const spots: Pt[] = [];
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          const p = { x: b.minX + ((b.maxX - b.minX) * (i + 0.5)) / nx, y: b.minY + ((b.maxY - b.minY) * (j + 0.5)) / ny };
          if (!offSeam(p)) continue;
          if (roomOf(here, L, p) !== room) continue;
          if (walls.some((o) => containsPt(o, p, 200)) || stairs.some((o) => containsPt(o, p))) continue;
          if (spots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 900)) continue;
          spots.push(p);
        }
      if (!spots.length && containsPt(b, room.labelAt)) spots.push({ x: room.labelAt.x, y: room.labelAt.y });
      const island = fs.find((f) => f.type === 'island');
      // a room's lights stay on one circuit, also when it has more of them than the limit
      const lights = shared('Lights', P.lightsPerCircuit, spots.length + (island ? 2 : 0));
      const fan = kind === 'bedroom' && room.areaMm2 > 9e6;
      const middle = fan ? [...spots].sort((p, q) => dist(p, room.labelAt) - dist(q, room.labelAt))[0] : undefined;
      for (const p of spots) {
        if (island && containsPt(rects.get(island.id)!, p, 300)) continue;
        put(p === middle ? 'ceilingFan' : kind === 'bedroom' || kind === 'other' || kind === 'laundry' ? 'light' : 'recessed', L, p, 0, lights);
      }
      if (island) {
        const r = rects.get(island.id)!;
        const alongX = r.maxX - r.minX >= r.maxY - r.minY;
        const q = (alongX ? r.maxX - r.minX : r.maxY - r.minY) / 4;
        for (const s of [-q, q]) {
          const p = { x: island.cx + (alongX ? s : 0), y: island.cy + (alongX ? 0 : s) };
          offSeam(p); // an island may stand across it; its lights hang beside the beam
          put('pendant', L, p, 0, lights);
        }
      }
      const two = ways.length > 1 && kind !== 'bathroom';
      const chosen = ways.slice(0, two ? 2 : 1);
      for (const c of chosen) putOn(two ? 'switch3' : kind === 'theater' || kind === 'living' ? 'dimmer' : 'switch', c.w, c.t, lights);
      if (kind === 'bathroom' && !fs.some((f) => f.type.startsWith('vanity'))) {
        // no vanity drawn: one outlet on the clearest wall
        for (const w of [...rs].sort((a, b) => b.to - b.from - (a.to - a.from))) {
          const t = spotFor(w, (w.from + w.to) / 2, (x) => !against(w, x).length && !taken(runPoint(w, x), 200));
          if (t === null) continue;
          putOn('outletGfci', w, t, bath);
          break;
        }
      }
      if (kind === 'bathroom') {
        const c = chosen[0]!;
        const s = c.w.to - c.t > c.t - c.w.from ? 1 : -1;
        putOn('switch', c.w, c.t + s * 110, lights); // the fan's own switch
        const wet = fs.find((f) => /shower|tub/i.test(f.type)) ?? fs[0];
        const p = wet ? { x: (wet.cx + room.labelAt.x) / 2, y: (wet.cy + room.labelAt.y) / 2 } : room.labelAt;
        put('exhaustFan', L, p, 0, lights);
      }
      // where people sleep, also in the open
      if (kind === 'bedroom' || roomMix(fs, room.areaMm2).beds) put('smokeAlarm', L, alarmAt(room, 500), 0, 'Smoke alarms');
      if (!thermostat && (kind === 'living' || kind === 'kitchen')) {
        // an inner wall before an outside one, the longest first
        const inner = (x: WallRunPiece) => Number(d.entities[x.hostId]?.kind === 'wall');
        const start = (x: WallRunPiece) => x.from + Math.min(500, (x.to - x.from) / 2);
        const w = [...rs].sort((x, y) => inner(y) - inner(x) || y.to - y.from - (x.to - x.from)).find((x) => placeOn('thermostat', x, start(x)) !== null);
        if (w) {
          putOn('thermostat', w, start(w));
          thermostat = true;
        }
      }
    }

    /* one alarm on every storey outside the bedrooms */
    const common = here.filter((r) => !['bathroom', 'bedroom'].includes(roomKind(r, inRoom.get(r.key)!))).sort((x, y) => Number(y.tag.use === 'circulation') - Number(x.tag.use === 'circulation') || y.areaMm2 - x.areaMm2)[0];
    // people sleep in it: its own alarm hangs there already
    const alarmed = common && out.some((e) => e.levelId === L && e.type === 'smokeAlarm' && roomOf(here, L, { x: e.cx, y: e.cy }) === common);
    if (common && !alarmed) put('smokeAlarm', L, alarmAt(common, 400), 0, 'Smoke alarms');

    /* outside the exterior doors */
    for (const o of all) {
      if (o.kind !== 'opening' || o.levelId !== L || OPENING_DEFS[o.type].kind !== 'door' || o.hostId === null) continue;
      const p = openingPlacement(o, openingHost(d, o));
      if (!p || d.entities[o.hostId]?.kind !== 'container') continue;
      const outside = { x: p.center.x + p.normal.x * 400, y: p.center.y + p.normal.y * 400 };
      if (boxes.some((c) => c.kind === 'container' && containsPt(containerRect(c), outside))) continue;
      const rot: Rotation = p.normal.y < -0.5 ? 0 : p.normal.x > 0.5 ? 90 : p.normal.y > 0.5 ? 180 : 270;
      const side = (s: number): Pt => ({ x: p.center.x + p.dir.x * s, y: p.center.y + p.dir.y * s });
      // beside the door, on the other side of it or further along when a window or the corner is there
      const beside = (type: DeviceType, s: 1 | -1) => {
        const free = (x: number) => {
          const q = side(x);
          return !test({ type, cx: Math.round(q.x), cy: Math.round(q.y), rot, heightMm: DEVICE_DEFS[type].heightMm }) && !out.some((e) => e.levelId === L && e.type.endsWith('Outdoor') && dist({ x: e.cx, y: e.cy }, q) < 400);
        };
        // close to the frame only where windows leave no other wall
        const tries = [250, 450, 650, 140, 900, 1200].flatMap((m) => [s, -s].map((k) => k * (o.widthMm / 2 + m)));
        return side(tries.find(free) ?? tries[0]!);
      };
      put('lightOutdoor', L, beside('lightOutdoor', 1), rot, shared('Lights', P.lightsPerCircuit), undefined, o.id);
      if (outdoorOutlets++ < 3) put('outletOutdoor', L, beside('outletOutdoor', -1), rot, 'Outdoor outlets', undefined, o.id);
    }

    /* the panel: a clear stretch of wall on the lowest storey, a utility room or hall before a living room */
    if (!panel) {
      const rank = (r: Room) => {
        const k = roomKind(r, inRoom.get(r.key)!);
        return r.tag.use === 'utility' || k === 'laundry' ? 0 : r.tag.use === 'circulation' ? 1 : k === 'other' ? 2 : k === 'living' ? 3 : k === 'kitchen' ? 4 : k === 'theater' ? 5 : k === 'bedroom' ? 6 : 9;
      };
      // with clear floor in front of it: a panel behind a bed cannot be worked on
      outer: for (const r of [...here].sort((x, y) => rank(x) - rank(y)))
        for (const w of runsOf.get(r.key)!) {
          if (rank(r) === 9) continue;
          for (let t = w.from + 480; t <= w.to - 480; t += 200) {
            const clear = [-380, -190, 0, 190, 380].every((s) => [200, 500, 920].every((deep) => !against(w, t + s, deep).length));
            if (!clear || w.windows.some((v) => t > v.from - 480 && t < v.to + 480) || taken(runPoint(w, t), 300)) continue;
            panel = put('panel', L, runPoint(w, t), w.rot);
            break outer;
          }
        }
    }
  }
  // no clear wall anywhere: outside, where the ground in front of it is free and no door or window is near
  if (!panel) {
    const ground = all.flatMap((e) => (e.kind === 'container' && e.levelId === d.levels[0]?.id ? [e] : []));
    const taken0 = ground.map(containerRect);
    const holes = all.flatMap((o) => {
      const p = o.kind === 'opening' && o.levelId === d.levels[0]?.id && o.hostId !== null ? openingPlacement(o, openingHost(d, o)) : null;
      return p ? [{ at: p.center, half: o.kind === 'opening' ? o.widthMm / 2 : 0 }] : [];
    });
    outside: for (const [i, r] of taken0.entries())
      for (const [rot, fx, fy] of [[270, -1, 0], [90, 1, 0], [0, 0, -1], [180, 0, 1]] as const) {
        const [lo, hi] = fx ? [r.minY, r.maxY] : [r.minX, r.maxX];
        for (let t = hi - 600; t >= lo + 600; t -= 300) {
          const p = fx ? { x: fx < 0 ? r.minX : r.maxX, y: t } : { x: t, y: fy < 0 ? r.minY : r.maxY };
          const front = [-380, 0, 380].map((s) => ({ x: p.x + fx * 920 + (fx ? 0 : s), y: p.y + fy * 920 + (fx ? s : 0) }));
          if (taken0.some((q) => front.some((f) => containsPt(q, f)) || containsPt(q, { x: p.x + fx * 50, y: p.y + fy * 50 }))) continue;
          if (holes.some((h) => dist(h.at, p) < h.half + 500)) continue;
          put('panel', ground[i]!.levelId, p, rot);
          break outside;
        }
      }
  }
  return out;
}
/** “c3-24-11”: the container a place is in or on, and how far into it in decimetres, along its own sides */
export function placeName(all: readonly Entity[], levelId: string, p: Pt): string {
  for (const c of all) {
    if (c.kind !== 'container' || c.levelId !== levelId) continue;
    const r = containerRect(c);
    if (containsPt(r, p, 1)) return `${c.id}-${Math.round((p.x - r.minX) / 100)}-${Math.round((p.y - r.minY) / 100)}`;
  }
  return `${levelId}-${Math.round(p.x / 100)}-${Math.round(p.y / 100)}`;
}
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** supplies that only one of the same kind can stand for */
const OWN_SUPPLY: ReadonlySet<DeviceType> = new Set<DeviceType>(['outletRange', 'outletDryer', 'connection240']);
/**
 * The design with its electrical layout made (again): devices the layout placed before are
 * replaced; those placed or edited by hand stay, and nothing is put on top of them.
 */
export function withElectrical(d: Design): Design {
  const entities = { ...d.entities };
  // the HVAC layout's own devices stay (hvac.ts)
  for (const id in entities) {
    const e = entities[id]!;
    if (e.kind === 'device' && e.auto && deviceDef(e.type).group !== 'hvac') delete entities[id];
  }
  const base = { ...d, entities };
  const kept = Object.values(entities).filter((e): e is DeviceEntity => e.kind === 'device');
  for (const e of electricalLayout(base)) {
    if (e.type === 'panel' && kept.some((k) => k.type === 'panel')) continue;
    // an ordinary outlet beside it does not feed a range or a dryer: only one of its own kind, or a box at the very place, stands for it
    const own = OWN_SUPPLY.has(e.type);
    if (kept.some((k) => k.levelId === e.levelId && deviceDef(k.type).group === deviceDef(e.type).group && Math.hypot(k.cx - e.cx, k.cy - e.cy) < (own && k.type !== e.type ? 90 : 450))) continue;
    entities[e.id] = withinReach(d.access, e);
  }
  return base;
}

/* ------------------------------------------------------------------ circuits */

export interface Circuit {
  name: string;
  amps: number;
  poles: 1 | 2;
  /** usual copper conductor for the breaker, and its cable */
  wire: '14' | '12' | '10' | '8' | '6';
  cable: string;
  devices: DeviceEntity[];
  /** the order the cable is measured in, from the panel on: a schematic route */
  route: DeviceEntity[];
  /** cable from the panel through the devices, with slack, mm */
  cableMm: number;
}
const WIRE: [number, Circuit['wire'], string][] = [
  [15, '14', '14/2'],
  [20, '12', '12/2'],
  [30, '10', '10/3'],
  [40, '8', '8/3'],
  [50, '6', '6/3'],
];
/** Devices by circuit, with their breaker, wire and cable length. Devices without a circuit come under “Unassigned”. */
export function circuits(d: Design): Circuit[] {
  const by = new Map<string, DeviceEntity[]>();
  let panel: DeviceEntity | undefined;
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind !== 'device') continue;
    if (e.type === 'panel') panel ??= e;
    if (deviceDef(e.type).amps === 0) continue; // the panel itself, low-voltage devices
    const k = e.circuit || 'Unassigned';
    const a = by.get(k);
    if (a) a.push(e);
    else by.set(k, [e]);
  }
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const STOREY = 2896;
  const out: Circuit[] = [];
  for (const [name, devices] of by) {
    const amps = Math.max(...devices.map((e) => deviceDef(e.type).amps));
    const poles = devices.some((e) => deviceDef(e.type).poles === 2) ? 2 : 1;
    const w = WIRE.find(([a]) => amps <= a) ?? WIRE[WIRE.length - 1]!;
    // from the panel to the nearest device, on to the next nearest: along the walls, over the ceiling
    let cable = 0;
    let at = panel ?? devices[0]!;
    const route = panel ? [] : [at];
    const left = new Set(devices.filter((e) => e !== at));
    const hop = (a: DeviceEntity, b: DeviceEntity) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) + Math.abs((level.get(a.levelId) ?? 0) - (level.get(b.levelId) ?? 0)) * STOREY;
    while (left.size) {
      let next: DeviceEntity | null = null;
      for (const e of left) if (!next || hop(at, e) < hop(at, next)) next = e;
      const drop = (e: DeviceEntity) => (deviceDef(e.type).mount === 'ceiling' ? 0 : Math.max(0, 2400 - e.heightMm));
      cable += hop(at, next!) + drop(at) + drop(next!);
      left.delete(next!);
      route.push(next!);
      at = next!;
    }
    const lights3 = devices.some((e) => e.type === 'switch3') || name === 'Smoke alarms';
    out.push({ name, amps, poles, wire: w[1], cable: lights3 && poles === 1 ? `${w[2].split('/')[0]}/3` : w[2], devices, route, cableMm: Math.round(cable * (1 + ELECTRICAL_PLAN.cableSlack)) });
  }
  return out.sort((a, b) => b.poles - a.poles || a.name.localeCompare(b.name, 'en', { numeric: true }));
}
/** Equipment whose circuit depends on the product chosen: listed as missing, never given a guessed breaker. */
const BY_PRODUCT = new Set<DeviceType>(['tanklessHeater', 'inverter', 'battery', 'transferSwitch', 'criticalPanel', 'generator', 'evCharger']);
/**
 * What the panel schedule does not cover: equipment that waits for a product, and devices that need
 * a circuit and have none. An empty list means every symbol on the plan is in the schedule.
 */
export interface OpenCircuit {
  device: DeviceEntity;
  why: 'product' | 'unassigned';
}
export function openCircuits(d: Design): OpenCircuit[] {
  return Object.values(d.entities).flatMap((e): OpenCircuit[] => {
    if (e.kind !== 'device' || e.circuit) return [];
    if (BY_PRODUCT.has(e.type)) return [{ device: e, why: 'product' }];
    return deviceDef(e.type).amps > 0 && e.type !== 'panel' ? [{ device: e, why: 'unassigned' }] : [];
  });
}
/** A circuit named after its room (“Bathroom outlets”) under the new name of that room: by device, only what changes. */
export function renamedCircuits(before: Design, after: Design): Map<string, string> {
  const was = new Map(designSnapshot(before).rooms.map((r) => [r.key, r.name]));
  const changed = new Map(designSnapshot(after).rooms.flatMap((r) => (was.has(r.key) && was.get(r.key) !== r.name ? [[r.key, { old: was.get(r.key)!, now: r.name }] as const] : [])));
  const out = new Map<string, string>();
  if (!changed.size) return out;
  const { rooms } = detectRooms(after, detectSpaces(after));
  const devices = Object.values(after.entities).flatMap((e) => (e.kind === 'device' && e.circuit ? [e] : []));
  const moves = new Map<string, string>();
  for (const e of devices) {
    const f = facing(e.rot);
    const c = changed.get(roomOf(rooms, e.levelId, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 })?.key ?? '');
    if (c && (e.circuit === `${c.old} outlets` || (e.circuit!.startsWith(`${c.old} outlets `) && /^\d+$/.test(e.circuit!.slice(c.old.length + 9))))) moves.set(e.circuit!, `${c.now} outlets`);
  }
  // two circuits never end up under one name
  const taken = new Set(devices.map((e) => e.circuit!).filter((n) => !moves.has(n)));
  for (const [old, base] of moves) {
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);
    for (const e of devices) if (e.circuit === old) out.set(e.id, name);
  }
  return out;
}
/** Breaker spaces a panel needs for these circuits. */
export const breakerSpaces = (cs: readonly Circuit[]) => cs.reduce((s, c) => s + c.poles, 0);

export interface ElectricalItem {
  key: string;
  label: string;
  qty: number;
  unit: 'ea' | 'ft';
}
/** Material counted from the devices and circuits (quantities only). */
export function electricalMaterials(d: Design): ElectricalItem[] {
  const cs = circuits(d);
  const devices = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && isHouseWiring(e.type));
  const out: ElectricalItem[] = [];
  const add = (key: string, label: string, qty: number, unit: ElectricalItem['unit'] = 'ea') => {
    if (qty > 0) out.push({ key, label, qty, unit });
  };
  const n = new Map<DeviceType, number>();
  for (const e of devices) n.set(e.type, (n.get(e.type) ?? 0) + 1);
  for (const [t, q] of n) add(`device.${t}`, deviceDef(t).label, q);
  add('box.wall', 'Wall boxes with cover plates', devices.filter((e) => deviceDef(e.type).mount === 'wall' && e.type !== 'panel').length);
  add('box.ceiling', 'Ceiling boxes', devices.filter((e) => deviceDef(e.type).mount === 'ceiling' && e.type !== 'recessed' && e.type !== 'exhaustFan').length);
  const breakers = new Map<string, number>();
  const cable = new Map<string, number>();
  for (const c of cs) {
    const b = `${c.amps} A, ${c.poles}-pole`;
    breakers.set(b, (breakers.get(b) ?? 0) + 1);
    cable.set(c.cable, (cable.get(c.cable) ?? 0) + c.cableMm);
  }
  for (const [b, q] of [...breakers].sort()) add(`breaker.${b}`, `Breaker, ${b}`, q);
  for (const [k, mm] of [...cable].sort()) add(`cable.${k}`, `Copper cable ${k} with ground`, Math.ceil(mm / 304.8), 'ft');
  return out;
}

/* ------------------------------------------------------------------ protection and loads */

export type ProtectionPlace = 'bathroom' | 'kitchen' | 'laundry' | 'outdoors' | 'sink' | 'living';
export const PROTECTION_PLACES: Readonly<Record<ProtectionPlace, string>> = {
  bathroom: 'bathroom',
  kitchen: 'kitchen',
  laundry: 'laundry',
  outdoors: 'outdoors, wet',
  sink: 'near water',
  living: 'living and sleeping rooms',
};
/** an outlet this near to a basin or tub is said to be near water: a planning distance, mm */
const NEAR_WATER = 1829;
const WATER = new Set<string>(['sink', 'vanity', 'vanityDouble', 'vanitySmall', 'vanityWall', 'bathtubShower', 'sinkLaundry', 'sinkUtility', 'sinkBar', 'shower', 'bathtub', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge', 'tubFreestanding', 'washer']);
export interface CircuitProtection {
  /** places of its devices where ground-fault protection is usually asked for */
  ground: ProtectionPlace[];
  /** it serves living or sleeping rooms, where arc-fault protection is usually asked for */
  arc: boolean;
}
/**
 * Where protection has to be decided, by circuit name. It says what the electrician has to look at and
 * why; whether a device or breaker is required follows from the adopted electrical code, which this
 * program does not hold.
 */
export function circuitProtection(d: Design, cs: readonly Circuit[] = circuits(d)): Map<string, CircuitProtection> {
  const rooms = designSnapshot(d).rooms.map((r) => r.room);
  const furniture = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const kinds = new Map<string, RoomKind>();
  const inRoom = new Map<string, FurnitureEntity[]>();
  for (const f of furniture) {
    const r = roomOf(rooms, f.levelId, { x: f.cx, y: f.cy });
    if (r) inRoom.set(r.key, [...(inRoom.get(r.key) ?? []), f]);
  }
  for (const r of rooms) kinds.set(r.key, roomKind(r, inRoom.get(r.key) ?? []));
  const water = furniture.filter((f) => WATER.has(f.type)).map((f) => ({ levelId: f.levelId, r: furnitureRect(f) }));
  const out = new Map<string, CircuitProtection>();
  for (const c of cs) {
    const ground = new Set<ProtectionPlace>();
    let arc = false;
    for (const e of c.devices) {
      const g = deviceDef(e.type).group;
      if (e.type === 'outletOutdoor' || e.type === 'lightOutdoor' || e.type === 'heatPump') {
        ground.add('outdoors');
        continue;
      }
      const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
      const r = roomOf(rooms, e.levelId, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 });
      const kind = r ? kinds.get(r.key)! : 'other';
      if (c.poles === 1 && kind !== 'bathroom') arc = true;
      if (g !== 'outlet') continue;
      if (kind === 'bathroom' || kind === 'laundry') ground.add(kind);
      else if (e.type === 'outletFloor' || e.circuit?.startsWith('Kitchen counter') || e.type === 'outletRange') ground.add('kitchen');
      else if (water.some((w) => w.levelId === e.levelId && containsPt(w.r, { x: e.cx, y: e.cy }, NEAR_WATER))) ground.add('sink');
    }
    out.set(c.name, { ground: [...ground], arc });
  }
  return out;
}

export interface LoadLine {
  circuit: string;
  /** what draws the power */
  what: string;
  volts: 120 | 240;
  count: number;
  /** equipment with a data plate: its rating is not known to the program */
  plate: boolean;
}
/**
 * What the electrician's load calculation has to take in: every circuit with what is on it. No watts are
 * given: ratings come from the data plates of the equipment chosen, and the rest from the code's method.
 */
export function loadInventory(d: Design, cs: readonly Circuit[] = circuits(d)): LoadLine[] {
  const PLATE = new Set<DeviceType>(['outletRange', 'outletDryer', 'outletAppliance', 'connection240', 'heatPump', 'rangeHood', 'exhaustFan', 'freshAir', 'ceilingFan']);
  return cs.flatMap((c) => {
    const by = new Map<DeviceType, number>();
    for (const e of c.devices) if (deviceDef(e.type).group !== 'switch') by.set(e.type, (by.get(e.type) ?? 0) + 1);
    return [...by].map(([t, count]): LoadLine => ({ circuit: c.name, what: deviceDef(t).label, volts: c.poles === 2 ? 240 : 120, count, plate: PLATE.has(t) }));
  });
}
