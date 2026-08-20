import * as THREE from 'three';
import source from '../../../assets/fireworks/Fireworks.json';
import type { QualityPresetId } from '../../../config/quality-presets';
import type { FireworkPaletteId } from '../firework-director';
import { createMappedLottiePalettes } from './lottie-palette-mapper';
import {
  LottieBurstInstance,
  type LottieBurstInstanceLike,
  type LottieBurstPlayOptions,
} from './lottie-burst-instance';
import { selectLottieQualityProfile } from './lottie-resolution-policy';
import type { LottieAnimationData, LottieQualityProfile } from './lottie-types';

export interface LottieBurstCommand {
  x: number;
  y: number;
  paletteId: FireworkPaletteId;
  startedAt: number;
  size?: number;
}

type InstanceFactory = (
  profile: LottieQualityProfile,
  maskTexture: THREE.Texture,
) => LottieBurstInstanceLike;

const createDefaultInstance: InstanceFactory = (profile, maskTexture) => new LottieBurstInstance(
  profile.resolution,
  profile.textureFps,
  maskTexture,
);

export class LottieBurstSystem {
  readonly object = new THREE.Group();
  private readonly palettes = createMappedLottiePalettes(source as LottieAnimationData);
  private instances: LottieBurstInstanceLike[] = [];
  private profile: LottieQualityProfile;
  private quality: QualityPresetId;
  private viewportAspect = 1;
  private cssWidth = 1;
  private dpr = 1;
  private hasMask = false;
  private mirrored = true;

  constructor(
    private maskTexture: THREE.Texture,
    quality: QualityPresetId = 'standard',
    private readonly instanceFactory: InstanceFactory = createDefaultInstance,
  ) {
    this.quality = quality;
    this.profile = selectLottieQualityProfile({ quality, cssWidth: this.cssWidth, dpr: this.dpr });
    this.rebuildPool();
    this.object.renderOrder = 1;
  }

  get activeCount(): number {
    return this.instances.reduce((count, instance) => count + Number(instance.active), 0);
  }

  get maxInstances(): number { return this.profile.maxInstances; }
  get textureResolution(): number { return this.profile.resolution; }

  get hasCapacity(): boolean {
    return this.instances.some((instance) => !instance.active);
  }

  spawn(command: LottieBurstCommand): boolean {
    const instance = this.instances.find((candidate) => !candidate.active);
    if (!instance) return false;
    const options: LottieBurstPlayOptions = {
      x: command.x,
      y: command.y,
      size: command.size ?? 0.46,
      paletteId: command.paletteId,
      startedAt: command.startedAt,
    };
    return instance.play(options, this.palettes[command.paletteId]);
  }

  update(now: number): void {
    this.instances.forEach((instance) => instance.update(now));
  }

  setMaskTexture(texture: THREE.Texture, hasMask: boolean): void {
    this.maskTexture = texture;
    this.hasMask = hasMask;
    this.instances.forEach((instance) => instance.setMask(texture, hasMask, this.mirrored));
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
    this.instances.forEach((instance) => instance.setMask(this.maskTexture, this.hasMask, mirrored));
  }

  setViewport(width: number, height: number, dpr = 1): void {
    this.cssWidth = Math.max(1, Number.isFinite(width) ? width : 1);
    const cssHeight = Math.max(1, Number.isFinite(height) ? height : 1);
    this.dpr = Math.max(1, Number.isFinite(dpr) ? dpr : 1);
    this.viewportAspect = this.cssWidth / cssHeight;
    this.applyProfile(selectLottieQualityProfile({ quality: this.quality, cssWidth: this.cssWidth, dpr: this.dpr }));
    this.instances.forEach((instance) => instance.setViewportAspect(this.viewportAspect));
  }

  setQuality(id: QualityPresetId): void {
    this.quality = id;
    this.applyProfile(selectLottieQualityProfile({ quality: id, cssWidth: this.cssWidth, dpr: this.dpr }));
  }

  dispose(): void {
    this.instances.forEach((instance) => instance.dispose());
    this.instances = [];
    this.object.clear();
  }

  private rebuildPool(): void {
    this.instances.forEach((instance) => instance.dispose());
    this.instances = [];
    this.object.clear();
    for (let index = 0; index < this.profile.maxInstances; index += 1) {
      const instance = this.instanceFactory(this.profile, this.maskTexture);
      instance.setMask(this.maskTexture, this.hasMask, this.mirrored);
      instance.setViewportAspect(this.viewportAspect);
      this.instances.push(instance);
      this.object.add(instance.object);
    }
  }

  private applyProfile(next: LottieQualityProfile): void {
    if (
      next.resolution === this.profile.resolution
      && next.maxInstances === this.profile.maxInstances
      && next.textureFps === this.profile.textureFps
    ) return;
    this.profile = next;
    this.rebuildPool();
  }
}
