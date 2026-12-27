/**
 * Leaves, grass and ground for the site and its surroundings: original work, made by code, the same on
 * every load. Leaf cards carry a cut-out picture of a spray of leaves; their normals point away from the crown's
 * middle, so a crown is shaded as a soft volume and not as a heap of cards.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Small deterministic random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type LeafKind = 'broad' | 'needle' | 'blade' | 'bloom';
/** Picture of a spray of leaves, N × N RGBA with a cut-out background (its colour bleeds outwards, so edges have no halo). Pure. */
export function leafImage(kind: LeafKind, N = 128): Uint8Array {
  const out = new Uint8Array(N * N * 4);
  const r = rng({ broad: 7, needle: 19, blade: 31, bloom: 43 }[kind]);
  const shade = new Float32Array(N * N).fill(-1);
  // one leaf: an ellipse pointed at its tip, darker at its middle rib
  const leaf = (x: number, y: number, a: number, len: number, wide: number, v: number) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const R = Math.ceil(len);
    for (let j = Math.max(0, Math.floor(y - R)); j < Math.min(N, y + R); j++)
      for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(N, x + R); i++) {
        const u = ((i - x) * c + (j - y) * s) / len;
        const w = (-(i - x) * s + (j - y) * c) / wide;
        if (u < 0 || u > 1) continue;
        const edge = Math.sin(Math.PI * u ** 0.75) * (1 - 0.25 * u);
        if (Math.abs(w) < edge) shade[j * N + i] = v * (0.82 + 0.18 * Math.min(1, Math.abs(w) * 4)) * (0.9 + 0.2 * u);
      }
  };
  if (kind === 'broad') for (let k = 0; k < 95; k++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * N * 0.38;
    leaf(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, a + (r() - 0.5) * 2, N * (0.09 + r() * 0.06), N * (0.026 + r() * 0.016), 0.55 + r() * 0.45);
  }
  else if (kind === 'needle') for (let b = 0; b < 7; b++) {
    const a = -Math.PI / 2 + (b - 3) * 0.36;
    for (let k = 0; k < 46; k++) {
      const t = k / 46;
      const d = t * N * 0.46;
      leaf(N / 2 + Math.cos(a) * d, N * 0.94 + Math.sin(a) * d * 1.75, a + (k % 2 ? 1 : -1) * (0.75 - t * 0.3), N * 0.1 * (1.1 - t * 0.6), N * 0.0085, 0.55 + r() * 0.45);
    }
  }
  else if (kind === 'blade') for (let k = 0; k < 26; k++) leaf(N * (0.12 + 0.76 * r()), N * 0.99, -Math.PI / 2 + (r() - 0.5) * 0.7, N * (0.5 + r() * 0.48), N * 0.02, 0.6 + r() * 0.4);
  else for (let k = 0; k < 15; k++) {
    const [x, y, s] = [N * (0.14 + 0.72 * r()), N * (0.14 + 0.72 * r()), N * (0.05 + r() * 0.025)];
    for (let q = 0; q < 6; q++) leaf(x, y, (q / 6) * Math.PI * 2, s * 1.5, s * 0.5, 0.8 + r() * 0.2);
  }
  let mean = 0;
  let n = 0;
  for (const v of shade) if (v >= 0) [mean, n] = [mean + v, n + 1];
  mean /= Math.max(1, n);
  shade.forEach((v, i) => {
    const g = Math.round(Math.min(1, v < 0 ? mean : v) * 255);
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = g;
    out[i * 4 + 3] = v < 0 ? 0 : 255;
  });
  return out;
}
/** The picture as a texture (its own each time: a material frees the one it uses). */
export function leafTexture(kind: LeafKind): THREE.DataTexture {
  const N = 128;
  const t = new THREE.DataTexture(leafImage(kind, N), N, N, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.flipY = true;
  t.needsUpdate = true;
  t.name = `leaf:${kind}`;
  return t;
}

/** Leaf cards at points of a crown, their normals away from `heart`. Sizes in metres. */
export function leafCards(pts: readonly { x: number; y: number; z: number; s: number }[], heart: readonly [number, number, number], seed: number, upright = false): THREE.BufferGeometry {
  const r = rng(seed);
  const pos = new Float32Array(pts.length * 12);
  const nor = new Float32Array(pts.length * 12);
  const uv = new Float32Array(pts.length * 8);
  const idx = new Uint32Array(pts.length * 6);
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  pts.forEach((p, i) => {
    q.setFromEuler(upright ? e.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.4) : e.set(r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2));
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k === 1 || k === 2 ? 0.5 : -0.5, k > 1 ? 0.5 : -0.5];
      v.set(a * p.s, (upright ? b + 0.5 : b) * p.s, 0).applyQuaternion(q);
      pos.set([p.x + v.x, p.y + v.y, p.z + v.z], (i * 4 + k) * 3);
      n.set(p.x + v.x * 0.6 - heart[0], p.y + v.y * 0.6 - heart[1], p.z + v.z * 0.6 - heart[2]).normalize();
      nor.set([n.x, n.y, n.z], (i * 4 + k) * 3);
      uv.set([a + 0.5, b + 0.5], (i * 4 + k) * 2);
    }
    const o = i * 4;
    idx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Points in the outer part of a lumpy crown: `lobes` balls round the middle of an ellipsoid. */
export function crownPoints(count: number, lobes: number, c: readonly [number, number, number], radius: readonly [number, number, number], size: number, seed: number) {
  const r = rng(seed);
  const ball = () => {
    const u = 2 * r() - 1;
    const a = r() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    return [k * Math.cos(a), u, k * Math.sin(a)] as const;
  };
  const at = Array.from({ length: lobes }, (_, i) => {
    const [x, y, z] = i ? ball() : ([0, 0, 0] as const);
    return { x: x * 0.52, y: y * 0.5, z: z * 0.52, r: i ? 0.4 + r() * 0.14 : 0.62 };
  });
  return Array.from({ length: count }, (_, i) => {
    const l = at[i % lobes]!;
    const [x, y, z] = ball();
    const d = l.r * (0.72 + 0.3 * r());
    return { x: c[0] + (l.x + x * d) * radius[0], y: c[1] + (l.y + y * d) * radius[1], z: c[2] + (l.z + z * d) * radius[2], s: size * (0.75 + r() * 0.5) };
  });
}

/** A leaf material: cut out, seen from both sides, soft at its edges with multisampling. */
export function leafMaterial(kind: LeafKind, color: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, map: leafTexture(kind), roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42, envMapIntensity: 0.5 });
  m.alphaToCoverage = true;
  // both faces of a card take the crown's outward normal
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
  };
  m.customProgramCacheKey = () => 'leaf';
  return m;
}

/** A tuft of grass: three crossed cards standing on the ground. */
export function tuftGeometry(): THREE.BufferGeometry {
  const parts = [0, 1.05, 2.1].map((a) => {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(a);
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  });
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

/**
 * Ground without a visible repeat: the texture at two sizes and turns, mixed by slow noise, tinted by
 * slower noise, faded to its own mean far away, where a repeated photograph only shimmers, and into the
 * colour of the sky's horizon (`haze`), so there is no hard edge where the ground ends.
 */
export function naturalGround(m: THREE.MeshStandardMaterial, mean: number, haze: { gHaze: { value: THREE.Color }; gHazeM: { value: THREE.Vector2 } }, tint = 0.22, tone: readonly [number, number, number] = [1, 1, 1]) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  const c = new THREE.Color(mean);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.gMean = { value: c };
    s.uniforms.gTone = { value: new THREE.Color().setRGB(...tone) };
    Object.assign(s.uniforms, haze);
    s.fragmentShader = `uniform vec3 gMean; uniform vec3 gTone; uniform vec3 gHaze; uniform vec2 gHazeM;
float gHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float gNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gHash( i ), gHash( i + vec2( 1, 0 ) ), f.x ), mix( gHash( i + vec2( 0, 1 ) ), gHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
${s.fragmentShader.replace(
  '#include <map_fragment>',
  `#ifdef USE_MAP
    vec3 gA = texture2D( map, vMapUv ).rgb;
    vec3 gB = texture2D( map, mat2( 0.31, 0.19, -0.19, 0.31 ) * vMapUv + 0.37 ).rgb;
    float gN = gNoise( vMapUv * 0.55 ) * 0.6 + gNoise( vMapUv * 1.7 ) * 0.4;
    vec3 gC = mix( gA, gB, smoothstep( 0.35, 0.65, gN ) );
    float gL = gNoise( vMapUv * 0.11 + 7.0 ) * 0.65 + gNoise( vMapUv * 0.031 ) * 0.35;
    gC *= mix( vec3( 1.0 - ${tint.toFixed(2)}, 1.0 - ${(tint * 0.7).toFixed(2)}, 1.0 - ${tint.toFixed(2)} ), vec3( 1.0 + ${(tint * 0.8).toFixed(2)}, 1.0 + ${(tint * 0.45).toFixed(2)}, 1.0 ), gL );
    gC *= gTone;
    float gFar = smoothstep( 14.0, 90.0, length( vViewPosition ) );
    gC = mix( gC, gMean * gTone * mix( 1.0 - ${tint.toFixed(2)}, 1.0 + ${(tint * 0.6).toFixed(2)}, gL ), gFar * 0.85 );
    diffuseColor.rgb *= gC;
  #endif`,
).replace('#include <opaque_fragment>', `outgoingLight = mix( outgoingLight, gHaze, smoothstep( gHazeM.x, gHazeM.y, length( vViewPosition ) ) );
#include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => `${key()}|ground${tint}`;
}
