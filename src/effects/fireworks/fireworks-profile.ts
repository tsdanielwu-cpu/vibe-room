import type { QualityPresetId } from '../../config/quality-presets';

export type FireworkStyle = 'peony' | 'willow';

export interface FireworksProfile {
  maxParticles: number;
  peonySparks: number;
  willowSparks: number;
  trailPoints: number;
  collisionSplitMin: number;
  collisionSplitMax: number;
  smokePuffs: number;
  willowLaunches: number;
}

const profiles: Record<QualityPresetId, FireworksProfile> = {
  low: { maxParticles: 1_600, peonySparks: 190, willowSparks: 160, trailPoints: 12, collisionSplitMin: 2, collisionSplitMax: 3, smokePuffs: 0, willowLaunches: 1 },
  soft: { maxParticles: 2_800, peonySparks: 320, willowSparks: 280, trailPoints: 18, collisionSplitMin: 3, collisionSplitMax: 3, smokePuffs: 3, willowLaunches: 1 },
  standard: { maxParticles: 5_200, peonySparks: 440, willowSparks: 380, trailPoints: 24, collisionSplitMin: 3, collisionSplitMax: 5, smokePuffs: 6, willowLaunches: 1 },
  high: { maxParticles: 8_000, peonySparks: 620, willowSparks: 540, trailPoints: 32, collisionSplitMin: 4, collisionSplitMax: 6, smokePuffs: 10, willowLaunches: 1 },
  reduced: { maxParticles: 900, peonySparks: 120, willowSparks: 100, trailPoints: 8, collisionSplitMin: 2, collisionSplitMax: 2, smokePuffs: 0, willowLaunches: 1 },
};

export const getFireworksProfile = (id: QualityPresetId): FireworksProfile => profiles[id];

export const getFireworkStyle = (laughElapsedMs: number): FireworkStyle => laughElapsedMs >= 1_200 ? 'willow' : 'peony';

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
