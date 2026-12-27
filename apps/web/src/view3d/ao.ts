/**
 * Screen-space ambient occlusion (realistic-renderer directive §5, §12) with three's GTAO pass.
 * Used in Realistic and Presentation at High and Ultra (render3d `modeConfig`);
 * otherwise the viewport renders directly. An impression of contact shadows, not a lighting
 * calculation.
 *
 * The scene is drawn to the canvas exactly as without occlusion (tone mapping per sample, the
 * canvas's own antialiasing); GTAO then draws normals and depth, computes and denoises the
 * occlusion in its own targets, and the result is multiplied onto the canvas. Not an
 * EffectComposer: resolving a multisampled HDR target before tone mapping turned the specular
 * glints on the corrugation into bright streaks.
 */
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Scene units are metres: occlusion reaches about a foot (corners, furniture on floors), not up the walls. */
const AO_PARAMS = { radius: 0.28, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false };
const PD_PARAMS = { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 };

type Cam = THREE.PerspectiveCamera | THREE.OrthographicCamera;

export class AmbientOcclusion {
  private gtao: GTAOPass;
  private quad = new FullScreenQuad();
  private camera: Cam;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    camera: Cam,
  ) {
    this.camera = camera;
    this.gtao = this.makeGtao(camera);
  }

  private makeGtao(camera: Cam) {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const p = new GTAOPass(this.scene, camera, size.x, size.y);
    p.output = GTAOPass.OUTPUT.Off; // compute only; this class composites
    p.updateGtaoMaterial(AO_PARAMS);
    p.updatePdMaterial(PD_PARAMS);
    return p;
  }

  /** Follow the renderer's drawing-buffer size (call after renderer.setSize / setPixelRatio). */
  setSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.gtao.setSize(size.x, size.y);
  }

  /** Draw the scene with occlusion through `camera` (perspective or orthographic). */
  render(camera: Cam, leaveOut: readonly THREE.Object3D[] = []) {
    if (camera !== this.camera) {
      // GTAO compiles the projection kind into its shader: a new pass for a new camera
      this.gtao.dispose();
      this.gtao = this.makeGtao(camera);
      this.camera = camera;
    }
    const r = this.renderer;
    r.render(this.scene, camera);
    const sm = r.shadowMap;
    const auto = sm.autoUpdate;
    const autoClear = r.autoClear;
    // the shadow map was drawn by the scene render; not again for GTAO's normal pass
    sm.autoUpdate = false;
    // cut-out leaves would count as whole cards
    const hide = [...leaveOut];
    this.scene.traverseVisible((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mat && !Array.isArray(mat) && mat.alphaTest > 0) hide.push(o);
    });
    for (const o of hide) o.visible = false;
    try {
      // output Off: normals, occlusion and denoise into GTAO's own targets; no buffers used
      this.gtao.render(r, null as unknown as THREE.WebGLRenderTarget, null as unknown as THREE.WebGLRenderTarget, 0, false);
      const blend = this.gtao.blendMaterial;
      blend.uniforms.intensity!.value = 0.8;
      blend.uniforms.tDiffuse!.value = this.gtao.pdRenderTarget.texture;
      r.setRenderTarget(null);
      r.autoClear = false;
      this.quad.material = blend;
      this.quad.render(r); // multiplies the canvas by the occlusion
    } finally {
      r.autoClear = autoClear;
      sm.autoUpdate = auto;
      for (const o of hide) o.visible = true;
    }
  }

  dispose() {
    this.gtao.dispose();
    this.quad.dispose();
  }
}
