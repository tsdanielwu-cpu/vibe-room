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
  low: { maxParticles: 700, peonySparks: 52, willowSparks: 44, trailPoints: 5, collisionSplitMin: 2, collisionSplitMax: 3, smokePuffs: 0, willowLaunches: 1 },
  soft: { maxParticles: 1_100, peonySparks: 84, willowSparks: 68, trailPoints: 9, collisionSplitMin: 3, collisionSplitMax: 3, smokePuffs: 2, willowLaunches: 1 },
  standard: { maxParticles: 1_700, peonySparks: 150, willowSparks: 112, trailPoints: 12, collisionSplitMin: 3, collisionSplitMax: 5, smokePuffs: 4, willowLaunches: 2 },
  high: { maxParticles: 2_400, peonySparks: 200, willowSparks: 152, trailPoints: 16, collisionSplitMin: 4, collisionSplitMax: 5, smokePuffs: 7, willowLaunches: 2 },
  reduced: { maxParticles: 520, peonySparks: 42, willowSparks: 36, trailPoints: 4, collisionSplitMin: 2, collisionSplitMax: 2, smokePuffs: 0, willowLaunches: 1 },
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
