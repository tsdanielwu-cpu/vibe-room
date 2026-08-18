import type { QualityPresetId } from '../../config/quality-presets';

export type FireworkStyle = 'spherical';

export interface FireworksProfile {
  maxParticles: number;
  coreParticles: number;
  shellParticles: number;
  emberParticles: number;
  trailPoints: number;
  smokePuffs: number;
}

const profiles: Record<QualityPresetId, FireworksProfile> = {
  low: { maxParticles: 1_600, coreParticles: 1, shellParticles: 85, emberParticles: 35, trailPoints: 6, smokePuffs: 0 },
  soft: { maxParticles: 2_800, coreParticles: 1, shellParticles: 130, emberParticles: 55, trailPoints: 7, smokePuffs: 2 },
  standard: { maxParticles: 5_200, coreParticles: 1, shellParticles: 180, emberParticles: 80, trailPoints: 8, smokePuffs: 3 },
  high: { maxParticles: 8_000, coreParticles: 1, shellParticles: 260, emberParticles: 110, trailPoints: 9, smokePuffs: 4 },
  reduced: { maxParticles: 900, coreParticles: 1, shellParticles: 60, emberParticles: 24, trailPoints: 5, smokePuffs: 0 },
};

export const getFireworksProfile = (id: QualityPresetId): FireworksProfile => profiles[id];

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
