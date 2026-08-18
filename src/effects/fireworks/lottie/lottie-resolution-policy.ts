import type { QualityPresetId } from '../../../config/quality-presets';
import type { LottieQualityProfile } from './lottie-types';

export interface LottieResolutionInput {
  quality: QualityPresetId;
  cssWidth: number;
  dpr: number;
  displayScale?: number;
}

interface QualityLimits {
  minResolution: 512 | 768;
  maxResolution: 512 | 768 | 1024;
  maxInstances: number;
  textureFps: number;
}

const BUCKETS = [512, 768, 1024] as const;
const QUALITY_LIMITS: Record<QualityPresetId, QualityLimits> = {
  reduced: { minResolution: 512, maxResolution: 512, maxInstances: 2, textureFps: 20 },
  low: { minResolution: 512, maxResolution: 512, maxInstances: 2, textureFps: 24 },
  soft: { minResolution: 512, maxResolution: 768, maxInstances: 3, textureFps: 30 },
  standard: { minResolution: 512, maxResolution: 768, maxInstances: 3, textureFps: 30 },
  high: { minResolution: 768, maxResolution: 1024, maxInstances: 5, textureFps: 60 },
};

const finitePositive = (value: number, fallback: number): number => (
  Number.isFinite(value) && value > 0 ? value : fallback
);

export const selectLottieQualityProfile = ({
  quality,
  cssWidth,
  dpr,
  displayScale = 0.46,
}: LottieResolutionInput): LottieQualityProfile => {
  const limits = QUALITY_LIMITS[quality];
  const safeWidth = finitePositive(cssWidth, 1);
  const safeScale = finitePositive(displayScale, 0.46);
  const safeDpr = Math.min(2, finitePositive(dpr, 1));
  const targetPixels = safeWidth * safeScale * safeDpr;
  const bucket = BUCKETS.find((candidate) => candidate >= targetPixels) ?? 1024;
  const resolution = Math.max(limits.minResolution, Math.min(limits.maxResolution, bucket));
  return { resolution, maxInstances: limits.maxInstances, textureFps: limits.textureFps };
};
