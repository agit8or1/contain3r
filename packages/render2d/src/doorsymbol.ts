/**
 * Plan symbols of pocket, barn and bifold doors (door options, 2026-12-18), in model millimetres,
 * shared by the screen plan (renderer.ts) and the drawing sheets (drawing.ts). Hinged and bypass
 * sliding doors keep their own symbols there.
 */
import { bifoldPanelCount, type DoorHinge, type DoorOperation } from '@contain3r/model/v4';
import type { Pt } from '@contain3r/geometry';

export interface DoorSymbol {
  /** drawn solid (leaves, panels) */
  solid: Pt[][];
  /** drawn dashed (the pocket in the wall, the barn track) */
  dashed: Pt[][];
}

/**
 * `a`, `b`: the opening's ends on the wall line; `n`: unit normal towards the swing side;
 * `faceMm`: distance from the wall line to the swing face (where a barn door hangs).
 */
export function doorSymbol(
  op: DoorOperation,
  a: Pt,
  b: Pt,
  n: Pt,
  hinge: DoorHinge,
  faceMm: number,
): DoorSymbol | null {
  const w = Math.hypot(b.x - a.x, b.y - a.y);
  if (w < 1) return null;
  const u = { x: (b.x - a.x) / w, y: (b.y - a.y) / w };
  const at = (q: Pt, along: number, across: number): Pt => ({
    x: q.x + u.x * along + n.x * across,
    y: q.y + u.y * along + n.y * across,
  });
  // the jamb on the hinge (or "opens towards") side, and the direction into the opening from it
  const h = hinge === 'end' ? b : a;
  const s = hinge === 'end' ? -1 : 1;
  if (op === 'pocket') {
    // the leaf half drawn into its pocket, the pocket dashed inside the wall
    return {
      solid: [[at(h, -s * w * 0.5, 0), at(h, s * w * 0.5, 0)]],
      dashed: [[at(h, 0, -25), at(h, -s * w, -25), at(h, -s * w, 25), at(h, 0, 25)]],
    };
  }
  if (op === 'barn') {
    const f = faceMm + 30;
    return {
      solid: [[at(a, -50, f), at(b, 50, f)]],
      // the track runs over the opening and the side the leaf slides to
      dashed: [
        hinge === 'end' ? [at(a, -50, f + 25), at(b, w + 100, f + 25)] : [at(a, -w - 100, f + 25), at(b, 50, f + 25)],
      ],
    };
  }
  if (op === 'bifold') {
    // each pair drawn folded part way (60°): a V out of the swing face
    const n4 = bifoldPanelCount(w) === 4;
    const pw = w / (n4 ? 4 : 2);
    const c = Math.cos(Math.PI / 3);
    const sn = Math.sin(Math.PI / 3);
    const pair = (q: Pt, t: 1 | -1): Pt[] => [q, at(q, t * pw * c, pw * sn), at(q, t * 2 * pw * c, 0)];
    return { solid: n4 ? [pair(a, 1), pair(b, -1)] : [pair(h, s as 1 | -1)], dashed: [] };
  }
  return null;
}
