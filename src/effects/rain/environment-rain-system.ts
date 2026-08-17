import * as THREE from 'three';
import type { CollisionField } from '../../physics/collision-field';
import type { RainProfile } from './rain-profile';

interface RainStreak {
  active: boolean;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
  length: number;
  width: number;
  alpha: number;
  depth: number;
  life: number;
}

const MAX_STREAKS = 190;

const rainVertexShader = `
attribute vec2 aPosition;
attribute float aLength;
attribute float aWidth;
attribute float aAlpha;
attribute float aSlant;
attribute float aDepth;
varying vec2 vUv;
varying float vAlpha;
varying float vDepth;
void main() {
  vec2 center = vec2(aPosition.x * 2.0 - 1.0, 1.0 - aPosition.y * 2.0);
  vec2 offset = vec2(position.x * aWidth * 2.0 + position.y * aSlant * 2.0, position.y * aLength * 2.0);
  gl_Position = vec4(center + offset, 0.0, 1.0);
  vUv = uv;
  vAlpha = aAlpha;
  vDepth = aDepth;
}`;

const rainFragmentShader = `
precision highp float;
varying vec2 vUv;
varying float vAlpha;
varying float vDepth;
uniform float uIntensity;
void main() {
  float horizontal = 1.0 - smoothstep(0.05, 0.5, abs(vUv.x - 0.5));
  float head = smoothstep(0.0, 0.22, vUv.y);
  float tail = 1.0 - smoothstep(0.72, 1.0, vUv.y);
  float shimmer = mix(0.58, 1.0, vDepth);
  float alpha = horizontal * head * tail * vAlpha * uIntensity * shimmer;
  vec3 color = mix(vec3(0.54, 0.65, 0.78), vec3(0.9, 0.95, 1.0), vDepth);
  gl_FragColor = vec4(color, alpha);
}`;

export class EnvironmentRainSystem {
  readonly object: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly streaks: RainStreak[];
  private readonly positions = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS * 2), 2);
  private readonly lengths = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS), 1);
  private readonly widths = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS), 1);
  private readonly alphas = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS), 1);
  private readonly slants = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS), 1);
  private readonly depths = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS), 1);
  private profile: RainProfile;
  private intensity = 0;

  constructor(profile: RainProfile, private readonly collisionField: CollisionField) {
    this.profile = profile;
    this.streaks = Array.from({ length: MAX_STREAKS }, () => this.emptyStreak());
    const base = new THREE.PlaneGeometry(1, 1, 1, 1);
    this.geometry.index = base.index;
    this.geometry.setAttribute('position', base.getAttribute('position'));
    this.geometry.setAttribute('uv', base.getAttribute('uv'));
    base.dispose();
    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.lengths.setUsage(THREE.DynamicDrawUsage);
    this.widths.setUsage(THREE.DynamicDrawUsage);
    this.alphas.setUsage(THREE.DynamicDrawUsage);
    this.slants.setUsage(THREE.DynamicDrawUsage);
    this.depths.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aPosition', this.positions);
    this.geometry.setAttribute('aLength', this.lengths);
    this.geometry.setAttribute('aWidth', this.widths);
    this.geometry.setAttribute('aAlpha', this.alphas);
    this.geometry.setAttribute('aSlant', this.slants);
    this.geometry.setAttribute('aDepth', this.depths);
    this.geometry.instanceCount = MAX_STREAKS;
    this.material = new THREE.ShaderMaterial({
      vertexShader: rainVertexShader,
      fragmentShader: rainFragmentShader,
      uniforms: { uIntensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.object = new THREE.Mesh(this.geometry, this.material);
    this.object.frustumCulled = false;
  }

  setProfile(profile: RainProfile): void {
    this.profile = profile;
  }

  setIntensity(intensity: number): void {
    this.intensity = Math.max(0, Math.min(1, intensity));
    this.material.uniforms.uIntensity.value = this.intensity;
  }

  update(dt: number): void {
    const target = Math.round(this.profile.streakTarget * this.intensity);
    let active = this.streaks.reduce((count, streak) => count + Number(streak.active), 0);
    const spawnBudget = Math.min(18, Math.max(0, target - active));
    for (let index = 0; index < spawnBudget; index += 1) {
      const streak = this.streaks.find((candidate) => !candidate.active);
      if (!streak) break;
      this.spawn(streak, active < target * 0.72);
      active += 1;
    }

    for (const streak of this.streaks) {
      if (!streak.active) continue;
      streak.previousX = streak.x;
      streak.previousY = streak.y;
      streak.x += streak.vx * dt;
      streak.y += streak.vy * dt;
      streak.life -= dt;
      if (this.collisionField.resolve(streak, 0.08)) {
        streak.length *= 0.45;
        streak.alpha *= 0.72;
        streak.life = Math.min(streak.life, 0.14);
      }
      if (streak.y - streak.length > 1.08 || streak.x < -0.12 || streak.x > 1.12 || streak.life <= 0) streak.active = false;
    }
    this.writeAttributes();
  }

  get activeCount(): number {
    return this.streaks.reduce((count, streak) => count + Number(streak.active), 0);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }

  private emptyStreak(): RainStreak {
    return { active: false, x: 0, y: 0, previousX: 0, previousY: 0, vx: 0, vy: 0, length: 0, width: 0, alpha: 0, depth: 0, life: 0 };
  }

  private spawn(streak: RainStreak, distribute: boolean): void {
    const depth = 0.18 + Math.random() * 0.82;
    const x = Math.random();
    const y = distribute ? Math.random() * 0.9 : -0.08 - Math.random() * 0.15;
    Object.assign(streak, {
      active: true,
      x,
      y,
      previousX: x,
      previousY: y,
      vx: 0.025 + depth * 0.035,
      vy: 0.85 + depth * 1.15 + Math.random() * 0.38,
      length: 0.035 + depth * 0.11 + Math.random() * 0.035,
      width: 0.0008 + depth * 0.0022,
      alpha: 0.18 + depth * 0.48 + Math.random() * 0.18,
      depth,
      life: 1.2 + Math.random() * 1.15,
    });
  }

  private writeAttributes(): void {
    for (let index = 0; index < MAX_STREAKS; index += 1) {
      const streak = this.streaks[index];
      this.positions.setXY(index, streak.x, streak.y);
      this.lengths.setX(index, streak.active ? streak.length : 0);
      this.widths.setX(index, streak.active ? streak.width : 0);
      this.alphas.setX(index, streak.active ? streak.alpha : 0);
      this.slants.setX(index, streak.active ? streak.vx * 0.025 : 0);
      this.depths.setX(index, streak.depth);
    }
    this.positions.needsUpdate = this.lengths.needsUpdate = this.widths.needsUpdate = true;
    this.alphas.needsUpdate = this.slants.needsUpdate = this.depths.needsUpdate = true;
  }
}
