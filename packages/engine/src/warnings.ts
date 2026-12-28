/**
 * Design checks shown to the user. Geometric screening only: none of these is an engineering
 * or code approval, and "no warnings" means only that these checks found nothing.
 */
import { TOUCH_TOL, brokenJoins, collisions, openingHost, openingNeighbour, openingPlacement, removalConflicts, supportCheck, type SpatialIndex } from '@contain3r/geometry';
import { OPENING_DEFS, OUTDOOR_DEFS, containerLabel, type Design, type OpeningType } from '@contain3r/model/v4';
import { selectionStatuses } from './products.js';

export interface DesignWarning {
  code:
    | 'overlap'
    | 'unsupported'
    | 'bearing'
    | 'join-broken'
    | 'wall-removal'
    | 'removal-overlap'
    | 'opening-in-removal'
    | 'removal-corner-post'
    | 'removal-load-above'
    | 'opening-shared-wall'
    | 'opening-blocked'
    | 'cutout-outdoors'
    | 'product-fit'
    | 'product-orphaned';
  severity: 'error' | 'warning' | 'info';
  levelId: string;
  ids: string[];
  message: string;
  engineering: boolean;
}

const what = (o: { type: OpeningType }) => (o.type === 'cutout' ? 'cut-out' : OPENING_DEFS[o.type].kind);

/** a steel wall this close in front of a door or window leaves it without light, air or a way through, mm */
const NEAR_WALL_MM = 300;
export function designWarnings(d: Design, index: SpatialIndex): DesignWarning[] {
  const out: DesignWarning[] = [];
  const lvlName = new Map(d.levels.map((l) => [l.id, l.name]));
  const name = (id: string) => {
    const e = d.entities[id];
    return e?.kind === 'container' ? containerLabel(e) : 'item';
  };
  for (const l of d.levels)
    for (const [a, b] of collisions(d, index, l.id))
      out.push({ code: 'overlap', severity: 'error', levelId: l.id, ids: [a, b], message: `${name(a)} and ${name(b)} overlap on ${lvlName.get(l.id)}.`, engineering: false });
  for (const s of supportCheck(d, index)) {
    const e = d.entities[s.id]!;
    if (s.status === 'unsupported')
      out.push({ code: 'unsupported', severity: 'warning', levelId: e.levelId, ids: [s.id], message: `${name(s.id)} on ${lvlName.get(e.levelId)} has corners with nothing below them (cantilever). Needs structural engineering.`, engineering: true });
    else if (s.status === 'bearing-needs-engineering')
      out.push({ code: 'bearing', severity: 'warning', levelId: e.levelId, ids: [s.id], message: `${name(s.id)} on ${lvlName.get(e.levelId)} bears on the roof of the box below, not on its corner castings. Needs structural engineering.`, engineering: true });
  }
  for (const j of brokenJoins(d))
    out.push({ code: 'join-broken', severity: 'warning', levelId: j.levelId, ids: [j.id, j.a, j.b], message: 'Combined containers no longer share a wall. Separate them or move them back together.', engineering: false });
  for (const id in d.entities) {
    const j = d.entities[id]!;
    if (j.kind === 'join' && j.status === 'preliminary-engineering')
      out.push({ code: 'wall-removal', severity: 'info', levelId: j.levelId, ids: [j.id, j.a, j.b], message: `Wall removal between ${name(j.a)} and ${name(j.b)} — preliminary. A licensed engineer must design the opening.`, engineering: true });
  }
  for (const k of removalConflicts(d)) {
    const lvl = lvlName.get(k.levelId);
    if (k.kind === 'overlap') {
      const [p, q] = k.joins;
      out.push({ code: 'removal-overlap', severity: 'warning', levelId: k.levelId, ids: [p.id, q.id, p.a, p.b], message: `Two wall removals between ${name(p.a)} and ${name(p.b)} (${lvl}) overlap. The takeoff leaves the later one out so no steel is counted twice; move or resize one of them, or delete one.`, engineering: false });
    } else if (k.kind === 'opening-in-removal') {
      const o = k.opening;
      out.push({ code: 'opening-in-removal', severity: 'warning', levelId: k.levelId, ids: [o.id, k.join.id, k.join.a, k.join.b], message: `A ${what(o)} on ${name(o.hostId!)} (${lvl}) lies in the wall removed between ${name(k.join.a)} and ${name(k.join.b)}. Move the opening out of the removal or delete it: the same steel cannot be both.`, engineering: false });
    } else if (k.kind === 'corner-post')
      out.push({ code: 'removal-corner-post', severity: 'warning', levelId: k.levelId, ids: [k.join.id, k.container.id], message: `The wall removal between ${name(k.join.a)} and ${name(k.join.b)} (${lvl}) reaches into a corner post or end frame of ${name(k.container.id)}. The corner posts carry the container: needs structural engineering.`, engineering: true });
    else
      out.push({ code: 'removal-load-above', severity: 'warning', levelId: k.levelId, ids: [k.join.id, k.above.id], message: `${name(k.above.id)} on the level above stands over the wall removed between ${name(k.join.a)} and ${name(k.join.b)} (${lvl}). Its load needs a designed beam and posts: structural engineering.`, engineering: true });
  }
  out.push(...blockedOpenings(d, index, name, lvlName));
  return out;
}

/**
 * Doors and windows on a container side that another container on the same level touches: the
 * opening is blocked (or, between combined boxes, it lands in the removed wall).
 */
function blockedOpenings(d: Design, index: SpatialIndex, name: (id: string) => string, lvlName: Map<string, string>): DesignWarning[] {
  const out: DesignWarning[] = [];
  for (const id in d.entities) {
    const o = d.entities[id]!;
    if (o.kind !== 'opening' || o.hostId === null) continue;
    const host = openingHost(d, o);
    if (host?.kind !== 'container') continue;
    const p = openingPlacement(o, host);
    if (!p) continue;
    // a point just outside the opening's middle, and its two jambs
    const probe = (t: number) => ({ x: p.a.x + (p.b.x - p.a.x) * t + p.normal.x * (TOUCH_TOL + 1), y: p.a.y + (p.b.y - p.a.y) * t + p.normal.y * (TOUCH_TOL + 1) });
    const pts = [probe(0.5), probe(0.1), probe(0.9)];
    const q = { minX: Math.min(...pts.map((x) => x.x)) - 1, minY: Math.min(...pts.map((x) => x.y)) - 1, maxX: Math.max(...pts.map((x) => x.x)) + 1, maxY: Math.max(...pts.map((x) => x.y)) + 1 };
    let beyond = false;
    for (const it of index.search(o.levelId, q)) {
      const e = d.entities[it.id];
      // a room framed outside the containers, or a deck, beyond a cut-out
      if (e?.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck') beyond = true;
      if (it.kind !== 'container' || it.id === host.id) continue;
      if (o.type === 'cutout') beyond = true;
      if (!pts.some((x) => x.x > it.minX && x.x < it.maxX && x.y > it.minY && x.y < it.maxY)) continue;
      // in a wall shared with a touching container: the takeoff cuts both walls (an interior passage)
      const nb = d.entities[it.id];
      if (nb?.kind === 'container' && openingNeighbour(o, host, [nb])) {
        out.push({ code: 'opening-shared-wall', severity: 'info', levelId: o.levelId, ids: [id, host.id, it.id], message: `A ${what(o)} on ${name(host.id)} (${lvlName.get(o.levelId)}) is in the wall it shares with ${name(it.id)}: counted as an interior passage cut through both steel walls. Preliminary: a licensed engineer must design the opening.`, engineering: true });
        break;
      }
      out.push({ code: 'opening-blocked', severity: 'warning', levelId: o.levelId, ids: [id, host.id, it.id], message: `A ${what(o)} on ${name(host.id)} (${lvlName.get(o.levelId)}) faces ${name(it.id)}, which touches that wall. Move the opening or the container.`, engineering: false });
      break;
    }
    // not touching, and still nothing but a steel wall to look at or walk into
    if (o.type !== 'cutout' && !beyond && !out.some((w) => w.ids[0] === id && (w.code === 'opening-shared-wall' || w.code === 'opening-blocked'))) {
      const far = [0.5, 0.1, 0.9].map((t) => ({ x: p.a.x + (p.b.x - p.a.x) * t + p.normal.x * NEAR_WALL_MM, y: p.a.y + (p.b.y - p.a.y) * t + p.normal.y * NEAR_WALL_MM }));
      const r = { minX: Math.min(...far.map((x) => x.x)) - 1, minY: Math.min(...far.map((x) => x.y)) - 1, maxX: Math.max(...far.map((x) => x.x)) + 1, maxY: Math.max(...far.map((x) => x.y)) + 1 };
      const near = [...index.search(o.levelId, r)].find((it) => it.kind === 'container' && it.id !== host.id && far.some((x) => x.x > it.minX && x.x < it.maxX && x.y > it.minY && x.y < it.maxY));
      if (near) out.push({ code: 'opening-blocked', severity: 'warning', levelId: o.levelId, ids: [id, host.id, near.id], message: `A ${what(o)} on ${name(host.id)} (${lvlName.get(o.levelId)}) faces the wall of ${name(near.id)} less than ${NEAR_WALL_MM} mm away. Move the opening or one of the containers.`, engineering: false });
    }
    if (o.type === 'cutout' && !beyond)
      out.push({ code: 'cutout-outdoors', severity: 'warning', levelId: o.levelId, ids: [id, host.id], message: `The cut-out in ${name(host.id)} (${lvlName.get(o.levelId)}) is open to the weather. Put a door or window there (Properties, Type), or build the room beyond it.`, engineering: false });
  }
  for (const st of selectionStatuses(d)) {
    const p = st.selection.product;
    const what = `${p.manufacturer} ${p.model ?? p.name}`;
    if (st.state === 'orphaned') {
      out.push({ code: 'product-orphaned', severity: 'warning', levelId: '', ids: [st.selection.id], message: `${what} was selected for an item that no longer exists. Remove the selection or select it for another item.`, engineering: false });
      continue;
    }
    if (st.fit.status === 'fits') continue;
    const e = d.entities[st.selection.entityId]!;
    const label = e.kind === 'opening' ? OPENING_DEFS[e.type].label : 'item';
    const choices = st.fit.options.map((o) => ({ 'choose-another-product': 'choose another product', 'change-opening-size': 'change the opening size', 'accept-with-filler': 'accept with filler framing' })[o]).join(', or ');
    out.push({
      code: 'product-fit',
      severity: st.fit.status === 'too-large' ? 'error' : st.fit.status === 'unknown' ? 'info' : 'warning',
      levelId: e.levelId,
      ids: [e.id],
      message: `${label}: ${what} — ${st.fit.message}.${choices ? ` You can ${choices}.` : ''} Nothing has been resized.`,
      engineering: false,
    });
  }
  return out;
}
