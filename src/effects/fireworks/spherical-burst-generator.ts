export type BurstLayer = 'flash' | 'shell' | 'ember';

export interface SphericalBurstBudget {
  coreParticles: number;
  shellParticles: number;
  emberParticles: number;
  trailPoints: number;
  ribbonWidthMin?: number;
  ribbonWidthMax?: number;
}

export interface SphericalParticleSeed {
  layer: BurstLayer;
  vx: number;
  vy: number;
  life: number;
  size: number;
  gravity: number;
  drag: number;
  trailLimit: number;
  trailOpacity: number;
  shadeIndex: number;
}

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const range = (random: () => number, min: number, max: number): number => min + random() * (max - min);
const shade = (random: () => number): number => Math.min(3, Math.floor(random() * 4));

export const generateSphericalBurst = (
  budget: SphericalBurstBudget,
  random: () => number = Math.random,
): SphericalParticleSeed[] => {
  const seeds: SphericalParticleSeed[] = [];
  const ribbonWidthMin = budget.ribbonWidthMin ?? 5;
  const ribbonWidthMax = budget.ribbonWidthMax ?? 9;

  for (let index = 0; index < budget.coreParticles; index += 1) {
    seeds.push({
      layer: 'flash', vx: 0, vy: 0, life: range(random, 0.12, 0.18), size: range(random, 28, 42),
      gravity: 0, drag: 0, trailLimit: 1, trailOpacity: 0, shadeIndex: shade(random),
    });
  }

  for (let index = 0; index < budget.shellParticles; index += 1) {
    const phase = index * GOLDEN_ANGLE + range(random, -0.035, 0.035);
    const shellVariation = range(random, 0.84, 1.16);
    const speed = range(random, 0.19, 0.32) * shellVariation;
    seeds.push({
      layer: 'shell',
      vx: Math.cos(phase) * speed,
      vy: Math.sin(phase) * speed * range(random, 0.88, 1.03),
      life: range(random, 3.5, 4.6),
      size: range(random, ribbonWidthMin, ribbonWidthMax),
      gravity: range(random, 0.085, 0.13),
      drag: range(random, 0.38, 0.52),
      trailLimit: Math.max(2, budget.trailPoints),
      trailOpacity: range(random, 0.46, 0.72),
      shadeIndex: shade(random),
    });
  }

  for (let index = 0; index < budget.emberParticles; index += 1) {
    const phase = (index / Math.max(1, budget.emberParticles)) * TAU + range(random, -0.08, 0.08);
    const speed = range(random, 0.12, 0.22);
    seeds.push({
      layer: 'ember',
      vx: Math.cos(phase) * speed,
      vy: Math.sin(phase) * speed * range(random, 0.9, 1.08),
      life: range(random, 4.2, 5),
      size: range(random, ribbonWidthMin * 0.5, ribbonWidthMax * 0.7),
      gravity: range(random, 0.16, 0.23),
      drag: range(random, 0.28, 0.4),
      trailLimit: Math.max(2, budget.trailPoints),
      trailOpacity: range(random, 0.28, 0.5),
      shadeIndex: shade(random),
    });
  }

  return seeds;
};
