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
import type { LottieAnimationData, LottieQualityProfile } from './lottie-types';

export const LOTTIE_QUALITY_PROFILES: Record<QualityPresetId, LottieQualityProfile> = {
  low: { resolution: 256, maxInstances: 2, textureFps: 24 },
  soft: { resolution: 320, maxInstances: 3, textureFps: 30 },
  standard: { resolution: 320, maxInstances: 3, textureFps: 30 },
  high: { resolution: 512, maxInstances: 5, textureFps: 60 },
  reduced: { resolution: 256, maxInstances: 2, textureFps: 20 },
};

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
  private viewportAspect = 1;
  private hasMask = false;

  constructor(
    private maskTexture: THREE.Texture,
    quality: QualityPresetId = 'standard',
    private readonly instanceFactory: InstanceFactory = createDefaultInstance,
  ) {
    this.profile = LOTTIE_QUALITY_PROFILES[quality];
    this.rebuildPool();
    this.object.renderOrder = 1;
  }

  get activeCount(): number {
    return this.instances.reduce((count, instance) => count + Number(instance.active), 0);
  }

  get maxInstances(): number { return this.profile.maxInstances; }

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
    this.instances.forEach((instance) => instance.setMask(texture, hasMask));
  }

  setViewport(width: number, height: number): void {
    this.viewportAspect = Math.max(1, width) / Math.max(1, height);
    this.instances.forEach((instance) => instance.setViewportAspect(this.viewportAspect));
  }

  setQuality(id: QualityPresetId): void {
    const next = LOTTIE_QUALITY_PROFILES[id];
    if (next === this.profile) return;
    this.profile = next;
    this.rebuildPool();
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
      instance.setMask(this.maskTexture, this.hasMask);
      instance.setViewportAspect(this.viewportAspect);
      this.instances.push(instance);
      this.object.add(instance.object);
    }
  }
}
