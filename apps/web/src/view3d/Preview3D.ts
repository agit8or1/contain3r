/**
 * Read-only 3D preview (editing in 3D is ROADMAP Phase 3).
 *
 * - Incremental: objects are keyed by entity id and rebuilt only when that entity (or its host
 *   container, for openings) changed; elevation changes move whole levels.
 * - Shared geometry and materials; everything removed is disposed (no GPU leaks).
 * - Renders on demand (camera move or design change), not in a continuous loop.
 * Units: metres in the scene; plan x → scene x, plan y → scene z, up = scene y.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  containerDims,
  furnitureDims,
  levelElevationsMm,
  levelHeightsMm,
  type Design,
  type Entity,
} from '@contain3r/model/v4';
import { containerRect, entityRect, openingPlacement, unionRect, type Rect } from '@contain3r/geometry';

const M = 0.001;

export class Preview3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  readonly controls: OrbitControls;
  private root = new THREE.Group();
  private objects = new Map<string, THREE.Object3D>();
  private levelGroups = new Map<string, THREE.Group>();
  private box = new THREE.BoxGeometry(1, 1, 1);
  private mats = new Map<string, THREE.Material>();
  private ground: THREE.Mesh;
  private grid: THREE.GridHelper | null = null;
  private sun: THREE.DirectionalLight;
  private doc: Design | null = null;
  private selection: ReadonlySet<string> = new Set();
  private raf = 0;
  private fitted = false;
  lastBuildMs = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    dark: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.setTheme(dark);
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.1));
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.sun, this.sun.target);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x5f7f4a, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.01;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground, this.root);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.addEventListener('change', () => this.requestRender());
  }

  setTheme(dark: boolean) {
    this.scene.background = new THREE.Color(dark ? 0x0b1220 : 0xe2e8f0);
    this.requestRender();
  }

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  requestRender() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.renderNow();
    });
  }
  renderNow() {
    this.renderer.render(this.scene, this.camera);
  }

  private mat(key: string, make: () => THREE.Material): THREE.Material {
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = make()));
    return m;
  }

  /**
   * Bring the scene in line with the design. `dirty` = changed entity ids (all if omitted).
   */
  sync(doc: Design, dirty?: Iterable<string>, selection: ReadonlySet<string> = this.selection) {
    const t0 = performance.now();
    const prev = this.doc;
    this.doc = doc;
    const selChanged = selection !== this.selection;
    const oldSel = this.selection;
    this.selection = selection;
    const levelsChanged = !prev || prev.levels !== doc.levels;
    const elev = levelElevationsMm(doc);
    // level groups
    doc.levels.forEach((l, i) => {
      let g = this.levelGroups.get(l.id);
      if (!g) {
        g = new THREE.Group();
        g.name = `level:${l.id}`;
        this.levelGroups.set(l.id, g);
        this.root.add(g);
      }
      g.position.y = elev[i]! * M;
    });
    for (const [id, g] of this.levelGroups)
      if (!doc.levels.some((l) => l.id === id)) {
        this.root.remove(g);
        this.levelGroups.delete(id);
      }
    let ids: Set<string>;
    if (!dirty || levelsChanged || !prev) ids = new Set([...Object.keys(doc.entities), ...this.objects.keys()]);
    else {
      ids = new Set(dirty);
      // openings follow their host containers
      for (const id of dirty) {
        const e = doc.entities[id] ?? prev.entities[id];
        if (e?.kind === 'container')
          for (const oid in doc.entities) {
            const o = doc.entities[oid]!;
            if (o.kind === 'opening' && o.hostId === id) ids.add(oid);
          }
      }
    }
    if (selChanged) for (const id of new Set([...oldSel, ...selection])) ids.add(id);
    const heights = levelHeightsMm(doc);
    const heightOf = new Map(doc.levels.map((l, i) => [l.id, heights[i]!]));
    for (const id of ids) {
      const old = this.objects.get(id);
      if (old) {
        old.parent?.remove(old);
        disposeObject(old);
        this.objects.delete(id);
      }
      const e = doc.entities[id];
      if (!e) continue;
      const obj = this.build(doc, e, heightOf.get(e.levelId) ?? 2896);
      if (!obj) continue;
      obj.name = id;
      this.levelGroups.get(e.levelId)?.add(obj);
      this.objects.set(id, obj);
    }
    this.updateBounds(doc);
    this.lastBuildMs = performance.now() - t0;
    this.requestRender();
  }

  private build(doc: Design, e: Entity, levelHeight: number): THREE.Object3D | null {
    const sel = this.selection.has(e.id);
    switch (e.kind) {
      case 'container': {
        const d = containerDims(e);
        const hc = e.spec !== 'custom' && CONTAINER_SPECS[e.spec].highCube;
        const m = new THREE.Mesh(
          this.box,
          this.mat(`c:${hc}:${sel}`, () => new THREE.MeshStandardMaterial({ color: sel ? 0xf97316 : hc ? 0x5eadb8 : 0x8fa8c8, roughness: 0.65, metalness: 0.25 })),
        );
        const q = e.rot === 90 || e.rot === 270;
        m.scale.set((q ? d.widthMm : d.lengthMm) * M, d.heightMm * M, (q ? d.lengthMm : d.widthMm) * M);
        m.position.set(e.cx * M, (d.heightMm / 2) * M, e.cy * M);
        m.castShadow = m.receiveShadow = true;
        return m;
      }
      case 'opening': {
        const host = e.hostId ? doc.entities[e.hostId] : undefined;
        const p = openingPlacement(e, host?.kind === 'container' ? host : undefined);
        if (!p) return null;
        const door = OPENING_DEFS[e.type].kind === 'door';
        const m = new THREE.Mesh(
          this.box,
          this.mat(`o:${door}:${sel}`, () =>
            door
              ? new THREE.MeshStandardMaterial({ color: sel ? 0xf97316 : 0x92400e, roughness: 0.7 })
              : new THREE.MeshStandardMaterial({ color: sel ? 0xf97316 : 0x67e8f9, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.75 }),
          ),
        );
        const along = Math.abs(p.dir.x) > 0.5;
        m.scale.set((along ? e.widthMm : 60) * M, e.heightMm * M, (along ? 60 : e.widthMm) * M);
        m.position.set((p.center.x + p.normal.x * 20) * M, (e.sillMm + e.heightMm / 2) * M, (p.center.y + p.normal.y * 20) * M);
        return m;
      }
      case 'wall': {
        const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
        const h = levelHeight - 200;
        const m = new THREE.Mesh(this.box, this.mat(`w:${sel}`, () => new THREE.MeshStandardMaterial({ color: sel ? 0xf97316 : 0xe7e5e4, roughness: 0.9 })));
        m.scale.set(len * M, h * M, e.thicknessMm * M);
        m.position.set(((e.x1 + e.x2) / 2) * M, (h / 2 + 50) * M, ((e.y1 + e.y2) / 2) * M);
        m.rotation.y = -Math.atan2(e.y2 - e.y1, e.x2 - e.x1);
        m.castShadow = true;
        return m;
      }
      case 'furniture': {
        const d = furnitureDims(e);
        const def = FURNITURE_DEFS[e.type];
        const m = new THREE.Mesh(this.box, this.mat(`f:${def.color}:${sel}`, () => new THREE.MeshStandardMaterial({ color: sel ? 0xf97316 : def.color, roughness: 0.8 })));
        const q = e.rot === 90 || e.rot === 270;
        m.scale.set((q ? d.widthMm : d.lengthMm) * M, d.heightMm * M, (q ? d.lengthMm : d.widthMm) * M);
        m.position.set(e.cx * M, (d.heightMm / 2 + 60) * M, e.cy * M);
        m.castShadow = true;
        return m;
      }
      case 'outdoor': {
        const def = OUTDOOR_DEFS[e.type];
        const r = entityRect(doc, e)!;
        const w = (r.maxX - r.minX) * M;
        const dpt = (r.maxY - r.minY) * M;
        const color = sel ? 0xf97316 : def.kind === 'deck' ? 0xa16207 : def.kind === 'stairs' ? 0x78716c : 0x475569;
        const mat = this.mat(`od:${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
        if (def.kind === 'deck') {
          const m = new THREE.Mesh(this.box, mat);
          m.scale.set(w, 0.15, dpt);
          m.position.set(e.cx * M, 0.075, e.cy * M);
          m.receiveShadow = true;
          return m;
        }
        if (def.kind === 'stairs') {
          // a flight rising along the item's local depth to the level height
          const g = new THREE.Group();
          const steps = Math.max(3, Math.round(levelHeight / 180));
          const along = e.rot === 0 || e.rot === 180;
          const run = (along ? dpt : w) / steps;
          const sign = e.rot === 180 || e.rot === 270 ? -1 : 1;
          for (let i = 0; i < steps; i++) {
            const s = new THREE.Mesh(this.box, mat);
            const hh = ((i + 1) * levelHeight * M) / steps;
            const off = (-((along ? dpt : w) / 2) + run * (i + 0.5)) * sign;
            s.scale.set(along ? w : run, hh, along ? run : dpt);
            s.position.set(e.cx * M + (along ? 0 : off), hh / 2, e.cy * M + (along ? off : 0));
            s.castShadow = true;
            g.add(s);
          }
          return g;
        }
        // roofs sit on top of the level
        if (e.type === 'roofFlat') {
          const m = new THREE.Mesh(this.box, mat);
          m.scale.set(w, 0.2, dpt);
          m.position.set(e.cx * M, levelHeight * M + 0.1, e.cy * M);
          m.castShadow = true;
          return m;
        }
        const along = w >= dpt; // ridge runs along the longer side
        const span = along ? dpt : w;
        const rise = span * 0.25;
        const shape = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]);
        const geo = new THREE.ExtrudeGeometry(shape, { depth: along ? w : dpt, bevelEnabled: false });
        geo.translate(0, 0, -(along ? w : dpt) / 2);
        const m = new THREE.Mesh(geo, mat);
        m.userData.ownGeometry = true;
        if (along) m.rotation.y = Math.PI / 2;
        m.position.set(e.cx * M, levelHeight * M + 0.1, e.cy * M);
        m.castShadow = true;
        return m;
      }
      case 'join':
        return null;
    }
  }

  private bounds: Rect | null = null;
  private updateBounds(doc: Design) {
    const rs: Rect[] = [];
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      if (e.kind === 'container') rs.push(containerRect(e));
      else if (e.kind === 'outdoor') rs.push(entityRect(doc, e)!);
    }
    const b = unionRect(rs) ?? { minX: -6000, minY: -6000, maxX: 6000, maxY: 6000 };
    this.bounds = b;
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 12_000) * M;
    const cx = ((b.minX + b.maxX) / 2) * M;
    const cz = ((b.minY + b.maxY) / 2) * M;
    this.ground.scale.set(size * 4, size * 4, 1);
    this.ground.position.set(cx, -0.01, cz);
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    const step = 3.048; // 10 ft
    const n = Math.min(400, Math.ceil((size * 2) / step));
    this.grid = new THREE.GridHelper(n * step, n, 0x334155, 0x334155);
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.25;
    this.grid.position.set(cx, 0.001, cz);
    this.scene.add(this.grid);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -size;
    s.right = s.top = size;
    s.far = size * 6;
    s.updateProjectionMatrix();
    this.sun.position.set(cx + size, size * 1.5, cz + size * 0.6);
    this.sun.target.position.set(cx, 0, cz);
    this.camera.far = Math.max(2000, size * 20);
    this.scene.fog = null;
    this.camera.updateProjectionMatrix();
    if (!this.fitted) this.fit();
  }

  /** Frame the whole design. */
  fit() {
    const b = this.bounds ?? { minX: -6000, minY: -6000, maxX: 6000, maxY: 6000 };
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 12_000) * M;
    const cx = ((b.minX + b.maxX) / 2) * M;
    const cz = ((b.minY + b.maxY) / 2) * M;
    const dist = size * 1.3;
    this.camera.position.set(cx + dist * 0.6, dist * 0.7, cz + dist);
    this.controls.target.set(cx, 0, cz);
    this.controls.maxDistance = size * 10;
    this.controls.update();
    this.fitted = true;
    this.requestRender();
  }

  stats() {
    const info = this.renderer.info;
    return { meshes: countMeshes(this.root), geometries: info.memory.geometries, textures: info.memory.textures, calls: info.render.calls, objects: this.objects.size };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    for (const o of this.objects.values()) disposeObject(o);
    this.objects.clear();
    for (const m of this.mats.values()) m.dispose();
    this.box.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    if (this.grid) {
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }
}

/** Shared geometry/materials are owned by Preview3D; only per-object geometry is disposed here. */
function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c.userData.ownGeometry) (c as THREE.Mesh).geometry.dispose();
  });
}
function countMeshes(o: THREE.Object3D) {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
