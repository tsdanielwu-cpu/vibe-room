import * as THREE from 'three';
import { createRainDropLayout, type RainDropState } from './rain-glass-state';
import type { RainProfile } from './rain-profile';

const MAX_DROPS = 18;

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = `
precision highp float;
#define MAX_DROPS 18
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec4 uDrops[MAX_DROPS];
uniform vec4 uDropExtra[MAX_DROPS];
uniform int uDropCount;
uniform float uGlassIntensity;
uniform float uAtmosphereIntensity;
uniform float uRefractionStrength;
uniform float uRefractionScale;
uniform float uChromaticAberration;
uniform float uTime;
varying vec2 vUv;

float noise(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 resolution = max(uResolution, vec2(1.0));
  float aspect = resolution.x / resolution.y;
  vec2 fieldResolution = max(vec2(64.0), resolution * max(0.25, uRefractionScale));
  vec2 fieldUv = (floor(vUv * fieldResolution) + 0.5) / fieldResolution;
  float bestMask = 0.0;
  float bestEdge = 0.0;
  float bestRadius = 0.0;
  vec2 bestNormal = vec2(0.0, 1.0);
  vec2 bestCenter = vec2(0.5);
  float trailMask = 0.0;

  for (int i = 0; i < MAX_DROPS; i++) {
    if (i >= uDropCount) break;
    vec4 drop = uDrops[i];
    vec4 extra = uDropExtra[i];
    float reveal = smoothstep(extra.z - 0.08, min(1.0, extra.z + 0.2), uGlassIntensity);
    vec2 p = vec2((vUv.x - drop.x) * aspect, vUv.y - drop.y);
    vec2 fieldP = vec2((fieldUv.x - drop.x) * aspect, fieldUv.y - drop.y);
    float angle = atan(p.y, p.x);
    float wobble = 1.0 + 0.045 * sin(angle * 3.0 + extra.x) + 0.025 * sin(angle * 5.0 - extra.x * 1.7);
    vec2 shape = vec2(drop.z * 0.76, drop.z * drop.w);
    float distanceToDrop = length(p / shape) - wobble;
    float mask = smoothstep(0.035, -0.025, distanceToDrop) * reveal;
    float edge = smoothstep(0.085, 0.006, abs(distanceToDrop)) * reveal;
    if (mask > bestMask) {
      bestMask = mask;
      bestEdge = edge;
      bestRadius = drop.z;
      bestCenter = drop.xy;
      bestNormal = normalize(vec2(fieldP.x / max(0.0001, shape.x * shape.x), fieldP.y / max(0.0001, shape.y * shape.y)));
    }

    if (extra.y > 0.0) {
      float trailHeight = drop.z * 4.2;
      float along = smoothstep(drop.y, drop.y + trailHeight, vUv.y) * (1.0 - smoothstep(drop.y + trailHeight * 0.72, drop.y + trailHeight, vUv.y));
      float curve = sin((vUv.y - drop.y) * 48.0 + extra.x) * drop.z * 0.16;
      float trailDistance = abs((vUv.x - drop.x + curve) * aspect);
      trailMask = max(trailMask, smoothstep(drop.z * 0.16, drop.z * 0.035, trailDistance) * along * reveal * 0.72);
    }
  }

  vec2 texel = 1.0 / resolution;
  vec3 baseColor = texture2D(uScene, vUv).rgb;
  vec3 coolColor = mix(baseColor, vec3(dot(baseColor, vec3(0.26, 0.58, 0.16))) * vec3(0.8, 0.9, 1.08), uAtmosphereIntensity * 0.16);
  coolColor *= 1.0 - uAtmosphereIntensity * 0.16;

  vec2 normalUv = vec2(bestNormal.x / max(0.001, aspect), bestNormal.y);
  vec2 towardCenter = bestCenter - fieldUv;
  vec2 refractedUv = clamp(vUv + (normalUv * bestRadius * 0.28 + towardCenter * 0.14) * uRefractionStrength, texel, 1.0 - texel);
  vec3 sharpRefracted = texture2D(uScene, refractedUv).rgb;
  vec3 blurredRefracted = (
    sharpRefracted * 2.0 +
    texture2D(uScene, refractedUv + vec2(texel.x * 2.0, 0.0)).rgb +
    texture2D(uScene, refractedUv - vec2(texel.x * 2.0, 0.0)).rgb +
    texture2D(uScene, refractedUv + vec2(0.0, texel.y * 2.0)).rgb +
    texture2D(uScene, refractedUv - vec2(0.0, texel.y * 2.0)).rgb
  ) / 6.0;
  vec3 refracted = mix(sharpRefracted, blurredRefracted, 0.28 + bestMask * 0.18);
  float aberration = uChromaticAberration / max(1.0, resolution.x);
  refracted.r = texture2D(uScene, refractedUv + normalUv * aberration).r;
  refracted.b = texture2D(uScene, refractedUv - normalUv * aberration).b;

  float directional = pow(max(0.0, dot(bestNormal, normalize(vec2(-0.66, 0.75)))), 5.0);
  float secondary = pow(max(0.0, dot(bestNormal, normalize(vec2(0.7, -0.72)))), 7.0);
  float keyHighlight = bestEdge * (0.22 + directional * 1.05 + secondary * 0.34);
  float lowerCaustic = bestMask * smoothstep(-0.2, 0.94, -bestNormal.y) * 0.24;
  float innerShadow = bestMask * smoothstep(-0.72, 0.82, dot(bestNormal, normalize(vec2(0.72, -0.69)))) * 0.3;
  refracted = mix(refracted, refracted * vec3(0.88, 0.94, 1.04) + vec3(0.025, 0.035, 0.05), 0.28);
  vec3 color = mix(coolColor, refracted, bestMask * (0.78 + uRefractionStrength * 0.2));
  color *= 1.0 - innerShadow;
  color += vec3(0.78, 0.87, 1.0) * keyHighlight;
  color += vec3(0.64, 0.75, 0.9) * lowerCaustic;

  vec3 trailColor = texture2D(uScene, clamp(vUv + vec2(0.0015, -0.002), 0.0, 1.0)).rgb;
  color = mix(color, trailColor * 0.9 + vec3(0.12, 0.16, 0.21), trailMask * 0.32);
  color += vec3(0.72, 0.82, 0.94) * trailMask * 0.14;

  float vignette = smoothstep(0.86, 0.28, length((vUv - 0.5) * vec2(0.86, 1.0)));
  color *= mix(1.0, 0.72 + vignette * 0.28, uAtmosphereIntensity * 0.58);
  float grain = (noise(vUv * resolution + uTime * 37.0) - 0.5) * 0.035 * uAtmosphereIntensity;
  color += grain;
  gl_FragColor = vec4(color, 1.0);
}`;

export class RainGlassPass {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly material: THREE.ShaderMaterial;
  private profile: RainProfile;
  private drops: RainDropState[];
  private readonly initialY: number[];
  private glassIntensity = 0;
  private atmosphereIntensity = 0;

  constructor(profile: RainProfile) {
    this.profile = profile;
    this.drops = createRainDropLayout(profile);
    this.initialY = this.drops.map((drop) => drop.y);
    const dropVectors = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4());
    const extraVectors = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uScene: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uDrops: { value: dropVectors },
        uDropExtra: { value: extraVectors },
        uDropCount: { value: this.drops.length },
        uGlassIntensity: { value: 0 },
        uAtmosphereIntensity: { value: 0 },
        uRefractionStrength: { value: profile.refractionStrength },
        uRefractionScale: { value: profile.refractionScale },
        uChromaticAberration: { value: profile.chromaticAberration },
        uTime: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(this.geometry, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.writeDropUniforms();
  }

  setProfile(profile: RainProfile): void {
    this.profile = profile;
    this.drops = createRainDropLayout(profile);
    this.initialY.splice(0, this.initialY.length, ...this.drops.map((drop) => drop.y));
    this.material.uniforms.uDropCount.value = this.drops.length;
    this.material.uniforms.uRefractionStrength.value = profile.refractionStrength;
    this.material.uniforms.uRefractionScale.value = profile.refractionScale;
    this.material.uniforms.uChromaticAberration.value = profile.chromaticAberration;
    this.writeDropUniforms();
  }

  setIntensity(glassIntensity: number, atmosphereIntensity: number): void {
    this.glassIntensity = Math.max(0, Math.min(1, glassIntensity));
    this.atmosphereIntensity = Math.max(0, Math.min(1, atmosphereIntensity));
    this.material.uniforms.uGlassIntensity.value = this.glassIntensity;
    this.material.uniforms.uAtmosphereIntensity.value = this.atmosphereIntensity;
  }

  resize(width: number, height: number): void {
    this.material.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }

  update(dt: number): void {
    this.drops.forEach((drop, index) => {
      if (drop.slideSpeed <= 0 || this.glassIntensity < drop.revealAt) return;
      drop.y -= drop.slideSpeed * dt * (0.35 + this.glassIntensity * 0.65);
      if (drop.y < 0.04) drop.y = Math.min(0.95, this.initialY[index] + 0.36);
    });
    this.writeDropUniforms();
  }

  render(renderer: THREE.WebGLRenderer, input: THREE.Texture, now: number): void {
    this.material.uniforms.uScene.value = input;
    this.material.uniforms.uTime.value = now * 0.001;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }

  private writeDropUniforms(): void {
    const dropVectors = this.material.uniforms.uDrops.value as THREE.Vector4[];
    const extraVectors = this.material.uniforms.uDropExtra.value as THREE.Vector4[];
    for (let index = 0; index < MAX_DROPS; index += 1) {
      const drop = this.drops[index];
      if (!drop) {
        dropVectors[index].set(0, 0, 0, 1);
        extraVectors[index].set(0, 0, 1, 0);
        continue;
      }
      dropVectors[index].set(drop.x, drop.y, drop.radius, drop.stretch);
      extraVectors[index].set(drop.irregularity, drop.slideSpeed, drop.revealAt, drop.highlightAngle);
    }
  }
}
