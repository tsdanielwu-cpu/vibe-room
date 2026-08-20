import * as THREE from 'three';
import type { QualityPresetId } from '../../config/quality-presets';

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const blurFragmentShader = `
precision highp float;
uniform sampler2D uInput;
uniform vec2 uTexel;
uniform vec2 uDirection;
uniform float uRadius;
varying vec2 vUv;
void main() {
  vec2 stepUv = uTexel * uDirection * uRadius;
  vec4 color = texture2D(uInput, vUv) * 0.227027;
  color += texture2D(uInput, vUv + stepUv * 1.384615) * 0.316216;
  color += texture2D(uInput, vUv - stepUv * 1.384615) * 0.316216;
  color += texture2D(uInput, vUv + stepUv * 3.230769) * 0.070270;
  color += texture2D(uInput, vUv - stepUv * 3.230769) * 0.070270;
  gl_FragColor = color;
}`;

const compositeFragmentShader = `
precision highp float;
uniform sampler2D uGlow;
uniform sampler2D uMask;
uniform float uHasMask;
uniform float uMirrorMask;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec3 glow = texture2D(uGlow, vUv).rgb;
  float maskX = mix(vUv.x, 1.0 - vUv.x, uMirrorMask);
  float mask = texture2D(uMask, vec2(maskX, 1.0 - vUv.y)).r;
  float occlusion = mix(1.0, 1.0 - smoothstep(0.38, 0.62, mask), uHasMask);
  gl_FragColor = vec4(glow * uIntensity * occlusion, 1.0);
}`;

interface GlowQuality { scale: number; radius: number; intensity: number; enabled: boolean }

const glowQuality: Record<QualityPresetId, GlowQuality> = {
  low: { scale: 0.32, radius: 1.4, intensity: 0.58, enabled: true },
  soft: { scale: 0.42, radius: 1.7, intensity: 0.72, enabled: true },
  standard: { scale: 0.5, radius: 2.1, intensity: 0.88, enabled: true },
  high: { scale: 0.58, radius: 2.5, intensity: 1, enabled: true },
  reduced: { scale: 0.25, radius: 0, intensity: 0, enabled: false },
};

export class FireworkGlowPass {
  private readonly glowScene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly quadScene = new THREE.Scene();
  private readonly quadGeometry = new THREE.PlaneGeometry(2, 2);
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly targetA = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
  private readonly targetB = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
  private readonly previousClearColor = new THREE.Color();
  private quality: GlowQuality = glowQuality.standard;
  private fullWidth = 1;
  private fullHeight = 1;

  constructor(private readonly glowObject: THREE.Object3D) {
    this.glowScene.add(glowObject);
    this.blurMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: blurFragmentShader,
      uniforms: {
        uInput: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uRadius: { value: this.quality.radius },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compositeMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: compositeFragmentShader,
      uniforms: {
        uGlow: { value: null },
        uMask: { value: null },
        uHasMask: { value: 0 },
        uIntensity: { value: this.quality.intensity },
        uMirrorMask: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.quad = new THREE.Mesh(this.quadGeometry, this.blurMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setMirrored(mirrored: boolean): void {
    this.compositeMaterial.uniforms.uMirrorMask.value = mirrored ? 1 : 0;
  }

  setQuality(id: QualityPresetId): void {
    this.quality = glowQuality[id];
    this.blurMaterial.uniforms.uRadius.value = this.quality.radius;
    this.compositeMaterial.uniforms.uIntensity.value = this.quality.intensity;
    this.resize(this.fullWidth, this.fullHeight);
  }

  resize(width: number, height: number): void {
    this.fullWidth = Math.max(1, width);
    this.fullHeight = Math.max(1, height);
    const targetWidth = Math.max(1, Math.round(this.fullWidth * this.quality.scale));
    const targetHeight = Math.max(1, Math.round(this.fullHeight * this.quality.scale));
    this.targetA.setSize(targetWidth, targetHeight);
    this.targetB.setSize(targetWidth, targetHeight);
    this.blurMaterial.uniforms.uTexel.value.set(1 / targetWidth, 1 / targetHeight);
  }

  render(
    renderer: THREE.WebGLRenderer,
    output: THREE.WebGLRenderTarget,
    mask: THREE.Texture,
    hasMask: boolean,
  ): void {
    if (!this.quality.enabled) return;
    const previousAutoClear = renderer.autoClear;
    renderer.getClearColor(this.previousClearColor);
    const previousAlpha = renderer.getClearAlpha();
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.targetA);
    renderer.clear(true, true, true);
    renderer.render(this.glowScene, this.camera);

    this.quad.material = this.blurMaterial;
    this.blurMaterial.uniforms.uInput.value = this.targetA.texture;
    this.blurMaterial.uniforms.uDirection.value.set(1, 0);
    renderer.setRenderTarget(this.targetB);
    renderer.clear(true, true, true);
    renderer.render(this.quadScene, this.camera);

    this.blurMaterial.uniforms.uInput.value = this.targetB.texture;
    this.blurMaterial.uniforms.uDirection.value.set(0, 1);
    renderer.setRenderTarget(this.targetA);
    renderer.clear(true, true, true);
    renderer.render(this.quadScene, this.camera);

    this.quad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.uGlow.value = this.targetA.texture;
    this.compositeMaterial.uniforms.uMask.value = mask;
    this.compositeMaterial.uniforms.uHasMask.value = hasMask ? 1 : 0;
    renderer.autoClear = false;
    renderer.setRenderTarget(output);
    renderer.render(this.quadScene, this.camera);
    renderer.autoClear = previousAutoClear;
    renderer.setClearColor(this.previousClearColor, previousAlpha);
  }

  dispose(): void {
    this.glowScene.remove(this.glowObject);
    this.targetA.dispose();
    this.targetB.dispose();
    this.quadGeometry.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
  }
}
