import { describe, expect, it } from 'vitest';
import source from '../src/assets/fireworks/Fireworks.json';
import type { LottieAnimationData, LottieLayer } from '../src/effects/fireworks/lottie/lottie-types';

const animation = source as LottieAnimationData;

const allLayers = (data: LottieAnimationData): LottieLayer[] => [
  ...(data.layers ?? []),
  ...(data.assets ?? []).flatMap((asset) => asset.layers ?? []),
];

describe('Fireworks.json source', () => {
  it('keeps the approved canvas, frame rate and three-second playback window', () => {
    expect(animation.v).toBe('5.5.7');
    expect(animation.w).toBe(800);
    expect(animation.h).toBe(800);
    expect(animation.fr).toBe(60);
    expect(animation.ip).toBe(273);
    expect(animation.op).toBe(454);
    expect((animation.op - animation.ip) / animation.fr).toBeCloseTo(3.0167, 3);
  });

  it('contains only vector/precomp layers and no external image assets', () => {
    expect(animation.assets?.some((asset) => asset.p || asset.u)).toBe(false);
    expect(allLayers(animation).every((layer) => layer.ty === 0 || layer.ty === 4)).toBe(true);
    expect(allLayers(animation).some((layer) => layer.ty === 4)).toBe(true);
  });
});

