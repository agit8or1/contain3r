/**
 * What stands around the home in the realistic views: a tree line, shrubs, tufts of grass, far ridges.
 * Scenery only: it is not in the design, cannot be picked, is never counted, and is left out of
 * plans, quantities and costs. The same design always gets the same scenery (fixed seeds).
 */
import * as THREE from 'three';
import { type Design, type FinishId } from '@contain3r/model/v4';
import { containerRect, entityRect, type Rect } from '@contain3r/geometry';
import type { SurroundingsId } from './lighting.js';
import { crownPoints, leafCards, leafMaterial, rng, tuftGeometry } from './foliage.js';

type Plant = 'oak' | 'pine' | 'palm' | 'bush';
type Grown = Plant | 'line';
interface Scenery {
  /** plants and how many per ring of land from `near` to `far` metres outside the site */
  plants: Partial<Record<Plant, number>>;
  near: number;
  far: number;
  /** trees of the far tree line */
  line: number;
  /** tufts of grass round the home, 0 … 1 */
  grass: number;
  /** height of far ridges, metres; 0 = none */
  ridge: number;
  /** ground drawn when the design has none of its own */
  ground: FinishId;
  /** a plain backdrop instead of land and sky */
  plain?: number;
}
export const SCENERY: Readonly<Record<SurroundingsId, Scenery>> = {
  wooded: { plants: { oak: 120, pine: 90, palm: 26, bush: 130 }, near: 9, far: 85, line: 300, grass: 1, ridge: 0, ground: 'grass' },
  residential: { plants: { oak: 70, pine: 45, palm: 12, bush: 80 }, near: 14, far: 100, line: 300, grass: 0.8, ridge: 0, ground: 'grass' },
  tropical: { plants: { palm: 95, oak: 30, bush: 150 }, near: 8, far: 75, line: 260, grass: 0.8, ridge: 0, ground: 'grass' },
  coastal: { plants: { palm: 34, bush: 60 }, near: 14, far: 95, line: 0, grass: 0.35, ridge: 0, ground: 'grass' },
  rural: { plants: { oak: 46, pine: 14, bush: 40 }, near: 45, far: 160, line: 240, grass: 1, ridge: 0, ground: 'grass' },
  suburban: { plants: { oak: 34, bush: 46 }, near: 16, far: 90, line: 260, grass: 0.4, ridge: 0, ground: 'grass' },
  field: { plants: { oak: 26, pine: 10 }, near: 130, far: 240, line: 220, grass: 1, ridge: 0, ground: 'grass' },
  mountain: { plants: { pine: 170, bush: 50 }, near: 16, far: 130, line: 300, grass: 0.7, ridge: 75, ground: 'grass' },
  desert: { plants: { bush: 70 }, near: 9, far: 110, line: 0, grass: 0, ridge: 34, ground: 'gravel' },
  studio: { plants: {}, near: 0, far: 0, line: 0, grass: 0, ridge: 0, ground: 'grass', plain: 0xb9bdc3 },
  white: { plants: {}, near: 0, far: 0, line: 0, grass: 0, ridge: 0, ground: 'grass', plain: 0xffffff },
};

export interface Spot {
  x: number;
  z: number;
  /** size against the plant's own */
  s: number;
  rot: number;
  /** 0 … 1: brightness of its leaves */
  v: number;
}
/** Everything that stands or lies on the ground, metres, grown by `m`: scenery keeps off it. */
export function builtGround(d: Design, m = 0.25): Rect[] {
  const out: Rect[] = [];
  const first = d.levels[0]?.id;
  for (const e of Object.values(d.entities)) {
    if (e.levelId !== first) continue;
    const r = e.kind === 'container' ? containerRect(e) : e.kind === 'outdoor' && !/^tree/.test(e.type) ? entityRect(d, e) : null;
    if (r) out.push({ minX: r.minX / 1000 - m, maxX: r.maxX / 1000 + m, minY: r.minY / 1000 - m, maxY: r.maxY / 1000 + m });
  }
  return out;
}
const free = (rs: readonly Rect[], x: number, z: number, m = 0) => !rs.some((r) => x > r.minX - m && x < r.maxX + m && z > r.minY - m && z < r.maxY + m);

/** Where the plants stand: outside `site` (metres), denser near its edge. Pure. */
export function plantSpots(id: SurroundingsId, site: Rect): Record<Plant, Spot[]> {
  const c = SCENERY[id];
  const r = rng(977);
  const out: Record<Plant, Spot[]> = { oak: [], pine: [], palm: [], bush: [] };
  for (const [p, n] of Object.entries(c.plants) as [Plant, number][])
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = c.near + (c.far - c.near) * r() ** 1.6 * (p === 'bush' ? 0.6 : 1);
      // a point at distance d outside the rectangle in direction a
      const x = (Math.cos(a) >= 0 ? site.maxX : site.minX) * Math.min(1, Math.abs(Math.cos(a)) * 1.6) + ((site.minX + site.maxX) / 2) * (1 - Math.min(1, Math.abs(Math.cos(a)) * 1.6)) + Math.cos(a) * d;
      const z = (Math.sin(a) >= 0 ? site.maxY : site.minY) * Math.min(1, Math.abs(Math.sin(a)) * 1.6) + ((site.minY + site.maxY) / 2) * (1 - Math.min(1, Math.abs(Math.sin(a)) * 1.6)) + Math.sin(a) * d;
      const spot = { x, z, s: 0.75 + r() * 0.6, rot: r() * Math.PI * 2, v: r() };
      if (!free([site], x, z, p === 'bush' ? 1.5 : 4)) continue;
      out[p].push(spot);
    }
  return out;
}
/** The far tree line: `n` crowns in a deep, uneven belt round the land. Pure. */
export function lineSpots(n: number, site: Rect): Spot[] {
  const r = rng(555);
  const [cx, cz] = [(site.minX + site.maxX) / 2, (site.minY + site.maxY) / 2];
  const base = Math.max(site.maxX - site.minX, site.maxY - site.minY) / 2 + 120;
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + r()) / n) * Math.PI * 2;
    const d = base + 14 * Math.sin(a * 3 + 1) + 9 * Math.sin(a * 7) + r() * 26;
    return { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, s: 0.85 + r() * 0.75, rot: r() * 6.28, v: r() * 0.7 };
  });
}
/** Tufts of grass round the home, none on floors, decks or paving. Pure. */
export function tuftSpots(built: readonly Rect[], site: Rect, density: number, most = 9000): Spot[] {
  const r = rng(4242);
  const m = 14;
  const w = site.maxX - site.minX + 2 * m;
  const h = site.maxY - site.minY + 2 * m;
  const n = Math.min(most, Math.round(w * h * 5 * density));
  const out: Spot[] = [];
  for (let i = 0; i < n; i++) {
    const x = site.minX - m + r() * w;
    const z = site.minY - m + r() * h;
    // in drifts, not evenly
    if (Math.sin(x * 0.71 + 1.3 * Math.sin(z * 0.37)) * Math.cos(z * 0.63 + Math.sin(x * 0.29)) < r() * 1.3 - 0.75) continue;
    if (free(built, x, z)) out.push({ x, z, s: 0.08 + r() * 0.1, rot: r() * 3.14, v: r() });
  }
  return out;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const col = new THREE.Color();
/**
 * Scenery between the eye and the home steps aside, so that turning the view round the home never ends
 * behind a tree: plants nearer than the point looked at, and within the view, are not drawn (their
 * shadows stay). `scAim`: the point looked at (x, z) and 1, or 0 to draw everything (walking).
 */
function stepAside(m: THREE.Material, aim: { value: THREE.Vector3 }) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.scAim = aim;
    s.vertexShader = `uniform vec3 scAim;\n${s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  #ifdef USE_INSTANCING
  {
    vec2 scP = instanceMatrix[ 3 ].xz - cameraPosition.xz;
    vec2 scT = scAim.xy - cameraPosition.xz;
    float scD = max( length( scT ), 0.001 );
    float scAlong = dot( scP, scT ) / scD;
    float scSide = abs( scP.x * scT.y - scP.y * scT.x ) / scD;
    if ( scAim.z > 0.5 && ( length( scP ) < 5.0 || ( scAlong > -4.0 && scAlong < scD && scSide < 4.0 + max( scAlong, 0.0 ) * 0.95 ) ) ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  }
  #endif`,
    )}`;
  };
  m.customProgramCacheKey = () => `${key()}|aside`;
}
function instances(g: THREE.BufferGeometry, m: THREE.Material, spots: readonly Spot[], sink = 0, shadow = true): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(g, m, spots.length);
  spots.forEach((s, i) => {
    im.setMatrixAt(i, m4.compose(new THREE.Vector3(s.x, -sink * s.s, s.z), q.setFromAxisAngle(UP, s.rot), new THREE.Vector3(s.s, s.s, s.s)));
    im.setColorAt(i, col.setRGB(0.72 + s.v * 0.4, 0.78 + s.v * 0.3, 0.7 + s.v * 0.25));
  });
  im.castShadow = shadow;
  im.receiveShadow = shadow;
  im.frustumCulled = false;
  return im;
}
const trunk = (h: number, r0: number, r1: number) => new THREE.CylinderGeometry(r1, r0, h, 7).translate(0, h / 2, 0);
/** Light far-away plants: a few hundred triangles each. */
function plantGeometry(p: Grown): { wood: THREE.BufferGeometry | null; leaves: THREE.BufferGeometry } {
  if (p === 'oak') return { wood: trunk(5, 0.26, 0.14), leaves: leafCards(crownPoints(230, 11, [0, 6.2, 0], [3.7, 3.3, 3.7], 1.35, 301), [0, 4.6, 0], 302) };
  if (p === 'line') return { wood: null, leaves: leafCards(crownPoints(64, 5, [0, 5.4, 0], [4.6, 5.2, 4.6], 3.4, 341), [0, 2.5, 0], 342) };
  if (p === 'bush') return { wood: null, leaves: leafCards(crownPoints(70, 5, [0, 0.55, 0], [0.8, 0.65, 0.8], 0.5, 311), [0, 0.1, 0], 312) };
  if (p === 'pine') {
    const r = rng(321);
    // a tall bare trunk with its crown in the upper half, like the slash and longleaf pines of the south-east
    const pts = Array.from({ length: 190 }, () => {
      const t = r() ** 0.8;
      const a = r() * Math.PI * 2;
      const rad = 2.1 * (1 - t) ** 0.7 * (0.3 + 0.7 * Math.sqrt(r())) + 0.1;
      return { x: Math.cos(a) * rad, y: 5.2 + t * 7.4, z: Math.sin(a) * rad, s: 1.25 * (0.75 + r() * 0.5) };
    });
    return { wood: trunk(12, 0.2, 0.05), leaves: leafCards(pts, [0, 7.4, 0], 322) };
  }
  const r = rng(331);
  const fan = Array.from({ length: 90 }, () => {
    const a = r() * Math.PI * 2;
    const u = r();
    return { x: Math.cos(a) * 1.5 * u, y: 5.7 + 0.75 * Math.sin(u * 2.4) - u * 0.7, z: Math.sin(a) * 1.5 * u, s: 0.95 };
  });
  return { wood: trunk(5.8, 0.19, 0.14), leaves: leafCards(fan, [0, 4.6, 0], 332) };
}
/** A ring of low hills round the land. */
function ridgeRing(radius: number, height: number, seed: number): THREE.BufferGeometry {
  const n = 220;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const h = height * (0.42 + 0.22 * Math.sin(a * 3 + seed) + 0.16 * Math.sin(a * 7 + seed * 2.1) + 0.09 * Math.sin(a * 17 + seed) + 0.05 * Math.sin(a * 41 + seed * 3));
    pos.push(Math.cos(a) * radius, -3, Math.sin(a) * radius, Math.cos(a) * radius * 1.12, Math.max(2, h), Math.sin(a) * radius * 1.12);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The scenery as one group; nothing in it can be picked. */
export class Surroundings {
  /** what the view looks at (x, z), and 1 to clear the way to it */
  readonly aim = { value: new THREE.Vector3(0, 0, 0) };
  readonly group = new THREE.Group();
  private key = '';
  constructor() {
    this.group.name = 'surroundings';
    this.group.userData.scenery = true;
  }
  /** Build for a design; unchanged input keeps what is there. `detail` 0 … 1 thins it out. */
  set(id: SurroundingsId | null, d: Design, siteM: Rect, detail: number, haze: THREE.Color) {
    const built = id ? builtGround(d) : [];
    const grid = (v: number) => Math.round(v * 2) / 2;
    const site = { minX: grid(siteM.minX), maxX: grid(siteM.maxX), minY: grid(siteM.minY), maxY: grid(siteM.maxY) };
    const key = id ? JSON.stringify([id, detail, haze.getHex(), site, built.map((r) => [r.minX, r.minY, r.maxX, r.maxY].map((v) => v.toFixed(1)))]) : '';
    if (key === this.key) return;
    this.clear();
    this.key = key;
    if (!id) return;
    const c = SCENERY[id];
    const spots = plantSpots(id, site);
    const bark = new THREE.MeshStandardMaterial({ color: 0x6d5b49, roughness: 1 });
    stepAside(bark, this.aim);
    const greens: Record<Grown, number> = { oak: 0x4c6630, pine: 0x42593a, palm: 0x587236, bush: id === 'desert' ? 0x7c7c58 : 0x48602f, line: 0x43592f };
    const all: Record<Grown, Spot[]> = { ...spots, line: lineSpots(c.line, site) };
    for (const p of Object.keys(all) as Grown[]) {
      const list = all[p].filter((_, i) => p === 'line' || i < all[p].length * Math.max(0.4, detail));
      if (!list.length) continue;
      const g = plantGeometry(p);
      const mat = leafMaterial(p === 'pine' ? 'needle' : p === 'palm' ? 'blade' : 'broad', greens[p]);
      stepAside(mat, this.aim);
      const leaves = instances(g.leaves, mat, list, 0, p !== 'line');
      leaves.name = `scenery:${p}`;
      this.group.add(leaves);
      if (g.wood) this.group.add(instances(g.wood, bark, list, 0.1));
    }
    if (c.grass && detail > 0.5 && (d.site?.ground ?? c.ground) === 'grass') {
      const t = tuftSpots(built, site, c.grass, detail >= 1 ? 9000 : 4500);
      if (t.length) {
        const im = instances(tuftGeometry(), leafMaterial('blade', 0x586b36), t, 0.08, false);
        im.receiveShadow = true;
        im.name = 'scenery:grass';
        this.group.add(im);
      }
    }
    if (c.ridge)
      for (const [k, r] of [[0.62, 420], [1, 560]] as const) {
        const m = new THREE.MeshBasicMaterial({ color: col.set(id === 'desert' ? 0x9a7a5c : 0x5d7180).lerp(haze, k * 0.62).getHex(), side: THREE.DoubleSide });
        this.group.add(new THREE.Mesh(ridgeRing(r, c.ridge * (0.7 + k * 0.6), r), m));
      }
  }
  private clear() {
    const seen = new Set<THREE.Material>();
    for (const o of [...this.group.children] as THREE.Mesh[]) {
      this.group.remove(o);
      o.geometry.dispose();
      (o as THREE.InstancedMesh).dispose?.();
      seen.add(o.material as THREE.Material);
    }
    for (const m of seen) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
  }
  dispose() {
    this.clear();
    this.key = '';
  }
}
