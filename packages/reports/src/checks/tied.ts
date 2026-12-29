/** What goes along when the parts of a finding are moved, changed or taken away (directive 2026-12-27 part 2, section 1.4). */
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, containerLabel, deviceDef, type Design, type Entity } from '@contain3r/model/v4';
import { containerRect, containsPt } from '@contain3r/geometry';

const said = (n: number, one: string) => (n === 1 ? one : `${n} × ${one}`);
const nameOf = (d: Design, e: Entity): string =>
  e.kind === 'opening' ? OPENING_DEFS[e.type].label.toLowerCase()
  : e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label.toLowerCase()
  : e.kind === 'device' ? deviceDef(e.type).label.toLowerCase()
  : e.kind === 'outdoor' ? OUTDOOR_DEFS[e.type].label.toLowerCase()
  : e.kind === 'container' ? containerLabel(e)
  : e.kind === 'join' ? 'removed wall between containers'
  : 'interior wall';

/** In words, the most tied first: openings in it, joined walls, containers on it, what stands in it, chosen products. */
export function tiedTo(d: Design, ids: readonly string[]): string[] {
  const about = new Set(ids);
  const all = Object.values(d.entities);
  const groups: Record<'in it' | 'joined to it' | 'standing on it' | 'inside it', Entity[]> = { 'in it': [], 'joined to it': [], 'standing on it': [], 'inside it': [] };
  const boxes = ids.flatMap((id) => { const e = d.entities[id]; return e?.kind === 'container' ? [e] : []; });
  const floor = new Map(d.levels.map((l, i) => [l.id, i]));
  for (const e of all) {
    if (about.has(e.id)) continue;
    if (e.kind === 'opening') { if (e.hostId !== null && about.has(e.hostId)) groups['in it'].push(e); }
    else if (e.kind === 'join') { if (about.has(e.a) || about.has(e.b)) groups['joined to it'].push(e); }
    else if (e.kind === 'container') {
      const r = containerRect(e);
      if (boxes.some((b) => { const q = containerRect(b); return floor.get(e.levelId) === (floor.get(b.levelId) ?? -9) + 1 && q.minX < r.maxX - 1 && q.maxX > r.minX + 1 && q.minY < r.maxY - 1 && q.maxY > r.minY + 1; })) groups['standing on it'].push(e);
    } else {
      const p = e.kind === 'wall' ? { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 } : { x: e.cx, y: e.cy };
      if (boxes.some((b) => b.levelId === e.levelId && containsPt(containerRect(b), p))) groups['inside it'].push(e);
    }
  }
  const out = Object.entries(groups).flatMap(([how, es]) => {
    const n = new Map<string, number>();
    for (const e of es) { const k = nameOf(d, e); n.set(k, (n.get(k) ?? 0) + 1); }
    return n.size ? [`${how}: ${[...n].map(([k, c]) => said(c, k)).join(', ')}`] : [];
  });
  const products = Object.values(d.selections ?? {}).filter((s) => about.has(s.entityId)).map((s) => s.product.name);
  if (products.length) out.push(`chosen for it: ${products.join(', ')}`);
  return out;
}
