import * as THREE from 'three';
import type { ExpressionState } from '../config/experience-config';
import type { QualityPreset, QualityPresetId } from '../config/quality-presets';
import { qualityPresets } from '../config/quality-presets';
import { CollisionField } from '../physics/collision-field';
import type { NormalizedLandmark, SegmentationMaskData } from '../vision/vision-types';
import { CameraCompositePass } from './rain/camera-composite-pass';
import { EnvironmentRainSystem } from './rain/environment-rain-system';
import { RainGlassPass } from './rain/rain-glass-pass';
import { RainIntensityController } from './rain/rain-glass-state';
import { getRainProfile, type RainProfile } from './rain/rain-profile';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

export interface RenderStats { fps: number; particles: number }

const sparkVertexShader = `
attribute float aSize;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
uniform float uPixelRatio;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  gl_Position = vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio;
}`;

const sparkFragmentShader = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
  gl_FragColor = vec4(vColor, alpha);
}`;

export class EffectRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly points: THREE.Points;
  private readonly collisionField = new CollisionField();
  private readonly cameraPass: CameraCompositePass;
  private readonly rainSystem: EnvironmentRainSystem;
  private readonly rainGlassPass: RainGlassPass;
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private readonly rainIntensity: RainIntensityController;
  private sparks: SparkParticle[] = [];
  private preset: QualityPreset = qualityPresets.standard;
  private rainProfile: RainProfile = getRainProfile('standard');
  private expression: ExpressionState = 'neutral';
  private frameId = 0;
  private lastFrameAt = 0;
  private lastBurstAt = 0;
  private fpsSamples: number[] = [];
  private statsHandler?: (stats: RenderStats) => void;
  private lastStatsAt = 0;

  constructor(private readonly canvas: HTMLCanvasElement, video: HTMLVideoElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x020305, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.cameraPass = new CameraCompositePass(video);
    this.rainIntensity = new RainIntensityController(this.rainProfile);
    this.rainSystem = new EnvironmentRainSystem(this.rainProfile, this.collisionField);
    this.rainGlassPass = new RainGlassPass(this.rainProfile);
    this.scene.add(this.rainSystem.object);

    this.material = new THREE.ShaderMaterial({
      vertexShader: sparkVertexShader,
      fragmentShader: sparkFragmentShader,
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.sceneTarget.texture.colorSpace = THREE.SRGBColorSpace;
    this.allocate(this.preset.maxParticles);
    this.resize();
  }

  setExpression(state: ExpressionState): void {
    if (state === 'laugh' && this.expression !== 'laugh') this.spawnBurst(performance.now());
    this.expression = state;
    this.rainIntensity.setActive(state === 'smile');
  }

  setTracking(landmarks: NormalizedLandmark[], mask: SegmentationMaskData | undefined, timestamp: number): void {
    this.collisionField.update(landmarks, mask, timestamp);
  }

  setQuality(id: QualityPresetId): void {
    this.preset = qualityPresets[id];
    this.rainProfile = getRainProfile(id);
    this.rainIntensity.setProfile(this.rainProfile);
    this.rainSystem.setProfile(this.rainProfile);
    this.rainGlassPass.setProfile(this.rainProfile);
    if (this.sparks.length !== this.preset.maxParticles) this.allocate(this.preset.maxParticles);
  }

  onStats(handler: (stats: RenderStats) => void): void {
    this.statsHandler = handler;
  }

  start(): void {
    if (this.frameId) return;
    this.lastFrameAt = performance.now();
    const frame = (now: number) => {
      this.frameId = requestAnimationFrame(frame);
      const frameDeltaMs = now - this.lastFrameAt;
      const dt = Math.min(0.033, frameDeltaMs / 1_000);
      this.lastFrameAt = now;
      this.update(dt, now);
      this.render(now, frameDeltaMs);
    };
    this.frameId = requestAnimationFrame(frame);
  }

  stop(): void {
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    const drawingSize = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.sceneTarget.setSize(Math.max(1, drawingSize.x), Math.max(1, drawingSize.y));
    this.cameraPass.resize(drawingSize.x, drawingSize.y);
    this.rainGlassPass.resize(drawingSize.x, drawingSize.y);
  }

  dispose(): void {
    this.stop();
    this.geometry.dispose();
    this.material.dispose();
    this.rainSystem.dispose();
    this.rainGlassPass.dispose();
    this.cameraPass.dispose();
    this.sceneTarget.dispose();
    this.renderer.dispose();
    this.collisionField.clear();
  }

  private allocate(count: number): void {
    const existing = this.sparks.filter((particle) => particle.active).slice(0, count);
    this.sparks = existing;
    while (this.sparks.length < count) this.sparks.push(this.emptySpark());
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count), 1));
  }

  private emptySpark(): SparkParticle {
    return { active: false, x: 0, y: 0, previousX: 0, previousY: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: new THREE.Color() };
  }

  private update(dt: number, now: number): void {
    this.rainIntensity.update(dt);
    this.rainSystem.setIntensity(this.rainIntensity.environmentIntensity);
    this.rainSystem.update(dt);
    this.rainGlassPass.setIntensity(this.rainIntensity.glassIntensity, this.rainIntensity.environmentIntensity);
    this.rainGlassPass.update(dt);
    if (this.expression === 'laugh' && now - this.lastBurstAt >= 650) this.spawnBurst(now);

    for (const particle of this.sparks) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0 || particle.y > 1.15 || particle.x < -0.15 || particle.x > 1.15) {
        particle.active = false;
        continue;
      }
      particle.previousX = particle.x;
      particle.previousY = particle.y;
      particle.vy += 0.52 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      this.collisionField.resolve(particle, 0.58);
    }
  }

  private render(now: number, frameDeltaMs: number): void {
    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.geometry.getAttribute('color') as THREE.BufferAttribute;
    const sizes = this.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alphas = this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    let activeSparks = 0;
    for (let index = 0; index < this.sparks.length; index += 1) {
      const particle = this.sparks[index];
      const alpha = particle.active ? Math.min(1, particle.life / Math.min(0.35, particle.maxLife)) : 0;
      positions.setXYZ(index, particle.x * 2 - 1, 1 - particle.y * 2, 0);
      colors.setXYZ(index, particle.color.r, particle.color.g, particle.color.b);
      sizes.setX(index, particle.active ? particle.size : 0);
      alphas.setX(index, alpha);
      if (particle.active) activeSparks += 1;
    }
    positions.needsUpdate = colors.needsUpdate = sizes.needsUpdate = alphas.needsUpdate = true;

    this.cameraPass.render(this.renderer, this.sceneTarget, now);
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = true;
    this.rainGlassPass.render(this.renderer, this.sceneTarget.texture, now);

    this.fpsSamples.push(1_000 / Math.max(frameDeltaMs, 1));
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    if (this.statsHandler && now - this.lastStatsAt > 500) {
      const fps = this.fpsSamples.reduce((sum, value) => sum + value, 0) / Math.max(1, this.fpsSamples.length);
      this.statsHandler({ fps, particles: activeSparks + this.rainSystem.activeCount });
      this.lastStatsAt = now;
    }
  }

  private acquireSpark(): SparkParticle | undefined {
    return this.sparks.find((particle) => !particle.active);
  }

  private spawnBurst(now: number): void {
    this.lastBurstAt = now;
    const originX = Math.random() > 0.5 ? 0.24 + Math.random() * 0.12 : 0.64 + Math.random() * 0.12;
    const originY = 0.25 + Math.random() * 0.32;
    const colors = ['#F45378', '#FFD36D', '#B9A6FF', '#E4ECFF'];
    for (let index = 0; index < this.preset.burstParticles; index += 1) {
      const particle = this.acquireSpark();
      if (!particle) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.16 + Math.random() * 0.42;
      Object.assign(particle, {
        active: true,
        x: originX,
        y: originY,
        previousX: originX,
        previousY: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.9 + Math.random() * 0.8,
        maxLife: 1.7,
        size: 2.8 + Math.random() * 4.6,
      });
      particle.color.set(colors[index % colors.length]);
    }
  }
}
