import type { QualityPresetId } from '../../config/quality-presets';

export interface RainProfile {
  streakTarget: number;
  dropCount: number;
  slidingDropCount: number;
  refractionScale: number;
  refractionStrength: number;
  chromaticAberration: number;
  environmentFadeInMs: number;
  environmentFadeOutMs: number;
  glassFadeInMs: number;
  glassFadeOutMs: number;
}

const profiles: Record<QualityPresetId, RainProfile> = {
  low: {
    streakTarget: 60, dropCount: 8, slidingDropCount: 1,
    refractionScale: 0.33, refractionStrength: 0.5, chromaticAberration: 0,
    environmentFadeInMs: 220, environmentFadeOutMs: 300, glassFadeInMs: 2_200, glassFadeOutMs: 1_500,
  },
  soft: {
    streakTarget: 88, dropCount: 10, slidingDropCount: 1,
    refractionScale: 0.5, refractionStrength: 0.6, chromaticAberration: 0.04,
    environmentFadeInMs: 220, environmentFadeOutMs: 300, glassFadeInMs: 2_000, glassFadeOutMs: 1_500,
  },
  standard: {
    streakTarget: 120, dropCount: 12, slidingDropCount: 2,
    refractionScale: 0.5, refractionStrength: 0.78, chromaticAberration: 0.1,
    environmentFadeInMs: 200, environmentFadeOutMs: 300, glassFadeInMs: 1_600, glassFadeOutMs: 1_500,
  },
  high: {
    streakTarget: 164, dropCount: 16, slidingDropCount: 2,
    refractionScale: 0.75, refractionStrength: 0.95, chromaticAberration: 0.2,
    environmentFadeInMs: 180, environmentFadeOutMs: 280, glassFadeInMs: 1_250, glassFadeOutMs: 1_500,
  },
  reduced: {
    streakTarget: 44, dropCount: 6, slidingDropCount: 0,
    refractionScale: 0.25, refractionStrength: 0, chromaticAberration: 0,
    environmentFadeInMs: 280, environmentFadeOutMs: 360, glassFadeInMs: 2_500, glassFadeOutMs: 1_200,
  },
};

export const getRainProfile = (id: QualityPresetId): RainProfile => profiles[id];
