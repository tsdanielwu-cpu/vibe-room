import type { QualityPresetId } from '../../config/quality-presets';

export type FireworkStyle = 'spherical';
export type FireworksRuntime = 'desktop' | 'mobile';

export interface FireworksProfile {
  maxParticles: number;
  coreParticles: number;
  shellParticles: number;
  emberParticles: number;
  trailPoints: number;
  ribbonWidthMin: number;
  ribbonWidthMax: number;
  smokePuffs: number;
}

const profiles: Record<QualityPresetId, FireworksProfile> = {
  low: { maxParticles: 800, coreParticles: 1, shellParticles: 70, emberParticles: 28, trailPoints: 12, ribbonWidthMin: 5, ribbonWidthMax: 7, smokePuffs: 0 },
  soft: { maxParticles: 1_200, coreParticles: 1, shellParticles: 95, emberParticles: 38, trailPoints: 15, ribbonWidthMin: 5, ribbonWidthMax: 8, smokePuffs: 2 },
  standard: { maxParticles: 1_800, coreParticles: 1, shellParticles: 115, emberParticles: 45, trailPoints: 15, ribbonWidthMin: 5.5, ribbonWidthMax: 8.5, smokePuffs: 3 },
  high: { maxParticles: 3_200, coreParticles: 1, shellParticles: 190, emberParticles: 70, trailPoints: 18, ribbonWidthMin: 6, ribbonWidthMax: 9, smokePuffs: 4 },
  reduced: { maxParticles: 500, coreParticles: 1, shellParticles: 55, emberParticles: 20, trailPoints: 12, ribbonWidthMin: 5, ribbonWidthMax: 6.5, smokePuffs: 0 },
};

const particleDensityQuality: Record<QualityPresetId, QualityPresetId> = {
  low: 'low',
  soft: 'low',
  standard: 'soft',
  high: 'standard',
  reduced: 'reduced',
};

const MOBILE_PARTICLE_SCALE = 0.6;

export const getFireworksProfile = (
  id: QualityPresetId,
  runtime: FireworksRuntime = 'desktop',
): FireworksProfile => {
  const visualProfile = profiles[id];
  const particleProfile = profiles[particleDensityQuality[id]];
  const particleScale = runtime === 'mobile' ? MOBILE_PARTICLE_SCALE : 1;
  return {
    ...visualProfile,
    maxParticles: Math.round(particleProfile.maxParticles * particleScale),
    shellParticles: Math.round(particleProfile.shellParticles * particleScale),
    emberParticles: Math.round(particleProfile.emberParticles * particleScale),
  };
};

export interface RocketTarget { x: number; apexY: number }

export const sampleRocketTarget = (
  random: () => number = Math.random,
  previous?: RocketTarget,
): RocketTarget => {
  let x = 0.14 + random() * 0.72;
  let apexY = 0.16 + random() * 0.34;
  if (previous && Math.abs(x - previous.x) < 0.12) x = x < 0.5 ? Math.min(0.86, x + 0.22) : Math.max(0.14, x - 0.22);
  if (previous && Math.abs(apexY - previous.apexY) < 0.08) apexY = apexY < 0.33 ? Math.min(0.5, apexY + 0.11) : Math.max(0.16, apexY - 0.11);
  return { x, apexY };
};
