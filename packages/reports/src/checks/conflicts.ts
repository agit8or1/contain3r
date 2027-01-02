/**
 * Conflicts between trades (blueprint directive §18): places where two parts of the design want the
 * same space. Geometry only, from the same runs, marks and positions the drawings show. The runs of
 * pipes and ducts are schematic, so what is found on them is a warning to settle, not a clash of
 * built parts. An empty list means none of these tests found anything, not that there is none.
 */
import { SUPPORT_CLEAR_MM, circuits, designSnapshot, hvacPlan, plumbingPlan, supportPlan, wireCrossings, jointCrossings, wiringRuns, type PipeRun, type PlumbingPlan } from '@contain3r/engine';
import { inText, FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, deviceDef, formatLength, resolveDoor, splitAtSteel, systemFor, type Design, type DeviceEntity, type Entity, type FurnitureEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, expand, facing, furnitureRect, hostSpan, inTheWay, intersectionArea, openingHost, openingPlacement, pocketCavity, type Pt, type Rect } from '@contain3r/geometry';
import { furnitureClashes } from '@contain3r/render3d';
import { volumeClashes } from './volumes.js';

export const CONFLICT_SEVERITY = { error: 'Error', warning: 'Warning', note: 'For the trades' } as const;
export type ConflictSeverity = keyof typeof CONFLICT_SEVERITY;
/** a run of a pipe or duct as it is drawn, in the floor or under the ceiling of its level */
export interface RunPath {
  levelId: string;
  pts: Pt[];
  high: boolean;
}
export interface Conflict {
  /** the same for the same parts, however often it is made: K-1A2B */
  id: string;
  severity: ConflictSeverity;
  /** what meets what: “Pocket door and device” */
  kind: string;
  ids: string[];
  levelId: string;
  at: Pt;
  text: string;
  /** what has to be known or decided */
  need: string;
  fix: string;
  /** drawings it shows on */
  sheets: string[];
  /** the pipes or ducts it is about, as they are drawn */
  paths?: RunPath[];
}
export const CONFLICT_NOTICE =
  'Where parts of different trades want the same space, found from the drawing. Pipe and duct runs are schematic. Hidden framing, member sizes and slopes are not in the design, so conflicts with them cannot be found here.';

/** planning clearance in front of an electrical panel, mm; the electrician confirms the code’s */
const PANEL_SPACE = { widthMm: 762, deepMm: 914 } as const;
const JOIN_NEAR = 120;
/** a wall of the floor above this near to the middle of a fixture can take its vent: about half a tub and the wall, a planning value */
const VENT_NEAR = 900;
const sidesOf = (r: Rect): Rect[] => [{ ...r, maxX: r.minX }, { ...r, minX: r.maxX }, { ...r, maxY: r.minY }, { ...r, minY: r.maxY }];
/** headroom under ducts and beams that is pointed out below this: a planning value (7 ft), as for a low ceiling */
const LOW_MM = 2134;
/** half a duct and half a drain: both are drawn as lines, and which side of each other they are on is not known, mm */
const DUCT_NEAR = 150;
/** a corner post with its weld is about 7 in each way, mm */
const POST_MM = 178;
const SUPPORT_NEAR = SUPPORT_CLEAR_MM;

const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return ((h ^ (h >>> 16)) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
};
const around = (ps: readonly Pt[], by = 0): Rect => expand({ minX: Math.min(...ps.map((p) => p.x)), maxX: Math.max(...ps.map((p) => p.x)), minY: Math.min(...ps.map((p) => p.y)), maxY: Math.max(...ps.map((p) => p.y)) }, by);
const meets = (a: Rect, b: Rect) => Math.min(a.maxX, b.maxX) >= Math.max(a.minX, b.minX) && Math.min(a.maxY, b.maxY) >= Math.max(a.minY, b.minY);
/** square runs only: every piece is along x or y */
const pieces = (pts: readonly Pt[]) => pts.slice(1).map((b, i) => ({ a: pts[i]!, b, rect: around([pts[i]!, b]) })).filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 1);
/** the pieces of a drain with how far it hangs at both ends of each: it falls evenly from one end of the run to the other */
const hanging = (pts: readonly Pt[], below: { from: number; to: number }) => {
  const all = pieces(pts);
  const length = (s: (typeof all)[number]) => Math.abs(s.b.x - s.a.x) + Math.abs(s.b.y - s.a.y);
  const total = all.reduce((n, s) => n + length(s), 0);
  let at = 0;
  return all.map((s) => {
    const deep = () => below.from + ((below.to - below.from) * at) / total;
    const from = deep();
    at += length(s);
    return { ...s, from, to: deep() };
  });
};
/** the deepest it hangs within a room */
const lowestIn = (s: ReturnType<typeof hanging>[number], r: Rect): number => {
  const along = Math.abs(s.b.x - s.a.x) > Math.abs(s.b.y - s.a.y) ? ('x' as const) : ('y' as const);
  const [lo, hi] = along === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY];
  const deep = (p: Pt) => s.from + ((s.to - s.from) * (Math.min(hi, Math.max(lo, p[along])) - s.a[along])) / (s.b[along] - s.a[along]);
  return Math.round(Math.max(deep(s.a), deep(s.b)));
};
const gap = (p: Pt, r: Rect) => Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minY - p.y, 0, p.y - r.maxY));

const high = (rs: readonly { levelId: string; pts: Pt[] }[]): RunPath[] => rs.map((r) => ({ levelId: r.levelId, pts: r.pts, high: true }));
const low0 = (rs: readonly { levelId: string; pts: Pt[] }[]): RunPath[] => rs.map((r) => ({ levelId: r.levelId, pts: r.pts, high: false }));

export function conflicts(d: Design): Conflict[] {
  const es = Object.values(d.entities);
  const boxes = es.filter((e) => e.kind === 'container');
  if (!boxes.length) return [];
  const snap = designSnapshot(d);
  const storey = new Map(d.levels.map((l, i) => [l.id, i]));
  const sheet = (letter: string, levelId: string) => `${letter}-${101 + (storey.get(levelId) ?? 0)}`;
  const byId = new Map<string, Conflict>();
  const say = (c: Omit<Conflict, 'id' | 'sheets'> & { on: string }) => {
    const { on, ...rest } = c;
    const key = `${c.kind}|${c.levelId}|${[...c.ids].sort().join('|')}`;
    let id = `K-${hash(key)}`;
    for (let n = 1; byId.has(id) && byId.get(id)!.text !== c.text; n++) id = `K-${hash(`${key}#${n}`)}`;
    byId.set(id, { id, ...rest, sheets: [...on].map((l) => sheet(l, c.levelId)) });
  };
  const roomAt = (levelId: string, p: Pt) => snap.rooms.find((r) => r.levelId === levelId && r.room.rects.some((q) => containsPt(q, p)));
  const where = (levelId: string, p: Pt) => {
    const r = roomAt(levelId, p);
    return r ? ` in ${r.mark} ${r.name}` : '';
  };
  const mark = (id: string) => snap.marks.openings.get(id) ?? '';
  const name = (e: Entity): string => (e.kind === 'furniture' ? inText(FURNITURE_DEFS[e.type].label) : e.kind === 'device' ? inText(deviceDef(e.type).label) : e.kind === 'opening' ? `${inText(OPENING_DEFS[e.type].label)} ${mark(e.id)}` : e.kind === 'wall' ? `interior wall ${snap.marks.walls.get(e.id) ?? ''}` : e.kind === 'container' ? `container ${snap.marks.containers.get(e.id) ?? ''}` : 'item');
  const devices = es.filter((e): e is DeviceEntity => e.kind === 'device');
  const furniture = es.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const water = plumbingPlan(d);

  /* the cavity a pocket door slides into holds no box, pipe or other opening */
  for (const o of es) {
    if (o.kind !== 'opening') continue;
    const door = resolveDoor(o);
    if (door?.operation !== 'pocket') continue;
    const host = openingHost(d, o);
    const p = openingPlacement(o, host);
    if (!p || !host || o.hostId === null) continue;
    const { rect: cavity, mid, from, to } = pocketCavity(d, o)!;
    const base = { levelId: o.levelId, at: mid };
    if (host.kind === 'container') {
      say({ ...base, on: 'A', severity: 'error', kind: 'Pocket door and steel wall', ids: [o.id, host.id], text: `Pocket door ${mark(o.id)} is in a corrugated steel wall, which has no cavity for the leaf.`, need: 'A framed wall for the pocket', fix: 'Use a barn or hinged door, or build a framed wall inside the steel.' });
      continue;
    }
    const [lo, hi] = hostSpan(host, o.side);
    if (from < lo - 2 || to > hi + 2) say({ ...base, on: 'A', severity: 'error', kind: 'Pocket door and wall end', ids: [o.id, host.id], text: `The pocket of door ${mark(o.id)} runs ${Math.round(Math.max(lo - from, to - hi))} mm past the end of its wall.`, need: 'A wall at least twice the door’s width', fix: 'Slide it to the other side, move the door, or use a barn door.' });
    for (const x of es) if (x.kind === 'opening' && x.id !== o.id && x.hostId === host.id && x.offsetMm - x.widthMm / 2 < to - 2 && x.offsetMm + x.widthMm / 2 > from + 2) say({ ...base, on: 'A', severity: 'error', kind: 'Pocket door and opening', ids: [o.id, x.id], text: `Door ${mark(o.id)} slides into the wall where the ${name(x)} is.`, need: 'Clear wall for the pocket', fix: 'Slide it to the other side or move one of the two.' });
    for (const e of devices) if (e.levelId === o.levelId && deviceDef(e.type).mount === 'wall' && containsPt(cavity, { x: e.cx, y: e.cy })) say({ ...base, at: { x: e.cx, y: e.cy }, on: 'AE', severity: 'error', kind: 'Pocket door and device', ids: [o.id, e.id], text: `The ${name(e)} is on the pocket of door ${mark(o.id)}: its box and cable would be where the leaf slides.`, need: 'A place for the device outside the pocket', fix: 'Move the device past the pocket or to another wall.' });
    // a wall that stands against the pocket: the thin wall there takes no stud to fasten it to, and its screws reach the leaf
    const flat = cavity.maxX - cavity.minX > cavity.maxY - cavity.minY;
    const within = flat ? { ...cavity, minX: cavity.minX + 40, maxX: cavity.maxX - 40 } : { ...cavity, minY: cavity.minY + 40, maxY: cavity.maxY - 40 };
    for (const w of es) {
      if (w.kind !== 'wall' || w.id === host.id || w.levelId !== o.levelId || !meets(expand(around([{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }], 1), w.thicknessMm / 2), within)) continue;
      say({ ...base, on: 'A', severity: 'note', kind: 'Pocket door and crossing wall', ids: [o.id, w.id], text: `The ${name(w)} meets the wall of door ${mark(o.id)} at its pocket, where there is no full stud to fasten it to.`, need: 'The frame of the pocket door and where it can be fastened to', fix: 'Fasten that wall at floor and ceiling only, with screws too short to reach the leaf, or let the door slide to the other side.' });
    }
    const wet = furniture.filter((f) => f.levelId === o.levelId && water.fixtures.some((w) => w.id === f.id) && intersectionArea(expand(furnitureRect(f), 60), cavity) > 0);
    for (const f of wet) say({ ...base, on: 'AP', severity: 'warning', kind: 'Pocket door and plumbing', ids: [o.id, f.id], text: `The ${name(f)} stands against the pocket of door ${mark(o.id)}: no pipe fits in that part of the wall.`, need: 'Where its supply, drain and vent run', fix: 'Bring the pipes up through the floor, or move the door or the fixture.' });
  }

  /* room to stand at the panel */
  for (const e of devices) {
    if (e.type !== 'panel') continue;
    const f = facing(e.rot);
    const side = { x: -f.y, y: f.x };
    const w = PANEL_SPACE.widthMm / 2;
    const zone = around([-w, w].flatMap((t) => [20, PANEL_SPACE.deepMm].map((k) => ({ x: e.cx + side.x * t + f.x * k, y: e.cy + side.y * t + f.y * k }))));
    const near = furniture.filter((x) => x.levelId === e.levelId && intersectionArea(furnitureRect(x), zone) > 1e4);
    if (near.length) say({ on: 'E', severity: 'warning', kind: 'Panel and furniture', ids: [e.id, ...near.map((x) => x.id)], levelId: e.levelId, at: { x: e.cx, y: e.cy }, text: `${near.length === 1 ? `A ${name(near[0]!)} stands` : `${near.length} items stand`} in the space kept clear in front of the electrical panel${where(e.levelId, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 })}.`, need: 'The working space the electrical code asks for, from the electrician', fix: 'Move the furniture or the panel.' });
  }

  /* where walls between containers were removed, a beam is needed: ceiling fixtures and ducts */
  const beams = snap.structural.filter((x) => x.kind === 'removal').flatMap((x) => {
    const cut = x.cuts[0];
    const c = cut && d.entities[cut.containerId];
    if (!cut || c?.kind !== 'container') return [];
    const r = containerRect(c);
    const flat = cut.side === 'north' || cut.side === 'south';
    const line = { north: r.minY, south: r.maxY, west: r.minX, east: r.maxX }[cut.side];
    const [from, to] = flat ? [r.minX + cut.fromMm, r.minX + cut.toMm] : [r.minY + cut.fromMm, r.minY + cut.toMm];
    return [{ x, rect: flat ? { minX: from, maxX: to, minY: line, maxY: line } : { minX: line, maxX: line, minY: from, maxY: to } }];
  });
  for (const b of beams) {
    const lit = devices.filter((e) => e.levelId === b.x.levelId && deviceDef(e.type).mount === 'ceiling' && gap({ x: e.cx, y: e.cy }, b.rect) < JOIN_NEAR);
    if (lit.length) say({ on: 'ES', severity: 'warning', kind: 'Ceiling fixture and beam line', ids: [b.x.id, ...lit.map((e) => e.id)], levelId: b.x.levelId, at: { x: lit[0]!.cx, y: lit[0]!.cy }, text: `${lit.length === 1 ? `A ${name(lit[0]!)} is` : `${lit.length} ceiling fixtures are`} on the line of removed wall ${b.x.mark}, where the engineer will need a beam.`, need: 'The beam’s size and depth', fix: 'Move the fixtures clear of the line.' });
  }
  const air = hvacPlan(d);
  for (const u of air.units) {
    const runs = air.runs.filter((r) => r.from === u.mark && r.system !== 'lineset' && r.system !== 'condensate');
    const meet = (r: (typeof runs)[number], b: (typeof beams)[number]) => r.levelId === b.x.levelId && pieces(r.pts).some((s) => meets(s.rect, b.rect));
    const hit = beams.filter((b) => runs.some((r) => meet(r, b)));
    if (hit.length) say({ paths: high(runs.filter((r) => hit.some((b) => meet(r, b)))), on: 'MS', severity: 'warning', kind: 'Duct and beam line', ids: [u.id, ...hit.map((b) => b.x.id)], levelId: u.levelId, at: u.at, text: `The duct of ${u.mark} (${inText(u.label)}) crosses ${hit.map((b) => b.x.mark).join(', ')}, where a wall was removed and a beam is needed.`, need: 'The beam’s depth and whether it may be pierced', fix: 'Run the duct below the beam, or to a nearer outside wall.' });
  }

  /* the height left under ducts and beams, once somebody entered how far they hang down */
  const roofOf = (id: string) => (d.insulation && !d.insulation.unconditioned?.includes(id) ? splitAtSteel(systemFor(d.insulation, id, 'roof')?.layers ?? []).inside : []);
  const thick = (id: string, cavityOnly: boolean) => roofOf(id).reduce((n, l) => n + (!cavityOnly || l.kind === 'service-cavity' ? (l.thicknessMm ?? 0) : 0), 0);
  const len = (mm: number) => formatLength(mm, d.units);
  const low = (what: 'Duct' | 'Beam', depth: number, on: string, touches: (r: (typeof snap.rooms)[number]) => { id: string; at: Pt; paths?: RunPath[] } | null) => {
    for (const r of snap.rooms) {
      const hit = touches(r);
      if (!hit) continue;
      // the least room above the ceiling of its containers: a duct lies in the service cavity, a beam behind the whole build-up
      const hidden = Math.min(...r.room.containerIds.map((id) => thick(id, what === 'Duct')));
      const left = r.ceilingMm - Math.max(0, depth - hidden);
      if (left >= LOW_MM || left >= r.ceilingMm) continue;
      const word = what === 'Duct' ? 'a duct' : 'the beam of a removed wall';
      say({ on, severity: 'warning', kind: `${what} and ceiling height`, ids: [hit.id, ...r.room.containerIds], levelId: r.levelId, at: hit.at, ...(hit.paths ? { paths: hit.paths } : {}), text: `${r.mark} ${r.name}: ${len(left)} is left under ${word} ${len(depth)} high${hidden ? `, with ${len(Math.min(hidden, depth))} of it above the ceiling` : ''}; the ceiling is at ${len(r.ceilingMm)}. Boards around it take more.`, need: `${len(LOW_MM)} of headroom, a planning value`, fix: what === 'Duct' ? 'Use a flatter or shorter duct, lead it over a hall, closet or cabinets, or use units without ducts.' : 'Ask the engineer for a shallower beam or one more post, or keep part of the wall.' });
    }
  };
  if (d.overhead?.ductMm)
    low('Duct', d.overhead.ductMm, 'M', (r) => {
      const over = air.runs.filter((q) => q.levelId === r.levelId && q.system !== 'lineset' && q.system !== 'condensate' && pieces(q.pts).some((s) => r.room.rects.some((f) => meets(s.rect, f))));
      const unit = over[0] && air.units.find((x) => x.mark === over[0]!.from);
      return unit ? { id: unit.id, at: unit.at, paths: high(over) } : null;
    });
  if (d.overhead?.beamMm)
    low('Beam', d.overhead.beamMm, 'S', (r) => {
      const b = beams.find((q) => q.x.levelId === r.levelId && r.room.rects.some((f) => meets(expand(q.rect, JOIN_NEAR), f)));
      return b ? { id: b.x.id, at: { x: (b.rect.minX + b.rect.maxX) / 2, y: (b.rect.minY + b.rect.maxY) / 2 } } : null;
    });

  /* what the air conditioning runs through the steel: a corner post carries the container and is never cut, and there is no floor over a stair */
  const posts = boxes.flatMap((c) => {
    if (c.kind !== 'container') return [];
    const r = containerRect(c);
    return [r.minX, r.maxX - POST_MM].flatMap((x) => [r.minY, r.maxY - POST_MM].map((y) => ({ c, rect: { minX: x, maxX: x + POST_MM, minY: y, maxY: y + POST_MM } })));
  });
  for (const u of air.units) {
    const runs = air.runs.filter((r) => r.from === u.mark);
    // where it leaves the building: runs along the outside pass in front of the posts
    for (const end of air.ends) {
      if (end.mark !== u.mark) continue;
      const post = posts.find((q) => q.c.levelId === end.levelId && containsPt(expand(q.rect, 1), end.at));
      if (post) say({ paths: high(runs.filter((r) => r.system === end.what)), on: 'MS', severity: 'warning', kind: 'Air conditioning and corner post', ids: [u.id, post.c.id], levelId: end.levelId, at: end.at, text: `As drawn, the ${end.what === 'exhaust' ? 'exhaust duct' : 'condensate drain'} of ${u.mark} (${inText(u.label)}) goes out through a corner post of ${name(post.c)}.`, need: 'A way through the wall beside the post', fix: 'Move the unit along its wall: corner posts carry the container and are never cut.' });
    }
    const holes = es.filter((e) => {
      const i = storey.get(e.levelId) ?? -1;
      const r = e.kind === 'outdoor' && e.type === 'stairsInterior' ? entityRect(d, e) : null;
      // the ceiling of the floor the stairs start on is open there
      return !!r && runs.some((q) => q.levelId === d.levels[i]?.id && q.system !== 'lineset' && q.system !== 'condensate' && pieces(q.pts).some((s) => meets(s.rect, r)));
    });
    if (holes.length) say({ paths: high(runs.filter((q) => q.system !== 'lineset' && q.system !== 'condensate' && q.levelId === holes[0]!.levelId)), on: 'MA', severity: 'warning', kind: 'Duct and stair opening', ids: [u.id, ...holes.map((e) => e.id)], levelId: holes[0]!.levelId, at: u.at, text: `As drawn, the duct of ${u.mark} (${inText(u.label)}) runs through the opening over the stairs, where there is no ceiling.`, need: 'A way around the opening', fix: 'Move the unit, or lead the duct to an outside wall on its own side of the stairs.' });
  }

  /* pipes of an upper floor hang in the ceiling of the rooms below: its beams, its ducts and the hole of a stair.
     Beam sizes and duct heights are not in the design, so whether they really clash is for the trades to settle; no pipe can hang in a hole. */
  const kinds = (rs: readonly PipeRun[]) => [...(rs.some((r) => r.system === 'drain') ? ['a drain'] : []), ...(rs.some((r) => r.system !== 'drain') ? ['water pipes'] : [])].join(' and ');
  const crossing = (r: PipeRun, q: Rect) => pieces(r.pts).find((s) => meets(s.rect, q));
  d.levels.slice(1).forEach((l, i) => {
    const below = d.levels[i]!;
    const runs = water.runs.filter((r) => r.levelId === l.id);
    if (!runs.length) return;
    const above = `of the ${l.name} floor`;
    for (const b of beams) {
      if (b.x.levelId !== below.id) continue;
      const hit = runs.filter((r) => crossing(r, b.rect));
      if (!hit.length) continue;
      const s = crossing(hit[0]!, b.rect)!;
      const at = { x: Math.max(s.rect.minX, b.rect.minX), y: Math.max(s.rect.minY, b.rect.minY) };
      const low = Math.max(0, ...hit.map((r) => Math.max(r.belowMm?.from ?? 0, r.belowMm?.to ?? 0)));
      say({ paths: low0(hit), on: 'PS', severity: 'note', kind: 'Pipes and beam line', ids: [b.x.id], levelId: below.id, at, text: `Under the floor above, ${kinds(hit)} ${above} cross${hit.length === 1 && hit[0]!.system === 'drain' ? 'es' : ''} ${b.x.mark}, where a wall was removed and a beam is needed.${low ? ` The drain hangs up to ${formatLength(low, d.units)} below the frame.` : ''}`, need: 'The beam’s depth and whether it may be pierced', fix: 'Keep the fixtures and their drop to one side of the beam, or run the pipes below it in a lowered ceiling.' });
    }
    for (const u of air.units) {
      const ducts = air.runs.filter((r) => r.from === u.mark && r.levelId === below.id && r.system !== 'lineset' && r.system !== 'condensate').flatMap((r) => pieces(r.pts));
      const hit = runs.filter((r) => r.system === 'drain' && ducts.some((q) => crossing(r, expand(q.rect, DUCT_NEAR))));
      if (hit.length) say({ paths: [...low0(hit), ...high(air.runs.filter((r) => r.from === u.mark && r.levelId === below.id && r.system !== 'lineset' && r.system !== 'condensate'))], on: 'MP', severity: 'note', kind: 'Drain and duct', ids: [u.id], levelId: below.id, at: u.at, text: `A drain ${above} crosses or touches the duct of ${u.mark} (${inText(u.label)}) in the ceiling below it.`, need: 'The height of the duct and of the drain, which has to keep its fall', fix: 'Run the duct below the drain, or to another outside wall: the drain cannot go around it upwards.' });
    }
    for (const e of es) {
      if (e.kind !== 'outdoor' || e.type !== 'stairsInterior' || e.levelId !== below.id) continue;
      const r = entityRect(d, e);
      const hit = r ? runs.filter((x) => crossing(x, r)) : [];
      if (hit.length) say({ paths: low0(hit), on: 'P', severity: 'warning', kind: 'Pipes and stair opening', ids: [e.id], levelId: below.id, at: { x: e.cx, y: e.cy }, text: `As drawn, ${kinds(hit)} ${above} run through the opening over the stairs, where there is no floor.`, need: 'A way around the opening with enough fall for the drain', fix: 'Move the fixtures to the side of the stairs where the pipes go down, or plan a second drop.' });
    }
  });

  /* a drain of the floor above hangs under its frame, lower the longer it runs: the height left where it crosses a room.
     How far it hangs is worked out from the runs as drawn, at the usual slope, all to one stack: a second one is the plumber's to place, so it is a note. */
  d.levels.slice(1).forEach((l, i) => {
    const below = d.levels[i]!;
    const hung = water.runs.flatMap((r) => (r.system === 'drain' && r.levelId === l.id && r.belowMm ? [{ r, parts: hanging(r.pts, r.belowMm) }] : []));
    if (!hung.length) return;
    for (const r of snap.rooms) {
      if (r.levelId !== below.id) continue;
      const over = hung.flatMap(({ r: run, parts }) => parts.flatMap((p) => r.room.rects.flatMap((f) => (meets(p.rect, f) ? [{ run, mm: lowestIn(p, f) }] : []))));
      if (!over.length) continue;
      const worst = over.reduce((a, b) => (b.mm > a.mm ? b : a));
      const hidden = Math.min(...r.room.containerIds.map((id) => thick(id, true)));
      const left = r.ceilingMm - Math.max(0, worst.mm - hidden);
      if (left >= LOW_MM || left >= r.ceilingMm) continue;
      say({ on: 'PA', severity: 'note', kind: 'Drain and ceiling height', ids: [...r.room.containerIds], levelId: below.id, at: worst.run.pts[0]!, paths: low0([...new Set(over.map((o) => o.run))]), text: `${r.mark} ${r.name}: ${len(left)} is left under a drain of the ${l.name} floor, which hangs up to ${len(worst.mm)} below the frame there at the usual slope${hidden ? `, with ${len(Math.min(hidden, worst.mm))} of it above the ceiling` : ''}; the ceiling is at ${len(r.ceilingMm)}. Boards around it take more.`, need: `${len(LOW_MM)} of headroom, a planning value, and how the plumber runs the drain`, fix: 'Ask the plumber for a second stack that goes down near that bathroom: the drawing has one stack for the whole home. Or put the bathroom nearer to the stack, so its drain is shorter.' });
    }
  });

  /* vents of the drains go up to the open air: through the storey above in a wall, and not up through a deck people sit on.
     Vents are not drawn, so this is said for the trades wherever no wall of the floor above is near the fixtures. */
  d.levels.slice(1).forEach((l, i) => {
    const below = d.levels[i]!;
    const walls = es.flatMap((e) => (e.levelId !== l.id ? [] : e.kind === 'wall' ? [around([{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }])] : e.kind === 'container' ? sidesOf(containerRect(e)) : []));
    const decks = es.flatMap((e) => (e.kind === 'outdoor' && e.levelId === l.id && e.type !== 'framedFloor' && OUTDOOR_DEFS[e.type].kind === 'deck' ? [{ id: e.id, rect: entityRect(d, e)! }] : []));
    const by = new Map<string, { fs: typeof water.fixtures; over: string; id: string; deck: boolean }>();
    for (const f of water.fixtures) {
      if (f.levelId !== below.id || !f.drainIn) continue;
      const deck = decks.find((q) => containsPt(q.rect, f.at));
      const over = roomAt(l.id, f.at);
      if (!deck && (!over || walls.some((q) => gap(f.at, q) < VENT_NEAR))) continue;
      const id = deck?.id ?? over!.key;
      const g = by.get(id) ?? { fs: [], over: deck ? 'the deck' : over!.name, id, deck: !!deck };
      g.fs.push(f);
      by.set(id, g);
    }
    for (const g of by.values()) {
      const what = [...new Set(g.fs.map((f) => inText(f.label)))].join(', ');
      say({ on: 'PA', severity: 'note', kind: g.deck ? 'Drain vent and deck above' : 'Drain vent and room above', ids: [...g.fs.map((f) => f.id), ...(g.deck ? [g.id] : [])], levelId: below.id, at: g.fs[0]!.at, text: g.deck ? `Over the ${what} on the ${below.name} floor people sit on ${g.over}: the vent of these drains cannot end there.` : `Over the ${what} on the ${below.name} floor is the open floor of ${g.over} (${l.name}), with no wall near to take the vent of these drains up.`, need: 'A way for the vent to the open air, by the licensed plumber', fix: g.deck ? 'Lead the vent sideways under the ceiling to an outside wall or a roof nobody uses.' : 'Lead the vent sideways under the ceiling to a wall that goes on above, or box it in a corner of the room above.' });
    }
  });

  /* drains: the supports they pass, and the steel floor rails they go through */
  drains(d, water, say);

  /* cabinets and appliances in front of windows, items in the way of doors */
  const seen = new Set<string>();
  for (const c of furnitureClashes(d)) {
    const m = /^(.+) × (.+) \(\w+\)$/.exec(c)!;
    const [a, b] = [d.entities[m[1]!], d.entities[m[2]!]];
    const k = [m[1], m[2]].sort().join('|');
    if (!a || !b || a.kind !== 'furniture' || seen.has(k)) continue;
    seen.add(k);
    say({ on: 'A', severity: 'error', kind: b.kind === 'opening' ? 'Furniture and door' : 'Items through each other', ids: [a.id, b.id], levelId: a.levelId, at: { x: a.cx, y: a.cy }, text: `The ${name(a)}${where(a.levelId, { x: a.cx, y: a.cy })} stands through the ${name(b)}${b.kind === 'opening' ? ' when it is open' : ''}.`, need: 'Which of the two moves', fix: 'Move or turn one of them.' });
  }
  const front = new Map<string, string[]>();
  for (const p of inTheWay(d)) front.set(p.openingId, [...(front.get(p.openingId) ?? []), p.furnitureId]);
  for (const [o, fs] of front) {
    const e = d.entities[o]!;
    const at = e.kind === 'opening' ? openingPlacement(e, openingHost(d, e))?.center : undefined;
    say({ on: 'A', severity: 'warning', kind: e.kind === 'opening' && OPENING_DEFS[e.type].kind === 'window' ? 'Cabinet or furniture and window' : 'Furniture and doorway', ids: [o, ...fs], levelId: e.levelId, at: at ?? { x: 0, y: 0 }, text: `In front of the ${name(e)}: ${fs.map((f) => name(d.entities[f]!)).join(', ')}.`, need: 'Whether the opening stays usable', fix: 'Move the furniture or the opening.' });
  }

  /* wiring over the ceiling, as sketched from the panel to the nearest device and on: through the steel of the containers */
  const cs = circuits(d);
  const wires = wiringRuns(d, cs);
  for (const l of d.levels) {
    const w = wireCrossings(d, l.id, wires);
    const of = (names: readonly string[]) => high(wires.filter((r) => r.levelId === l.id && names.includes(r.circuit)));
    const places = w.between.length ? jointCrossings(d, wires).filter((x) => x.levelId === l.id && x.circuits.length).length : 0;
    if (w.between.length) say({ paths: of(w.between), on: 'ES', severity: 'note', kind: 'Wiring and steel walls', ids: w.containers, levelId: l.id, at: wires.find((r) => r.circuit === w.between[0] && r.levelId === l.id)!.pts[0]!, text: `As sketched, ${w.between.length === 1 ? '1 circuit runs' : `${w.between.length} circuits run`} from one container into another, through their steel side walls or past the beam where a wall was removed${places ? `: ${places === 1 ? '1 place' : `${places} places`}, listed in the construction plans` : ''}.`, need: 'Where the cables go through, and that no hole is made in a beam, rail or post the engineer has not agreed to', fix: 'Take them through together at few places the engineer agrees to, in sleeves or bushings without sharp edges, sealed against water and draughts.' });
    const names = [...new Set(w.posts.map((x) => x.circuit))];
    if (names.length) say({ paths: of(names), on: 'ES', severity: 'note', kind: 'Wiring and corner post', ids: [...new Set([...w.posts.flatMap((x) => x.devices), ...w.posts.map((x) => x.containerId)])], levelId: l.id, at: w.posts[0]!.at, text: `The sketched cable of ${names.join(', ')} meets a corner post, which carries the container and is not drilled.${w.posts.some((x) => x.devices.length) ? ' A device is drawn on the post itself.' : ''}`, need: 'A way around the post', fix: w.posts.some((x) => x.devices.length) ? 'Move the device along the wall, off the post.' : 'The electrician leads the cable past the post, inside the finished wall or ceiling.' });
  }

  /* devices on two circuits’ worth of one name, or none, are the electrical check’s; here: 240 V equipment sharing a circuit */
  for (const c of cs) if (c.poles === 2 && c.devices.length > 1 && c.name !== 'Unassigned') say({ on: 'E', severity: 'warning', kind: 'Equipment on one circuit', ids: c.devices.map((e) => e.id), levelId: c.devices[0]!.levelId, at: { x: c.devices[0]!.cx, y: c.devices[0]!.cy }, text: `${c.devices.length} pieces of 240 V equipment share the circuit “${c.name}”.`, need: 'The rating plates of the equipment', fix: 'Give each its own circuit.' });

  /* parts with a place and a size in all three directions, in each other */
  for (const c of volumeClashes(d)) {
    const [x, y] = [d.entities[c.a.id]!, d.entities[c.b.id]!];
    const high = `between ${formatLength(Math.round(c.z0), d.units)} and ${formatLength(Math.round(c.z1), d.units)} above the floor`;
    const base = { ids: [c.a.id, c.b.id], levelId: c.a.levelId, at: c.at, need: 'The place of one of them, and the size of the product chosen.' };
    // a pocket or barn door has tests of its own for what hangs on its wall
    if (c.a.kind === 'blades') say({ ...base, on: 'AE', severity: 'warning', kind: 'Fan blades and a part beside them', text: `The blades of the ${name(x)} meet the ${name(y)}${where(c.a.levelId, c.at)}, ${high}.`, fix: 'Move the fan or the other part, or choose a smaller fan.' });
    else if (c.b.kind === 'opening') say({ ...base, on: 'AE', severity: 'error', kind: 'Device and opening', text: `The ${name(x)} hangs in the ${name(y)}${where(c.a.levelId, c.at)}, ${high}.`, fix: 'Move the device beside or above the opening.' });
    else if (c.b.kind === 'post') say({ ...base, on: 'AE', severity: 'warning', kind: 'Device and corner post', text: `The ${name(x)} stands in a corner post of the container${where(c.a.levelId, c.at)}: the post is not cut or drilled.`, fix: 'Move the device away from the corner.' });
    else if (c.b.kind === 'furniture') say({ ...base, on: 'AE', severity: 'warning', kind: 'Device and furniture', text: `The ${name(x)} and the ${name(y)} take the same space${where(c.a.levelId, c.at)}, ${high}.`, fix: 'Move one of them, or choose a lower piece.' });
    else say({ ...base, on: 'E', severity: 'warning', kind: 'Two devices in one place', text: `The ${name(x)} and the ${name(y)} take the same space${where(c.a.levelId, c.at)}, ${high}.`, fix: 'Move one of them.' });
  }

  const rank: Record<ConflictSeverity, number> = { error: 0, warning: 1, note: 2 };
  return [...byId.values()].sort((a, b) => rank[a.severity] - rank[b.severity] || (storey.get(a.levelId) ?? 0) - (storey.get(b.levelId) ?? 0) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

function drains(d: Design, water: PlumbingPlan, say: (c: Omit<Conflict, 'id' | 'sheets'> & { on: string }) => void) {
  const base = d.levels[0]?.id;
  const sp = supportPlan(d);
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  for (const l of d.levels) {
    const segs = water.runs.filter((r) => r.system === 'drain' && r.levelId === l.id).flatMap((r) => pieces(r.pts));
    if (!segs.length) continue;
    if (l.id === base) {
      const near = sp.points.filter((p) => segs.some((s) => gap(p, s.rect) < SUPPORT_NEAR));
      if (near.length) say({ on: 'P', severity: 'warning', kind: 'Drain and foundation', ids: [...new Set(near.flatMap((p) => p.containers))], levelId: l.id, at: near[0]!, text: `The schematic drain passes within ${SUPPORT_NEAR} mm of support ${near.map((p) => p.mark).join(', ')}${sp.basis === 'assumed' ? ' (assumed: no foundation is chosen)' : ''}.`, need: 'Footing sizes and the drain’s real route and depth', fix: 'Route the drain between the supports, or sleeve it as the engineer allows.' });
    }
    const crossed = boxes.filter((c) => c.kind === 'container' && c.levelId === l.id && segs.some((s) => {
      const r = containerRect(c);
      const [a, b] = [containsPt(r, s.a), containsPt(r, s.b)];
      return a !== b || (!a && !b && meets(s.rect, r));
    }));
    if (crossed.length) say({ on: 'PS', severity: 'note', kind: 'Drain and floor rails', ids: crossed.map((c) => c.id), levelId: l.id, at: segs[0]!.a, text: `The drain leaves or enters ${crossed.length} container${crossed.length === 1 ? '' : 's'}: at floor level it would go through the steel bottom rails.`, need: 'Whether it runs below the containers, or where a rail may be pierced', fix: 'Keep drains below the floor frames; no rail is cut without the engineer.' });
  }
}
