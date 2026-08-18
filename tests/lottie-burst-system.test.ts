import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  LottieBurstSystem,
} from '../src/effects/fireworks/lottie/lottie-burst-system';
import type {
  LottieBurstInstanceLike,
  LottieBurstPlayOptions,
} from '../src/effects/fireworks/lottie/lottie-burst-instance';
import type { LottieAnimationData, LottieQualityProfile } from '../src/effects/fireworks/lottie/lottie-types';

class FakeInstance implements LottieBurstInstanceLike {
  readonly object = new THREE.Object3D();
  active = false;
  played?: LottieBurstPlayOptions;
  disposed = false;
  maskEnabled = false;

  play(options: LottieBurstPlayOptions, _animationData: LottieAnimationData): boolean {
    this.played = options;
    this.active = true;
    return true;
  }

  update(): void {}
  setMask(_texture: THREE.Texture, hasMask: boolean): void { this.maskEnabled = hasMask; }
  setViewportAspect(): void {}
  dispose(): void { this.disposed = true; this.active = false; }
}

describe('LottieBurstSystem', () => {
  it('shares burst position, time and palette with a pooled instance and rejects overflow', () => {
    const instances: FakeInstance[] = [];
    const factory = (_profile: LottieQualityProfile): LottieBurstInstanceLike => {
      const instance = new FakeInstance();
      instances.push(instance);
      return instance;
    };
    const system = new LottieBurstSystem(new THREE.Texture(), 'low', factory);
    const command = { x: 0.2, y: 0.3, paletteId: 'rose' as const, startedAt: 500 };

    expect(system.spawn(command)).toBe(true);
    expect(system.spawn({ ...command, x: 0.8 })).toBe(true);
    expect(system.hasCapacity).toBe(false);
    expect(system.spawn({ ...command, y: 0.1 })).toBe(false);
    expect(instances[0].played).toMatchObject(command);
    expect(system.activeCount).toBe(2);
  });

  it('rebuilds the pool on quality changes and propagates mask state', () => {
    const instances: FakeInstance[] = [];
    const factory = (): LottieBurstInstanceLike => {
      const instance = new FakeInstance();
      instances.push(instance);
      return instance;
    };
    const system = new LottieBurstSystem(new THREE.Texture(), 'low', factory);
    system.setMaskTexture(new THREE.Texture(), true);
    expect(instances.slice(0, 2).every((instance) => instance.maskEnabled)).toBe(true);

    system.setQuality('standard');
    expect(instances.slice(0, 2).every((instance) => instance.disposed)).toBe(true);
    expect(system.object.children).toHaveLength(3);
    expect(instances.slice(2).every((instance) => instance.maskEnabled)).toBe(true);
  });

  it('rebuilds only when the adaptive resolution crosses a bucket', () => {
    const profiles: LottieQualityProfile[] = [];
    const factory = (profile: LottieQualityProfile): LottieBurstInstanceLike => {
      profiles.push({ ...profile });
      return new FakeInstance();
    };
    const system = new LottieBurstSystem(new THREE.Texture(), 'standard', factory);
    expect(profiles[0].resolution).toBe(512);

    system.setViewport(1_200, 800, 1);
    expect(profiles).toHaveLength(6);
    expect(profiles[3].resolution).toBe(768);
    system.setViewport(1_300, 800, 1);
    expect(profiles).toHaveLength(6);
  });
});
