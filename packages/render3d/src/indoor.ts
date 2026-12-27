/**
 * Light inside rooms (directives 2026-12-26: indirect light, no washed-out walls, no light through walls).
 *
 * An environment map lights every surface as if it stood outdoors. Here each room gets its own share of
 * the sky: on a grid over every floor, how much of the sky comes in through the room's own windows, glass
 * doors and cut-outs (area × cosine / π d², only where the opening is seen across the room's floor), plus the light its
 * surfaces bounce (one diffuse bounce, evened out over the room), plus the light of the room's own ceiling
 * fixtures. A room is lit by nothing beyond its walls, so nothing shines through them.
 *
 * An approximation for drawing, not a daylight calculation. `indoorGrid` is pure and tested; the
 * shader part scales the indirect light of the standard materials by it.
 */
import * as THREE from 'three';
import { OPENING_DEFS, type ContainerEntity, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, openingHost, openingPlacement, roomAt, type Rect } from '@contain3r/geometry';
import { interiorLightSpots } from './fixtures.js';

export const MAX_INDOOR_LEVELS = 8;
/** mean reflectance of a furnished light-walled room */
const BOUNCE = 0.62;
/** the least a room gets: light that finds its way through inner doors */
const LEAST = 0.035;
/** glazed share of an opening's area by type: solid doors let nothing in */
const GLAZED: Readonly<Record<string, number>> = { door: 0, doubleDoor: 0.35, slidingDoor: 0.85, cutout: 1 };

export interface IndoorGrid {
  width: number;
  /** rows of one level; the levels lie one after another */
  rows: number;
  levels: number;
  /** plan mm of the first cell's corner, and the size of a cell */
  minX: number;
  minY: number;
  cell: number;
  /** RGBA per cell: sky share (square root), lamp light (square root), inside 0/255, 255 */
  data: Uint8Array;
}

const inRects = (rs: readonly Rect[], x: number, y: number) => rs.some((r) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY);

/** The light grid of a design; null without rooms. `limit`: most cells along a side. */
export function indoorGrid(d: Design, limit = 320): IndoorGrid | null {
  const rooms = detectRooms(d, detectSpaces(d)).rooms;
  if (!rooms.length) return null;
  const M0 = 600;
  const minX = Math.min(...rooms.map((r) => r.bounds.minX)) - M0;
  const minY = Math.min(...rooms.map((r) => r.bounds.minY)) - M0;
  const w = Math.max(...rooms.map((r) => r.bounds.maxX)) + M0 - minX;
  const h = Math.max(...rooms.map((r) => r.bounds.maxY)) + M0 - minY;
  const cell = Math.max(150, w / limit, h / limit);
  const width = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const order = new Map(d.levels.slice(0, MAX_INDOOR_LEVELS).map((l, i) => [l.id, i]));
  const levels = Math.max(1, order.size);
  const data = new Uint8Array(width * rows * levels * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;

  // openings to the outside, by the room behind them
  const ways = new Map<string, { x: number; y: number; nx: number; ny: number; area: number; z: number }[]>();
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'opening') continue;
    const o = e as OpeningEntity;
    const host = openingHost(d, o);
    if (host?.kind !== 'container') continue;
    const p = openingPlacement(o, host);
    const glazed = GLAZED[o.type] ?? (OPENING_DEFS[o.type].kind === 'window' ? 0.85 : 0);
    if (!p || !glazed) continue;
    const out = { x: p.center.x + p.normal.x * 500, y: p.center.y + p.normal.y * 500 };
    if (roomAt(rooms, o.levelId, out, 1)) continue; // between two rooms
    const r = roomAt(rooms, o.levelId, { x: p.center.x - p.normal.x * 300, y: p.center.y - p.normal.y * 300 });
    if (r) (ways.get(r.key) ?? ways.set(r.key, []).get(r.key)!).push({ x: p.center.x, y: p.center.y, nx: -p.normal.x, ny: -p.normal.y, area: ((o.widthMm * o.heightMm) / 1e6) * glazed, z: (o.sillMm + o.heightMm / 2) / 1000 });
  }
  const lamps = new Map<string, { x: number; y: number }[]>();
  for (const s of interiorLightSpots(d)) {
    const r = roomAt(rooms, s.levelId, s, 1);
    if (r) (lamps.get(r.key) ?? lamps.set(r.key, []).get(r.key)!).push(s);
  }

  const put = (v: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255);
  for (const room of rooms) {
    const li = order.get(room.levelId);
    if (li === undefined) continue;
    const base = li * rows * width;
    const cells: number[] = [];
    const sky: number[] = [];
    const lamp: number[] = [];
    const seen = (x: number, y: number, tx: number, ty: number) => {
      const n = Math.ceil(Math.hypot(tx - x, ty - y) / 350);
      for (let k = 1; k < n; k++) if (!inRects(room.rects, x + ((tx - x) * k) / n, y + ((ty - y) * k) / n)) return false;
      return true;
    };
    const near = (s: { x: number; y: number }) => ({ x: Math.min(room.bounds.maxX - 60, Math.max(room.bounds.minX + 60, s.x)), y: Math.min(room.bounds.maxY - 60, Math.max(room.bounds.minY + 60, s.y)) });
    const from = (ways.get(room.key) ?? []).map((o) => ({ ...o, at: near({ x: o.x + o.nx * 120, y: o.y + o.ny * 120 }) }));
    for (let j = Math.max(0, Math.floor((room.bounds.minY - minY) / cell)); j <= Math.min(rows - 1, Math.floor((room.bounds.maxY - minY) / cell)); j++)
      for (let i = Math.max(0, Math.floor((room.bounds.minX - minX) / cell)); i <= Math.min(width - 1, Math.floor((room.bounds.maxX - minX) / cell)); i++) {
        const x = minX + (i + 0.5) * cell;
        const y = minY + (j + 0.5) * cell;
        if (!inRects(room.rects, x, y)) continue;
        let s = 0;
        for (const o of from) {
          const dx = (x - o.x) / 1000;
          const dy = (y - o.y) / 1000;
          const front = dx * o.nx + dy * o.ny;
          if (front <= 0 || !seen(x, y, o.at.x, o.at.y)) continue;
          const d2 = dx * dx + dy * dy + 0.3;
          s += (o.area * (front / Math.sqrt(d2))) / (Math.PI * d2 + o.area);
        }
        let l = 0;
        for (const p of lamps.get(room.key) ?? []) {
          const d2 = ((x - p.x) ** 2 + (y - p.y) ** 2) / 1e6;
          if (d2 < 36 && seen(x, y, p.x, p.y)) l += 1 / (1 + d2 / 3.2) ** 2;
        }
        cells.push(base + j * width + i);
        sky.push(s);
        lamp.push(l);
      }
    if (!cells.length) continue;
    const mean = (a: number[]) => a.reduce((t, v) => t + v, 0) / a.length;
    const k = BOUNCE / (1 - BOUNCE);
    const [ms, ml] = [mean(sky) * k, mean(lamp) * k * 0.4];
    cells.forEach((c, n) => {
      data[c * 4] = put(LEAST + sky[n]! + ms);
      data[c * 4 + 1] = put((lamp[n]! + ml) * 0.5);
      data[c * 4 + 2] = 255;
    });
  }
  // walls take the light of the room beside them, one cell deep, so that filtering never mixes in the outdoors
  const src = data.slice();
  for (let li = 0; li < levels; li++)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < width; i++) {
        const c = ((li * rows + j) * width + i) * 4;
        if (src[c + 2]) continue;
        let best = -1;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
          if (i + a < 0 || i + a >= width || j + b < 0 || j + b >= rows) continue;
          const q = ((li * rows + j + b) * width + i + a) * 4;
          if (src[q + 2] && (best < 0 || src[q]! > src[best]!)) best = q;
        }
        if (best >= 0) for (let k = 0; k < 3; k++) data[c + k] = src[best + k]!;
      }
  return { width, rows, levels, minX, minY, cell, data };
}

/* ------------------------------------------------------------------ shader */

const VERT = `
  vec4 inP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    inP = instanceMatrix * inP;
  #endif
  vInPos = ( modelMatrix * inP ).xyz;`;
// at the end of the lighting: only indirect light is scaled; the sun has its own shadows
const FRAG = `
  {
    vec3 inN = inverseTransformDirection( normal, viewMatrix );
    vec3 inQ = vInPos + inN * vec3( 0.3, 0.25, 0.3 );
    float inK = 1.0;
    float inLamp = 0.0;
    if ( inOn > 0.0 ) {
      vec2 inUv = ( inQ.xz - inBox.xy ) / inBox.zw;
      if ( inUv.x > 0.0 && inUv.x < 1.0 && inUv.y > 0.0 && inUv.y < 1.0 )
        for ( int i = 0; i < ${MAX_INDOOR_LEVELS}; i ++ ) {
          if ( i >= inLevels ) break;
          if ( inQ.y < inY[ i ].x || inQ.y > inY[ i ].y ) continue;
          vec4 t = texture2D( inMap, vec2( inUv.x, ( float( i ) + clamp( inUv.y, inEdge, 1.0 - inEdge ) ) / float( inLevels ) ) );
          float sky = t.r * t.r;
          inK = mix( 1.0, mix( sky, 0.42 + 0.58 * sky, inOpen ), t.b * inOn );
          inLamp = t.g * t.g * t.b;
          break;
        }
    }
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * inK + BRDF_Lambert( material.diffuseColor ) * inLampColor * inLamp;
    reflectedLight.indirectSpecular *= min( 1.0, inK * 1.6 + inLamp * 0.25 ) * inGloss;
  }`;

/** The light grid as uniforms shared by every material of a scene. */
export class IndoorLight {
  private tex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
  readonly uniforms = {
    inMap: { value: this.tex as THREE.Texture },
    inBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    inY: { value: Array.from({ length: MAX_INDOOR_LEVELS }, () => new THREE.Vector2(1e6, 1e6)) },
    inLevels: { value: 0 },
    inEdge: { value: 0 },
    inOn: { value: 0 },
    /** 1: roofs and ceilings are hidden, light comes in from above */
    inOpen: { value: 0 },
    inLampColor: { value: new THREE.Color(0, 0, 0) },
    inGloss: { value: 1 },
    /** 1: a matt white model */
    inClay: { value: 0 },
  };

  /** Measure the design's rooms again. */
  update(d: Design) {
    const g = indoorGrid(d);
    this.tex.dispose();
    const u = this.uniforms;
    if (!g) {
      u.inLevels.value = 0;
      return;
    }
    this.tex = new THREE.DataTexture(g.data, g.width, g.rows * g.levels, THREE.RGBAFormat);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.tex.name = 'indoor-light';
    u.inMap.value = this.tex;
    u.inBox.value.set(g.minX / 1000, g.minY / 1000, (g.width * g.cell) / 1000, (g.rows * g.cell) / 1000);
    u.inLevels.value = g.levels;
    u.inEdge.value = 0.5 / g.rows;
  }
  /** Where the floors stand now, metres: [floor, underside of the roof] of each level. */
  setHeights(ys: readonly (readonly [number, number])[]) {
    this.uniforms.inY.value.forEach((v, i) => (ys[i] ? v.set(ys[i]![0], ys[i]![1]) : v.set(1e6, 1e6)));
  }

  /** Give a standard or physical material this light. Safe to call twice; other shader changes are kept. */
  apply(m: THREE.Material) {
    if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || m.userData.indoor) return;
    m.userData.indoor = true;
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = `varying vec3 vInPos;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${VERT}`)}`;
      s.fragmentShader = `varying vec3 vInPos;
uniform sampler2D inMap; uniform vec4 inBox; uniform vec2 inY[ ${MAX_INDOOR_LEVELS} ]; uniform int inLevels; uniform float inEdge; uniform float inOn; uniform float inOpen; uniform vec3 inLampColor; uniform float inGloss; uniform float inClay;
${s.fragmentShader
  .replace('#include <aomap_fragment>', `#include <aomap_fragment>${FRAG}`)
  .replace('#include <color_fragment>', '#include <color_fragment>\nif ( inClay > 0.5 && diffuseColor.a > 0.9 ) diffuseColor.rgb = vec3( 0.8 );')
  .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif ( inClay > 0.5 && diffuseColor.a > 0.9 ) roughnessFactor = 1.0;')
  .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( inClay > 0.5 ) metalnessFactor = 0.0;')}`;
    };
    m.customProgramCacheKey = () => `${key()}|indoor`;
    m.needsUpdate = true;
  }
  dispose() {
    this.tex.dispose();
  }
}

/** Heights a room takes on a level, metres above the level: just under its floor to just under its roof. */
export const indoorHeights = (d: Design, elevationsM: readonly number[], levelIds: readonly string[], interiorOf: (c: ContainerEntity) => number): [number, number][] =>
  levelIds.map((id, i) => {
    const hs = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === id).map(interiorOf);
    return [elevationsM[i]! - 0.05, elevationsM[i]! + Math.max(2.2, ...hs) / 1];
  });
