import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import source from '../src/assets/fireworks/Fireworks.json';
import {
  LottieBurstInstance,
  type LottieAnimationHandle,
  type LottieLoader,
} from '../src/effects/fireworks/lottie/lottie-burst-instance';
import type { LottieAnimationData } from '../src/effects/fireworks/lottie/lottie-types';

const animationData = source as LottieAnimationData;

const createHandle = (): LottieAnimationHandle => ({
  isLoaded: true,
  goToAndStop: vi.fn(),
  setSubframe: vi.fn(),
  destroy: vi.fn(),
});

describe('LottieBurstInstance', () => {
  it('uses the shared clock, uploads at the quality frame rate and returns inactive after one play', () => {
    const handle = createHandle();
    const loader: LottieLoader = { loadAnimation: vi.fn(() => handle) };
    const instance = new LottieBurstInstance(320, 30, new THREE.Texture(), loader);

    expect(instance.play({ x: 0.25, y: 0.3, size: 0.46, paletteId: 'rose', startedAt: 1_000 }, animationData)).toBe(true);
    expect(instance.active).toBe(true);
    expect(instance.object.visible).toBe(true);
    expect(handle.setSubframe).toHaveBeenCalledWith(false);

    instance.update(1_501);
    expect(handle.goToAndStop).toHaveBeenLastCalledWith(30, true);

    instance.update(4_017);
    expect(instance.active).toBe(false);
    expect(instance.object.visible).toBe(false);
    expect(handle.destroy).toHaveBeenCalledOnce();
  });

  it('keeps the Lottie quad square in screen pixels after viewport changes', () => {
    const instance = new LottieBurstInstance(256, 24, new THREE.Texture(), { loadAnimation: () => createHandle() });
    instance.setViewportAspect(16 / 9);
    instance.play({ x: 0.5, y: 0.2, size: 0.4, paletteId: 'lake', startedAt: 0 }, animationData);

    expect(instance.object.position.x).toBeCloseTo(0);
    expect(instance.object.position.y).toBeCloseTo(0.6);
    expect(instance.object.scale.x).toBeCloseTo(0.8);
    expect(instance.object.scale.y).toBeCloseTo(0.8 * (16 / 9));
  });

  it('uses a premultiplied canvas texture for cleaner additive edges', () => {
    const instance = new LottieBurstInstance(512, 30, new THREE.Texture(), { loadAnimation: () => createHandle() });
    const material = instance.object.material;
    const texture = material.uniforms.uLottie.value as THREE.CanvasTexture;
    expect(texture.premultiplyAlpha).toBe(true);
    expect(material.premultipliedAlpha).toBe(true);
  });
});
