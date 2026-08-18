import { describe, expect, it } from 'vitest';
import { getInitialWelcomeQuality, welcomeQualityPresetOrder } from '../src/config/quality-presets';

describe('welcome quality presets', () => {
  it('exposes only the three approved choices', () => {
    expect(welcomeQualityPresetOrder).toEqual(['soft', 'standard', 'high']);
  });

  it('uses soft for reduced motion, standard for mobile and high for desktop', () => {
    expect(getInitialWelcomeQuality({ reducedMotion: true, mobileLike: false })).toBe('soft');
    expect(getInitialWelcomeQuality({ reducedMotion: false, mobileLike: true })).toBe('standard');
    expect(getInitialWelcomeQuality({ reducedMotion: false, mobileLike: false })).toBe('high');
  });
});
