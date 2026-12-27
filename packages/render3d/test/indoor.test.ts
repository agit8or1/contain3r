import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { emptyDesign, type Design, type Entity } from '@contain3r/model/v4';
import { DesignScene, IndoorLight, indoorGrid, type IndoorGrid } from '../src/index.js';

/** One 40' container split by a wall at x = 0: a window in the west room, nothing in the east room. */
function twoRooms(window = true): Design {
  const d = emptyDesign('indoor');
  const g = d.levels[0]!.id;
  const add = (e: Entity) => (d.entities[e.id] = e);
  add({ id: 'c', levelId: g, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  add({ id: 'w', levelId: g, kind: 'wall', type: 'interior', x1: 0, y1: -1219, x2: 0, y2: 1219, thicknessMm: 100 });
  if (window) add({ id: 'o', levelId: g, kind: 'opening', type: 'window', hostId: 'c', side: 'S', offsetMm: 9192 /* sides run clockwise: x = -3096 */, widthMm: 1800, heightMm: 1200, sillMm: 900 });
  return d;
}
const at = (g: IndoorGrid, x: number, y: number) => {
  const i = (Math.floor((y - g.minY) / g.cell) * g.width + Math.floor((x - g.minX) / g.cell)) * 4;
  return { sky: (g.data[i]! / 255) ** 2, lamp: (g.data[i + 1]! / 255) ** 2, inside: g.data[i + 2]! === 255 };
};

describe('light inside rooms', () => {
  it('a room gets sky light through its own window only, most of it near the window', () => {
    const g = indoorGrid(twoRooms())!;
    const near = at(g, -3096, 600);
    const far = at(g, -300, 600);
    const dark = at(g, 3000, 600);
    expect(near.inside && far.inside && dark.inside).toBe(true);
    expect(near.sky).toBeGreaterThan(far.sky * 1.3);
    expect(far.sky).toBeGreaterThan(dark.sky);
    expect(dark.sky).toBeCloseTo(0.035, 2); // the floor value: no opening to the outside
    expect(near.sky).toBeLessThan(1); // never as bright as outdoors
  });
  it('without the window both rooms are equally dark; outside is marked as outside', () => {
    const g = indoorGrid(twoRooms(false))!;
    expect(at(g, -3096, 600).sky).toBeCloseTo(at(g, 3000, 600).sky, 3);
    expect(at(g, g.minX + 10, g.minY + 10).inside).toBe(false);
    expect(indoorGrid(emptyDesign('none'))).toBeNull();
  });
  it('materials get the light once and keep the shader changes they had', () => {
    const l = new IndoorLight();
    const m = new THREE.MeshStandardMaterial();
    let own = 0;
    m.onBeforeCompile = () => void own++;
    l.apply(m);
    const first = m.onBeforeCompile;
    l.apply(m);
    expect(m.onBeforeCompile).toBe(first);
    const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(own).toBe(1);
    // the replaced chunks exist in this version of three.js
    expect(s.vertexShader).toContain('vInPos = (');
    expect(s.fragmentShader).toContain('inLampColor * inLamp');
    expect(s.uniforms.inMap).toBe(l.uniforms.inMap);
    l.dispose();
  });
  it('hidden roofs keep their shade without being drawn or picked', () => {
    const s = new DesignScene();
    s.sync(twoRooms());
    s.setHiddenBuckets(new Set(['roof', 'ceiling']));
    expect(s.shadeOnly()).toEqual([]);
    s.setKeepRoofShade(true);
    const shade = s.shadeOnly() as THREE.Mesh[];
    expect(shade.length).toBeGreaterThan(0);
    for (const m of shade) expect(m.visible && !(m.material as THREE.Material).colorWrite).toBe(true);
    s.setHiddenBuckets(new Set());
    expect(s.shadeOnly()).toEqual([]);
    s.dispose();
  });
});
