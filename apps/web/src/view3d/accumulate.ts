/**
 * Averages frames of a resting view (temporal antialiasing and progressive refinement): every frame is
 * drawn with the camera moved by part of a pixel and the sun by a fraction of its disc, so edges and
 * shadow edges become smooth. The frames are the finished pictures (after tone mapping), copied from
 * the canvas into one half-float target; nothing is guessed or sharpened.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FS = 'uniform sampler2D t; uniform float k; varying vec2 vUv; void main() { gl_FragColor = vec4( texture2D( t, vUv ).rgb, k ); }';

/** Radical inverse: evenly spread points for any number of frames (Halton sequence). */
export function halton(i: number, base: number): number {
  let f = 1;
  let r = 0;
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
}

export class Accumulator {
  private frame: THREE.FramebufferTexture | null = null;
  private sum: THREE.WebGLRenderTarget | null = null;
  private quad = new FullScreenQuad();
  private mat = new THREE.ShaderMaterial({ uniforms: { t: { value: null as THREE.Texture | null }, k: { value: 1 } }, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NormalBlending });
  /** frames averaged so far */
  count = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.quad.material = this.mat;
  }
  /** Add the frame now on the canvas, then show the average there. */
  add() {
    const r = this.renderer;
    const s = r.getDrawingBufferSize(new THREE.Vector2());
    if (!this.frame || !this.sum || this.sum.width !== s.x || this.sum.height !== s.y) {
      this.free();
      this.frame = new THREE.FramebufferTexture(s.x, s.y);
      this.sum = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, depthBuffer: false });
      this.count = 0;
    }
    r.copyFramebufferToTexture(this.frame);
    const autoClear = r.autoClear;
    const planes = r.clippingPlanes;
    r.autoClear = false;
    r.clippingPlanes = [];
    try {
      r.setRenderTarget(this.sum);
      this.mat.uniforms.t!.value = this.frame;
      this.mat.uniforms.k!.value = 1 / ++this.count;
      this.quad.render(r);
      r.setRenderTarget(null);
      this.mat.uniforms.t!.value = this.sum.texture;
      this.mat.uniforms.k!.value = 1;
      this.quad.render(r);
    } finally {
      r.setRenderTarget(null);
      r.autoClear = autoClear;
      r.clippingPlanes = planes;
    }
  }
  reset() {
    this.count = 0;
  }
  private free() {
    this.frame?.dispose();
    this.sum?.dispose();
    this.frame = this.sum = null;
  }
  dispose() {
    this.free();
    this.mat.dispose();
    this.quad.dispose();
  }
}
