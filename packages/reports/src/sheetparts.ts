/** Drawing parts shared by the sheets of the build plans (paper mm). */
import { interiorSize } from '@contain3r/engine';
import { containerDims, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { IMPERIAL_SCALES, METRIC_SCALES, type DrawingScale, type Prim } from '@contain3r/render2d';

export const INK = '#000';
export const STEEL = '#e5e7eb';
export const CUT = '#ffffff';
export const line = (x1: number, y1: number, x2: number, y2: number, w = 0.18, color?: string, dash?: number[]): Prim => ({ t: 'line', x1, y1, x2, y2, w, ...(color ? { color } : {}), ...(dash ? { dash } : {}) });
export const box = (x0: number, y0: number, x1: number, y1: number, w = 0.18, fill?: string, dash?: number[]): Prim => ({ t: 'poly', pts: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], closed: true, w, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
export const text = (x: number, y: number, s: string, size = 2, anchor: 'start' | 'middle' | 'end' = 'middle', bold = false, color?: string): Prim => ({ t: 'text', x, y, text: s, size, anchor, ...(bold ? { bold } : {}), ...(color ? { color } : {}) });

export const pickScale = (d: Design, w: number, h: number, availW: number, availH: number): DrawingScale => {
  const list = d.units === 'metric' ? METRIC_SCALES : IMPERIAL_SCALES;
  return list.find((s) => w / s.ratio <= availW && h / s.ratio <= availH) ?? list.at(-1)!;
};

/** Height of a container's floor above its underside: it stands on its cross members; what is left of the height is split as for a standard container. */
export const floorOf = (c: ContainerEntity) => Math.max(0, Math.min(containerDims(c).heightMm - interiorSize(c).H, 170));
