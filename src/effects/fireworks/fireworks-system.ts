import * as THREE from 'three';
import type { ExpressionState } from '../../config/experience-config';
import type { QualityPresetId } from '../../config/quality-presets';
import type { MovingParticle } from '../../physics/collision-field';
import { CollisionField } from '../../physics/collision-field';
import type { SegmentationMaskData } from '../../vision/vision-types';
import { FireworkDirector, type FireworkPaletteId } from './firework-director';
import { FireworkSimulator, type SimulatedParticleKind } from './firework-simulator';
import { getFireworksProfile, type FireworksProfile, type FireworksRuntime, type FireworkStyle, type RocketTarget } from './fireworks-profile';
import { LottieBurstSystem } from './lottie/lottie-burst-system';
import { writeRibbonTrail, type RibbonTrailBuffers, type RibbonTrailInput } from './ribbon-trail-geometry';
import { createRibbonTrailMaterial, setRibbonTrailMask } from './ribbon-trail-material';
import { generateSphericalBurst } from './spherical-burst-generator';

type ParticleKind = SimulatedParticleKind;

interface FireworkParticle extends MovingParticle {
  active: boolean;
  kind: ParticleKind;
  style: FireworkStyle;
  paletteId: FireworkPaletteId;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  targetY: number;
  collisionCooldown: number;
  impactGlow: number;
  trailCount: number;
  trailLimit: number;
  trailOpacity: number;
  historyElapsed: number;
  color: THREE.Color;
  headColor: THREE.Color;
  historyX: Float32Array;
  historyY: Float32Array;
}

const MAX_TRAIL_POINTS = 18;
const ROCKET_WHITE = new THREE.Color('#FFF8ED');
const EMPTY_TRAIL_HISTORY = new Float32Array(0);

interface SessionPalette { shades: THREE.Color[]; smoke: THREE.Color }
const SESSION_PALETTES: Record<FireworkPaletteId, SessionPalette> = {
  rose: { shades: ['#FF3F86', '#F45F9F', '#D45BDB', '#FFD0E1'].map((value) => new THREE.Color(value)), smoke: new THREE.Color('#75506A') },
  lake: { shades: ['#2DBCF5', '#5CCBFF', '#63A9FF', '#D3F5FF'].map((value) => new THREE.Color(value)), smoke: new THREE.Color('#4E6980') },
  gold: { shades: ['#FF9B24', '#FFB83D', '#FFD36A', '#FFF1C2'].map((value) => new THREE.Color(value)), smoke: new THREE.Color('#7A5D3D') },
  jade: { shades: ['#27D79A', '#45E6B4', '#7CF5CF', '#D1FFF1'].map((value) => new THREE.Color(value)), smoke: new THREE.Color('#456F64') },
};

const pointVertexShader = `
attribute float aSize;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform float uPixelRatio;
uniform float uSizeScale;
uniform float uMirrorMask;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  vec2 screenUv = vec2((position.x + 1.0) * 0.5, (1.0 - position.y) * 0.5);
  vMaskUv = vec2(mix(screenUv.x, 1.0 - screenUv.x, uMirrorMask), screenUv.y);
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
  private readonly trails: THREE.Mesh;
  private readonly glowPoints: THREE.Points;
  private readonly glowTrails: THREE.Mesh;
  private maskTexture: THREE.DataTexture;
  private hasMask = 0;
  private mirrored = true;
  private particles: FireworkParticle[] = [];
  private profile: FireworksProfile;
  private readonly director: FireworkDirector;
  private readonly simulator: FireworkSimulator;
  private readonly lottieBursts: LottieBurstSystem;
  private trailBuffers: RibbonTrailBuffers = {
    positions: EMPTY_TRAIL_HISTORY,
    colors: EMPTY_TRAIL_HISTORY,
    alphas: EMPTY_TRAIL_HISTORY,
  };
  private readonly trailInput: RibbonTrailInput = {
    historyX: EMPTY_TRAIL_HISTORY,
    historyY: EMPTY_TRAIL_HISTORY,
    count: 0,
    widthCss: 0,
    cssWidth: 1,
    cssHeight: 1,
    color: ROCKET_WHITE,
    alpha: 0,
  };
  private cssWidth = 1;
  private cssHeight = 1;

  constructor(
    private readonly collisionField: CollisionField,
    quality: QualityPresetId = 'standard',
    private readonly runtime: FireworksRuntime = 'desktop',
  ) {
    this.profile = getFireworksProfile(quality, runtime);
    this.director = new FireworkDirector(collisionField);
    this.simulator = new FireworkSimulator(collisionField);
    this.maskTexture = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
    this.maskTexture.minFilter = THREE.LinearFilter;
    this.maskTexture.magFilter = THREE.LinearFilter;
    this.maskTexture.needsUpdate = true;
    this.lottieBursts = new LottieBurstSystem(this.maskTexture, quality);
    const pointUniforms = (alphaScale: number, sizeScale: number) => ({
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uSizeScale: { value: sizeScale },
      uMask: { value: this.maskTexture },
      uHasMask: { value: this.hasMask },
      uMirrorMask: { value: 1 },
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
    this.trailsMaterial = createRibbonTrailMaterial(this.maskTexture, 1);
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
    this.glowTrailsMaterial = createRibbonTrailMaterial(this.maskTexture, 0.52);
    this.trails = new THREE.Mesh(this.trailsGeometry, this.trailsMaterial);
    this.points = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
    this.glowTrails = new THREE.Mesh(this.trailsGeometry, this.glowTrailsMaterial);
    this.glowPoints = new THREE.Points(this.pointsGeometry, this.glowPointsMaterial);
    this.trails.frustumCulled = false;
    this.points.frustumCulled = false;
    this.glowTrails.frustumCulled = false;
    this.glowPoints.frustumCulled = false;
    this.trails.renderOrder = 2;
    this.points.renderOrder = 2;
    this.object.add(this.trails, this.points);
    this.glowObject.add(this.glowTrails, this.glowPoints);
    this.allocate(this.profile.maxParticles);
  }

  get activeCount(): number {
    return this.particles.reduce((count, particle) => count + Number(particle.active), 0);
  }

  get activeLottieCount(): number { return this.lottieBursts.activeCount; }
  get lottieObject(): THREE.Object3D { return this.lottieBursts.object; }
  get occlusionTexture(): THREE.Texture { return this.maskTexture; }
  get hasOcclusionMask(): boolean { return this.hasMask > 0.5; }

  setSegmentationMask(mask: SegmentationMaskData | undefined): void {
    if (!mask) {
      if (this.hasMask === 0) return;
      this.hasMask = 0;
      this.syncMaskUniforms();
      return;
    }
    const dimensionsMatch = this.maskTexture.image.width === mask.width && this.maskTexture.image.height === mask.height;
    const currentData = this.maskTexture.image.data;
    const data = dimensionsMatch && currentData instanceof Uint8Array && currentData.length === mask.values.length
      ? currentData
      : new Uint8Array(mask.values.length);
    for (let index = 0; index < mask.values.length; index += 1) data[index] = Math.round(Math.max(0, Math.min(1, mask.values[index])) * 255);
    if (!dimensionsMatch) {
      this.maskTexture.dispose();
      this.maskTexture = new THREE.DataTexture(data, mask.width, mask.height, THREE.RedFormat, THREE.UnsignedByteType);
      this.maskTexture.minFilter = THREE.LinearFilter;
      this.maskTexture.magFilter = THREE.LinearFilter;
    } else {
      this.maskTexture.image.data = data;
    }
    this.maskTexture.needsUpdate = true;
    const maskStateChanged = this.hasMask === 0;
    this.hasMask = 1;
    if (!dimensionsMatch || maskStateChanged) this.syncMaskUniforms();
  }

  setExpression(state: ExpressionState, now = performance.now()): void {
    this.director.setExpression(state, now);
  }

  setQuality(id: QualityPresetId): void {
    const next = getFireworksProfile(id, this.runtime);
    const resize = next.maxParticles !== this.profile.maxParticles || next.trailPoints !== this.profile.trailPoints;
    this.profile = next;
    if (resize) this.allocate(next.maxParticles);
    this.lottieBursts.setQuality(id);
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
    const mirrorValue = mirrored ? 1 : 0;
    this.pointsMaterial.uniforms.uMirrorMask.value = mirrorValue;
    this.glowPointsMaterial.uniforms.uMirrorMask.value = mirrorValue;
    setRibbonTrailMask(this.trailsMaterial, this.maskTexture, this.hasMask > 0.5, mirrored);
    setRibbonTrailMask(this.glowTrailsMaterial, this.maskTexture, this.hasMask > 0.5, mirrored);
    this.lottieBursts.setMirrored(mirrored);
  }

  resize(width: number, height: number, dpr = Math.min(window.devicePixelRatio, 2)): void {
    this.cssWidth = Math.max(1, Number.isFinite(width) ? width : 1);
    this.cssHeight = Math.max(1, Number.isFinite(height) ? height : 1);
    const safeDpr = Math.max(1, Math.min(2, Number.isFinite(dpr) ? dpr : 1));
    this.lottieBursts.setViewport(this.cssWidth, this.cssHeight, safeDpr);
    this.pointsMaterial.uniforms.uPixelRatio.value = safeDpr;
    this.glowPointsMaterial.uniforms.uPixelRatio.value = safeDpr;
  }

  update(dt: number, now: number): void {
    this.updateLaunches(now);
    this.lottieBursts.update(now);
    for (const particle of this.particles) {
      if (!particle.active) continue;
      const result = this.simulator.step(particle, dt, now);
      if (result === 'expired') continue;
      if (result === 'burst') {
        const { x, y, style, paletteId } = particle;
        particle.active = false;
        const safePoint = this.collisionField.findSafeBurstPoint({ x, y });
        if (safePoint) this.spawnBurst(safePoint.x, safePoint.y, style, paletteId, now);
        continue;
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
    this.lottieBursts.dispose();
    this.maskTexture.dispose();
    this.object.clear();
    this.glowObject.clear();
  }

  private updateLaunches(now: number): void {
    const inFlightRockets = this.particles.reduce(
      (count, particle) => count + Number(particle.active && particle.kind === 'rocket'),
      0,
    );
    const canReserveLottie = this.lottieBursts.activeCount + inFlightRockets < this.lottieBursts.maxInstances;
    for (const command of this.director.update(now, canReserveLottie)) {
      this.spawnRocket(command.style, command.target, command.paletteId);
    }
  }

  private spawnRocket(style: FireworkStyle, target: RocketTarget, paletteId: FireworkPaletteId): void {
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
      paletteId,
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
      color: ROCKET_WHITE,
      headColor: ROCKET_WHITE,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    style: FireworkStyle,
    paletteId: FireworkPaletteId,
    now: number,
  ): void {
    this.lottieBursts.spawn({ x, y, paletteId, startedAt: now });
    const palette = SESSION_PALETTES[paletteId];
    this.spawnSmoke(x, y, style, paletteId);
    const seeds = generateSphericalBurst(this.profile);
    for (const seed of seeds) {
      const particle = this.acquire();
      if (!particle) break;
      const headColor = palette.shades[seed.shadeIndex] ?? palette.shades[0];
      const trailColor = headColor.clone().offsetHSL(0, -0.03, seed.layer === 'ember' ? -0.1 : -0.04);
      this.activate(particle, {
        kind: seed.layer,
        style,
        paletteId,
        x,
        y,
        vx: seed.vx,
        vy: seed.vy,
        life: seed.life,
        size: seed.size,
        gravity: seed.gravity,
        drag: seed.drag,
        targetY: 0,
        trailLimit: seed.trailLimit,
        trailOpacity: seed.trailOpacity,
        color: trailColor,
        headColor,
      });
    }
  }

  private spawnSmoke(x: number, y: number, style: FireworkStyle, paletteId: FireworkPaletteId): void {
    const palette = SESSION_PALETTES[paletteId];
    for (let index = 0; index < this.profile.smokePuffs; index += 1) {
      const particle = this.acquire();
      if (!particle) return;
      const smokeColor = palette.smoke;
      this.activate(particle, {
        kind: 'smoke',
        style,
        paletteId,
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
        color: smokeColor,
        headColor: smokeColor,
      });
    }
  }

  private activate(
    particle: FireworkParticle,
    values: Omit<Partial<FireworkParticle>, 'active' | 'previousX' | 'previousY' | 'maxLife' | 'trailCount' | 'collisionCooldown'> & {
      kind: ParticleKind;
      style: FireworkStyle;
      paletteId: FireworkPaletteId;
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
      color: THREE.Color;
      headColor: THREE.Color;
    },
  ): void {
    particle.active = true;
    particle.kind = values.kind;
    particle.style = values.style;
    particle.paletteId = values.paletteId;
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
    particle.impactGlow = 0;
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
      kind: 'shell',
      style: 'spherical',
      paletteId: 'rose',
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
      impactGlow: 0,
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

    const trailVertices = count * (MAX_TRAIL_POINTS - 1) * 6;
    this.trailsGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailVertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.trailsGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(trailVertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.trailsGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(trailVertices), 1).setUsage(THREE.DynamicDrawUsage));
    this.trailBuffers = {
      positions: this.trailsGeometry.getAttribute('position').array as Float32Array,
      colors: this.trailsGeometry.getAttribute('color').array as Float32Array,
      alphas: this.trailsGeometry.getAttribute('aAlpha').array as Float32Array,
    };
    this.trailsGeometry.setDrawRange(0, 0);
  }

  private syncMaskUniforms(): void {
    for (const material of [this.pointsMaterial, this.glowPointsMaterial]) {
      material.uniforms.uMask.value = this.maskTexture;
      material.uniforms.uHasMask.value = this.hasMask;
    }
    setRibbonTrailMask(this.trailsMaterial, this.maskTexture, this.hasMask > 0.5, this.mirrored);
    setRibbonTrailMask(this.glowTrailsMaterial, this.maskTexture, this.hasMask > 0.5, this.mirrored);
    this.lottieBursts.setMaskTexture(this.maskTexture, this.hasMask > 0.5);
    this.lottieBursts.setMirrored(this.mirrored);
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
      const kindAlpha = particle.kind === 'rocket'
        ? 1
        : particle.kind === 'flash'
          ? 0.72
          : particle.kind === 'shell'
            ? 0.62
            : particle.kind === 'ember'
              ? 0.46
              : 0.08;
      const collisionBrightness = 1 + particle.impactGlow * 0.35;
      const collisionWidth = 1 + particle.impactGlow * 0.2;
      positions.setXYZ(index, clipX(particle.x), clipY(particle.y), 0);
      colors.setXYZ(index, particle.headColor.r, particle.headColor.g, particle.headColor.b);
      sizes.setX(index, particle.active ? particle.size * collisionWidth : 0);
      alphas.setX(index, Math.min(1, fade * kindAlpha * collisionBrightness));

      if (!particle.active || particle.trailCount < 2 || particle.trailOpacity <= 0) continue;
      this.trailInput.historyX = particle.historyX;
      this.trailInput.historyY = particle.historyY;
      this.trailInput.count = particle.trailCount;
      this.trailInput.widthCss = particle.size * collisionWidth;
      this.trailInput.cssWidth = this.cssWidth;
      this.trailInput.cssHeight = this.cssHeight;
      this.trailInput.color = particle.color;
      this.trailInput.alpha = Math.min(1, fade * particle.trailOpacity * collisionBrightness);
      trailVertex += writeRibbonTrail(this.trailInput, this.trailBuffers, trailVertex);
    }

    const markRange = (attribute: THREE.BufferAttribute, componentCount: number): void => {
      attribute.clearUpdateRanges();
      if (componentCount > 0) attribute.addUpdateRange(0, componentCount);
      attribute.needsUpdate = true;
    };
    markRange(positions, this.particles.length * 3);
    markRange(colors, this.particles.length * 3);
    markRange(sizes, this.particles.length);
    markRange(alphas, this.particles.length);
    markRange(trailPositions, trailVertex * 3);
    markRange(trailColors, trailVertex * 3);
    markRange(trailAlphas, trailVertex);
    this.trailsGeometry.setDrawRange(0, trailVertex);
  }
}
