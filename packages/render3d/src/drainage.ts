/**
 * Roof drainage arrows (construction estimating directive §10, milestone 8): from the middle of each
 * roof toward each side it drains to, just above the roof. Blue where water leaves the roof; red
 * where it runs into a courtyard, against a wall or into a valley (the roofing warnings say why).
 * Drawing symbols only. The arrows come from @contain3r/engine `drainageArrows`.
 */
import * as THREE from 'three';
import { M } from './scene.js';

export interface DrainageArrowInput {
  x: number;
  y: number;
  /** roof top above the lowest floor, mm */
  topMm: number;
  side: 'minX' | 'maxX' | 'minY' | 'maxY';
  bad: boolean;
}

export const DRAINAGE_COLORS = { ok: 0x2563eb, bad: 0xdc2626 } as const;
/** arrow length and height above the roof, mm (drawing symbols) */
const LEN_MM = 900;
const LIFT_MM = 150;

const DIR: Record<DrainageArrowInput['side'], [number, number]> = { minX: [-1, 0], maxX: [1, 0], minY: [0, -1], maxY: [0, 1] };

export function buildDrainageArrows(arrows: readonly DrainageArrowInput[]): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = 'drainage-arrows';
  const helpers: THREE.ArrowHelper[] = [];
  for (const a of arrows) {
    const [dx, dz] = DIR[a.side];
    const h = new THREE.ArrowHelper(new THREE.Vector3(dx, 0, dz), new THREE.Vector3(a.x * M, (a.topMm + LIFT_MM) * M, a.y * M), LEN_MM * M, a.bad ? DRAINAGE_COLORS.bad : DRAINAGE_COLORS.ok, 300 * M, 220 * M);
    h.userData = { drainage: a.side, bad: a.bad };
    group.add(h);
    helpers.push(h);
  }
  return {
    group,
    dispose: () => {
      for (const h of helpers) h.dispose();
    },
  };
}
