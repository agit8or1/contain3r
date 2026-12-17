/**
 * Browser texture loading for the material library (realistic-renderer directive §5): vendored
 * CC0 maps from apps/web/assets/textures (never from the network beyond this server), cached,
 * loaded lazily the first time a finish is drawn, with progress and error counts. A map that
 * fails to load leaves the finish untextured (its colour, roughness and metalness still apply).
 * Also the procedural normal maps for finishes without a CC0 scan (asphalt shingles, standing seam).
 */
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { EnvironmentId, ProceduralTexture, TextureMap } from '@contain3r/render3d';

/** Asset folder, relative to apps/web/dist/index.html. */
export const ASSET_BASE = new URL('../assets/', typeof document !== 'undefined' ? document.baseURI : 'http://localhost/').href;

export interface TextureStatus {
  requested: number;
  loaded: number;
  failed: number;
}

export class TextureLibrary {
  private cache = new Map<string, THREE.Texture>();
  private loader = new THREE.TextureLoader();
  private proc = new Map<ProceduralTexture, THREE.Texture>();
  private envs = new Map<EnvironmentId, Promise<THREE.DataTexture>>();
  readonly status: TextureStatus = { requested: 0, loaded: 0, failed: 0 };
  onStatus: (s: TextureStatus) => void = () => {};
  anisotropy = 4;

  /** The texture of a map (cached); `onLoad` runs when its image arrives. */
  get = (key: string, map: TextureMap, onLoad: () => void): THREE.Texture | null => {
    const id = `${key}/${map}`;
    const hit = this.cache.get(id);
    if (hit) return hit;
    this.status.requested++;
    const t = this.loader.load(
      `${ASSET_BASE}textures/${id}.jpg`,
      () => {
        this.status.loaded++;
        this.onStatus(this.status);
        onLoad();
      },
      undefined,
      () => {
        this.status.failed++;
        this.onStatus(this.status);
      },
    );
    t.name = id;
    t.colorSpace = map === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = this.anisotropy;
    this.cache.set(id, t);
    this.onStatus(this.status);
    return t;
  };

  setAnisotropy(a: number) {
    this.anisotropy = a;
    for (const t of [...this.cache.values(), ...this.proc.values()]) {
      t.anisotropy = a;
      t.needsUpdate = true;
    }
  }

  /** Procedural normal maps (original work): shingle courses and standing seams. */
  procedural = (kind: ProceduralTexture): THREE.Texture | null => {
    const hit = this.proc.get(kind);
    if (hit) return hit;
    if (typeof document === 'undefined') return null;
    const N = 256;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    if (!g) return null;
    // height field → normal map
    const h = new Float32Array(N * N);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    if (kind === 'shingles') {
      // four courses per tile, tabs offset by half a tab every course, granular noise
      const course = N / 4;
      const tab = N / 3;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const row = Math.floor(y / course);
          const v = (y % course) / course; // 0 at the exposed edge … 1 under the next course
          const off = row % 2 ? tab / 2 : 0;
          const slot = (x + off) % tab;
          const gap = slot < 3 ? -0.6 : 0;
          h[y * N + x] = (1 - v) * 0.8 + gap + rnd() * 0.25;
        }
    } else {
      // standing seam: a raised seam every 128 px, flat pans with slight oil-canning
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const d = Math.abs((x % 128) - 64);
          const seam = d > 58 ? Math.cos(((d - 58) / 6) * Math.PI * 0.5) * 2 : 0;
          h[y * N + x] = seam + Math.sin((y / N) * Math.PI * 2) * 0.05;
        }
    }
    const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const hx = h[y * N + ((x + 1) % N)]! - h[y * N + ((x + N - 1) % N)]!;
        const hy = h[((y + 1) % N) * N + x]! - h[((y + N - 1) % N) * N + x]!;
        const nx = -hx * 1.5;
        const ny = hy * 1.5;
        const l = Math.hypot(nx, ny, 1);
        const i = (y * N + x) * 4;
        img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
        img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
        img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.name = `procedural:${kind}`;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = this.anisotropy;
    this.proc.set(kind, t);
    return t;
  };

  /** An HDR environment (equirectangular), loaded once. */
  environment(id: EnvironmentId): Promise<THREE.DataTexture> {
    let p = this.envs.get(id);
    if (!p) {
      p = new HDRLoader().loadAsync(`${ASSET_BASE}hdri/${id}.hdr`).then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.name = `hdri:${id}`;
        return t;
      });
      this.envs.set(id, p);
    }
    return p;
  }

  dispose() {
    for (const t of this.cache.values()) t.dispose();
    for (const t of this.proc.values()) t.dispose();
    for (const p of this.envs.values()) p.then((t) => t.dispose()).catch(() => {});
    this.cache.clear();
    this.proc.clear();
    this.envs.clear();
  }
}
