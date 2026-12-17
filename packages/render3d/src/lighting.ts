/**
 * Rendering modes, quality presets and lighting settings (realistic-renderer directive §7, §10,
 * §12), pure: no three.js, so they are unit-tested exactly.
 *
 * - Modes: Design (fast: flat colours, no environment map, shadows only from High quality up),
 *   Realistic (PBR textures, HDR environment, shadows) and Presentation (Realistic with larger
 *   shadow maps, ambient occlusion where the quality allows, no editing gizmos). A mode changes
 *   how the view is drawn, never the design.
 * - Quality Low … Ultra (or Auto from the GPU): shadow map size, soft shadows, pixel-ratio cap,
 *   texture anisotropy, textures at all, ambient occlusion. Rendering only: geometry and
 *   measurements are the same at every level.
 * - Sun from the time of day (equinox path at a fixed latitude, turned by a site orientation),
 *   intensities, exposure and environment. Kept in the browser with the other view settings.
 */

export type RenderMode = 'design' | 'realistic' | 'presentation';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type EnvironmentId = 'day' | 'dusk';

export interface RenderSettings {
  mode: RenderMode;
  quality: Quality | 'auto';
  /** hours, 6 … 20 */
  timeOfDay: number;
  /** turns the sun path: which way plan north faces (degrees clockwise from screen up) */
  northDeg: number;
  sunIntensity: number;
  envIntensity: number;
  exposure: number;
  ambient: number;
  shadows: boolean;
  /** ambient occlusion where the quality allows it (Presentation at High+, Realistic at Ultra) */
  ambientOcclusion: boolean;
  /** 'auto' follows the time of day */
  environment: EnvironmentId | 'auto';
  /** ceiling light fixtures lit (Realistic and Presentation; point lights from Medium quality) */
  interiorLights: boolean;
}

export const DEFAULT_RENDER: Readonly<RenderSettings> = Object.freeze({
  mode: 'realistic',
  quality: 'auto',
  timeOfDay: 14,
  northDeg: 0,
  sunIntensity: 1,
  envIntensity: 1,
  exposure: 1,
  ambient: 1,
  shadows: true,
  ambientOcclusion: true,
  environment: 'auto',
  interiorLights: true,
});

export const RENDER_LIMITS = {
  timeOfDay: [6, 20],
  northDeg: [0, 359],
  sunIntensity: [0, 3],
  envIntensity: [0, 2],
  exposure: [0.3, 2.5],
  ambient: [0, 2],
} as const;

const MODES: readonly RenderMode[] = ['design', 'realistic', 'presentation'];
const QUALITIES: readonly (Quality | 'auto')[] = ['auto', 'low', 'medium', 'high', 'ultra'];

/** Settings from storage or the UI: unknown values dropped, numbers clamped. */
export function normaliseRenderSettings(raw: unknown): RenderSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_RENDER;
  const num = (k: keyof typeof RENDER_LIMITS) => {
    const v = r[k];
    const [lo, hi] = RENDER_LIMITS[k];
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d[k];
  };
  return {
    mode: MODES.includes(r.mode as RenderMode) ? (r.mode as RenderMode) : d.mode,
    quality: QUALITIES.includes(r.quality as Quality) ? (r.quality as Quality | 'auto') : d.quality,
    timeOfDay: num('timeOfDay'),
    northDeg: Math.round(num('northDeg')),
    sunIntensity: num('sunIntensity'),
    envIntensity: num('envIntensity'),
    exposure: num('exposure'),
    ambient: num('ambient'),
    shadows: typeof r.shadows === 'boolean' ? r.shadows : d.shadows,
    ambientOcclusion: typeof r.ambientOcclusion === 'boolean' ? r.ambientOcclusion : d.ambientOcclusion,
    environment: r.environment === 'day' || r.environment === 'dusk' ? r.environment : 'auto',
    interiorLights: typeof r.interiorLights === 'boolean' ? r.interiorLights : d.interiorLights,
  };
}

export interface QualityPreset {
  shadowMapSize: number;
  softShadows: boolean;
  pixelRatioCap: number;
  anisotropy: number;
  textures: boolean;
  /** ambient occlusion: in Presentation at this quality, in Realistic only at Ultra */
  ao: boolean;
  /** containers above which every container is drawn as plain boxes (no corrugation, castings) */
  detailLimit: number;
  /**
   * Distance level of detail (metres from the eye): farther containers, doors, windows and
   * furniture models are drawn as plain boxes. Corrugation (278 mm pitch) is about 4 px wide at
   * 90 m in a 1600 px wide view with a 50° field of view.
   */
  lodDistanceM: number;
  /**
   * Point lights at the ceiling fixtures nearest the eye (no shadows). Each light adds to every
   * lit pixel's shader cost, so Low has none (the fixtures still glow).
   */
  pointLights: number;
}
export const QUALITY_PRESETS: Readonly<Record<Quality, QualityPreset>> = {
  low: { shadowMapSize: 1024, softShadows: false, pixelRatioCap: 1, anisotropy: 1, textures: false, ao: false, detailLimit: 60, lodDistanceM: 40, pointLights: 0 },
  medium: { shadowMapSize: 2048, softShadows: false, pixelRatioCap: 1.5, anisotropy: 4, textures: true, ao: false, detailLimit: 150, lodDistanceM: 60, pointLights: 4 },
  high: { shadowMapSize: 2048, softShadows: true, pixelRatioCap: 2, anisotropy: 8, textures: true, ao: true, detailLimit: 250, lodDistanceM: 90, pointLights: 8 },
  ultra: { shadowMapSize: 4096, softShadows: true, pixelRatioCap: 2, anisotropy: 16, textures: true, ao: true, detailLimit: 600, lodDistanceM: 150, pointLights: 12 },
};

/** What the GPU looks like (from WebGL; tests pass their own). */
export interface GpuInfo {
  renderer: string;
  maxTextureSize: number;
  /** devicePixelRatio */
  dpr: number;
}

/** Quality for 'auto': software and integrated GPUs get Low or Medium, others High. */
export function autoQuality(g: GpuInfo): Quality {
  const r = g.renderer.toLowerCase();
  if (/swiftshader|llvmpipe|software|softpipe|microsoft basic/.test(r)) return 'low';
  if (/intel|mali|adreno|powervr|apple gpu|videocore|mesa dri/.test(r) || g.maxTextureSize < 8192) return 'medium';
  return 'high';
}
export function effectiveQuality(s: Pick<RenderSettings, 'quality'>, g: GpuInfo): Quality {
  return s.quality === 'auto' ? autoQuality(g) : s.quality;
}

/** How a mode is drawn at a quality. */
export interface ModeConfig {
  textures: boolean;
  environmentMap: boolean;
  /** draw the HDR sky as the background (else the theme colour) */
  skyBackground: boolean;
  shadows: boolean;
  shadowMapSize: number;
  softShadows: boolean;
  ao: boolean;
  gizmos: boolean;
  pixelRatioCap: number;
  anisotropy: number;
  /** see QualityPreset.detailLimit */
  detailLimit: number;
  /** see QualityPreset.lodDistanceM (Presentation: 1.5 times) */
  lodDistanceM: number;
  /** ceiling fixtures drawn (textured modes) */
  fixtures: boolean;
  /** point lights at the nearest fixtures (see QualityPreset.pointLights; 0 when the lights are off) */
  pointLights: number;
}
export function modeConfig(s: Pick<RenderSettings, 'mode' | 'shadows'> & { ambientOcclusion?: boolean; interiorLights?: boolean }, q: Quality): ModeConfig {
  const p = QUALITY_PRESETS[q];
  if (s.mode === 'design')
    return { textures: false, environmentMap: false, skyBackground: false, shadows: s.shadows && (q === 'high' || q === 'ultra'), shadowMapSize: 1024, softShadows: false, ao: false, gizmos: true, pixelRatioCap: Math.min(1.5, p.pixelRatioCap), anisotropy: 1, detailLimit: p.detailLimit, lodDistanceM: p.lodDistanceM, fixtures: false, pointLights: 0 };
  const pres = s.mode === 'presentation';
  return {
    textures: p.textures || pres,
    // image-based lighting samples the environment for every pixel: off at Low (hemisphere + sun)
    environmentMap: q !== 'low' || pres,
    skyBackground: q !== 'low' || pres,
    shadows: s.shadows,
    shadowMapSize: pres ? Math.min(4096, p.shadowMapSize * 2) : p.shadowMapSize,
    softShadows: p.softShadows || pres,
    // screen-space ambient occlusion costs a second geometry pass and a blur: Presentation at
    // High and Ultra, Realistic only at Ultra; never in Design or at Low
    ao: s.ambientOcclusion !== false && p.ao && (pres || q === 'ultra'),
    gizmos: !pres,
    pixelRatioCap: p.pixelRatioCap,
    anisotropy: p.anisotropy,
    detailLimit: p.detailLimit,
    lodDistanceM: pres ? p.lodDistanceM * 1.5 : p.lodDistanceM,
    fixtures: p.textures || pres,
    pointLights: s.interiorLights === false ? 0 : pres ? Math.max(4, p.pointLights) : p.pointLights,
  };
}

/** Latitude of the drawn sun path (a mid-latitude default; not site data). */
export const SUN_LATITUDE_DEG = 32;

/**
 * Sun position at the equinox for an hour of the day: elevation and azimuth (degrees from plan
 * north, clockwise), and the direction TOWARDS the sun in scene axes (x east, y up, z south when
 * north is screen-up; `northDeg` turns it).
 */
export function sunPosition(timeOfDay: number, northDeg = 0, latitudeDeg = SUN_LATITUDE_DEG): { elevationDeg: number; azimuthDeg: number; dir: [number, number, number] } {
  const rad = Math.PI / 180;
  const h = (timeOfDay - 12) * 15 * rad; // hour angle
  const lat = latitudeDeg * rad;
  // declination 0: sin(el) = cos(lat) cos(h); azimuth from north, clockwise
  const sinEl = Math.cos(lat) * Math.cos(h);
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat)) + Math.PI;
  const elevationDeg = el / rad;
  const azimuthDeg = ((az / rad) % 360 + 360) % 360;
  const a = (azimuthDeg + northDeg) * rad;
  const c = Math.cos(el);
  // plan north = −z: a sun in the north (az 0) is towards −z; east (90) towards +x
  return { elevationDeg, azimuthDeg, dir: [Math.sin(a) * c, Math.sin(el), -Math.cos(a) * c] };
}

/** Sun colour and strength by elevation: warm and weak near the horizon. */
export function sunLight(elevationDeg: number): { color: number; intensity: number } {
  const e = Math.max(0, Math.min(90, elevationDeg));
  const t = Math.min(1, e / 35);
  const lerp = (x: number, y: number) => Math.round(x + (y - x) * t);
  const color = (lerp(255, 255) << 16) | (lerp(170, 247) << 8) | lerp(110, 235);
  return { color, intensity: e <= 0 ? 0 : 0.3 + 1.9 * Math.sin((Math.min(e, 60) / 60) * (Math.PI / 2)) };
}

/** Environment for a time of day under 'auto'. */
export function environmentFor(s: Pick<RenderSettings, 'environment' | 'timeOfDay'>): EnvironmentId {
  if (s.environment !== 'auto') return s.environment;
  return s.timeOfDay < 8 || s.timeOfDay > 17.5 ? 'dusk' : 'day';
}
