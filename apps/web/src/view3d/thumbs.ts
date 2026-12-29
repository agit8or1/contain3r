/**
 * The library's pictures: every catalog item drawn by the 3D engine itself, from the same geometry
 * and materials the editor uses. scripts/thumbnails.mjs draws them once into apps/web/assets/thumbs/,
 * so showing the library needs no 3D engine and no WebGL context. `thumbKey` changes with an item's
 * geometry: a unit test compares it with the manifest, so a picture can never go stale unnoticed.
 */
import { CONTAINER_SPECS, DEVICE_TYPES, DEVICE_DEFS, FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, WALL_DEFS, emptyDesign, type Design, type DeviceType, type Entity, type FurnitureType, type OpeningType, type OutdoorType, type SpecId, type WallType } from '@contain3r/model/v4';
import { makeContainer, makeDevice, makeFurniture, makeOutdoor, makeWall } from '@contain3r/editor-core';
import { DEFAULT_RENDER, DEFAULT_VIEW3D, DesignScene, withLightPreset } from '@contain3r/render3d';
import { Viewport3D } from './Viewport3D';

/** Palette ids of everything in the library. */
export const THUMB_IDS: readonly string[] = [
  ...(['10std', '10hc', '20std', '20hc', '40std', '40hc', '45std', '45hc'] satisfies SpecId[]),
  'custom',
  ...Object.keys(OPENING_DEFS),
  ...Object.keys(WALL_DEFS).map((t) => `wall-${t}`),
  ...Object.keys(FURNITURE_DEFS),
  ...DEVICE_TYPES,
  ...Object.keys(OUTDOOR_DEFS),
].map((k) => `pal-${k}`);

/** A design with the item alone (an opening in a piece of wall; a roof on short posts is just the roof). */
export function thumbDesign(id: string): Design {
  const k = id.replace(/^pal-/, '');
  const d = emptyDesign('thumb');
  const levelId = d.levels[0]!.id;
  const at = { levelId, cx: 0, cy: 0 };
  const add = (e: Entity) => (d.entities[`${e.kind}1`] = { ...e, id: `${e.kind}1` } as Entity);
  if (k in CONTAINER_SPECS || k === 'custom') add(makeContainer(k as SpecId, at));
  else if (k.startsWith('wall-')) add(makeWall(k.slice(5) as WallType, levelId, -1219.2, 0, 1219.2, 0));
  else if (k in OPENING_DEFS) {
    const o = OPENING_DEFS[k as OpeningType];
    const half = o.widthMm / 2 + 320;
    const w = makeWall('interior', levelId, -half, 0, half, 0);
    add(w);
    d.entities.opening1 = { id: 'opening1', levelId, kind: 'opening', type: k as OpeningType, hostId: 'wall1', side: 'S', offsetMm: half, widthMm: o.widthMm, heightMm: o.heightMm, sillMm: o.sillMm } as Entity;
  } else if (k in FURNITURE_DEFS) add({ ...makeFurniture(k as FurnitureType, at), rot: 180 } as Entity); // its front towards the camera
  else if (k in DEVICE_DEFS) add({ ...makeDevice(k as DeviceType, at), rot: 180 } as Entity); // the same: its sockets, not its back
  else add(makeOutdoor(k as OutdoorType, at));
  return d;
}

/** Fingerprint of an item's drawn geometry: every instance's shape, place, size and colour. */
export function thumbKey(id: string): string {
  const s = new DesignScene();
  const d = thumbDesign(id);
  s.sync(d);
  const all = Object.keys(d.entities).flatMap((e) => [...s.entityInstances(e), JSON.stringify(s.entityBoxMm(e)?.max.toArray().map(Math.round))]);
  s.dispose();
  let h = 0x811c9dc5;
  for (const c of all.sort().join('\n')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** Pictures of items on a clear background, as PNG data URLs. One 3D view draws them all. */
export async function renderThumbs(ids: readonly string[], w: number, h: number, onOne: (id: string, png: string) => void): Promise<void> {
  const canvas = document.createElement('canvas');
  const p = new Viewport3D(canvas, false);
  try {
    p.onDemand = true;
    p.setRenderSettings({ ...withLightPreset(DEFAULT_RENDER, 'afternoon'), sunAzimuthDeg: 215, mode: 'realistic', style: 'material', quality: 'high', antialias: 'msaa', indirect: false, ambientOcclusion: false });
    p.setViewSettings({ ...DEFAULT_VIEW3D });
    p.resize(w * 3, h * 3, 1);
    for (const id of ids) {
      p.sync(thumbDesign(id));
      await p.settled();
      const shot = (bg: number) => {
        p.itemOnly(bg);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, w, h);
        return { c, g, px: g.getImageData(0, 0, w, h) };
      };
      // drawn on black and on white: the difference is how clear each pixel is
      const [b, wh] = [shot(0x000000), shot(0xffffff)];
      for (let i = 0; i < b.px.data.length; i += 4) {
        const a = 255 - Math.max(0, wh.px.data[i + 1]! - b.px.data[i + 1]!);
        for (let k = 0; k < 3; k++) b.px.data[i + k] = a ? Math.min(255, (b.px.data[i + k]! * 255) / a) : 0;
        b.px.data[i + 3] = a;
      }
      b.g.putImageData(b.px, 0, 0);
      onOne(id, b.c.toDataURL('image/webp', 0.86));
    }
  } finally {
    p.dispose();
  }
}
