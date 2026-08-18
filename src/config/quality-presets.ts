export type QualityPresetId = 'low' | 'soft' | 'standard' | 'high' | 'reduced';
export type WelcomeQualityPresetId = 'soft' | 'standard' | 'high';

export interface QualityPreset {
  id: QualityPresetId;
  label: string;
  maxParticles: number;
  rainRate: number;
  burstParticles: number;
  trailStrength: number;
  maskStride: number;
}

export const qualityPresets: Record<QualityPresetId, QualityPreset> = {
  low: { id: 'low', label: '低性能', maxParticles: 700, rainRate: 8, burstParticles: 48, trailStrength: 0, maskStride: 2 },
  soft: { id: 'soft', label: '柔和', maxParticles: 1_100, rainRate: 12, burstParticles: 72, trailStrength: 0.25, maskStride: 1 },
  standard: { id: 'standard', label: '标准', maxParticles: 1_700, rainRate: 18, burstParticles: 105, trailStrength: 0.5, maskStride: 1 },
  high: { id: 'high', label: '高能', maxParticles: 2_400, rainRate: 26, burstParticles: 150, trailStrength: 0.8, maskStride: 1 },
  reduced: { id: 'reduced', label: '减少动态', maxParticles: 520, rainRate: 6, burstParticles: 36, trailStrength: 0, maskStride: 2 },
};

export const qualityPresetOrder: QualityPresetId[] = ['low', 'soft', 'standard', 'high', 'reduced'];
export const welcomeQualityPresetOrder: WelcomeQualityPresetId[] = ['soft', 'standard', 'high'];

export const getInitialWelcomeQuality = ({
  reducedMotion,
  mobileLike,
}: {
  reducedMotion: boolean;
  mobileLike: boolean;
}): WelcomeQualityPresetId => {
  if (reducedMotion) return 'soft';
  return mobileLike ? 'standard' : 'high';
};
