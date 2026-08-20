import * as THREE from 'three';
import lottie from 'lottie-web/build/player/lottie_light_canvas';
import type { FireworkPaletteId } from '../firework-director';
import { createLottieBurstMaterial, setLottieBurstMask } from './lottie-burst-material';
import type { LottieAnimationData } from './lottie-types';

export interface LottieAnimationHandle {
  isLoaded: boolean;
  goToAndStop(value: number, isFrame?: boolean): void;
  setSubframe(useSubFrames: boolean): void;
  destroy(): void;
}

export interface LottieLoader {
  loadAnimation(config: {
    container?: Element;
    renderer: 'canvas';
    loop: false;
    autoplay: false;
    animationData: LottieAnimationData;
    rendererSettings: {
      context: CanvasRenderingContext2D;
      clearCanvas: true;
      dpr: number;
      preserveAspectRatio: string;
    };
  }): LottieAnimationHandle;
}

export interface LottieBurstPlayOptions {
  x: number;
  y: number;
  size: number;
  paletteId: FireworkPaletteId;
  startedAt: number;
}

export interface LottieBurstInstanceLike {
  readonly object: THREE.Object3D;
  readonly active: boolean;
  play(options: LottieBurstPlayOptions, animationData: LottieAnimationData): boolean;
  update(now: number): void;
  setMask(texture: THREE.Texture, hasMask: boolean, mirrored?: boolean): void;
  setViewportAspect(aspect: number): void;
  dispose(): void;
}

const defaultCanvasFactory = (): HTMLCanvasElement => document.createElement('canvas');

export class LottieBurstInstance implements LottieBurstInstanceLike {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly material: THREE.ShaderMaterial;
  private animation?: LottieAnimationHandle;
  private startedAt = 0;
  private durationMs = 0;
  private frameRate = 60;
  private lastFrame = -1;
  private viewportAspect = 1;
  private x = 0;
  private y = 0;
  private size = 0.46;
  private isActive = false;

  constructor(
    resolution: number,
    private readonly textureFps: number,
    maskTexture: THREE.Texture,
    private readonly loader: LottieLoader = lottie as unknown as LottieLoader,
    canvasFactory: () => HTMLCanvasElement = defaultCanvasFactory,
  ) {
    this.canvas = canvasFactory();
    this.canvas.width = resolution;
    this.canvas.height = resolution;
    const context = this.canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('Lottie firework requires a 2D canvas context.');
    this.context = context;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.premultiplyAlpha = true;
    this.material = createLottieBurstMaterial(this.texture, maskTexture);
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.object.visible = false;
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }

  get active(): boolean { return this.isActive; }

  play(options: LottieBurstPlayOptions, animationData: LottieAnimationData): boolean {
    this.stop();
    this.x = options.x;
    this.y = options.y;
    this.size = options.size;
    this.startedAt = options.startedAt;
    this.durationMs = ((animationData.op - animationData.ip) / animationData.fr) * 1_000;
    this.frameRate = animationData.fr;
    this.lastFrame = -1;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    try {
      this.animation = this.loader.loadAnimation({
        renderer: 'canvas',
        loop: false,
        autoplay: false,
        animationData: structuredClone(animationData),
        rendererSettings: {
          context: this.context,
          clearCanvas: true,
          dpr: 1,
          preserveAspectRatio: 'xMidYMid meet',
        },
      });
      this.animation.setSubframe(false);
      this.isActive = true;
      this.object.visible = true;
      this.syncTransform();
      this.update(options.startedAt);
      return true;
    } catch (error) {
      console.warn('Unable to start Lottie firework.', error);
      this.stop();
      return false;
    }
  }

  update(now: number): void {
    if (!this.isActive || !this.animation) return;
    const elapsed = Math.max(0, now - this.startedAt);
    if (elapsed >= this.durationMs) {
      this.stop();
      return;
    }
    const sourceFrame = Math.floor((elapsed / 1_000) * this.frameRate);
    const uploadStep = Math.max(1, Math.round(this.frameRate / this.textureFps));
    const frame = Math.floor(sourceFrame / uploadStep) * uploadStep;
    if (frame === this.lastFrame || !this.animation.isLoaded) return;
    this.animation.goToAndStop(frame, true);
    this.texture.needsUpdate = true;
    this.lastFrame = frame;
  }

  setMask(texture: THREE.Texture, hasMask: boolean, mirrored = true): void {
    setLottieBurstMask(this.material, texture, hasMask, mirrored);
  }

  setViewportAspect(aspect: number): void {
    this.viewportAspect = Math.max(0.1, aspect);
    this.syncTransform();
  }

  dispose(): void {
    this.stop();
    this.object.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }

  private stop(): void {
    this.animation?.destroy();
    this.animation = undefined;
    this.isActive = false;
    this.object.visible = false;
    this.lastFrame = -1;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private syncTransform(): void {
    this.object.position.set(this.x * 2 - 1, 1 - this.y * 2, 0);
    this.object.scale.set(this.size * 2, this.size * 2 * this.viewportAspect, 1);
  }
}
