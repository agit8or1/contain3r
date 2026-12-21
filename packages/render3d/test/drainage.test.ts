/** Roof drainage arrows in 3D (construction estimating directive §10, milestone 8). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DRAINAGE_COLORS, M, buildDrainageArrows } from '../src/index.js';

describe('drainage arrows', () => {
  it('one arrow per drained side, above the roof, pointing outward; red when bad', () => {
    const { group, dispose } = buildDrainageArrows([
      { x: 1000, y: 0, topMm: 2896, side: 'maxY', bad: false },
      { x: 0, y: 0, topMm: 2896, side: 'minX', bad: true },
    ]);
    expect(group.children).toHaveLength(2);
    const [ok, bad] = group.children as THREE.ArrowHelper[];
    expect(ok!.position.toArray()).toEqual([1000 * M, (2896 + 150) * M, 0]);
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(ok!.quaternion);
    expect(dir.z).toBeCloseTo(1, 6);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(bad!.quaternion).x).toBeCloseTo(-1, 6);
    expect((bad!.line.material as THREE.LineBasicMaterial).color.getHex()).toBe(DRAINAGE_COLORS.bad);
    expect((ok!.line.material as THREE.LineBasicMaterial).color.getHex()).toBe(DRAINAGE_COLORS.ok);
    dispose();
  });
});
