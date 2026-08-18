import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  LOTTIE_QUALITY_PROFILES,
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
  it('uses the approved mobile and desktop instance budgets', () => {
    expect(LOTTIE_QUALITY_PROFILES.standard).toMatchObject({ resolution: 320, maxInstances: 3 });
    expect(LOTTIE_QUALITY_PROFILES.high).toMatchObject({ resolution: 512, maxInstances: 5 });
    expect(LOTTIE_QUALITY_PROFILES.low).toMatchObject({ resolution: 256, maxInstances: 2 });
  });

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
});
