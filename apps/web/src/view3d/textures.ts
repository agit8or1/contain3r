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
  private proc = new Map<string, THREE.Texture>();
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

  /**
   * Procedural maps (original work): shingle courses and standing seams (normal maps), and the
   * tile and board patterns (a normal map and a neutral colour map with darker grout or gaps, which
   * the paint colour tints). One texture is one pattern period (MATERIAL_SPECS repeatM).
   */
  procedural = (kind: ProceduralTexture, map: 'normal' | 'color' = 'normal'): THREE.Texture | null => {
    const key = `${kind}/${map}`;
    const hit = this.proc.get(key);
    if (hit) return hit;
    if (typeof document === 'undefined') return null;
    const f = proceduralField(kind);
    const N = f.n;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    if (!g) return null;
    const { h, a } = f;
    const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4;
        if (map === 'color') {
          const v = Math.round(Math.max(0, Math.min(1, a[y * N + x]!)) * 255);
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        } else {
          const hx = h[y * N + ((x + 1) % N)]! - h[y * N + ((x + N - 1) % N)]!;
          const hy = h[((y + 1) % N) * N + x]! - h[((y + N - 1) % N) * N + x]!;
          const nx = -hx * f.k;
          const ny = hy * f.k;
          const l = Math.hypot(nx, ny, 1);
          img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
          img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
          img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
        }
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.name = `procedural:${kind}:${map}`;
    t.colorSpace = map === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = this.anisotropy;
    this.proc.set(key, t);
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

/**
 * Height field and albedo of a procedural pattern, N × N, seamless. Pure (tests can check the
 * period and the grout fraction). Sizes are real: one texture = one period of MATERIAL_SPECS.
 */
export function proceduralField(kind: ProceduralTexture): { n: number; h: Float32Array; a: Float32Array; k: number } {
  const N = kind === 'shingles' || kind === 'standingSeam' ? 256 : 512;
  const h = new Float32Array(N * N);
  const a = new Float32Array(N * N).fill(1);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const hash = (i: number, j: number) => {
    const s2 = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s2 - Math.floor(s2);
  };
  // rectangular tiles: cols × rows per period, a running-bond offset every other row, grout px
  const tiles = (cols: number, rows: number, bond: boolean, grout: number, bevel: number, groutShade: number, vary: number) => {
    const tw = N / cols;
    const th = N / rows;
    for (let y = 0; y < N; y++) {
      const row = Math.floor(y / th);
      const vy = y - row * th;
      for (let x = 0; x < N; x++) {
        const off = bond && row % 2 ? tw / 2 : 0;
        const xx = (x + off) % N;
        const col = Math.floor(xx / tw);
        const vx = xx - col * tw;
        // distance to the nearest tile edge (px), the grout is centred on the joint
        const d = Math.min(vx, tw - vx, vy, th - vy) - grout / 2;
        const i = y * N + x;
        if (d <= 0) {
          h[i] = -1;
          a[i] = groutShade;
        } else {
          h[i] = d < bevel ? Math.sin((d / bevel) * Math.PI * 0.5) - 1 : 0;
          a[i] = 0.97 - vary * hash(col + (bond ? row * 7 : 0), row) + (rnd() - 0.5) * 0.015;
        }
      }
    }
  };
  switch (kind) {
    case 'shingles': {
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
      return { n: N, h, a, k: 1.5 };
    }
    case 'standingSeam':
      // a raised seam every 128 px, flat pans with slight oil-canning
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const d = Math.abs((x % 128) - 64);
          const seam = d > 58 ? Math.cos(((d - 58) / 6) * Math.PI * 0.5) * 2 : 0;
          h[y * N + x] = seam + Math.sin((y / N) * Math.PI * 2) * 0.05;
        }
      return { n: N, h, a, k: 1.5 };
    case 'subway':
      // 12 × 12 in period: 2 tiles of 6 in across, 4 courses of 3 in, ⅛ in grout, running bond
      tiles(2, 4, true, (N * 0.125) / 12, 6, 0.66, 0.03);
      return { n: N, h, a, k: 2 };
    case 'squareTile':
      // 24 × 24 in period: 2 × 2 tiles of 12 in, 3⁄16 in grout, stacked
      tiles(2, 2, false, (N * 0.1875) / 24, 4, 0.6, 0.05);
      return { n: N, h, a, k: 2 };
    case 'shiplap': {
      // 24 in period: 4 horizontal boards of 6 in with a ⅛ in shadow gap, faint grain
      const bw = N / 4;
      const gap = Math.max(2, (N * 0.125) / 24);
      for (let y = 0; y < N; y++) {
        const v = y % bw;
        const board = Math.floor(y / bw);
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          if (v < gap) {
            h[i] = -1.5;
            a[i] = 0.42;
          } else {
            const grain = Math.sin((x / N) * Math.PI * 2 * (9 + board * 3) + Math.sin((y / N) * 40 + board) * 1.5) * 0.04;
            h[i] = grain + (v < gap + 3 ? ((v - gap) / 3) * 0.3 - 0.3 : 0);
            a[i] = 0.96 + grain * 0.3 - hash(board, 3) * 0.02;
          }
        }
      }
      return { n: N, h, a, k: 2 };
    }
    case 'beadboard': {
      // 12 in period: 8 beads of 1½ in, a V-groove between them and a rounded bead face
      const bw = N / 8;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const u = (x % bw) / bw;
          const i = y * N + x;
          const groove = u < 0.08 ? 1 - u / 0.08 : 0;
          h[i] = Math.sin(u * Math.PI) * 0.4 - groove * 1.2;
          a[i] = 0.97 - groove * 0.35;
        }
      return { n: N, h, a, k: 2 };
    }
    case 'boardBatten': {
      // 32 in period: a 2½ in batten every 16 in over flat boards
      const period = N / 2;
      const bw = (N * 2.5) / 32;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const u = x % period;
          const i = y * N + x;
          if (u < bw) {
            const e = Math.min(u, bw - u);
            h[i] = e < 3 ? 1 + (e / 3) * 0.6 : 1.6;
            a[i] = e < 2 ? 0.8 : 0.97;
          } else {
            h[i] = 0;
            a[i] = u < bw + 4 ? 0.82 : 0.95; // the batten's shadow on the board
          }
        }
      return { n: N, h, a, k: 1.5 };
    }
  }
}
