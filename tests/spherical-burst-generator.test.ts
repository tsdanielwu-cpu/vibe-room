import { describe, expect, it } from 'vitest';
import { generateSphericalBurst } from '../src/effects/fireworks/spherical-burst-generator';

describe('generateSphericalBurst', () => {
  it('creates the requested core, shell and ember layers', () => {
    const seeds = generateSphericalBurst({ coreParticles: 2, shellParticles: 400, emberParticles: 200, trailPoints: 10 }, () => 0.5);
    expect(seeds.filter((seed) => seed.layer === 'flash')).toHaveLength(2);
    expect(seeds.filter((seed) => seed.layer === 'shell')).toHaveLength(400);
    expect(seeds.filter((seed) => seed.layer === 'ember')).toHaveLength(200);
  });

  it('keeps every particle inside one palette while varying shades', () => {
    let cursor = 0;
    const seeds = generateSphericalBurst(
      { coreParticles: 1, shellParticles: 120, emberParticles: 60, trailPoints: 8 },
      () => ((cursor += 37) % 100) / 100,
    );
    expect(seeds.every((seed) => seed.shadeIndex >= 0 && seed.shadeIndex <= 3)).toBe(true);
    expect(new Set(seeds.map((seed) => seed.shadeIndex)).size).toBeGreaterThan(1);
  });

  it('forms a dense radial shell with long-lived falling embers', () => {
    let cursor = 0;
    const seeds = generateSphericalBurst(
      { coreParticles: 1, shellParticles: 240, emberParticles: 120, trailPoints: 9 },
      () => ((cursor += 29) % 100) / 100,
    );
    const shell = seeds.filter((seed) => seed.layer === 'shell');
    const embers = seeds.filter((seed) => seed.layer === 'ember');
    const quadrants = new Set(shell.map((seed) => `${Math.sign(seed.vx)},${Math.sign(seed.vy)}`));
    expect(quadrants.size).toBe(4);
    expect(shell.every((seed) => seed.life >= 3.5 && seed.life <= 4.6)).toBe(true);
    expect(embers.every((seed) => seed.life >= 4.2 && seed.life <= 5)).toBe(true);
    expect(embers.every((seed) => seed.gravity > shell[0].gravity)).toBe(true);
    expect(shell.every((seed) => seed.trailLimit === 9)).toBe(true);
    expect(embers.every((seed) => seed.trailLimit === 9)).toBe(true);
    expect(shell.every((seed) => seed.size >= 5 && seed.size <= 9)).toBe(true);
    expect(embers.every((seed) => seed.size >= 2.5 && seed.size <= 6.3)).toBe(true);
  });
});
