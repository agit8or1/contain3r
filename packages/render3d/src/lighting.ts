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
 * - Sun by hand, from the time of day (equinox path at a fixed latitude) or from a place, a date and
 *   the clock (solar.ts), turned by a site orientation,
 *   intensities, exposure and environment. Kept in the browser with the other view settings.
 */
import { isSunDate, solarPosition, type SunPlace } from './solar.js';

export type RenderMode = 'design' | 'realistic' | 'presentation';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type EnvironmentId = 'day' | 'dusk';

export interface RenderSettings {
  mode: RenderMode;
  /** the look within the mode (VIEW_STYLES) */
  style: ViewStyleId;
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
  /** ceiling light fixtures glow and light their own rooms (with indirect light on, they never shine through walls) */
  interiorLights: boolean;
  /** the light preset last picked; 'custom' once a value was changed by hand */
  preset: LightPresetId | 'custom';
  /** 'time': the sun follows the time of day; 'manual': the direction and height below; 'place': place, date and clock below */
  sun: 'time' | 'manual' | 'place';
  /** for 'place': degrees north and east, hours ahead of UTC, YYYY-MM-DD, and the hour on the clock */
  sunLatitudeDeg: number;
  sunLongitudeDeg: number;
  sunUtcOffsetH: number;
  sunDate: string;
  sunClock: number;
  /** where the sun stands: degrees clockwise from plan north (up on the plan). 315 = upper left. */
  sunAzimuthDeg: number;
  /** degrees above the horizon */
  sunElevationDeg: number;
  /** sun colour temperature, K; 0 = from its height */
  sunKelvin: number;
  /** 'taa': frames with sub-pixel offsets are averaged while the view rests */
  antialias: 'auto' | 'msaa' | 'taa';
  textureQuality: 'auto' | 'low' | 'high' | 'ultra';
  /** the surroundings mirrored in glass, metal and gloss */
  reflections: boolean;
  /** indirect light: sky light reaching rooms through their windows and doors, and light bounced inside (indoor.ts) */
  indirect: boolean;
  /** hidden roofs and ceilings still keep the sun out of the rooms */
  keepRoofShade: boolean;
  /** scenery round the home in the realistic views (surroundings.ts); never part of the design */
  surroundings: SurroundingsId;
  /** where frames come slowly, fewer effects while the camera moves (motion.ts) */
  lighterMoving: boolean;
}

/** Scenery of the realistic views (surroundings.ts). */
export const SURROUNDINGS = ['wooded', 'residential', 'tropical', 'coastal', 'rural', 'suburban', 'field', 'mountain', 'desert', 'studio', 'white'] as const;
export type SurroundingsId = (typeof SURROUNDINGS)[number];
export const SURROUNDINGS_LABELS: Readonly<Record<SurroundingsId, string>> = {
  wooded: 'Wooded acreage (Florida)',
  residential: 'Wooded residential',
  tropical: 'Tropical',
  coastal: 'Coastal',
  rural: 'Rural',
  suburban: 'Suburban',
  field: 'Open field',
  mountain: 'Mountain',
  desert: 'Desert',
  studio: 'Neutral studio',
  white: 'White background',
};

/** The looks of the Presentation menu: a rendering mode with what that look shows. */
export const VIEW_STYLES = ['design', 'realistic', 'presentation', 'architectural', 'dollhouse', 'structural', 'wireframe', 'material', 'section', 'photoreal'] as const;
export type ViewStyleId = (typeof VIEW_STYLES)[number];
export const VIEW_STYLE_INFO: Readonly<Record<ViewStyleId, { label: string; mode: RenderMode; hint: string }>> = {
  design: { label: 'Design', mode: 'design', hint: 'Flat colours, fastest for editing' },
  realistic: { label: 'Realistic', mode: 'realistic', hint: 'Materials, sky, shadows and light inside the rooms' },
  presentation: { label: 'Presentation', mode: 'presentation', hint: 'Best shadows, no editing handles' },
  architectural: { label: 'Architectural', mode: 'presentation', hint: 'White model: form and light without materials' },
  dollhouse: { label: 'Dollhouse', mode: 'realistic', hint: 'Roofs and ceilings off, seen from above' },
  structural: { label: 'Structural', mode: 'realistic', hint: 'See-through walls with castings, supports and load paths (preliminary screen)' },
  wireframe: { label: 'Wireframe', mode: 'design', hint: 'Edges of everything drawn' },
  material: { label: 'Material preview', mode: 'realistic', hint: 'Materials in even studio light, no scenery' },
  section: { label: 'Section view', mode: 'realistic', hint: 'The home cut open; move the cut with the sliders' },
  photoreal: { label: 'Photorealistic preview', mode: 'presentation', hint: 'Highest quality; the picture sharpens while the view rests' },
};
/** The style a view is in: the stored one while it fits the mode, else the mode itself. */
export const styleOf = (s: Pick<RenderSettings, 'mode' | 'style'>): ViewStyleId => (VIEW_STYLE_INFO[s.style]?.mode === s.mode ? s.style : s.mode);
/** What a style asks of the other view settings; those another style had set are put back. */
export function withViewStyle<V extends { hidden: string[]; wallOpacity: number }>(now: { render: RenderSettings; view3d: V; structure3d: boolean }, id: ViewStyleId): { render: RenderSettings; view3d: V; structure3d: boolean } {
  const was = styleOf(now.render);
  let { hidden, wallOpacity } = now.view3d;
  let structure3d = now.structure3d;
  if (was === 'dollhouse' && id !== was) hidden = hidden.filter((h) => h !== 'roofs' && h !== 'ceilings');
  if (was === 'structural' && id !== was) [wallOpacity, structure3d] = [1, false];
  if (id === 'dollhouse') hidden = [...new Set([...hidden, 'roofs', 'ceilings'])];
  if (id === 'structural') [wallOpacity, structure3d] = [0.35, true];
  return { render: { ...now.render, mode: VIEW_STYLE_INFO[id].mode, style: id }, view3d: { ...now.view3d, hidden, wallOpacity }, structure3d };
}

export type LightPresetId = 'morning' | 'midday' | 'afternoon' | 'golden' | 'sunset' | 'dusk' | 'night' | 'overcast';
type LightValues = Pick<RenderSettings, 'sunAzimuthDeg' | 'sunElevationDeg' | 'sunKelvin' | 'sunIntensity' | 'ambient' | 'envIntensity' | 'exposure' | 'environment' | 'interiorLights' | 'timeOfDay'>;
/** Named light. Directions are degrees clockwise from plan north; chosen looks, not a solar calculation for a site. */
export const LIGHT_PRESETS: Readonly<Record<LightPresetId, { label: string } & LightValues>> = {
  morning: { label: 'Morning', timeOfDay: 8.5, sunAzimuthDeg: 105, sunElevationDeg: 28, sunKelvin: 4600, sunIntensity: 0.95, ambient: 0.45, envIntensity: 0.9, exposure: 1.05, environment: 'day', interiorLights: false },
  midday: { label: 'Midday', timeOfDay: 12, sunAzimuthDeg: 180, sunElevationDeg: 62, sunKelvin: 5800, sunIntensity: 1.1, ambient: 0.45, envIntensity: 1, exposure: 0.95, environment: 'day', interiorLights: false },
  afternoon: { label: 'Afternoon', timeOfDay: 15, sunAzimuthDeg: 235, sunElevationDeg: 45, sunKelvin: 5200, sunIntensity: 1.05, ambient: 0.42, envIntensity: 0.95, exposure: 1, environment: 'day', interiorLights: false },
  golden: { label: 'Late afternoon (golden)', timeOfDay: 16.75, sunAzimuthDeg: 315, sunElevationDeg: 38, sunKelvin: 3900, sunIntensity: 1, ambient: 0.4, envIntensity: 0.8, exposure: 1.05, environment: 'day', interiorLights: true },
  sunset: { label: 'Sunset', timeOfDay: 17.75, sunAzimuthDeg: 285, sunElevationDeg: 9, sunKelvin: 2700, sunIntensity: 0.9, ambient: 0.35, envIntensity: 0.8, exposure: 1.15, environment: 'dusk', interiorLights: true },
  dusk: { label: 'Dusk', timeOfDay: 19, sunAzimuthDeg: 280, sunElevationDeg: 0, sunKelvin: 2600, sunIntensity: 0, ambient: 0.3, envIntensity: 0.55, exposure: 1.2, environment: 'dusk', interiorLights: true },
  night: { label: 'Night', timeOfDay: 20, sunAzimuthDeg: 220, sunElevationDeg: 48, sunKelvin: 9500, sunIntensity: 0.07, ambient: 0.1, envIntensity: 0.06, exposure: 1.3, environment: 'dusk', interiorLights: true },
  overcast: { label: 'Overcast', timeOfDay: 13, sunAzimuthDeg: 200, sunElevationDeg: 55, sunKelvin: 6800, sunIntensity: 0.16, ambient: 0.75, envIntensity: 1.1, exposure: 1.05, environment: 'day', interiorLights: false },
};
/** Settings with a preset's light; how the view is drawn (mode, quality) stays. */
export function withLightPreset(s: RenderSettings, id: LightPresetId): RenderSettings {
  return { ...s, ...lightOf(id), preset: id, sun: 'manual' };
}
function lightOf(id: LightPresetId): LightValues {
  const { label, ...light } = LIGHT_PRESETS[id];
  void label;
  return light;
}

export const DEFAULT_RENDER: Readonly<RenderSettings> = Object.freeze({
  mode: 'realistic',
  style: 'realistic',
  quality: 'auto',
  northDeg: 0,
  shadows: true,
  ambientOcclusion: true,
  ...lightOf('golden'),
  preset: 'golden',
  sun: 'manual',
  // no place in particular: the southeastern United States, winter time
  sunLatitudeDeg: 32,
  sunLongitudeDeg: -82,
  sunUtcOffsetH: -5,
  sunDate: '2027-03-20',
  sunClock: 12,
  antialias: 'auto',
  textureQuality: 'auto',
  reflections: true,
  indirect: true,
  keepRoofShade: true,
  surroundings: 'residential',
  lighterMoving: true,
});

export const RENDER_LIMITS = {
  timeOfDay: [6, 20],
  northDeg: [0, 359],
  sunIntensity: [0, 3],
  envIntensity: [0, 2],
  exposure: [0.3, 2.5],
  ambient: [0, 2],
  sunAzimuthDeg: [0, 359],
  sunElevationDeg: [0, 90],
  sunKelvin: [0, 12000],
  sunLatitudeDeg: [-90, 90],
  sunLongitudeDeg: [-180, 180],
  sunUtcOffsetH: [-12, 14],
  sunClock: [0, 24],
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
  const one = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
  const flag = (k: 'shadows' | 'ambientOcclusion' | 'interiorLights' | 'reflections' | 'indirect' | 'keepRoofShade' | 'lighterMoving') => (typeof r[k] === 'boolean' ? (r[k] as boolean) : d[k]);
  const mode = one(r.mode, MODES, d.mode);
  const style = styleOf({ mode, style: one(r.style, VIEW_STYLES, mode) });
  const quality = one(r.quality, QUALITIES, d.quality);
  // settings stored before the light presets (no `sun`) were tuned for other lights: they keep how the
  // view is drawn and take the new light, unless a time of day had been chosen
  if (r.sun === undefined && r.preset === undefined) {
    const chosen = typeof r.timeOfDay === 'number' && r.timeOfDay !== 14;
    return { ...d, mode, style, quality, northDeg: Math.round(num('northDeg')), shadows: flag('shadows'), ambientOcclusion: flag('ambientOcclusion'), interiorLights: flag('interiorLights'), ...(chosen ? { sun: 'time' as const, preset: 'custom' as const, sunKelvin: 0, timeOfDay: num('timeOfDay'), environment: 'auto' as const } : {}), ...(typeof r.exposure === 'number' && r.exposure !== 1 ? { exposure: num('exposure') } : {}) };
  }
  return {
    mode,
    style,
    quality,
    timeOfDay: num('timeOfDay'),
    northDeg: Math.round(num('northDeg')),
    sunIntensity: num('sunIntensity'),
    envIntensity: num('envIntensity'),
    exposure: num('exposure'),
    ambient: num('ambient'),
    shadows: flag('shadows'),
    ambientOcclusion: flag('ambientOcclusion'),
    environment: r.environment === 'day' || r.environment === 'dusk' ? r.environment : 'auto',
    interiorLights: flag('interiorLights'),
    preset: one(r.preset, [...(Object.keys(LIGHT_PRESETS) as LightPresetId[]), 'custom'], 'custom'),
    sun: one(r.sun, ['time', 'manual', 'place'], d.sun),
    sunLatitudeDeg: num('sunLatitudeDeg'),
    sunLongitudeDeg: num('sunLongitudeDeg'),
    sunUtcOffsetH: num('sunUtcOffsetH'),
    sunDate: isSunDate(r.sunDate) ? r.sunDate : d.sunDate,
    sunClock: num('sunClock'),
    sunAzimuthDeg: Math.round(num('sunAzimuthDeg')),
    sunElevationDeg: num('sunElevationDeg'),
    sunKelvin: num('sunKelvin'),
    antialias: one(r.antialias, ['auto', 'msaa', 'taa'], d.antialias),
    textureQuality: one(r.textureQuality, ['auto', 'low', 'high', 'ultra'], d.textureQuality),
    reflections: flag('reflections'),
    indirect: flag('indirect'),
    keepRoofShade: flag('keepRoofShade'),
    surroundings: one(r.surroundings, SURROUNDINGS, d.surroundings),
    lighterMoving: flag('lighterMoving'),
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
}
export const QUALITY_PRESETS: Readonly<Record<Quality, QualityPreset>> = {
  low: { shadowMapSize: 1024, softShadows: false, pixelRatioCap: 1, anisotropy: 1, textures: false, ao: false, detailLimit: 60, lodDistanceM: 40 },
  medium: { shadowMapSize: 2048, softShadows: false, pixelRatioCap: 1.5, anisotropy: 4, textures: true, ao: false, detailLimit: 150, lodDistanceM: 60 },
  high: { shadowMapSize: 2048, softShadows: true, pixelRatioCap: 2, anisotropy: 8, textures: true, ao: true, detailLimit: 250, lodDistanceM: 90 },
  ultra: { shadowMapSize: 4096, softShadows: true, pixelRatioCap: 2, anisotropy: 16, textures: true, ao: true, detailLimit: 600, lodDistanceM: 150 },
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
export function effectiveQuality(s: Pick<RenderSettings, 'quality'> & Partial<Pick<RenderSettings, 'mode' | 'style'>>, g: GpuInfo): Quality {
  if (s.style === 'photoreal' && s.mode === 'presentation') return 'ultra';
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
  /** frames averaged while the view rests (antialiasing and soft shadow edges); 0 = off */
  accumulate: number;
  /** scenery round the home (surroundings.ts) */
  scenery: boolean;
  /** a plain backdrop instead of land and sky */
  backdrop: number | null;
  /** everything drawn in one matt white (glass stays glass) */
  clay: boolean;
  wire: boolean;
}
export function modeConfig(s: Pick<RenderSettings, 'mode' | 'shadows'> & Partial<Pick<RenderSettings, 'ambientOcclusion' | 'antialias' | 'textureQuality' | 'style'>>, q: Quality): ModeConfig {
  const p = QUALITY_PRESETS[q];
  const style = s.style ? styleOf({ mode: s.mode, style: s.style }) : s.mode;
  if (s.mode === 'design')
    return { textures: false, environmentMap: false, skyBackground: false, shadows: s.shadows && (q === 'high' || q === 'ultra'), shadowMapSize: 1024, softShadows: false, ao: false, gizmos: true, pixelRatioCap: Math.min(1.5, p.pixelRatioCap), anisotropy: 1, detailLimit: p.detailLimit, lodDistanceM: p.lodDistanceM, fixtures: false, accumulate: 0, scenery: false, backdrop: null, clay: false, wire: style === 'wireframe' };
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
    // Realistic at High and Ultra; never in Design or at Low
    ao: s.ambientOcclusion !== false && p.ao,
    gizmos: !pres,
    pixelRatioCap: p.pixelRatioCap,
    anisotropy: s.textureQuality === 'low' ? 1 : s.textureQuality === 'high' ? 8 : s.textureQuality === 'ultra' ? 16 : p.anisotropy,
    detailLimit: p.detailLimit,
    lodDistanceM: pres ? p.lodDistanceM * 1.5 : p.lodDistanceM,
    fixtures: p.textures || pres,
    accumulate: s.antialias === 'msaa' ? 0 : s.antialias === 'taa' || q === 'high' || q === 'ultra' ? (style === 'photoreal' ? 64 : q === 'ultra' || pres ? 32 : 16) : 0,
    scenery: style !== 'architectural' && style !== 'material',
    backdrop: style === 'architectural' ? 0xe6e9ed : style === 'material' ? 0xb9bdc3 : null,
    clay: style === 'architectural',
    wire: false,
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
export function environmentFor(s: Pick<RenderSettings, 'environment' | 'timeOfDay'> & Partial<RenderSettings>): EnvironmentId {
  if (s.environment !== 'auto') return s.environment;
  if (s.sun === 'place') return sunOf({ ...DEFAULT_RENDER, ...s }).elevationDeg < 8 ? 'dusk' : 'day';
  return s.timeOfDay < 8 || s.timeOfDay > 17.5 ? 'dusk' : 'day';
}

/** Colour of a light by its temperature (Tanner Helland's fit to the blackbody curve), sRGB. */
export function kelvinColor(k: number): number {
  const t = Math.max(1000, Math.min(12000, k)) / 100;
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/** Place, date and clock of the settings. */
export const sunPlaceOf = (s: Pick<RenderSettings, 'sunLatitudeDeg' | 'sunLongitudeDeg' | 'sunUtcOffsetH' | 'sunDate'>): SunPlace => ({ latitudeDeg: s.sunLatitudeDeg, longitudeDeg: s.sunLongitudeDeg, utcOffsetH: s.sunUtcOffsetH, date: s.sunDate });
/** What the North setting has to be when the top of the plan faces `facingDeg` clockwise from true north. */
export const northFromFacing = (facingDeg: number): number => (((-Math.round(facingDeg) % 360) + 360) % 360);

/** The sun of the settings: where it stands (towards it, in scene axes), its height, colour and strength. */
export function sunOf(s: RenderSettings): { dir: [number, number, number]; elevationDeg: number; azimuthDeg: number; color: number; intensity: number } {
  if (s.sun === 'time') {
    const p = sunPosition(s.timeOfDay, s.northDeg);
    const l = sunLight(p.elevationDeg);
    return { ...p, color: s.sunKelvin ? kelvinColor(s.sunKelvin) : l.color, intensity: l.intensity * s.sunIntensity };
  }
  if (s.sun === 'place') {
    const p = solarPosition(sunPlaceOf(s), s.sunClock);
    const l = sunLight(p.elevationDeg);
    const up = (p.elevationDeg * Math.PI) / 180;
    const to = ((p.azimuthDeg + s.northDeg) * Math.PI) / 180;
    return { ...p, dir: [Math.sin(to) * Math.cos(up), Math.sin(up), -Math.cos(to) * Math.cos(up)], color: s.sunKelvin ? kelvinColor(s.sunKelvin) : l.color, intensity: l.intensity * s.sunIntensity };
  }
  const el = (s.sunElevationDeg * Math.PI) / 180;
  const az = ((s.sunAzimuthDeg + s.northDeg) * Math.PI) / 180;
  const l = sunLight(s.sunElevationDeg);
  return { dir: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], elevationDeg: s.sunElevationDeg, azimuthDeg: s.sunAzimuthDeg, color: s.sunKelvin ? kelvinColor(s.sunKelvin) : l.color, intensity: 2.6 * s.sunIntensity };
}
