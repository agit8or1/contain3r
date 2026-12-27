/**
 * PBR material library (realistic-renderer directive §4): how each finish of the catalog
 * (model/v4 finishes.ts) is drawn, and which finish each scene bucket uses by default.
 *
 * - One cached three.js material per (finish, bucket) shared by every instance; colours stay per
 *   instance (instanceColor), so paint colours, selection and hover need no extra materials.
 * - Textures come from a TextureProvider (the browser loads apps/web/assets/textures; tests and
 *   Node use none and get the untextured fallback). Textures are applied in WORLD units: the
 *   vertex shader projects world position on the plane facing the surface (box projection), so a
 *   brick is a brick whatever the size of the instanced box it is drawn on, and texture repeat
 *   and rotation are real sizes (`repeatM`, `rotationDeg`).
 * - Paintable finishes keep a neutral (greyscale) colour map, so the instance colour paints them.
 * - Glass is MeshPhysicalMaterial (Fresnel reflection of the environment, no transmission pass).
 */
import * as THREE from 'three';
import { FINISHES, finishColor, resolveDoor, type DoorOptions, type FinishChoice, type FinishId, type FinishSurface, type OpeningType } from '@contain3r/model/v4';
import type { Bucket } from './parts.js';

export type TextureMap = 'color' | 'normal' | 'roughness' | 'metalness';
/** Returns a texture (it may still be loading: call onLoad when it arrives) or null. */
export type TextureProvider = (key: string, map: TextureMap, onLoad: () => void) => THREE.Texture | null;
export type ProceduralTexture = 'shingles' | 'standingSeam' | 'subway' | 'squareTile' | 'shiplap' | 'beadboard' | 'boardBatten';
/** procedural kinds that also draw a colour map (grout, board gaps): neutral, painted by the instance colour */
export const PROCEDURAL_COLOR: ReadonlySet<ProceduralTexture> = new Set<ProceduralTexture>(['subway', 'squareTile', 'shiplap', 'beadboard', 'boardBatten']);

export interface MaterialSpec {
  /** base colour when there is no colour map, or the tint of a paintable map */
  color: number;
  roughness: number;
  metalness: number;
  /** texture set in apps/web/assets/textures (manifest key) */
  texture?: string;
  maps?: readonly TextureMap[];
  /** a map drawn at run time instead (no CC0 scan was found) */
  procedural?: ProceduralTexture;
  /** world size of one texture tile (m) */
  repeatM: number;
  rotationDeg?: number;
  normalScale?: number;
  envIntensity?: number;
  physical?: { ior: number; opacity: number; specularIntensity?: number; clearcoat?: number };
}

const S = (color: number, roughness: number, metalness: number, texture: string | undefined, maps: TextureMap[], repeatM: number, extra: Partial<MaterialSpec> = {}): MaterialSpec => ({
  color,
  roughness,
  metalness,
  ...(texture ? { texture, maps } : {}),
  repeatM,
  ...extra,
});
const CNR: TextureMap[] = ['color', 'normal', 'roughness'];
const CNRM: TextureMap[] = ['color', 'normal', 'roughness', 'metalness'];
const NR: TextureMap[] = ['normal', 'roughness'];

/** How every finish is drawn. Colours: tint of paintable finishes; white shows a colour map as is. */
export const MATERIAL_SPECS: Readonly<Record<FinishId, MaterialSpec>> = {
  'painted-steel': S(0xffffff, 0.5, 0.2, 'steel-scratched', NR, 1.2, { normalScale: 0.6, envIntensity: 0.6 }),
  galvanized: S(0xd6dade, 0.42, 0.85, 'galvanized', CNRM, 1.5),
  'weathered-steel': S(0xffffff, 0.7, 0.5, 'steel-weathered', CNRM, 1.6),
  'rusted-steel': S(0xffffff, 0.85, 0.3, 'steel-rusted', CNRM, 1.6),
  corten: S(0xffffff, 0.8, 0.25, 'corten', CNR, 1.4),
  aluminium: S(0xe2e5e8, 0.32, 0.9, 'metal-brushed', CNRM, 1.0),
  'fibre-cement': S(0xffffff, 0.8, 0, 'lap-siding', CNR, 1.6),
  'vinyl-siding': S(0xffffff, 0.55, 0, 'lap-siding', CNR, 1.6, { normalScale: 0.7 }),
  'timber-cladding': S(0xffffff, 0.75, 0, 'timber-cladding', CNR, 1.8),
  brick: S(0xffffff, 0.85, 0, 'brick', CNR, 1.4),
  stone: S(0xffffff, 0.85, 0, 'stone', CNR, 1.6),
  stucco: S(0xffffff, 0.9, 0, 'stucco', CNR, 1.5),
  'concrete-exterior': S(0xffffff, 0.85, 0, 'concrete', CNR, 2.0),
  'drywall-painted': S(0xffffff, 0.85, 0, 'drywall', NR, 1.2, { normalScale: 0.35 }),
  plywood: S(0xffffff, 0.7, 0, 'plywood', CNR, 1.22),
  osb: S(0xffffff, 0.75, 0, 'osb', CNR, 1.22),
  'timber-interior': S(0xffffff, 0.6, 0, 'timber', CNR, 1.5),
  // procedural (original work): one texture tile is one pattern period, in metres
  shiplap: S(0xffffff, 0.7, 0, undefined, [], 0.6096, { procedural: 'shiplap', normalScale: 1 }),
  beadboard: S(0xffffff, 0.65, 0, undefined, [], 0.3048, { procedural: 'beadboard', normalScale: 0.8 }),
  'board-and-batten': S(0xffffff, 0.7, 0, undefined, [], 0.8128, { procedural: 'boardBatten', normalScale: 1 }),
  'tile-subway': S(0xffffff, 0.18, 0, undefined, [], 0.3048, { procedural: 'subway', normalScale: 0.9, envIntensity: 1.1 }),
  'tile-square': S(0xffffff, 0.3, 0, undefined, [], 0.6096, { procedural: 'squareTile', normalScale: 0.8, envIntensity: 1.0 }),
  hardwood: S(0xffffff, 0.45, 0, 'hardwood', CNR, 1.6, { envIntensity: 0.8 }),
  laminate: S(0xffffff, 0.4, 0, 'laminate', CNR, 1.8, { envIntensity: 0.8 }),
  'vinyl-plank': S(0xffffff, 0.5, 0, 'vinyl-plank', CNR, 1.8),
  'tile-ceramic': S(0xffffff, 0.25, 0, 'tile-ceramic', CNR, 1.2, { envIntensity: 1.0 }),
  'tile-porcelain': S(0xffffff, 0.3, 0, 'tile-porcelain', CNR, 1.6, { envIntensity: 1.0 }),
  carpet: S(0xffffff, 1, 0, 'carpet', CNR, 1.0, { envIntensity: 0.3 }),
  'concrete-floor': S(0xffffff, 0.55, 0, 'concrete-floor', CNR, 2.0),
  'ceiling-acoustic': S(0xffffff, 0.95, 0, 'ceiling-acoustic', CNR, 1.2),
  'roof-corrugated': S(0xffffff, 0.45, 0.6, 'roof-corrugated', CNRM, 1.5),
  'standing-seam': S(0xffffff, 0.4, 0.55, undefined, [], 0.5, { procedural: 'standingSeam' }),
  'asphalt-shingles': S(0x5b5f63, 0.95, 0, undefined, [], 1.0, { procedural: 'shingles' }),
  membrane: S(0xffffff, 0.9, 0, 'roof-membrane', CNR, 2.0),
  'clay-tiles': S(0xffffff, 0.8, 0, 'roof-clay-tiles', CNR, 1.4),
  flashing: S(0xc7ccd1, 0.38, 0.85, 'galvanized', CNRM, 1.0),
  glass: S(0xdbeafe, 0.04, 0, undefined, [], 1, { physical: { ior: 1.5, opacity: 0.28, specularIntensity: 1 }, envIntensity: 1.4 }),
  stainless: S(0xd9dde1, 0.25, 1, 'metal-brushed', CNRM, 0.6),
  'brushed-aluminium': S(0xe5e7ea, 0.35, 0.95, 'metal-brushed', CNRM, 0.6),
  plastic: S(0xffffff, 0.45, 0, undefined, [], 1),
  rubber: S(0xffffff, 0.95, 0, 'rubber', CNR, 1.0),
  insulation: S(0xffffff, 0.95, 0, 'insulation', CNR, 1.2),
  concrete: S(0xffffff, 0.85, 0, 'concrete', CNR, 2.0),
  'paint-white': S(0xffffff, 0.6, 0, undefined, [], 1),
  grass: S(0xffffff, 1, 0, 'grass', CNR, 2.5, { envIntensity: 0.5 }),
  gravel: S(0xffffff, 0.95, 0, 'gravel', CNR, 1.5),
  soil: S(0xffffff, 1, 0, 'soil', CNR, 2.5),
  asphalt: S(0xffffff, 0.9, 0, 'asphalt', CNR, 2.5),
  paving: S(0xffffff, 0.85, 0, 'paving', CNR, 2.0),
};

/**
 * Mean colour of each vendored colour map (sRGB, averaged in linear light), measured from the
 * files: the colour a textured finish is drawn in when textures are off (Design mode, Low
 * quality, Node) or a map is missing, so it still reads as brick, timber or grass.
 */
export const TEXTURE_MEAN: Readonly<Record<string, number>> = {
  asphalt: 0x787878, brick: 0xb9946b, carpet: 0xbbb093, 'ceiling-acoustic': 0xf4f4f4, concrete: 0xcccdb8, 'concrete-floor': 0xa19786,
  corten: 0x8c4c27, galvanized: 0xd9d9d9, grass: 0x616d32, gravel: 0x6b6c68, hardwood: 0x9a7a5d, insulation: 0xd9d9d9, laminate: 0x9a7147,
  'lap-siding': 0xd7d7d7, 'metal-brushed': 0xd9d9d9, osb: 0xd1a773, paving: 0x9a9375, plywood: 0xb49d85, 'roof-clay-tiles': 0x95522d,
  'roof-corrugated': 0xd9d9d9, 'roof-membrane': 0x3a3634, rubber: 0x1e1f21, soil: 0x989359, 'steel-rusted': 0x76574d,
  'steel-weathered': 0x6e6d6a, stone: 0x807564, stucco: 0xd8d8d8, 'tile-ceramic': 0xfbfbfb, 'tile-porcelain': 0xdab58f,
  timber: 0xcd9c6f, 'timber-cladding': 0x4e3530, 'vinyl-plank': 0x412517,
};

/** Which finish surface a scene bucket draws, and its default finish. */
export const BUCKET_SURFACE: Readonly<Partial<Record<Bucket, FinishSurface>>> = {
  container: 'exterior',
  roof: 'roof',
  lining: 'interiorWalls',
  wall: 'interiorWalls',
  floor: 'floor',
  deck: 'floor',
  stair: 'floor',
  paving: 'floor',
  fence: 'exterior',
  ceiling: 'ceiling',
  trim: 'trim',
};
export const DEFAULT_BUCKET_FINISH: Readonly<Record<Bucket | 'gable', FinishId>> = {
  container: 'painted-steel',
  frame: 'painted-steel',
  roof: 'painted-steel',
  lining: 'drywall-painted',
  wall: 'drywall-painted',
  floor: 'plywood',
  ceiling: 'drywall-painted',
  trim: 'paint-white',
  door: 'timber-interior',
  window: 'glass',
  furniture: 'plastic',
  device: 'plastic',
  overhead: 'plastic',
  deck: 'timber-cladding',
  stair: 'concrete',
  site: 'plastic',
  paving: 'concrete',
  fence: 'timber-cladding',
  gable: 'roof-corrugated',
};

/** The finish a part is drawn with: the entity's choice for the bucket's surface, else the default. */
export function finishForBucket(bucket: Bucket | 'gable', finishes: Partial<Record<FinishSurface, FinishChoice>> | undefined, entityKind: string, fallback?: FinishId): FinishChoice {
  // outdoor roofs (flat and pitched) choose under 'roof'; the frame keeps the default steel
  const surface: FinishSurface | undefined = bucket === 'gable' || (bucket === 'roof' && entityKind === 'outdoor') ? 'roof' : bucket === 'frame' ? undefined : BUCKET_SURFACE[bucket];
  const chosen = surface ? finishes?.[surface] : undefined;
  return chosen ?? { id: fallback ?? DEFAULT_BUCKET_FINISH[bucket] };
}

/**
 * The finish a door leaf is drawn with (door options): stained leaves show timber, painted and
 * factory-finished leaves the chosen colour. Undefined for anything that is not a door.
 */
export function doorLeafFinish(e: { kind: string; type?: string; door?: DoorOptions }): FinishChoice | undefined {
  if (e.kind !== 'opening') return undefined;
  const d = resolveDoor(e as { type: OpeningType; door?: DoorOptions });
  if (!d) return undefined;
  return d.finish === 'stained' ? { id: 'timber-interior' } : { id: 'paint-white', color: d.color };
}

/**
 * The default finish of a site item that has one, when it differs from its bucket's: driveways
 * are asphalt, walkways paving stones, picket fences painted (vinyl) boards.
 */
export const SITE_DEFAULT_FINISH: Readonly<Partial<Record<string, FinishId>>> = {
  driveway: 'asphalt',
  walkway: 'paving',
  fencePrivacy: 'timber-cladding',
  fencePicket: 'vinyl-siding',
};
export const siteDefaultFinish = (e: { kind: string; type?: string }): FinishId | undefined => (e.kind === 'outdoor' && e.type ? SITE_DEFAULT_FINISH[e.type] : undefined);

/**
 * The instance colour of a part with a finish: paintable finishes use the chosen colour (else the
 * part's own colour, e.g. the spec colour of a container); textured finishes are drawn white so
 * their colour map shows as it is; untextured ones use the finish colour.
 */
export function finishInstanceColor(choice: FinishChoice, partColor: number): number {
  const def = FINISHES[choice.id];
  const spec = MATERIAL_SPECS[choice.id];
  if (def.paintable) {
    const c = finishColor(choice);
    // patterned finishes (tile, boards) start in their own colour, not the part's (plywood tan)
    if (!choice.color && spec.procedural && PROCEDURAL_COLOR.has(spec.procedural)) return parseInt(c!.slice(1), 16);
    return choice.color ? parseInt(c!.slice(1), 16) : partColor;
  }
  return spec.texture && spec.maps?.includes('color') ? 0xffffff : spec.color;
}

/** What a material-browser swatch shows for a finish (realistic-renderer directive §13). */
export interface FinishSwatch {
  /** colour map, relative to the asset folder (apps/web/assets/), when the finish has one */
  image?: string;
  /** #rrggbb: the paint colour of paintable finishes, else the map's measured mean or the finish colour */
  color: string;
  /** the image is a neutral map tinted by `color` (paintable finishes), as the 3D view draws it */
  tinted: boolean;
  /** metallic (metalness ≥ 0.5): the swatch adds a sheen */
  metallic: boolean;
  /** glass: drawn see-through */
  glass: boolean;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/**
 * The swatch of a finish: the same colour map, tint and colour the 3D view uses, so the browser
 * shows what will be drawn. Procedural finishes (shingles, standing seam) show their colour.
 */
export function finishSwatch(choice: FinishChoice): FinishSwatch {
  const def = FINISHES[choice.id];
  const spec = MATERIAL_SPECS[choice.id];
  const image = spec.texture && spec.maps?.includes('color') ? `textures/${spec.texture}/color.jpg` : undefined;
  const paint = def.paintable ? finishColor(choice) : undefined;
  const color = paint ?? (image ? hex(TEXTURE_MEAN[spec.texture!] ?? 0xbfbfbf) : hex(spec.color));
  return { ...(image ? { image } : {}), color, tinted: !!(image && paint), metallic: spec.metalness >= 0.5, glass: !!spec.physical };
}

/* ------------------------------------------------------------------ three.js materials */

/** World-projected texture coordinates for instanced boxes (box projection on the facing plane). */
function worldUv(m: THREE.Material, mapsUsed: readonly string[]) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      {
        vec4 wpos = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          wpos = instanceMatrix * wpos;
        #endif
        wpos = modelMatrix * wpos;
        vec3 wn = normal;
        #ifdef USE_INSTANCING
          wn = mat3( instanceMatrix ) * wn;
        #endif
        wn = abs( mat3( modelMatrix ) * wn );
        vec2 wuv = wn.y >= wn.x && wn.y >= wn.z ? wpos.xz : ( wn.x >= wn.z ? vec2( wpos.z, wpos.y ) : wpos.xy );
        ${mapsUsed.map((u) => `vec2 ${u}_w = ( ${u}Transform * vec3( wuv, 1.0 ) ).xy; v${u[0]!.toUpperCase()}${u.slice(1)}Uv = ${u}_w;`).join('\n        ')}
      }`,
    );
  };
  m.customProgramCacheKey = () => `worlduv:${mapsUsed.join(',')}`;
}

export interface MaterialOptions {
  textures: TextureProvider | null;
  /** procedural maps (browser only); null in Node */
  procedural: ((kind: ProceduralTexture, map?: 'normal' | 'color') => THREE.Texture | null) | null;
  /** draw textures at all (Design mode and low quality: off) */
  useTextures: boolean;
  envIntensity: number;
  onTextureLoad: () => void;
}

/** A new material for a finish in a bucket (the scene caches it). */
export function createFinishMaterial(id: FinishId, bucket: Bucket | 'gable', opts: MaterialOptions): THREE.MeshStandardMaterial {
  const sp = MATERIAL_SPECS[id];
  const m = sp.physical
    ? new THREE.MeshPhysicalMaterial({ color: sp.color, roughness: sp.roughness, metalness: sp.metalness, ior: sp.physical.ior, transparent: true, opacity: sp.physical.opacity, depthWrite: false, specularIntensity: sp.physical.specularIntensity ?? 1, clearcoat: sp.physical.clearcoat ?? 0 })
    : new THREE.MeshStandardMaterial({ color: sp.color, roughness: sp.roughness, metalness: sp.metalness });
  // instance colours carry the colour of a textured finish: keep the base white for those
  m.color.setHex(sp.texture && sp.maps?.includes('color') ? 0xffffff : FINISHES[id].paintable ? 0xffffff : sp.color);
  m.envMapIntensity = (sp.envIntensity ?? 1) * opts.envIntensity;
  m.name = `finish:${id}:${bucket}`;
  const used: string[] = [];
  const setTex = (t: THREE.Texture | null, slot: 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap') => {
    if (!t) return;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / sp.repeatM, 1 / sp.repeatM);
    t.rotation = THREE.MathUtils.degToRad(sp.rotationDeg ?? 0);
    m[slot] = t;
    used.push(slot);
  };
  if (opts.useTextures) {
    if (sp.texture && opts.textures) {
      for (const map of sp.maps ?? []) {
        const t = opts.textures(sp.texture, map, opts.onTextureLoad);
        setTex(t, map === 'color' ? 'map' : map === 'normal' ? 'normalMap' : map === 'roughness' ? 'roughnessMap' : 'metalnessMap');
      }
      // roughness and metalness maps multiply the scalars: keep the spec values as the scale
      if (m.roughnessMap) m.roughness = Math.min(1, sp.roughness * 1.6);
      if (m.metalnessMap) m.metalness = 1;
    } else if (sp.procedural && opts.procedural) {
      setTex(opts.procedural(sp.procedural), 'normalMap');
      if (PROCEDURAL_COLOR.has(sp.procedural)) setTex(opts.procedural(sp.procedural, 'color'), 'map');
    }
    if (m.normalMap) m.normalScale.setScalar(sp.normalScale ?? 1);
  }
  // a textured finish drawn without its colour map: its measured mean colour (paintable maps are
  // neutral grey: the instance colour paints them, so the base stays white)
  if (!m.map && sp.texture && sp.maps?.includes('color') && !FINISHES[id].paintable) m.color.setHex(TEXTURE_MEAN[sp.texture] ?? 0xbfbfbf);
  if (used.length) worldUv(m, used);
  return m;
}

/** Mean colour of a finish's ground, sRGB hex: what its texture averages to. */
export const groundMean = (id: FinishId): number => {
  const sp = MATERIAL_SPECS[id];
  return (sp.texture && sp.maps?.includes('color') ? TEXTURE_MEAN[sp.texture] : undefined) ?? sp.color;
};
