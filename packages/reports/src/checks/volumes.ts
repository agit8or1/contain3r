/**
 * Parts that have a place and a size in all three directions, and where two of them are in each other (cost directive,
 * section 59). Only what the design really holds is here: studs, cross members and steel yet to be designed are not, and
 * pipes and ducts are sketched runs that the other tests between trades look at.
 */
import { FURNITURE_DEFS, deviceDef, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, cornerPosts, finishedHeightMm, furnitureRect, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';

export type VolumeKind = 'post' | 'device' | 'opening' | 'furniture' | 'blades';
export interface Volume { id: string; kind: VolumeKind; levelId: string; rect: Rect; z0: number; z1: number }
const turned = (x: number, y: number, rot: number, across: number, back: number, front: number): Rect => {
  const a = (rot * Math.PI) / 180;
  const [c, s] = [Math.round(Math.cos(a) * 1e6) / 1e6, Math.round(Math.sin(a) * 1e6) / 1e6];
  // the front faces plan north (−y) at 0
  const ps = [[-across / 2, back], [across / 2, back], [-across / 2, -front], [across / 2, -front]].map(([p, q]) => ({ x: x + p! * c - q! * s, y: y + p! * s + q! * c }));
  return { minX: Math.min(...ps.map((p) => p.x)), maxX: Math.max(...ps.map((p) => p.x)), minY: Math.min(...ps.map((p) => p.y)), maxY: Math.max(...ps.map((p) => p.y)) };
};
export function volumes(d: Design): Volume[] {
  const es = Object.values(d.entities);
  const boxes = es.filter((e) => e.kind === 'container').map((c) => ({ c, r: containerRect(c) }));
  const ceiling = (levelId: string, x: number, y: number) => { const b = boxes.find((q) => q.c.levelId === levelId && containsPt(q.r, { x, y })); return b ? finishedHeightMm(b.c) : null; };
  const out: Volume[] = [];
  for (const { c, r } of boxes) for (const rect of cornerPosts(r)) out.push({ id: c.id, kind: 'post', levelId: c.levelId, rect, z0: 0, z1: finishedHeightMm(c) });
  for (const e of es) {
    if (e.kind === 'device') {
      const def = deviceDef(e.type);
      const [w, h, deep] = def.size;
      const top = ceiling(e.levelId, e.cx, e.cy);
      if (def.mount === 'ceiling') {
        if (top === null) continue;
        out.push({ id: e.id, kind: e.type === 'ceilingFan' ? 'blades' : 'device', levelId: e.levelId, rect: turned(e.cx, e.cy, e.rot, w, deep / 2, deep / 2), z0: top - h, z1: top });
      } else out.push({ id: e.id, kind: 'device', levelId: e.levelId, rect: turned(e.cx, e.cy, e.rot, w, 0, deep), z0: middle(e) - h / 2, z1: middle(e) + h / 2 });
    } else if (e.kind === 'furniture') out.push({ id: e.id, kind: 'furniture', levelId: e.levelId, rect: furnitureRect(e), z0: 0, z1: FURNITURE_DEFS[e.type].heightMm });
    else if (e.kind === 'opening') {
      const host = openingHost(d, e);
      const p = openingPlacement(e, host);
      if (!p || !host) continue;
      const t = host.kind === 'wall' ? host.thicknessMm / 2 + 30 : 200;
      const flat = Math.abs(p.dir.x) > Math.abs(p.dir.y);
      out.push({ id: e.id, kind: 'opening', levelId: e.levelId, rect: flat ? { minX: Math.min(p.a.x, p.b.x), maxX: Math.max(p.a.x, p.b.x), minY: p.center.y - t, maxY: p.center.y + t } : { minX: p.center.x - t, maxX: p.center.x + t, minY: Math.min(p.a.y, p.b.y), maxY: Math.max(p.a.y, p.b.y) }, z0: e.sillMm, z1: e.sillMm + e.heightMm });
    }
  }
  return out;
}
const middle = (e: DeviceEntity) => e.heightMm ?? deviceDef(e.type).heightMm;
/** less than this in any direction is how the drawing is rounded, mm */
const TOUCH = 15;
const PAIRS: Readonly<Record<string, true>> = { 'device|device': true, 'device|opening': true, 'device|post': true, 'device|furniture': true, 'blades|device': true, 'blades|furniture': true };
export interface VolumeClash { a: Volume; b: Volume; /** how far they are in each other, the least of the three ways, mm */ deepMm: number; at: { x: number; y: number }; z0: number; z1: number }
export function volumeClashes(d: Design, all: readonly Volume[] = volumes(d)): VolumeClash[] {
  const out: VolumeClash[] = [];
  const small = (v: Volume) => { const e = d.entities[v.id]; return e?.kind === 'device' && deviceDef(e.type).size[2] <= 30 && deviceDef(e.type).mount === 'wall'; };
  /** the box an appliance is wired to hangs behind it */
  const wired = (v: Volume) => { const e = d.entities[v.id]; return e?.kind === 'device' && (e.type === 'connection240' || deviceDef(e.type).group === 'outlet'); };
  for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
    const [p, q] = [all[i]!, all[k]!];
    if (p.levelId !== q.levelId || p.id === q.id) continue;
    const [a, b] = p.kind <= q.kind ? [p, q] : [q, p];
    if (!PAIRS[`${a.kind}|${b.kind}`]) continue;
    // a plate behind a cabinet is flush in the wall: whether it can be reached is another question
    if (b.kind === 'furniture' && (small(a) || wired(a))) continue;
    const [x, y, z] = [Math.min(a.rect.maxX, b.rect.maxX) - Math.max(a.rect.minX, b.rect.minX), Math.min(a.rect.maxY, b.rect.maxY) - Math.max(a.rect.minY, b.rect.minY), Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)];
    const thin = small(a) || small(b) ? 2 : TOUCH;
    if (x <= thin || y <= thin || z <= TOUCH) continue;
    // blades turn in a circle: what stands at the corner of their square is clear of them
    if (a.kind === 'blades') {
      const [cx, cy, r] = [(a.rect.minX + a.rect.maxX) / 2, (a.rect.minY + a.rect.maxY) / 2, (a.rect.maxX - a.rect.minX) / 2];
      if (Math.hypot(Math.max(b.rect.minX - cx, 0, cx - b.rect.maxX), Math.max(b.rect.minY - cy, 0, cy - b.rect.maxY)) >= r - TOUCH) continue;
    }
    out.push({ a, b, deepMm: Math.round(Math.min(x, y, z)), at: { x: (Math.max(a.rect.minX, b.rect.minX) + Math.min(a.rect.maxX, b.rect.maxX)) / 2, y: (Math.max(a.rect.minY, b.rect.minY) + Math.min(a.rect.maxY, b.rect.maxY)) / 2 }, z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) });
  }
  return out;
}
