/**
 * Another container beside a room (directive 2026-12-27, phase 25: “adding another container”): what is left when no
 * layout, smaller fixture or moved wall gives a room what it needs. A 20 ft box of the same height, or a 10 ft one, against a long
 * side of one of its containers, with an opening through both walls. Only places are made here: whether one works is
 * for the checks of the whole home to say, and an engineer designs the opening and the foundation.
 */
import { CONTAINER_SPECS, deviceDef, inText, type ContainerEntity, type Design, type JoinEntity, type SpecId } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, furnitureRect, intersectionArea, openingHost, openingPlacement, sharedFace, type Rect } from '@contain3r/geometry';
import { placeTest } from '@contain3r/engine';
import { designFacts, type Facts, type RoomFacts } from './facts.js';

export interface AddedContainer {
  next: Design;
  id: string;
  label: string;
  /** nothing stands before the opening: the room works as it is */
  clear: boolean;
  /** what had to move out of its way, in words */
  moved?: string;
}
/** width of the opening, the widest first: planning values for walking and sight, not structural ones */
const OPEN_MM = [2438, 1829] as const;
const HEAD_MM = 2134;
/** steel left between the opening and the corner posts or the end of the room */
const BESIDE_MM = 300;
/** clear floor before the opening */
const BEFORE_MM = 900;
/** step along the side when looking for a free place */
const ALONG_MM = 300;
/** and when looking for a place for the opening in it */
const ASIDE_MM = 100;
const SIDES = { north: 'the north side', south: 'the south side', west: 'the west side', east: 'the east side' } as const;

/** Names and wishes for rooms stay with the rooms: a room that grows has another key. */
export function keepTags(d: Design, f: Facts, next: Design): Design {
  const spaces = { ...next.spaces };
  const rooms = designFacts(next).rooms;
  for (const r of f.rooms) {
    const tag = d.spaces[r.room.key];
    if (!tag) continue;
    const now = rooms.find((q) => q.room.levelId === r.room.levelId && q.room.rects.some((x) => containsPt(x, r.room.labelAt)));
    if (!now || now.room.key === r.room.key) continue;
    delete spaces[r.room.key];
    spaces[now.room.key] = tag;
  }
  return { ...next, spaces };
}

/** Lights and outlets on the outside wall that the new container would be built over go along the wall to the nearest place beside it. */
function lightsAside(d: Design, id: string): { next: Design; moved?: string } {
  const box = d.entities[id];
  if (box?.kind !== 'container') return { next: d };
  const r = containerRect(box);
  const test = placeTest(d, box.levelId);
  const entities = { ...d.entities };
  const moved: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'device' || e.locked || e.levelId !== box.levelId || (e.type !== 'lightOutdoor' && e.type !== 'outletOutdoor')) continue;
    const [half, flat] = [deviceDef(e.type).size[0] / 2 + 50, e.rot === 0 || e.rot === 180];
    const over = (x: number, y: number) => x + (flat ? half : 60) > r.minX && x - (flat ? half : 60) < r.maxX && y + (flat ? 60 : half) > r.minY && y - (flat ? 60 : half) < r.maxY;
    if (!over(e.cx, e.cy)) continue;
    const at = Array.from({ length: 80 }, (_, n) => (n % 2 ? -1 : 1) * 50 * (Math.floor(n / 2) + 1)).map((t) => ({ ...e, cx: e.cx + (flat ? t : 0), cy: e.cy + (flat ? 0 : t) })).find((q) => !over(q.cx, q.cy) && !test(q));
    if (!at) continue;
    entities[e.id] = at;
    moved.push(inText(deviceDef(e.type).label));
  }
  return moved.length ? { next: { ...d, entities }, moved: `Moved along the outside wall, beside the new container: ${moved.join(', ')}.` } : { next: d };
}

/** Places for one more container beside a room on the lowest floor, one for each long side, and a shorter one there that leaves everything in its place when the longer one does not. */
export function containersBeside(d: Design, f: Facts, room: RoomFacts): AddedContainer[] {
  const levelId = room.room.levelId;
  if (d.levels[0]?.id !== levelId) return [];
  const here = Object.values(d.entities).filter((e) => e.levelId === levelId);
  const inTheWay = here.flatMap((e) => (e.kind === 'container' || e.kind === 'outdoor' ? (entityRect(d, e) ?? []) : []));
  const places = here.flatMap((o) => (o.kind === 'opening' ? (openingPlacement(o, openingHost(d, o)) ?? []) : []));
  const stands = here.flatMap((e) => (e.kind === 'furniture' ? [furnitureRect(e)] : e.kind === 'outdoor' && e.type === 'stairsInterior' ? [entityRect(d, e)!] : []));
  const out: AddedContainer[] = [];
  for (const id of [...room.room.containerIds].sort()) {
    const host = d.entities[id];
    if (host?.kind !== 'container' || host.spec === 'custom') continue;
    const high = CONTAINER_SPECS[host.spec].highCube;
    const h = containerRect(host);
    const lying = h.maxX - h.minX > h.maxY - h.minY;
    const [lo, hi] = lying ? [h.minX, h.maxX] : [h.minY, h.maxY];
    // where along the side the room is
    const parts = room.room.rects.filter((q) => intersectionArea(q, h) > 0).map((q) => (lying ? [q.minX, q.maxX] : [q.minY, q.maxY]) as [number, number]);
    if (!parts.length) continue;
    const [from, to] = [Math.max(lo, Math.min(...parts.map((p) => p[0]))), Math.min(hi, Math.max(...parts.map((p) => p[1])))];
    for (const low of [true, false]) {
      const edge = lying ? (low ? h.minY : h.maxY) : low ? h.minX : h.maxX;
      const find = (freeOnly: boolean): Omit<AddedContainer, 'label'> & { ft: number } | null => {
        const mid = (from + to) / 2;
        for (const spec of (high ? ['20hc', '10hc'] : ['20std', '10std']) as SpecId[]) {
          const { lengthMm: L, widthMm: W } = CONTAINER_SPECS[spec].external;
          const [first, last] = hi - lo >= L ? [lo, hi - L] : [lo, lo];
          // over the middle of the room first, then further along where windows or doors are in the way
          const starts = Array.from({ length: Math.floor((last - first) / ALONG_MM) + 1 }, (_, n) => first + n * ALONG_MM).concat(last).sort((p, q) => Math.abs(p + L / 2 - mid) - Math.abs(q + L / 2 - mid) || p - q);
          for (const clear of freeOnly ? [true] : [true, false]) for (const wide of OPEN_MM)
            for (const start of starts) {
              // the opening leads from the room, clear of the corner posts of both
              const [a0, a1] = [Math.max(from, start, lo) + BESIDE_MM, Math.min(to, start + L, hi) - BESIDE_MM];
              if (a1 - a0 < wide) continue;
              const [a, b] = low ? [edge - W, edge] : [edge, edge + W];
              const r: Rect = lying ? { minX: start, maxX: start + L, minY: a, maxY: b } : { minX: a, maxX: b, minY: start, maxY: start + L };
              if (inTheWay.some((q) => intersectionArea(q, r) > 1000)) continue;
              // no window or door of the home is built over
              if (places.some((p) => Math.abs((lying ? p.center.y : p.center.x) - edge) < 200 && (lying ? p.center.x : p.center.y) + p.widthMm / 2 > start && (lying ? p.center.x : p.center.y) - p.widthMm / 2 < start + L)) continue;
              const id = `added-${host.id}-${low ? 'low' : 'high'}`.slice(0, 60);
              if (d.entities[id]) continue;
              const box: ContainerEntity = { id, kind: 'container', levelId, spec, cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, rot: lying ? 0 : 90, label: `${room.name}, extension`, ...(host.finishes ? { finishes: host.finishes } : {}) };
              const face = sharedFace(h, containerRect(box));
              if (!face) continue;
              // with room to walk before it, or else where what stands there has to move
              const free = (t: number) => {
                const [n, o] = low ? [edge, edge + BEFORE_MM] : [edge - BEFORE_MM, edge];
                const z = lying ? { minX: t, maxX: t + wide, minY: n, maxY: o } : { minX: n, maxX: o, minY: t, maxY: t + wide };
                return !stands.some((q) => intersectionArea(q, z) > 1000);
              };
              const best = Math.max(a0, Math.min(a1 - wide, mid - wide / 2));
              // as near the middle as nothing stands before it
              const spots = [best, a0, a1 - wide, ...Array.from({ length: Math.floor((a1 - wide - a0) / ASIDE_MM) }, (_, n) => a0 + (n + 1) * ASIDE_MM).sort((p, q) => Math.abs(p - best) - Math.abs(q - best) || p - q)];
              const at = clear ? spots.find(free) : best;
              if (at === undefined) continue;
              const join: JoinEntity = { id: `${id}-way`, kind: 'join', levelId, a: host.id, b: id, status: 'preliminary-engineering', removal: { offsetMm: Math.round(at - face.from), widthMm: wide, sillMm: 0, headMm: HEAD_MM } };
              return { next: { ...d, entities: { ...d.entities, [id]: box, [join.id]: join } }, id, clear, ft: CONTAINER_SPECS[spec].nominalFt };
            }
        }
        return null;
      };
      const first = find(false);
      if (!first) continue;
      // where the longer one needs the room arranged anew, a shorter one may leave everything where it is
      const other = first.clear ? null : find(true);
      const side = lying ? (low ? 'north' : 'south') : low ? 'west' : 'east';
      for (const got of [first, ...(other ? [other] : [])]) { const beside = lightsAside(got.next, got.id); out.push({ id: got.id, clear: got.clear, ...(beside.moved ? { moved: beside.moved } : {}), next: keepTags(d, f, beside.next), label: `Another container, ${got.ft} ft, on ${SIDES[side]} of ${room.name}` }); }
    }
  }
  return out;
}
