import { describe, expect, it } from 'vitest';
import { getFireworksProfile, getFireworkStyle, sampleRocketTarget } from '../src/effects/fireworks/fireworks-profile';

describe('fireworks profile', () => {
  it('upgrades from peony to willow after 1.2 seconds of laughter', () => {
    expect(getFireworkStyle(1_199)).toBe('peony');
    expect(getFireworkStyle(1_200)).toBe('willow');
  });

  it('keeps rocket targets in the upper safe area and separates consecutive launches', () => {
    const first = sampleRocketTarget(() => 0.5);
    const second = sampleRocketTarget(() => 0.5, first);
    expect(first.x).toBeGreaterThanOrEqual(0.14);
    expect(first.x).toBeLessThanOrEqual(0.86);
    expect(first.apexY).toBeGreaterThanOrEqual(0.16);
    expect(first.apexY).toBeLessThanOrEqual(0.5);
    expect(Math.abs(second.x - first.x)).toBeGreaterThanOrEqual(0.12);
    expect(Math.abs(second.apexY - first.apexY)).toBeGreaterThanOrEqual(0.08);
  });

  it('preserves the collision split while scaling expensive layers', () => {
    const low = getFireworksProfile('low');
    const standard = getFireworksProfile('standard');
    const high = getFireworksProfile('high');
    expect(low.collisionSplitMin).toBeGreaterThanOrEqual(2);
    expect(standard.collisionSplitMax).toBe(5);
    expect(high.collisionSplitMax).toBe(6);
    expect(high.peonySparks).toBeGreaterThan(standard.peonySparks);
    expect(high.trailPoints).toBeGreaterThan(standard.trailPoints);
    expect(high.peonySparks).toBeGreaterThanOrEqual(500);
    expect(standard.peonySparks).toBeGreaterThanOrEqual(320);
  });
});
