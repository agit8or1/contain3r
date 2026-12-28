/**
 * Construction layers in 3D (construction estimating directive §16): the parts from @contain3r/engine
 * `constructionLayers` as see-through boxes, drawn over the model so steel inside a wall can be seen
 * and clicked. Drawing symbols only: no quantity, collision or bounds uses them.
 */
import * as THREE from 'three';
import { M } from './scene.js';

export interface OverlayBox {
  cx: number;
  cy: number;
  hx: number;
  hy: number;
  rot: number;
  z0: number;
  z1: number;
}
export interface OverlayPart {
  id: string;
  levelId: string;
  color: string;
  /** a letter for it on the plan, for who does not see the colour */
  mark?: string;
  boxes: readonly OverlayBox[];
}
export interface ConstructionOverlay {
  parts: readonly OverlayPart[];
  selected: readonly string[];
  /** 0.1 … 1 */
  opacity: number;
}

export interface LayersGroup {
  group: THREE.Group;
  /** show levels as the design shows them, raised as it raises them (mm) */
  place(visible: (levelId: string) => boolean, offsetMm: (levelId: string) => number): void;
  /** the smallest part under the ray: a weld on a beam is picked before the container round it */
  pick(ray: THREE.Raycaster, clip?: readonly THREE.Plane[]): string | null;
  dispose(): void;
}

export function buildConstructionLayers(o: ConstructionOverlay): LayersGroup {
  const group = new THREE.Group();
  group.name = 'construction-layers';
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mats: THREE.Material[] = [];
  const levels = new Map<string, THREE.Group>();
  const meshes: { mesh: THREE.InstancedMesh; ids: string[]; size: number[] }[] = [];
  const sel = new Set(o.selected);
  const sets = new Map<string, { part: OverlayPart; box: OverlayBox }[]>();
  for (const part of o.parts)
    for (const box of part.boxes) {
      const k = JSON.stringify([part.levelId, part.color, sel.has(part.id)]);
      const list = sets.get(k);
      if (list) list.push({ part, box });
      else sets.set(k, [{ part, box }]);
    }
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [k, list] of sets) {
    const [levelId, color, on] = JSON.parse(k) as [string, string, boolean];
    const mat = new THREE.MeshBasicMaterial({ color: on ? 0xffffff : color, transparent: true, opacity: on ? 0.9 : o.opacity, depthTest: false, depthWrite: false });
    mats.push(mat);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.renderOrder = on ? 21 : 20;
    list.forEach(({ box: b }, i) => {
      q.setFromAxisAngle(up, -b.rot);
      m4.compose(new THREE.Vector3(b.cx * M, ((b.z0 + b.z1) / 2) * M, b.cy * M), q, new THREE.Vector3(Math.max(1, b.hx * 2) * M, Math.max(1, b.z1 - b.z0) * M, Math.max(1, b.hy * 2) * M));
      mesh.setMatrixAt(i, m4);
    });
    mesh.computeBoundingSphere();
    let lg = levels.get(levelId);
    if (!lg) {
      levels.set(levelId, (lg = new THREE.Group()));
      group.add(lg);
    }
    lg.add(mesh);
    meshes.push({ mesh, ids: list.map((x) => x.part.id), size: list.map(({ box: b }) => b.hx * b.hy * (b.z1 - b.z0)) });
  }
  return {
    group,
    place(visible, offsetMm) {
      for (const [id, g] of levels) {
        g.visible = visible(id);
        g.position.y = offsetMm(id) * M;
      }
      group.updateMatrixWorld(true);
    },
    pick(ray, clip = []) {
      let best: string | null = null;
      let size = Infinity;
      for (const { mesh, ids, size: sizes } of meshes) {
        if (!mesh.parent!.visible) continue;
        for (const h of ray.intersectObject(mesh, false)) {
          if (h.instanceId === undefined || sizes[h.instanceId]! >= size || clip.some((p) => p.distanceToPoint(h.point) < 0)) continue;
          size = sizes[h.instanceId]!;
          best = ids[h.instanceId]!;
        }
      }
      return best;
    },
    dispose() {
      for (const { mesh } of meshes) mesh.dispose();
      for (const m of mats) m.dispose();
      geo.dispose();
    },
  };
}
