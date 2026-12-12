/** Plan view transform: world millimetres ↔ canvas CSS pixels. */
import type { Pt, Rect } from '@contain3r/geometry';

export interface View {
  /** CSS pixels per millimetre */
  scale: number;
  /** screen offset (CSS px) of the world origin from the canvas centre */
  panX: number;
  panY: number;
  /** canvas size in CSS pixels */
  width: number;
  height: number;
}

export const MIN_SCALE = 0.002; // ~0.6 px per foot: a 1,600 px canvas shows ~2,600 ft
export const MAX_SCALE = 2; // ~600 px per foot

export function toScreen(v: View, x: number, y: number): Pt {
  return { x: v.width / 2 + v.panX + x * v.scale, y: v.height / 2 + v.panY + y * v.scale };
}
export function toWorld(v: View, sx: number, sy: number): Pt {
  return { x: (sx - v.width / 2 - v.panX) / v.scale, y: (sy - v.height / 2 - v.panY) / v.scale };
}
export function visibleWorld(v: View, marginPx = 0): Rect {
  const a = toWorld(v, -marginPx, -marginPx);
  const b = toWorld(v, v.width + marginPx, v.height + marginPx);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
}

/** Zoom by `factor` keeping the world point under (sx, sy) fixed. */
export function zoomAt(v: View, sx: number, sy: number, factor: number): View {
  const w = toWorld(v, sx, sy);
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
  return { ...v, scale, panX: sx - v.width / 2 - w.x * scale, panY: sy - v.height / 2 - w.y * scale };
}

/** Fit a world rectangle into the view with a margin. */
export function fitRect(v: View, r: Rect | null, marginPx = 60): View {
  if (!r) return { ...v, scale: 0.05, panX: 0, panY: 0 };
  const w = Math.max(r.maxX - r.minX, 3000);
  const h = Math.max(r.maxY - r.minY, 3000);
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min((v.width - 2 * marginPx) / w, (v.height - 2 * marginPx) / h)));
  const cx = (r.minX + r.maxX) / 2;
  const cy = (r.minY + r.maxY) / 2;
  return { ...v, scale, panX: -cx * scale, panY: -cy * scale };
}
