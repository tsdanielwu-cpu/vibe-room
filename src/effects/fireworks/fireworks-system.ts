import * as THREE from 'three';
import type { ExpressionState } from '../../config/experience-config';
import type { QualityPresetId } from '../../config/quality-presets';
import type { CollisionHit, MovingParticle } from '../../physics/collision-field';
import { CollisionField } from '../../physics/collision-field';
import type { SegmentationMaskData } from '../../vision/vision-types';
import {
  getFireworksProfile,
  getFireworkStyle,
  sampleRocketTarget,
  type FireworksProfile,
  type FireworkStyle,
  type RocketTarget,
} from './fireworks-profile';

type ParticleKind = 'rocket' | 'spark' | 'ember' | 'flash' | 'smoke';

interface FireworkParticle extends MovingParticle {
  active: boolean;
  kind: ParticleKind;
  style: FireworkStyle;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  targetY: number;
  collisionCooldown: number;
  splitGeneration: number;
  trailCount: number;
  trailLimit: number;
  trailOpacity: number;
  historyElapsed: number;
  color: THREE.Color;
  headColor: THREE.Color;
  historyX: Float32Array;
  historyY: Float32Array;
}

const MAX_TRAIL_POINTS = 32;
const ROCKET_WHITE = new THREE.Color('#FFF8ED');

interface SessionPalette { main: THREE.Color; core: THREE.Color; tip: THREE.Color; smoke: THREE.Color }
const SESSION_PALETTES: SessionPalette[] = [
  { main: new THREE.Color('#F25396'), core: new THREE.Color('#A99BFF'), tip: new THREE.Color('#8EFFE0'), smoke: new THREE.Color('#756A91') },
  { main: new THREE.Color('#FFB23F'), core: new THREE.Color('#FFF3C4'), tip: new THREE.Color('#FFF9E8'), smoke: new THREE.Color('#8A715A') },
  { main: new THREE.Color('#35BFF8'), core: new THREE.Color('#A8B8FF'), tip: new THREE.Color('#C8FFF5'), smoke: new THREE.Color('#5F718B') },
  { main: new THREE.Color('#FF405F'), core: new THREE.Color('#FFB1C2'), tip: new THREE.Color('#FFD7A8'), smoke: new THREE.Color('#825B68') },
];

const pointVertexShader = `
attribute float aSize;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform float uPixelRatio;
uniform float uSizeScale;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  vMaskUv = vec2(1.0 - (position.x + 1.0) * 0.5, (1.0 - position.y) * 0.5);
  gl_Position = vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * uSizeScale;
}`;

const pointFragmentShader = `
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform sampler2D uMask;
uniform float uHasMask;
uniform float uAlphaScale;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float core = smoothstep(0.48, 0.05, d);
  float glow = exp(-13.0 * d * d);
  float mask = texture2D(uMask, clamp(vMaskUv, 0.001, 0.999)).r;
  float occlusion = mix(1.0, 1.0 - smoothstep(0.42, 0.62, mask), uHasMask);
  float alpha = mix(core, glow, 0.58) * vAlpha * uAlphaScale * occlusion;
  gl_FragColor = vec4(vColor, alpha);
}`;

const trailVertexShader = `
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  vMaskUv = vec2(1.0 - (position.x + 1.0) * 0.5, (1.0 - position.y) * 0.5);
  gl_Position = vec4(position, 1.0);
}`;

const trailFragmentShader = `
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform sampler2D uMask;
uniform float uHasMask;
uniform float uAlphaScale;
void main() {
  float mask = texture2D(uMask, clamp(vMaskUv, 0.001, 0.999)).r;
  float occlusion = mix(1.0, 1.0 - smoothstep(0.42, 0.62, mask), uHasMask);
  gl_FragColor = vec4(vColor, vAlpha * uAlphaScale * occlusion);
}`;

const randomBetween = (min: number, max: number): number => min + Math.random() * (max - min);
const clipX = (x: number): number => x * 2 - 1;
const clipY = (y: number): number => 1 - y * 2;

export class FireworksSystem {
  readonly object = new THREE.Group();
  readonly glowObject = new THREE.Group();
  private readonly pointsGeometry = new THREE.BufferGeometry();
  private readonly trailsGeometry = new THREE.BufferGeometry();
  private readonly pointsMaterial: THREE.ShaderMaterial;
  private readonly trailsMaterial: THREE.ShaderMaterial;
  private readonly glowPointsMaterial: THREE.ShaderMaterial;
  private readonly glowTrailsMaterial: THREE.ShaderMaterial;
  private readonly points: THREE.Points;
  private readonly trails: THREE.LineSegments;
  private readonly glowPoints: THREE.Points;
  private readonly glowTrails: THREE.LineSegments;
  private maskTexture: THREE.DataTexture;
  private hasMask = 0;
  private particles: FireworkParticle[] = [];
  private profile: FireworksProfile;
  private expression: ExpressionState = 'neutral';
  private laughStartedAt = 0;
  private nextLaunchAt = Number.POSITIVE_INFINITY;
  private lastStyle: FireworkStyle = 'peony';
  private previousTarget?: RocketTarget;
  private paletteCursor = 0;
  private sessionPalette = SESSION_PALETTES[0];

  constructor(
    private readonly collisionField: CollisionField,
    quality: QualityPresetId = 'standard',
  ) {
    this.profile = getFireworksProfile(quality);
    this.maskTexture = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
    this.maskTexture.minFilter = THREE.LinearFilter;
    this.maskTexture.magFilter = THREE.LinearFilter;
    this.maskTexture.needsUpdate = true;
    const pointUniforms = (alphaScale: number, sizeScale: number) => ({
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uSizeScale: { value: sizeScale },
      uMask: { value: this.maskTexture },
      uHasMask: { value: this.hasMask },
      uAlphaScale: { value: alphaScale },
    });
    const trailUniforms = (alphaScale: number) => ({
      uMask: { value: this.maskTexture },
      uHasMask: { value: this.hasMask },
      uAlphaScale: { value: alphaScale },
    });
    this.pointsMaterial = new THREE.ShaderMaterial({
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
      uniforms: pointUniforms(1, 1),
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailsMaterial = new THREE.ShaderMaterial({
      vertexShader: trailVertexShader,
      fragmentShader: trailFragmentShader,
      uniforms: trailUniforms(1),
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.glowPointsMaterial = new THREE.ShaderMaterial({
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
      uniforms: pointUniforms(0.62, 2.4),
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.glowTrailsMaterial = new THREE.ShaderMaterial({
      vertexShader: trailVertexShader,
      fragmentShader: trailFragmentShader,
      uniforms: trailUniforms(0.5),
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.trails = new THREE.LineSegments(this.trailsGeometry, this.trailsMaterial);
    this.points = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
    this.glowTrails = new THREE.LineSegments(this.trailsGeometry, this.glowTrailsMaterial);
    this.glowPoints = new THREE.Points(this.pointsGeometry, this.glowPointsMaterial);
    this.trails.frustumCulled = false;
    this.points.frustumCulled = false;
    this.glowTrails.frustumCulled = false;
    this.glowPoints.frustumCulled = false;
    this.object.add(this.trails, this.points);
    this.glowObject.add(this.glowTrails, this.glowPoints);
    this.allocate(this.profile.maxParticles);
  }

  get activeCount(): number {
    return this.particles.reduce((count, particle) => count + Number(particle.active), 0);
  }

  get occlusionTexture(): THREE.Texture { return this.maskTexture; }
  get hasOcclusionMask(): boolean { return this.hasMask > 0.5; }

  setSegmentationMask(mask: SegmentationMaskData | undefined): void {
    if (!mask) {
      this.hasMask = 0;
      this.syncMaskUniforms();
      return;
    }
    const data = new Uint8Array(mask.values.length);
    for (let index = 0; index < mask.values.length; index += 1) data[index] = Math.round(Math.max(0, Math.min(1, mask.values[index])) * 255);
    if (this.maskTexture.image.width !== mask.width || this.maskTexture.image.height !== mask.height) {
      this.maskTexture.dispose();
      this.maskTexture = new THREE.DataTexture(data, mask.width, mask.height, THREE.RedFormat, THREE.UnsignedByteType);
      this.maskTexture.minFilter = THREE.LinearFilter;
      this.maskTexture.magFilter = THREE.LinearFilter;
    } else {
      this.maskTexture.image.data = data;
    }
    this.maskTexture.needsUpdate = true;
    this.hasMask = 1;
    this.syncMaskUniforms();
  }

  setExpression(state: ExpressionState, now = performance.now()): void {
    if (state === 'laugh' && this.expression !== 'laugh') {
      this.laughStartedAt = now;
      this.nextLaunchAt = now + randomBetween(80, 160);
      this.lastStyle = 'peony';
      this.previousTarget = undefined;
      this.sessionPalette = SESSION_PALETTES[this.paletteCursor % SESSION_PALETTES.length];
      this.paletteCursor += 1;
    }
    if (state !== 'laugh' && this.expression === 'laugh') this.nextLaunchAt = Number.POSITIVE_INFINITY;
    this.expression = state;
  }

  setQuality(id: QualityPresetId): void {
    const next = getFireworksProfile(id);
    const resize = next.maxParticles !== this.profile.maxParticles || next.trailPoints !== this.profile.trailPoints;
    this.profile = next;
    if (resize) this.allocate(next.maxParticles);
  }

  update(dt: number, now: number): void {
    this.updateLaunches(now);
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      particle.collisionCooldown = Math.max(0, particle.collisionCooldown - dt);
      if (particle.life <= 0 || particle.y > 1.45 || particle.x < -0.24 || particle.x > 1.24) {
        particle.active = false;
        continue;
      }

      particle.previousX = particle.x;
      particle.previousY = particle.y;
      if (particle.kind === 'flash') {
        continue;
      }

      const damping = Math.exp(-particle.drag * dt);
      particle.vx *= damping;
      particle.vy = particle.vy * damping + particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;

      if (particle.kind === 'rocket' && (particle.y <= particle.targetY || particle.vy >= 0)) {
        const { x, y, style } = particle;
        particle.active = false;
        const safePoint = this.collisionField.findSafeBurstPoint({ x, y });
        if (safePoint) this.spawnBurst(safePoint.x, safePoint.y, style);
        continue;
      }

      if ((particle.kind === 'spark' || particle.kind === 'ember') && particle.collisionCooldown <= 0) {
        const hit = this.collisionField.resolveSilhouette(particle, 0.5, 0.78, 0.32);
        if (hit) {
          particle.collisionCooldown = 0.1;
          if (particle.splitGeneration === 0) this.spawnCollisionSparks(particle, hit);
        }
      }
      this.recordHistory(particle, dt);
    }
    this.syncGeometry();
  }

  dispose(): void {
    this.pointsGeometry.dispose();
    this.trailsGeometry.dispose();
    this.pointsMaterial.dispose();
    this.trailsMaterial.dispose();
    this.glowPointsMaterial.dispose();
    this.glowTrailsMaterial.dispose();
    this.maskTexture.dispose();
    this.object.clear();
    this.glowObject.clear();
  }

  private updateLaunches(now: number): void {
    if (this.expression !== 'laugh') return;
    const style = getFireworkStyle(now - this.laughStartedAt);
    if (style !== this.lastStyle) {
      this.lastStyle = style;
      this.launchGroup(style);
      this.nextLaunchAt = now + randomBetween(720, 900);
      return;
    }
    if (now < this.nextLaunchAt) return;
    this.launchGroup(style);
    this.nextLaunchAt = now + (style === 'peony' ? randomBetween(450, 650) : randomBetween(720, 900));
  }

  private launchGroup(style: FireworkStyle): void {
    const count = style === 'willow' ? this.profile.willowLaunches : 1;
    for (let index = 0; index < count; index += 1) {
      const target = this.sampleSafeRocketTarget();
      if (!target) continue;
      this.previousTarget = target;
      this.spawnRocket(style, target);
    }
  }

  private sampleSafeRocketTarget(): RocketTarget | null {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const target = sampleRocketTarget(Math.random, this.previousTarget);
      const start = { x: target.x, y: 1.06 };
      if (this.collisionField.isBurstPointSafe({ x: target.x, y: target.apexY }) && this.collisionField.isCorridorSafe(start, { x: target.x, y: target.apexY })) return target;
    }
    const preferred = this.previousTarget
      ? { x: this.previousTarget.x, y: this.previousTarget.apexY }
      : { x: Math.random() < 0.5 ? 0.12 : 0.88, y: 0.22 };
    const fallback = this.collisionField.findSafeBurstPoint(preferred);
    if (!fallback || !this.collisionField.isCorridorSafe({ x: fallback.x, y: 1.06 }, fallback, 0.018)) return null;
    return { x: fallback.x, apexY: fallback.y };
  }

  private spawnRocket(style: FireworkStyle, target: RocketTarget): void {
    const particle = this.acquire();
    if (!particle) return;
    const startX = target.x;
    const startY = 1.06;
    const flightTime = randomBetween(0.62, 0.82);
    const distance = startY - target.apexY;
    const gravity = (2 * distance) / (flightTime * flightTime);
    this.activate(particle, {
      kind: 'rocket',
      style,
      x: startX,
      y: startY,
      vx: randomBetween(-0.025, 0.025),
      vy: -gravity * flightTime,
      life: flightTime + 0.3,
      size: randomBetween(6.2, 8.4),
      gravity,
      drag: 0.015,
      targetY: target.apexY,
      trailLimit: this.profile.trailPoints,
      trailOpacity: 1,
      splitGeneration: 1,
      color: ROCKET_WHITE,
      headColor: ROCKET_WHITE,
    });
  }

  private spawnBurst(x: number, y: number, style: FireworkStyle): void {
    this.spawnFlash(x, y, style);
    this.spawnSmoke(x, y, style);
    const sparkCount = style === 'peony' ? this.profile.peonySparks : this.profile.willowSparks;
    const palette = this.sessionPalette;
    const petals = style === 'peony' ? 42 : 54;
    for (let index = 0; index < sparkCount; index += 1) {
      const particle = this.acquire();
      if (!particle) break;
      const angle = style === 'peony'
        ? ((index % petals) / petals) * Math.PI * 2 + randomBetween(-0.085, 0.085)
        : Math.random() * Math.PI * 2;
      const speed = style === 'peony'
        ? randomBetween(0.18, 0.5) * randomBetween(0.86, 1.12)
        : randomBetween(0.13, 0.34);
      const trailColor = palette.main.clone().offsetHSL(
        randomBetween(-0.018, 0.018),
        randomBetween(-0.04, 0.04),
        randomBetween(-0.07, 0.1),
      );
      this.activate(particle, {
        kind: 'spark',
        style,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: style === 'peony' ? randomBetween(3.5, 4.8) : randomBetween(5, 7),
        size: style === 'peony' ? randomBetween(2, 3.8) : randomBetween(1.8, 3.4),
        gravity: style === 'peony' ? randomBetween(0.09, 0.16) : randomBetween(0.12, 0.2),
        drag: style === 'peony' ? 0.32 : 0.28,
        targetY: 0,
        trailLimit: style === 'peony' ? Math.min(28, this.profile.trailPoints) : this.profile.trailPoints,
        trailOpacity: style === 'peony' ? 0.9 : 0.82,
        splitGeneration: 0,
        color: trailColor,
        headColor: palette.tip,
      });
    }
  }

  private spawnFlash(x: number, y: number, style: FireworkStyle): void {
    const particle = this.acquire();
    if (!particle) return;
    this.activate(particle, {
      kind: 'flash',
      style,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.16,
      size: style === 'peony' ? 38 : 32,
      gravity: 0,
      drag: 0,
      targetY: 0,
      trailLimit: 1,
      trailOpacity: 0,
      splitGeneration: 1,
      color: this.sessionPalette.core,
      headColor: ROCKET_WHITE,
    });
  }

  private spawnSmoke(x: number, y: number, style: FireworkStyle): void {
    for (let index = 0; index < this.profile.smokePuffs; index += 1) {
      const particle = this.acquire();
      if (!particle) return;
      const smokeColor = this.sessionPalette.smoke;
      this.activate(particle, {
        kind: 'smoke',
        style,
        x: x + randomBetween(-0.018, 0.018),
        y: y + randomBetween(-0.014, 0.014),
        vx: randomBetween(-0.018, 0.018),
        vy: randomBetween(-0.025, -0.008),
        life: randomBetween(0.65, 1.2),
        size: randomBetween(18, 36),
        gravity: -0.006,
        drag: 0.8,
        targetY: 0,
        trailLimit: 1,
        trailOpacity: 0,
        splitGeneration: 1,
        color: smokeColor,
        headColor: smokeColor,
      });
    }
  }

  private spawnCollisionSparks(source: FireworkParticle, hit: CollisionHit): void {
    const count = Math.floor(randomBetween(this.profile.collisionSplitMin, this.profile.collisionSplitMax + 1));
    const baseAngle = Math.atan2(source.vy, source.vx);
    for (let index = 0; index < count; index += 1) {
      const particle = this.acquire();
      if (!particle) return;
      const angle = baseAngle + randomBetween(-0.6, 0.6);
      const speed = randomBetween(0.12, 0.3);
      this.activate(particle, {
        kind: 'ember',
        style: source.style,
        x: hit.point.x + hit.normal.x * 0.003,
        y: hit.point.y + hit.normal.y * 0.003,
        vx: Math.cos(angle) * speed + hit.bodyVelocity.x * 0.18,
        vy: Math.sin(angle) * speed + hit.bodyVelocity.y * 0.18,
        life: randomBetween(0.38, 0.78),
        size: randomBetween(1.8, 3.4),
        gravity: 0.48,
        drag: 0.24,
        targetY: 0,
        trailLimit: Math.min(4, this.profile.trailPoints),
        trailOpacity: 0.74,
        splitGeneration: 1,
        color: source.color,
        headColor: source.headColor,
      });
      particle.collisionCooldown = 0.1;
    }
  }

  private activate(
    particle: FireworkParticle,
    values: Omit<Partial<FireworkParticle>, 'active' | 'previousX' | 'previousY' | 'maxLife' | 'trailCount' | 'collisionCooldown'> & {
      kind: ParticleKind;
      style: FireworkStyle;
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      size: number;
      gravity: number;
      drag: number;
      targetY: number;
      trailLimit: number;
      trailOpacity: number;
      splitGeneration: number;
      color: THREE.Color;
      headColor: THREE.Color;
    },
  ): void {
    particle.active = true;
    particle.kind = values.kind;
    particle.style = values.style;
    particle.x = particle.previousX = values.x;
    particle.y = particle.previousY = values.y;
    particle.vx = values.vx;
    particle.vy = values.vy;
    particle.life = particle.maxLife = values.life;
    particle.size = values.size;
    particle.gravity = values.gravity;
    particle.drag = values.drag;
    particle.targetY = values.targetY;
    particle.collisionCooldown = 0;
    particle.splitGeneration = values.splitGeneration;
    particle.trailCount = values.trailLimit > 1 ? 1 : 0;
    particle.trailLimit = Math.max(1, Math.min(MAX_TRAIL_POINTS, values.trailLimit));
    particle.trailOpacity = values.trailOpacity;
    particle.historyElapsed = 0;
    particle.color.copy(values.color);
    particle.headColor.copy(values.headColor);
    particle.historyX[0] = values.x;
    particle.historyY[0] = values.y;
  }

  private recordHistory(particle: FireworkParticle, dt: number): void {
    if (particle.trailLimit <= 1) return;
    particle.historyElapsed += dt;
    if (particle.trailCount > 1 && particle.historyElapsed < 1 / 60) return;
    particle.historyElapsed %= 1 / 60;
    const count = Math.min(particle.trailCount + 1, particle.trailLimit);
    for (let index = count - 1; index > 0; index -= 1) {
      particle.historyX[index] = particle.historyX[index - 1];
      particle.historyY[index] = particle.historyY[index - 1];
    }
    particle.historyX[0] = particle.x;
    particle.historyY[0] = particle.y;
    particle.trailCount = count;
  }

  private acquire(): FireworkParticle | undefined {
    return this.particles.find((particle) => !particle.active);
  }

  private emptyParticle(): FireworkParticle {
    return {
      active: false,
      kind: 'spark',
      style: 'peony',
      x: 0,
      y: 0,
      previousX: 0,
      previousY: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 1,
      gravity: 0,
      drag: 0,
      targetY: 0,
      collisionCooldown: 0,
      splitGeneration: 0,
      trailCount: 0,
      trailLimit: 1,
      trailOpacity: 0,
      historyElapsed: 0,
      color: new THREE.Color(),
      headColor: new THREE.Color(),
      historyX: new Float32Array(MAX_TRAIL_POINTS),
      historyY: new Float32Array(MAX_TRAIL_POINTS),
    };
  }

  private allocate(count: number): void {
    const active = this.particles.filter((particle) => particle.active).slice(0, count);
    this.particles = active;
    while (this.particles.length < count) this.particles.push(this.emptyParticle());

    this.pointsGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.pointsGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.pointsGeometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    this.pointsGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));

    const trailVertices = count * (MAX_TRAIL_POINTS - 1) * 2;
    this.trailsGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailVertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.trailsGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(trailVertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.trailsGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(trailVertices), 1).setUsage(THREE.DynamicDrawUsage));
    this.trailsGeometry.setDrawRange(0, 0);
  }

  private syncMaskUniforms(): void {
    for (const material of [this.pointsMaterial, this.trailsMaterial, this.glowPointsMaterial, this.glowTrailsMaterial]) {
      material.uniforms.uMask.value = this.maskTexture;
      material.uniforms.uHasMask.value = this.hasMask;
    }
  }

  private syncGeometry(): void {
    const positions = this.pointsGeometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.pointsGeometry.getAttribute('color') as THREE.BufferAttribute;
    const sizes = this.pointsGeometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alphas = this.pointsGeometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    const trailPositions = this.trailsGeometry.getAttribute('position') as THREE.BufferAttribute;
    const trailColors = this.trailsGeometry.getAttribute('color') as THREE.BufferAttribute;
    const trailAlphas = this.trailsGeometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    let trailVertex = 0;

    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      const fade = particle.active ? Math.min(1, particle.life / Math.min(0.4, particle.maxLife)) : 0;
      const kindAlpha = particle.kind === 'smoke' ? 0.14 : particle.kind === 'flash' ? 0.92 : 1;
      positions.setXYZ(index, clipX(particle.x), clipY(particle.y), 0);
      colors.setXYZ(index, particle.headColor.r, particle.headColor.g, particle.headColor.b);
      sizes.setX(index, particle.active ? particle.size : 0);
      alphas.setX(index, fade * kindAlpha);

      if (!particle.active || particle.trailCount < 2 || particle.trailOpacity <= 0) continue;
      for (let segment = 0; segment < particle.trailCount - 1; segment += 1) {
        const first = trailVertex++;
        const second = trailVertex++;
        const startFade = Math.pow(1 - segment / particle.trailCount, 1.25) * fade * particle.trailOpacity;
        const endFade = Math.pow(1 - (segment + 1) / particle.trailCount, 1.25) * fade * particle.trailOpacity;
        trailPositions.setXYZ(first, clipX(particle.historyX[segment]), clipY(particle.historyY[segment]), 0);
        trailPositions.setXYZ(second, clipX(particle.historyX[segment + 1]), clipY(particle.historyY[segment + 1]), 0);
        trailColors.setXYZ(first, particle.color.r, particle.color.g, particle.color.b);
        trailColors.setXYZ(second, particle.color.r, particle.color.g, particle.color.b);
        trailAlphas.setX(first, startFade);
        trailAlphas.setX(second, endFade);
      }
    }

    positions.needsUpdate = colors.needsUpdate = sizes.needsUpdate = alphas.needsUpdate = true;
    trailPositions.needsUpdate = trailColors.needsUpdate = trailAlphas.needsUpdate = true;
    this.trailsGeometry.setDrawRange(0, trailVertex);
  }
}
