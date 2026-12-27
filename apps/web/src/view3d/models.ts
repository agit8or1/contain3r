/**
 * Furniture models (realistic-renderer directive §6, §9): loads the vendored CC0 GLB models listed
 * in assets/models/manifest.json from the app's own server, on demand, for the furniture types in
 * the design. Types without a vendored model (beds, kitchen, bath, laundry and other fixtures)
 * get a procedural model built in code (render3d `furnishings.ts`). Missing or broken files fall
 * back to the procedural model when there is one, else the plain box; nothing is fetched elsewhere.
 * Site items (trees, shrubs, hedges, garden beds, post lights) are always procedural (landscape.ts).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { normaliseModel, proceduralFurniture, proceduralSite, type FurnitureModel } from '@contain3r/render3d';
import { ASSET_BASE } from './textures';

interface ManifestEntry {
  file: string;
  yawDeg?: number;
  sha256: string;
}

export class ModelLibrary {
  private manifest: Promise<Record<string, ManifestEntry>> | null = null;
  private asked = new Set<string>();
  readonly status = { requested: 0, loaded: 0, failed: 0, procedural: 0 };
  private loader = new GLTFLoader();
  private disposed = false;
  constructor(private readonly base = ASSET_BASE) {
    // A GLB's embedded images arrive as blob: URLs. The default ImageBitmapLoader fetch()es them,
    // which the page's CSP (connect-src 'self') refuses; TextureLoader decodes them through an
    // <img> (img-src allows blob:), as three already does on Safari. The CSP stays as it is.
    this.loader.register((parser) => {
      (parser as unknown as { textureLoader: THREE.Loader }).textureLoader = new THREE.TextureLoader(parser.options.manager);
      return { name: 'contain3r_img_textures' };
    });
  }

  private entries() {
    this.manifest ??= fetch(`${this.base}models/manifest.json`)
      .then((r) => (r.ok ? r.json() : { models: {} }))
      .then((m: { models?: Record<string, ManifestEntry> }) => m.models ?? {})
      .catch(() => ({}));
    return this.manifest;
  }

  /**
   * Load the models of these furniture types that have one and were not asked for yet; each one
   * that loads is handed to `use` (normalised into the unit box, ready for the scene).
   */
  async request(types: Iterable<string>, use: (type: string, model: FurnitureModel) => void, anisotropy = 4) {
    const want = [...new Set(types)].filter((t) => !this.asked.has(t));
    if (!want.length) return;
    const list = await this.entries();
    for (const type of want) {
      const e = list[type];
      this.asked.add(type);
      if (!e || !/^[\w-]+\.glb$/.test(e.file)) {
        this.useProcedural(type, use);
        continue;
      }
      this.status.requested++;
      this.loader
        .loadAsync(`${this.base}models/${e.file}`)
        .then((gltf) => {
          if (this.disposed) return;
          gltf.scene.traverse((o) => {
            const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (m?.map) m.map.anisotropy = anisotropy;
          });
          use(type, normaliseModel(gltf.scene, e.yawDeg ?? 0));
          // the loader's own geometries were copied: free them (the scene owns the materials now)
          gltf.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
          this.status.loaded++;
        })
        .catch(() => {
          this.status.failed++;
          if (!this.disposed) this.useProcedural(type, use);
        });
    }
  }
  /** Build the procedural model of a type, if it has one. */
  private useProcedural(type: string, use: (type: string, model: FurnitureModel) => void) {
    const g = proceduralFurniture(type) ?? proceduralSite(type);
    if (!g) return;
    use(type, normaliseModel(g));
    g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.status.procedural++;
  }
  dispose() {
    this.disposed = true;
  }
}
