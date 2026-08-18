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

  it('scales the spherical shell and ember layers within each particle budget', () => {
    const low = getFireworksProfile('low');
    const standard = getFireworksProfile('standard');
    const high = getFireworksProfile('high');
    expect(low.shellParticles + low.emberParticles + low.coreParticles).toBeLessThan(low.maxParticles);
    expect(high.shellParticles).toBeGreaterThan(standard.shellParticles);
    expect(high.emberParticles).toBeGreaterThan(standard.emberParticles);
    expect(high.trailPoints).toBeGreaterThan(standard.trailPoints);
    expect(standard).toMatchObject({ shellParticles: 115, emberParticles: 45, trailPoints: 15 });
    expect(high).toMatchObject({ shellParticles: 190, emberParticles: 70, trailPoints: 18 });
    expect(standard.ribbonWidthMin).toBeGreaterThanOrEqual(5);
    expect(high.ribbonWidthMax).toBeLessThanOrEqual(9);
    expect(high.maxParticles).toBe(3_200);
  });
});
