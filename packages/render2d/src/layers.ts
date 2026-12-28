/** Construction layers on the plan (construction estimating directive §16): what is under a point. */
export interface PlanOverlayBox {
  cx: number;
  cy: number;
  hx: number;
  hy: number;
  rot: number;
}
export interface PlanOverlay {
  parts: readonly { id: string; levelId: string; color: string; mark?: string; boxes: readonly PlanOverlayBox[] }[];
  selected: readonly string[];
  opacity: number;
}

/** The smallest part of a level under a point, within `tol` mm. */
export function overlayAt(o: PlanOverlay, levelId: string, x: number, y: number, tol: number): string | null {
  let best: string | null = null;
  let size = Infinity;
  for (const p of o.parts) {
    if (p.levelId !== levelId) continue;
    for (const b of p.boxes) {
      const c = Math.cos(b.rot);
      const s = Math.sin(b.rot);
      const dx = x - b.cx;
      const dy = y - b.cy;
      if (Math.abs(dx * c + dy * s) > b.hx + tol || Math.abs(dy * c - dx * s) > b.hy + tol || b.hx * b.hy >= size) continue;
      size = b.hx * b.hy;
      best = p.id;
    }
  }
  return best;
}
