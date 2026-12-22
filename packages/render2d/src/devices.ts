/**
 * Plan symbols of electrical devices, shared by the plan on screen and the drawing sheets. They
 * follow the usual drafting forms (outlet: a circle with two bars to the wall; switch: S; light: a
 * circle with a cross) and are drawn larger than the device, so they can be read. The legend on
 * every sheet names them.
 */
import { deviceDef, type DeviceEntity } from '@contain3r/model/v4';
import type { Pt } from '@contain3r/geometry';

/** half the size of a symbol on the plan, mm */
export const DEVICE_R_MM = 110;
export type SymbolPrim = { t: 'circle'; c: Pt; r: number; fill?: boolean } | { t: 'line'; a: Pt; b: Pt } | { t: 'text'; p: Pt; s: string; h: number };

/** Symbol in plan millimetres. Rotation 0 faces plan north: the wall is behind it, to the south. */
export function deviceSymbol(e: Pick<DeviceEntity, 'type' | 'cx' | 'cy' | 'rot'>): SymbolPrim[] {
  const def = deviceDef(e.type);
  const R = DEVICE_R_MM;
  // (across, front): front is away from the wall
  const at = (x: number, y: number): Pt => {
    const [dx, dy] = e.rot === 90 ? [y, x] : e.rot === 180 ? [-x, y] : e.rot === 270 ? [-y, -x] : [x, -y];
    return { x: e.cx + dx, y: e.cy + dy };
  };
  const out: SymbolPrim[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number) => out.push({ t: 'line', a: at(x1, y1), b: at(x2, y2) });
  const circle = (r: number, fill?: boolean) => out.push({ t: 'circle', c: at(0, def.mount === 'wall' ? R : 0), r, ...(fill ? { fill } : {}) });
  const box = (w: number, y0: number, y1: number) => {
    line(-w, y0, w, y0);
    line(w, y0, w, y1);
    line(w, y1, -w, y1);
    line(-w, y1, -w, y0);
  };
  const tag = (s: string, y: number, h = 100) => out.push({ t: 'text', p: at(0, y), s, h });
  const label = def.tag ?? '';
  if (def.group === 'switch') tag(label, R, 170);
  else if (e.type === 'panel') {
    box(185, 0, 110);
    line(-185, 0, 185, 110);
    tag(label, 230);
  } else if (def.group === 'light' && def.mount === 'ceiling') {
    circle(R);
    if (e.type === 'recessed') circle(R * 0.55);
    else {
      line(-R, 0, R, 0);
      line(0, -R, 0, R);
    }
    if (label && e.type !== 'recessed') tag(label, -R - 70);
  } else if (def.group === 'outlet' && e.type !== 'network') {
    circle(R * 0.75);
    const n = def.poles === 2 ? [-45, 0, 45] : [-32, 32];
    for (const x of n) line(x, 0, x, R * 1.6);
    if (label) tag(label, R * 2.6);
  } else {
    circle(R * 0.8);
    tag(label, def.mount === 'wall' ? R : 0, label.length > 2 ? 70 : 95);
  }
  return out;
}
