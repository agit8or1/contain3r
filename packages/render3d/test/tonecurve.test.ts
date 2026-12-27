import { expect, it } from 'vitest';
import * as THREE from 'three';

// Viewport3D takes this step out of three's neutral tone curve; if three rewrites it, dark greys turn navy again
it('three still has the step of the neutral curve that the app replaces', () => {
  expect(THREE.ShaderChunk.tonemapping_pars_fragment).toContain('float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;');
});
