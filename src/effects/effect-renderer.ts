import * as THREE from 'three';
import type { ExpressionState } from '../config/experience-config';
import type { QualityPreset, QualityPresetId } from '../config/quality-presets';
import { qualityPresets } from '../config/quality-presets';
import { CollisionField } from '../physics/collision-field';
import type { NormalizedLandmark, SegmentationMaskData } from '../vision/vision-types';

interface Particle {
  active: boolean;
  kind: 'rain' | 'spark';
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

const vertexShader = `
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

const fragmentShader = `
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
  private particles: Particle[] = [];
  private preset: QualityPreset = qualityPresets.standard;
  private expression: ExpressionState = 'neutral';
  private frameId = 0;
  private lastFrameAt = 0;
  private rainAccumulator = 0;
  private lastBurstAt = 0;
  private fpsSamples: number[] = [];
  private statsHandler?: (stats: RenderStats) => void;
  private lastStatsAt = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.scene.add(this.points);
    this.allocate(this.preset.maxParticles);
    this.resize();
  }

  setExpression(state: ExpressionState): void {
    if (state === 'laugh' && this.expression !== 'laugh') this.spawnBurst(performance.now());
    this.expression = state;
  }

  setTracking(landmarks: NormalizedLandmark[], mask: SegmentationMaskData | undefined, timestamp: number): void {
    this.collisionField.update(landmarks, mask, timestamp);
  }

  setQuality(id: QualityPresetId): void {
    this.preset = qualityPresets[id];
    if (this.particles.length !== this.preset.maxParticles) this.allocate(this.preset.maxParticles);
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
      const dt = Math.min(0.033, frameDeltaMs / 1000);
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
  }

  dispose(): void {
    this.stop();
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.collisionField.clear();
  }

  private allocate(count: number): void {
    const existing = this.particles.filter((particle) => particle.active).slice(0, count);
    this.particles = existing;
    while (this.particles.length < count) this.particles.push(this.emptyParticle());
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count), 1));
  }

  private emptyParticle(): Particle {
    return { active: false, kind: 'spark', x: 0, y: 0, previousX: 0, previousY: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: new THREE.Color() };
  }

  private update(dt: number, now: number): void {
    if (this.expression === 'smile') {
      this.rainAccumulator += dt * this.preset.rainRate;
      while (this.rainAccumulator >= 1) {
        this.spawnRain();
        this.rainAccumulator -= 1;
      }
    }
    if (this.expression === 'laugh' && now - this.lastBurstAt >= 650) this.spawnBurst(now);

    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0 || particle.y > 1.15 || particle.x < -0.15 || particle.x > 1.15) {
        particle.active = false;
        continue;
      }
      particle.previousX = particle.x;
      particle.previousY = particle.y;
      if (particle.kind === 'spark') particle.vy += 0.52 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (this.collisionField.resolve(particle, particle.kind === 'rain' ? 0.22 : 0.58) && particle.kind === 'rain') {
        particle.life = Math.min(particle.life, 0.16);
        particle.size *= 1.45;
      }
    }
  }

  private render(now: number, frameDeltaMs: number): void {
    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.geometry.getAttribute('color') as THREE.BufferAttribute;
    const sizes = this.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alphas = this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    let active = 0;
    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      const alpha = particle.active ? Math.min(1, particle.life / Math.min(0.35, particle.maxLife)) : 0;
      positions.setXYZ(index, particle.x * 2 - 1, 1 - particle.y * 2, 0);
      colors.setXYZ(index, particle.color.r, particle.color.g, particle.color.b);
      sizes.setX(index, particle.active ? particle.size : 0);
      alphas.setX(index, alpha);
      if (particle.active) active += 1;
    }
    positions.needsUpdate = colors.needsUpdate = sizes.needsUpdate = alphas.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);

    this.fpsSamples.push(1000 / Math.max(frameDeltaMs, 1));
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    if (this.statsHandler && now - this.lastStatsAt > 500) {
      const fps = this.fpsSamples.reduce((sum, value) => sum + value, 0) / Math.max(1, this.fpsSamples.length);
      this.statsHandler({ fps, particles: active });
      this.lastStatsAt = now;
    }
  }

  private acquire(): Particle | undefined {
    return this.particles.find((particle) => !particle.active);
  }

  private spawnRain(): void {
    const particle = this.acquire();
    if (!particle) return;
    Object.assign(particle, {
      active: true,
      kind: 'rain' as const,
      x: Math.random(), y: -0.04, previousX: 0, previousY: -0.04,
      vx: 0.08 + Math.random() * 0.035, vy: 0.72 + Math.random() * 0.32,
      life: 1.55, maxLife: 1.55, size: 2.2 + Math.random() * 1.6,
    });
    particle.previousX = particle.x;
    particle.color.set(Math.random() > 0.5 ? '#b8d9ff' : '#e4ecff');
  }

  private spawnBurst(now: number): void {
    this.lastBurstAt = now;
    const originX = Math.random() > 0.5 ? 0.24 + Math.random() * 0.12 : 0.64 + Math.random() * 0.12;
    const originY = 0.25 + Math.random() * 0.32;
    const colors = ['#F45378', '#FFD36D', '#B9A6FF', '#E4ECFF'];
    for (let index = 0; index < this.preset.burstParticles; index += 1) {
      const particle = this.acquire();
      if (!particle) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.16 + Math.random() * 0.42;
      Object.assign(particle, {
        active: true,
        kind: 'spark' as const,
        x: originX, y: originY, previousX: originX, previousY: originY,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.9 + Math.random() * 0.8, maxLife: 1.7,
        size: 2.8 + Math.random() * 4.6,
      });
      particle.color.set(colors[index % colors.length]);
    }
  }
}
