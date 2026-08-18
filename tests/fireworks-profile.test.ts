import { describe, expect, it } from 'vitest';
import { getFireworksProfile, sampleRocketTarget } from '../src/effects/fireworks/fireworks-profile';

describe('fireworks profile', () => {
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

  it('lowers only the visible burst particle density by one welcome-screen level', () => {
    const low = getFireworksProfile('low');
    const soft = getFireworksProfile('soft');
    const standard = getFireworksProfile('standard');
    const high = getFireworksProfile('high');
    expect(low.shellParticles + low.emberParticles + low.coreParticles).toBeLessThan(low.maxParticles);
    expect(soft).toMatchObject({ maxParticles: 800, shellParticles: 70, emberParticles: 28 });
    expect(standard).toMatchObject({ maxParticles: 1_200, shellParticles: 95, emberParticles: 38 });
    expect(high).toMatchObject({ maxParticles: 1_800, shellParticles: 115, emberParticles: 45 });
  });

  it('keeps trail, ribbon and smoke styling at the selected quality', () => {
    expect(getFireworksProfile('soft')).toMatchObject({ trailPoints: 15, ribbonWidthMin: 5, ribbonWidthMax: 8, smokePuffs: 2 });
    expect(getFireworksProfile('standard')).toMatchObject({ trailPoints: 15, ribbonWidthMin: 5.5, ribbonWidthMax: 8.5, smokePuffs: 3 });
    expect(getFireworksProfile('high')).toMatchObject({ trailPoints: 18, ribbonWidthMin: 6, ribbonWidthMax: 9, smokePuffs: 4 });
  });
});
