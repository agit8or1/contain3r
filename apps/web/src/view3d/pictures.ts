/** Pictures of a design from a temporary 3D view of its own: the drawing set and the build plans. */
import type { Design, Viewpoint } from '@contain3r/model/v4';
import type { PlanView } from '@contain3r/reports';
import { DEFAULT_RENDER, DEFAULT_VIEW3D, withLightPreset, type CameraPreset, type RenderSettings, type View3DSettings } from '@contain3r/render3d';
import { Viewport3D, webglAvailable } from './Viewport3D';

/** Render the 3D view to a data URL using a temporary offscreen preview; `open`: without roofs and ceilings, to look into the rooms. */
/** One picture of the design; `part`: only that place of that floor, from above. */
export function render3DImage(doc: Design, w: number, h: number, open = false, part?: PlanPart): string | null {
  if (!webglAvailable()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const p = new Viewport3D(canvas, false);
  try {
    // drawn at once, before any texture could load: the plain colours
    p.setRenderSettings({ ...DEFAULT_RENDER, mode: 'design' });
    p.resize(w, h, 1);
    if (open) p.setViewSettings({ ...DEFAULT_VIEW3D, hidden: ['roofs', 'ceilings'] });
    p.sync(doc);
    if (part) p.viewPart(part.rect, part.levelId);
    else p.fit();
    p.renderNow();
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    p.dispose();
  }
}

/** a place on the plan of one floor, mm */
export interface PlanPart { levelId: string; rect: { minX: number; minY: number; maxX: number; maxY: number } }
export interface ViewPicture { dataUrl: string; widthPx: number; heightPx: number }
/**
 * Pictures of the design for the build plans, one per view, from one temporary preview; null without WebGL.
 * Realistic, at least at medium quality, in midday light from behind the camera so that the sides shown are
 * lit (an illustration, not a sun study). Views without the site are on white paper.
 */
export async function render3DViews(doc: Design, views: readonly PlanView[], render: RenderSettings, pixels: number, next: (n: number) => void = () => {}): Promise<ViewPicture[] | null> {
  if (!views.length || !webglAvailable()) return null;
  const canvas = document.createElement('canvas');
  const p = new Viewport3D(canvas, false);
  try {
    p.onDemand = true;
    const light: RenderSettings = { ...withLightPreset(render, 'midday'), mode: 'realistic', style: 'realistic', sun: 'manual', sunElevationDeg: 48 };
    p.setRenderSettings(light);
    if (p.quality === 'low') p.setRenderSettings(Object.assign(light, { quality: 'medium' }));
    p.resize(1600, 1000, 1);
    p.sync(doc);
    await p.settled();
    const out: ViewPicture[] = [];
    for (const [n, v] of views.entries()) {
      next(n + 1); // may throw to leave: the preview is let go all the same
      p.setViewSettings({ ...DEFAULT_VIEW3D, hidden: [...v.hidden], wallOpacity: v.wallOpacity ?? 1, explode: !!v.explode });
      p.setLevels(v.floor ? 'activeOnly' : 'all', v.floor ?? doc.levels[0]!.id);
      // compass direction of the camera (north is up the plan, -z), the sun 35° to its side
      p.setRenderSettings({ ...light, sunAzimuthDeg: ((Math.atan2(v.from[0], -v.from[2]) * 180) / Math.PI + 325) % 360 });
      // as wide and as high as the building is from there; the first one goes over a whole page
      const shape = p.stillShape([...v.from]);
      const size = pixels * (n ? 1 : 2);
      const [w, h] = [Math.round(Math.sqrt(size * shape)), Math.round(Math.sqrt(size / shape))];
      p.resize(w, h, 1);
      p.stillView([...v.from], v.hidden.includes('site'));
      p.renderNow();
      out.push({ dataUrl: canvas.toDataURL('image/jpeg', 0.9), widthPx: w, heightPx: h });
      await new Promise((r) => setTimeout(r)); // the page stays alive between pictures
    }
    return out;
  } finally {
    p.dispose();
  }
}

/** Where a picture is taken from. */
export type StudioView = { kind: 'camera'; position: number[]; target: number[] } | { kind: 'preset'; preset: CameraPreset } | { kind: 'dollhouse' } | { kind: 'viewpoint'; viewpoint: Viewpoint };
export interface Studio {
  picture(v: StudioView, o: { width: number; height: number; samples: number; transparent?: boolean; signal?: AbortSignal; onProgress?: (done: number, of: number) => void }): Promise<HTMLCanvasElement>;
  dispose(): void;
}
/** A second, unseen 3D view of the design for pictures; the one on screen is left alone. */
export async function openStudio(doc: Design, render: RenderSettings, view3d: View3DSettings): Promise<Studio> {
  if (!webglAvailable()) throw new Error('This browser cannot draw in 3D (WebGL is off).');
  const canvas = document.createElement('canvas');
  const p = new Viewport3D(canvas, false);
  try {
    p.onDemand = true;
    p.setRenderSettings(render);
    p.setViewSettings({ ...view3d, projection: 'perspective' });
    p.resize(1280, 720, 1);
    p.sync(doc);
    await p.settled();
  } catch (e) {
    p.dispose();
    throw e;
  }
  return {
    async picture(v, o) {
      p.frameFor(o.width, o.height);
      p.setViewSettings({ ...view3d, projection: 'perspective', hidden: v.kind === 'dollhouse' ? [...new Set([...view3d.hidden, 'roofs' as const, 'ceilings' as const])] : view3d.hidden });
      p.lookFrom(v);
      if (!o.transparent) return p.renderPicture(o);
      // on black and on white: how much a pixel changes is how clear it is
      try {
        const half = (k: number) => ({ ...o, onProgress: (done: number, of: number) => o.onProgress?.(done + k * of, 2 * of) });
        p.setCutout(0x000000);
        const black = await p.renderPicture(half(0));
        p.setCutout(0xffffff);
        return clearBackground(black, await p.renderPicture(half(1)));
      } finally {
        p.setCutout(null);
      }
    },
    dispose: () => p.dispose(),
  };
}
/** Joins the same picture on black and on white into one with a clear background (into the first canvas). */
function clearBackground(black: HTMLCanvasElement, white: HTMLCanvasElement): HTMLCanvasElement {
  const [g, w] = [black.getContext('2d')!, white.getContext('2d')!];
  const STRIP = 256;
  // white as the tone curve draws it
  let full = 1;
  for (const pass of [0, 1])
    for (let y = 0; y < black.height; y += STRIP) {
      const h = Math.min(STRIP, black.height - y);
      const b = g.getImageData(0, y, black.width, h);
      const c = w.getImageData(0, y, black.width, h).data;
      const d = b.data;
      for (let i = 0; i < d.length; i += 4) {
        const through = Math.max(0, c[i + 1]! - d[i + 1]!);
        if (!pass) full = Math.max(full, through);
        else {
          const a = 1 - through / full;
          for (let k = 0; k < 3; k++) d[i + k] = a > 0 ? Math.min(255, d[i + k]! / a) : 0;
          d[i + 3] = Math.round(a * 255);
        }
      }
      if (pass) g.putImageData(b, 0, y);
    }
  return black;
}
