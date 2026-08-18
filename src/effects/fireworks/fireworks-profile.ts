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
  low: { maxParticles: 1_600, coreParticles: 1, shellParticles: 170, emberParticles: 80, trailPoints: 7, smokePuffs: 0 },
  soft: { maxParticles: 2_800, coreParticles: 1, shellParticles: 280, emberParticles: 130, trailPoints: 8, smokePuffs: 3 },
  standard: { maxParticles: 5_200, coreParticles: 2, shellParticles: 430, emberParticles: 200, trailPoints: 10, smokePuffs: 5 },
  high: { maxParticles: 8_000, coreParticles: 2, shellParticles: 620, emberParticles: 300, trailPoints: 12, smokePuffs: 8 },
  reduced: { maxParticles: 900, coreParticles: 1, shellParticles: 110, emberParticles: 50, trailPoints: 5, smokePuffs: 0 },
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
