/**
 * Site and landscaping parts (realistic-renderer directive §8): how a site item is drawn from
 * boxes, in every mode. Fences are posts, rails and boards (or pickets) along the item's length,
 * so any length keeps a post at most every 8 ft and the boards their width; driveways and walkways
 * are a thin paved slab with their ground finish. Trees, shrubs, hedges, garden beds and post
 * lights are simple masses here (trunk and canopy, post and lantern): in Realistic and
 * Presentation their models (landscape.ts) are drawn instead. Drawing only: these parts never feed
 * a quantity, a foundation or an elevation; the walker bumps into them like furniture.
 */
import { OUTDOOR_DEFS, siteItemHeightMm, type OutdoorEntity } from '@contain3r/model/v4';
import type { Part } from './parts.js';

/** Drawn thickness of a paved slab, below the datum (a drawing value, not a pavement design). */
export const PAVING_DRAW_MM = 40;
/** Fence post spacing at most (8 ft) and post size (a 4×4). */
export const FENCE_SPAN_MM = 2438;
export const FENCE_POST_MM = 89;
const PICKET_MM = 70;
const PICKET_GAP_MM = 65;

const BARK = 0x5b4632;
const LANTERN = 0xfef3c7;

/** Scene buckets of site items (left out when framing the building). */
export const SITE_BUCKETS: ReadonlySet<string> = new Set(['site', 'paving', 'fence']);

/**
 * A site item far from the eye (distance level of detail): a fence is one box along its run;
 * everything else keeps its parts (trees and plants are already a few masses without models).
 */
export function siteFarParts(e: OutdoorEntity): Part[] {
  const def = OUTDOOR_DEFS[e.type];
  if (def.site !== 'fence') return siteParts(e);
  const along = e.rot === 0 || e.rot === 180;
  const t = Math.min(FENCE_POST_MM, e.depthMm);
  return [{ bucket: 'fence', cx: e.cx, cz: e.cy, y0: 0, sx: along ? e.widthMm : t, sy: def.heightMm, sz: along ? t : e.widthMm, rotY: 0, color: parseInt(def.color.slice(1), 16) }];
}

/** Parts of a site item (plan mm, y0 from the ground); `climb`: the share of the way up that one run of a ramp makes. Empty for anything else. */
export function siteParts(e: OutdoorEntity, climb: { from: number; to: number } = { from: 0, to: 1 }): Part[] {
  const def = OUTDOOR_DEFS[e.type];
  if (def.kind !== 'site') return [];
  const h = siteItemHeightMm(e);
  const color = parseInt(def.color.slice(1), 16);
  const along = e.rot === 0 || e.rot === 180; // the item's width runs along plan x
  const w = e.widthMm;
  const d = e.depthMm;
  /** A box in the item's own frame: u along its width, v along its depth (centred on the item). */
  const box = (bucket: Part['bucket'], u: number, v: number, su: number, sv: number, y0: number, sy: number, c: number): Part => ({
    bucket,
    cx: e.cx + (along ? u : v),
    cz: e.cy + (along ? v : u),
    y0,
    sx: along ? su : sv,
    sy,
    sz: along ? sv : su,
    rotY: 0,
    color: c,
  });
  switch (def.site) {
    case 'paving':
      // flush with the ground: the top at the datum (the grass plane is drawn just below it), so
      // walking onto a path does not lift the walker
      return [box('paving', 0, 0, w, d, -PAVING_DRAW_MM, PAVING_DRAW_MM, color)];
    case 'ramp': {
      // a slope of thin slices, rising along its depth as a flight of stairs does, up to the floor
      const n = Math.max(4, Math.min(60, Math.round(d / 150)));
      const sign = e.rot === 180 || e.rot === 270 ? -1 : 1;
      return Array.from({ length: n }, (_, i) => box('paving', 0, sign * (-d / 2 + (d / n) * (i + 0.5)), w, d / n, 0, h * (climb.from + ((climb.to - climb.from) * (i + 1)) / n), color));
    }
    case 'fence': {
      const parts: Part[] = [];
      const spans = Math.max(1, Math.ceil(w / FENCE_SPAN_MM));
      const span = w / spans;
      const post = Math.min(FENCE_POST_MM, d);
      for (let i = 0; i <= spans; i++) parts.push(box('fence', -w / 2 + post / 2 + ((w - post) * i) / spans, 0, post, post, 0, h + 50, color));
      const picket = def.heightMm < 1500;
      if (!picket) {
        // privacy: closed boards between the posts, a cap rail along the top
        for (let i = 0; i < spans; i++) parts.push(box('fence', -w / 2 + span * (i + 0.5), 0, Math.max(1, span - post), Math.max(10, d * 0.25), 60, h - 100, color));
        parts.push(box('fence', 0, 0, w, Math.min(d, 140), h - 40, 40, color));
      } else {
        // picket: two rails behind the pickets, pickets with gaps
        for (const y of [h * 0.22, h * 0.72]) parts.push(box('fence', 0, d * 0.15, w, Math.max(10, d * 0.3), y, 89, color));
        const n = Math.max(1, Math.floor((w - post) / (PICKET_MM + PICKET_GAP_MM)));
        const pitch = (w - post) / n;
        for (let i = 0; i < n; i++) parts.push(box('fence', -w / 2 + post / 2 + pitch * (i + 0.5), -d * 0.15, PICKET_MM, Math.max(10, d * 0.25), 80, h - 80, color));
      }
      return parts;
    }
    case 'tree': {
      const palm = e.type === 'treePalm';
      const conifer = e.type === 'treeConifer';
      const trunk = Math.min(500, Math.max(150, Math.min(w, d) * 0.06));
      const canopyY = h * (palm ? 0.72 : conifer ? 0.12 : 0.38);
      return [
        box('site', 0, 0, trunk, trunk, 0, palm ? h * 0.8 : canopyY + 200, BARK),
        box('site', 0, 0, w * (conifer ? 0.7 : 0.85), d * (conifer ? 0.7 : 0.85), canopyY, h - canopyY, color),
      ];
    }
    case 'shrub':
    case 'hedge':
      return [box('site', 0, 0, w * 0.92, d * 0.92, 0, h, color)];
    case 'bed':
      return [box('site', 0, 0, w, d, 0, 200, color), box('site', 0, 0, w * 0.9, d * 0.7, 200, h - 200, 0x4d7c0f)];
    case 'light':
      return [box('site', 0, 0, 100, 100, 0, h - 400, color), box('site', 0, 0, Math.min(w, d) * 0.8, Math.min(w, d) * 0.8, h - 400, 400, LANTERN)];
    default:
      return [];
  }
}
