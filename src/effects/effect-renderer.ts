import * as THREE from 'three';
import type { ExpressionState } from '../config/experience-config';
import type { QualityPresetId } from '../config/quality-presets';
import { CollisionField } from '../physics/collision-field';
import type { NormalizedLandmark, SegmentationMaskData } from '../vision/vision-types';
import { FireworksSystem } from './fireworks/fireworks-system';
import { FireworkGlowPass } from './fireworks/firework-glow-pass';
import { CameraCompositePass } from './rain/camera-composite-pass';
import { EnvironmentRainSystem } from './rain/environment-rain-system';
import { RainGlassPass } from './rain/rain-glass-pass';
import { RainIntensityController } from './rain/rain-glass-state';
import { getRainProfile, type RainProfile } from './rain/rain-profile';

export interface RenderStats { fps: number; particles: number }

export class EffectRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly collisionField = new CollisionField();
  private readonly fireworksSystem: FireworksSystem;
  private readonly fireworkGlowPass: FireworkGlowPass;
  private readonly cameraPass: CameraCompositePass;
  private readonly rainSystem: EnvironmentRainSystem;
  private readonly rainGlassPass: RainGlassPass;
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private readonly rainIntensity: RainIntensityController;
  private rainProfile: RainProfile = getRainProfile('standard');
  private expression: ExpressionState = 'neutral';
  private frameId = 0;
  private lastFrameAt = 0;
  private fpsSamples: number[] = [];
  private statsHandler?: (stats: RenderStats) => void;
  private lastStatsAt = 0;

  constructor(private readonly canvas: HTMLCanvasElement, video: HTMLVideoElement, mobileLike = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x020305, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.cameraPass = new CameraCompositePass(video);
    this.rainIntensity = new RainIntensityController(this.rainProfile);
    this.rainSystem = new EnvironmentRainSystem(this.rainProfile, this.collisionField);
    this.rainGlassPass = new RainGlassPass(this.rainProfile);
    this.fireworksSystem = new FireworksSystem(this.collisionField, 'standard', mobileLike ? 'mobile' : 'desktop');
    this.fireworkGlowPass = new FireworkGlowPass(this.fireworksSystem.glowObject);
    this.scene.add(this.rainSystem.object);
    this.scene.add(this.fireworksSystem.lottieObject);
    this.scene.add(this.fireworksSystem.object);
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.sceneTarget.texture.colorSpace = THREE.SRGBColorSpace;
    this.resize();
  }

  setExpression(state: ExpressionState): void {
    this.fireworksSystem.setExpression(state);
    this.expression = state;
    this.rainIntensity.setActive(state === 'smile');
  }

  setMirrored(mirrored: boolean): void {
    this.cameraPass.setMirrored(mirrored);
    this.collisionField.setMirrored(mirrored);
    this.fireworksSystem.setMirrored(mirrored);
    this.fireworkGlowPass.setMirrored(mirrored);
  }

  setTracking(
    landmarks: NormalizedLandmark[],
    mask: SegmentationMaskData | undefined,
    timestamp: number,
    faceLandmarks: NormalizedLandmark[] = [],
  ): void {
    this.collisionField.update(landmarks, mask, timestamp, faceLandmarks);
    this.fireworksSystem.setSegmentationMask(mask);
  }

  setDebugSilhouette(): void {
    const width = 96;
    const height = 96;
    const values = new Float32Array(width * height);
    for (let py = 0; py < height; py += 1) {
      for (let px = 0; px < width; px += 1) {
        const x = px / (width - 1);
        const y = py / (height - 1);
        const head = ((x - 0.5) / 0.105) ** 2 + ((y - 0.32) / 0.14) ** 2 <= 1;
        const shoulders = ((x - 0.5) / 0.23) ** 2 + ((y - 0.54) / 0.12) ** 2 <= 1;
        const torso = x >= 0.34 && x <= 0.66 && y >= 0.49 && y <= 0.94;
        if (head || shoulders || torso) values[py * width + px] = 1;
      }
    }
    const faceLandmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.32, z: 0, visibility: 0 })) as NormalizedLandmark[];
    faceLandmarks[10] = { x: 0.5, y: 0.18, z: 0, visibility: 1 };
    faceLandmarks[152] = { x: 0.5, y: 0.46, z: 0, visibility: 1 };
    faceLandmarks[234] = { x: 0.61, y: 0.32, z: 0, visibility: 1 };
    faceLandmarks[454] = { x: 0.39, y: 0.32, z: 0, visibility: 1 };
    this.setTracking([], { width, height, values }, performance.now(), faceLandmarks);
  }

  setQuality(id: QualityPresetId): void {
    this.rainProfile = getRainProfile(id);
    this.rainIntensity.setProfile(this.rainProfile);
    this.rainSystem.setProfile(this.rainProfile);
    this.rainGlassPass.setProfile(this.rainProfile);
    this.fireworksSystem.setQuality(id);
    this.fireworkGlowPass.setQuality(id);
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
    this.fireworkGlowPass.resize(drawingSize.x, drawingSize.y);
    this.fireworksSystem.resize(width, height, this.renderer.getPixelRatio());
  }

  dispose(): void {
    this.stop();
    this.fireworkGlowPass.dispose();
    this.fireworksSystem.dispose();
    this.rainSystem.dispose();
    this.rainGlassPass.dispose();
    this.cameraPass.dispose();
    this.sceneTarget.dispose();
    this.renderer.dispose();
    this.collisionField.clear();
  }

  private update(dt: number, now: number): void {
    this.rainIntensity.update(dt);
    this.rainSystem.setIntensity(this.rainIntensity.environmentIntensity);
    this.rainSystem.update(dt);
    this.rainGlassPass.setIntensity(this.rainIntensity.glassIntensity, this.rainIntensity.environmentIntensity);
    this.rainGlassPass.update(dt);
    this.fireworksSystem.update(dt, now);
  }

  private render(now: number, frameDeltaMs: number): void {
    this.cameraPass.render(this.renderer, this.sceneTarget, now);
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);
    this.fireworkGlowPass.render(
      this.renderer,
      this.sceneTarget,
      this.fireworksSystem.occlusionTexture,
      this.fireworksSystem.hasOcclusionMask,
    );
    this.renderer.autoClear = true;
    this.rainGlassPass.render(this.renderer, this.sceneTarget.texture, now);

    this.fpsSamples.push(1_000 / Math.max(frameDeltaMs, 1));
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    if (this.statsHandler && now - this.lastStatsAt > 500) {
      const fps = this.fpsSamples.reduce((sum, value) => sum + value, 0) / Math.max(1, this.fpsSamples.length);
      this.statsHandler({ fps, particles: this.fireworksSystem.activeCount + this.rainSystem.activeCount });
      this.lastStatsAt = now;
    }
  }
}
