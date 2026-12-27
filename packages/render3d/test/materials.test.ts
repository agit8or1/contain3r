/**
 * Material library, finishes in the scene, and lighting settings (realistic-renderer directive
 * §4, §5, §7, §10, §12, §14). Textures are checked against the vendored files and manifest.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { FINISHES, FINISH_IDS, emptyDesign, type ContainerEntity, type Design } from '@contain3r/model/v4';
import {
  DEFAULT_BUCKET_FINISH,
  DEFAULT_RENDER,
  DesignScene,
  MATERIAL_SPECS,
  QUALITY_PRESETS,
  TEXTURE_MEAN,
  autoQuality,
  createFinishMaterial,
  entityParts,
  environmentFor,
  finishForBucket,
  finishInstanceColor,
  finishSwatch,
  meshKey,
  modeConfig,
  normaliseRenderSettings,
  partsContext,
  sunLight,
  sunPosition,
  type MaterialOptions,
} from '../src/index.js';

const ASSETS = resolve(__dirname, '../../../apps/web/assets');
const manifest = JSON.parse(readFileSync(resolve(ASSETS, 'textures/manifest.json'), 'utf8')) as {
  textures: Record<string, { source: string; assetId: string; url: string; licence: string; retrieved: string; files: Record<string, { file: string; sha256: string; bytes: number }> }>;
  hdri: Record<string, { file: string; sha256: string; licence: string; url: string }>;
};
const none: MaterialOptions = { textures: null, procedural: null, useTextures: true, envIntensity: 1, onTextureLoad: () => {} };

describe('material library and vendored assets', () => {
  it('every finish of the catalog has a PBR spec with sane values', () => {
    for (const id of FINISH_IDS) {
      const s = MATERIAL_SPECS[id];
      expect(s, id).toBeTruthy();
      expect(s.roughness).toBeGreaterThanOrEqual(0);
      expect(s.roughness).toBeLessThanOrEqual(1);
      expect(s.metalness).toBeGreaterThanOrEqual(0);
      expect(s.metalness).toBeLessThanOrEqual(1);
      expect(s.repeatM).toBeGreaterThan(0.1);
    }
  });

  it('every texture a finish names is vendored: files present, SHA-256 matches, CC0, source and date recorded', () => {
    const keys = new Set(FINISH_IDS.map((id) => MATERIAL_SPECS[id].texture).filter(Boolean) as string[]);
    keys.add('grass');
    for (const k of keys) {
      const m = manifest.textures[k];
      expect(m, k).toBeTruthy();
      expect(m!.licence).toBe('CC0-1.0');
      expect(m!.url).toMatch(/^https:\/\/(ambientcg\.com|polyhaven\.com)\//);
      expect(m!.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const f of Object.values(m!.files)) {
        const p = resolve(ASSETS, 'textures', f.file);
        expect(existsSync(p), p).toBe(true);
        expect(createHash('sha256').update(readFileSync(p)).digest('hex')).toBe(f.sha256);
      }
      for (const id of FINISH_IDS) if (MATERIAL_SPECS[id].texture === k) for (const map of MATERIAL_SPECS[id].maps ?? []) expect(m!.files[map], `${id} needs ${k}/${map}`).toBeTruthy();
    }
    for (const [k, h] of Object.entries(manifest.hdri)) {
      const p = resolve(ASSETS, 'textures', h.file);
      expect(existsSync(p), k).toBe(true);
      expect(createHash('sha256').update(readFileSync(p)).digest('hex')).toBe(h.sha256);
      expect(h.licence).toBe('CC0-1.0');
    }
    expect(Object.keys(manifest.hdri).sort()).toEqual(['day', 'dusk']);
  });

  it('textured finishes have a measured mean colour for drawing without textures', () => {
    for (const id of FINISH_IDS) {
      const s = MATERIAL_SPECS[id];
      if (s.texture && s.maps?.includes('color')) expect(TEXTURE_MEAN[s.texture], id).toBeDefined();
    }
  });

  it('without a texture provider (Node, Design mode) a material has no maps and falls back to the mean colour', () => {
    const m = createFinishMaterial('brick', 'container', none);
    expect(m.map).toBeNull();
    expect(m.normalMap).toBeNull();
    expect(m.color.getHex()).toBe(TEXTURE_MEAN.brick);
    const off = createFinishMaterial('brick', 'container', { ...none, textures: () => new THREE.Texture(), useTextures: false });
    expect(off.map).toBeNull();
    // glass: physical, transparent, reflective
    const g = createFinishMaterial('glass', 'window', none) as THREE.MeshPhysicalMaterial;
    expect(g.isMeshPhysicalMaterial).toBe(true);
    expect(g.transparent).toBe(true);
    expect(g.ior).toBeCloseTo(1.5);
  });

  it('with textures: maps in their slots, world-size repeat and rotation, world-projected UVs compiled in', () => {
    const asked: string[] = [];
    const tex = (key: string, map: string) => {
      asked.push(`${key}/${map}`);
      return new THREE.Texture();
    };
    const m = createFinishMaterial('hardwood', 'floor', { ...none, textures: tex });
    expect(asked).toEqual(['hardwood/color', 'hardwood/normal', 'hardwood/roughness']);
    expect(m.map).toBeTruthy();
    expect(m.normalMap).toBeTruthy();
    expect(m.roughnessMap).toBeTruthy();
    expect(m.map!.repeat.x).toBeCloseTo(1 / MATERIAL_SPECS.hardwood.repeatM, 6);
    expect(m.map!.wrapS).toBe(THREE.RepeatWrapping);
    expect(m.color.getHex()).toBe(0xffffff); // the map shows as it is
    const shader = { vertexShader: '#include <uv_vertex>\n', fragmentShader: '', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vMapUv = map_w');
    expect(shader.vertexShader).toContain('vNormalMapUv = normalMap_w');
    expect(shader.vertexShader).toContain('instanceMatrix');
  });

  it('finish per bucket: defaults, the entity choice for the bucket surface, the frame keeps steel', () => {
    expect(finishForBucket('lining', undefined, 'container').id).toBe('drywall-painted');
    expect(finishForBucket('container', { exterior: { id: 'brick' } }, 'container').id).toBe('brick');
    expect(finishForBucket('frame', { exterior: { id: 'brick' } }, 'container').id).toBe(DEFAULT_BUCKET_FINISH.frame);
    expect(finishForBucket('roof', { roof: { id: 'membrane' } }, 'outdoor').id).toBe('membrane');
    expect(finishForBucket('gable', { roof: { id: 'clay-tiles' } }, 'outdoor').id).toBe('clay-tiles');
    // colours: paintable keeps the part colour unless one is chosen; textured shows its map (white)
    expect(finishInstanceColor({ id: 'painted-steel' }, 0x123456)).toBe(0x123456);
    expect(finishInstanceColor({ id: 'painted-steel', color: '#aa0000' }, 0x123456)).toBe(0xaa0000);
    expect(finishInstanceColor({ id: 'brick' }, 0x123456)).toBe(0xffffff);
    expect(FINISHES['painted-steel'].paintable).toBe(true);
  });
});

describe('finishes in the scene', () => {
  const design = (finishes?: ContainerEntity['finishes']): Design => {
    const d = emptyDesign('fin');
    d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
    d.entities.a = { id: 'a', levelId: 'g', kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0, ...(finishes ? { finishes } : {}) } as ContainerEntity;
    d.entities.b = { id: 'b', levelId: 'g', kind: 'container', spec: '20std', cx: 0, cy: 4000, rot: 0 } as ContainerEntity;
    return d;
  };
  const keys = (s: DesignScene) => {
    const out = new Map<string, number>();
    s.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isInstancedMesh && m.count) out.set(o.userData.key as string, m.count);
    });
    return out;
  };

  it('default finishes keep the plain mesh keys; a chosen finish gets its own instanced mesh, the same instance count', () => {
    const s = new DesignScene();
    s.sync(design());
    const k0 = keys(s);
    expect([...k0.keys()].every((k) => !k.includes('@'))).toBe(true);
    const total0 = [...k0.values()].reduce((a, b) => a + b, 0);
    const d1 = design({ exterior: { id: 'brick' }, floor: { id: 'carpet' } });
    s.sync(d1, ['a']);
    const k1 = keys(s);
    expect(k1.get(meshKey('container', 'corrugated', 'brick'))).toBeGreaterThan(10);
    expect(k1.get(meshKey('floor', 'box', 'carpet'))).toBeGreaterThan(0);
    expect([...k1.values()].reduce((a, b) => a + b, 0)).toBe(total0);
    // the shell parts (collision, bounds) are the same with or without finishes
    expect(JSON.stringify(entityParts(d1, d1.entities.a!, 2896, partsContext(d1)))).toBe(JSON.stringify(entityParts(design(), design().entities.a!, 2896, partsContext(design()))));
    // back to defaults: the finish meshes are empty again
    s.sync(design(), ['a']);
    expect(keys(s).get(meshKey('container', 'corrugated', 'brick'))).toBeUndefined();
    s.dispose();
  });

  it('material options swap every material in place and dispose the old ones; materials do not grow with edits', () => {
    const s = new DesignScene();
    s.sync(design({ exterior: { id: 'brick' } }));
    const before = s.materialCount;
    const old: THREE.Material[] = [];
    s.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) old.push(m.material as THREE.Material);
    });
    let disposed = 0;
    for (const m of new Set(old)) m.addEventListener('dispose', () => disposed++);
    s.setMaterialOptions({ useTextures: false });
    expect(disposed).toBe(new Set(old).size);
    expect(s.materialCount).toBe(before);
    for (let i = 0; i < 20; i++) s.sync(design(i % 2 ? { exterior: { id: 'brick' } } : undefined), ['a']);
    expect(s.materialCount).toBe(before);
    s.dispose();
  });
});

describe('rendering modes, quality and sun', () => {
  it('settings are normalised: unknown values dropped, numbers clamped', () => {
    expect(normaliseRenderSettings(null)).toEqual(DEFAULT_RENDER);
    const n = normaliseRenderSettings({ mode: 'cinema', quality: 'ultra', timeOfDay: 30, exposure: -1, northDeg: 12.4, shadows: 'yes' });
    expect(n.mode).toBe('realistic');
    expect(n.quality).toBe('ultra');
    expect(n.timeOfDay).toBe(20);
    expect(n.exposure).toBe(0.3);
    expect(n.northDeg).toBe(12);
    expect(n.shadows).toBe(true);
  });

  it('auto quality: software renderers Low, integrated Medium, others High', () => {
    expect(autoQuality({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', maxTextureSize: 8192, dpr: 1 })).toBe('low');
    expect(autoQuality({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620)', maxTextureSize: 16384, dpr: 1 })).toBe('medium');
    expect(autoQuality({ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', maxTextureSize: 32768, dpr: 2 })).toBe('high');
  });

  it('modes: Design is flat and fast, Realistic textured with environment, Presentation hides gizmos with bigger shadows', () => {
    const d = modeConfig({ mode: 'design', shadows: true }, 'high');
    expect(d.textures || d.environmentMap || d.ao).toBe(false);
    expect(d.gizmos).toBe(true);
    const r = modeConfig({ mode: 'realistic', shadows: true }, 'medium');
    expect(r.textures && r.environmentMap && r.gizmos).toBe(true);
    const p = modeConfig({ mode: 'presentation', shadows: true }, 'high');
    expect(p.gizmos).toBe(false);
    expect(p.shadowMapSize).toBeGreaterThan(QUALITY_PRESETS.high.shadowMapSize - 1);
    expect(modeConfig({ mode: 'realistic', shadows: false }, 'ultra').shadows).toBe(false);
    expect(modeConfig({ mode: 'realistic', shadows: true }, 'low').textures).toBe(false);
    expect(modeConfig({ mode: 'realistic', shadows: true }, 'low').environmentMap).toBe(false);
    expect(modeConfig({ mode: 'presentation', shadows: true }, 'low').environmentMap).toBe(true);
  });

  it('ambient occlusion: Presentation at High and Ultra, Realistic at High and Ultra, never Design or Low; the setting turns it off', () => {
    const ao = (mode: 'design' | 'realistic' | 'presentation', q: 'low' | 'medium' | 'high' | 'ultra', on?: boolean) =>
      modeConfig({ mode, shadows: true, ...(on === undefined ? {} : { ambientOcclusion: on }) }, q).ao;
    expect([ao('presentation', 'low'), ao('presentation', 'medium'), ao('presentation', 'high'), ao('presentation', 'ultra')]).toEqual([false, false, true, true]);
    expect([ao('realistic', 'medium'), ao('realistic', 'high'), ao('realistic', 'ultra')]).toEqual([false, true, true]);
    expect(ao('design', 'ultra')).toBe(false);
    expect(ao('presentation', 'ultra', false)).toBe(false);
    expect(DEFAULT_RENDER.ambientOcclusion).toBe(true);
    expect(normaliseRenderSettings({ ambientOcclusion: false }).ambientOcclusion).toBe(false);
    expect(normaliseRenderSettings({ ambientOcclusion: 'no' }).ambientOcclusion).toBe(true);
  });

  it('sun: high in the south at noon, east in the morning, west in the evening; north turns it; warm when low', () => {
    const noon = sunPosition(12);
    expect(noon.elevationDeg).toBeCloseTo(90 - 32, 3);
    expect(noon.azimuthDeg).toBeCloseTo(180, 3);
    expect(noon.dir[2]).toBeGreaterThan(0); // south = +z with north up
    const am = sunPosition(8);
    expect(am.azimuthDeg).toBeGreaterThan(60);
    expect(am.azimuthDeg).toBeLessThan(120);
    expect(am.dir[0]).toBeGreaterThan(0); // east = +x
    expect(sunPosition(17).dir[0]).toBeLessThan(0);
    const turned = sunPosition(12, 90);
    expect(turned.dir[0]).toBeLessThan(-0.4);
    for (const t of [6, 9, 12, 15, 20]) expect(Math.hypot(...sunPosition(t).dir)).toBeCloseTo(1, 6);
    expect(sunLight(5).intensity).toBeLessThan(sunLight(50).intensity);
    expect(sunLight(5).color & 0xff).toBeLessThan(sunLight(50).color & 0xff);
    expect(environmentFor({ environment: 'auto', timeOfDay: 7 })).toBe('dusk');
    expect(environmentFor({ environment: 'auto', timeOfDay: 13 })).toBe('day');
    expect(environmentFor({ environment: 'day', timeOfDay: 19 })).toBe('day');
  });
});

describe('detail level by quality (§12)', () => {
  it('presets raise the container count drawn in full detail; the scene follows its limit', () => {
    expect(QUALITY_PRESETS.low.detailLimit).toBeLessThan(QUALITY_PRESETS.medium.detailLimit);
    expect(QUALITY_PRESETS.high.detailLimit).toBeLessThan(QUALITY_PRESETS.ultra.detailLimit);
    expect(modeConfig({ mode: 'design', shadows: true }, 'low').detailLimit).toBe(QUALITY_PRESETS.low.detailLimit);
    const d = emptyDesign('lod');
    d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
    for (let i = 0; i < 5; i++) d.entities[`c${i}`] = { id: `c${i}`, levelId: 'g', kind: 'container', spec: '20std', cx: 0, cy: i * 3000, rot: 0 } as ContainerEntity;
    const corrugated = (s: DesignScene) => {
      let n = 0;
      s.root.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (m.isInstancedMesh && String(o.userData.key).includes('corrugated')) n += m.count;
      });
      return n;
    };
    const s = new DesignScene();
    s.sync(d);
    expect(corrugated(s)).toBeGreaterThan(0);
    s.detailLimit = 4;
    s.sync(d);
    expect(corrugated(s)).toBe(0);
    s.detailLimit = 5;
    s.sync(d);
    expect(corrugated(s)).toBeGreaterThan(0);
    s.dispose();
  });
});

describe('material browser swatches', () => {
  it('every finish has a swatch; its image is the vendored colour map the 3D view draws', () => {
    for (const id of FINISH_IDS) {
      const sw = finishSwatch({ id });
      expect(sw.color, id).toMatch(/^#[0-9a-f]{6}$/);
      const spec = MATERIAL_SPECS[id];
      if (spec.texture && spec.maps?.includes('color')) {
        expect(sw.image).toBe(`textures/${spec.texture}/color.jpg`);
        expect(existsSync(resolve(ASSETS, sw.image!)), id).toBe(true);
      } else expect(sw.image, id).toBeUndefined();
    }
  });

  it('paintable finishes show the chosen colour (the default when none); others the measured or finish colour', () => {
    expect(finishSwatch({ id: 'stucco' }).color).toBe(FINISHES.stucco.color);
    expect(finishSwatch({ id: 'stucco', color: '#123456' }).color).toBe('#123456');
    expect(finishSwatch({ id: 'brick' }).color).toBe(`#${TEXTURE_MEAN.brick!.toString(16).padStart(6, '0')}`);
    expect(finishSwatch({ id: 'brick', color: '#123456' }).tinted).toBe(false);
    expect(finishSwatch({ id: 'galvanized' }).metallic).toBe(true);
    expect(finishSwatch({ id: 'carpet' }).metallic).toBe(false);
    expect(finishSwatch({ id: 'glass' }).glass).toBe(true);
    for (const id of FINISH_IDS) {
      const sw = finishSwatch({ id });
      expect(sw.tinted, id).toBe(!!sw.image && FINISHES[id].paintable);
    }
  });
});
