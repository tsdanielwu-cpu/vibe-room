import { describe, expect, it } from 'vitest';
import { selectLottieQualityProfile } from '../src/effects/fireworks/lottie/lottie-resolution-policy';

describe('selectLottieQualityProfile', () => {
  it('keeps reduced and low on the 512 texture bucket', () => {
    expect(selectLottieQualityProfile({ quality: 'reduced', cssWidth: 2_000, dpr: 3 }).resolution).toBe(512);
    expect(selectLottieQualityProfile({ quality: 'low', cssWidth: 2_000, dpr: 3 }).resolution).toBe(512);
  });

  it('selects the first bucket that can cover the displayed pixels', () => {
    expect(selectLottieQualityProfile({ quality: 'standard', cssWidth: 900, dpr: 1 }).resolution).toBe(512);
    expect(selectLottieQualityProfile({ quality: 'standard', cssWidth: 1_200, dpr: 1 }).resolution).toBe(768);
    expect(selectLottieQualityProfile({ quality: 'high', cssWidth: 900, dpr: 1 }).resolution).toBe(768);
    expect(selectLottieQualityProfile({ quality: 'high', cssWidth: 1_200, dpr: 2 }).resolution).toBe(1024);
  });

  it('clamps DPR to two and uses safe defaults for invalid input', () => {
    const highDpr = selectLottieQualityProfile({ quality: 'high', cssWidth: 1_000, dpr: 9 });
    const clamped = selectLottieQualityProfile({ quality: 'high', cssWidth: 1_000, dpr: 2 });
    expect(highDpr).toEqual(clamped);
    expect(selectLottieQualityProfile({ quality: 'standard', cssWidth: Number.NaN, dpr: 0 }).resolution).toBe(512);
  });

  it('preserves the approved instance and texture frame-rate budgets', () => {
    expect(selectLottieQualityProfile({ quality: 'standard', cssWidth: 1_200, dpr: 1 })).toEqual({
      resolution: 768,
      maxInstances: 3,
      textureFps: 30,
    });
    expect(selectLottieQualityProfile({ quality: 'high', cssWidth: 1_200, dpr: 2 })).toEqual({
      resolution: 1024,
      maxInstances: 5,
      textureFps: 60,
    });
  });
});
