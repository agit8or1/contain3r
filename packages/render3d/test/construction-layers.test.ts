import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildConstructionLayers } from '../src/index.js';
import { overlayAt } from '@contain3r/render2d';

const big = { id: 'big', levelId: 'g', color: '#ff0000', boxes: [{ cx: 0, cy: 0, hx: 3000, hy: 1000, rot: 0, z0: 0, z1: 2500 }] };
const small = { id: 'small', levelId: 'g', color: '#00ff00', boxes: [{ cx: 500, cy: 0, hx: 50, hy: 600, rot: 0, z0: 0, z1: 2500 }] };
const o = { parts: [big, small], selected: ['small'], opacity: 0.5 };
const ray = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));

describe('construction layers in 3D and on the plan', () => {
  it('picks the smallest part, on visible levels, on the kept side of a section cut', () => {
    const l = buildConstructionLayers(o);
    l.place(() => true, () => 0);
    expect(l.pick(ray(0.5, 0))).toBe('small');
    expect(l.pick(ray(-1, 0))).toBe('big');
    expect(l.pick(ray(9, 0))).toBeNull();
    expect(l.pick(ray(0.5, 0), [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)])).toBeNull();
    l.place(() => false, () => 0);
    expect(l.pick(ray(0.5, 0))).toBeNull();
    l.dispose();
  });
  it('a quarter-turned box is turned the same way on the plan and in 3D', () => {
    const t = { ...o, parts: [{ ...big, boxes: [{ ...big.boxes[0]!, rot: Math.PI / 6 }] }] };
    const l = buildConstructionLayers(t);
    l.place(() => true, () => 0);
    for (const [x, y] of [[2000, 1300], [2000, -1300], [0, 0], [2700, 1500]] as const) expect(l.pick(ray(x / 1000, y / 1000)), `${x},${y}`).toBe(overlayAt(t, 'g', x, y, 0));
    expect(overlayAt(t, 'other', 0, 0, 0)).toBeNull();
    expect(overlayAt(o, 'g', 500, 0, 0)).toBe('small');
  });
});
