import { describe, expect, it } from 'vitest';
import { getRainProfile } from '../src/effects/rain/rain-profile';

describe('rain quality profiles', () => {
  it('uses a dense but bounded standard rain profile', () => {
    const profile = getRainProfile('standard');
    expect(profile.streakTarget).toBeGreaterThanOrEqual(90);
    expect(profile.streakTarget).toBeLessThanOrEqual(140);
    expect(profile.dropCount).toBeGreaterThanOrEqual(8);
    expect(profile.dropCount).toBeLessThanOrEqual(16);
    expect(profile.refractionScale).toBe(0.5);
  });

  it('reduces motion and disables sliding droplets in reduced mode', () => {
    const reduced = getRainProfile('reduced');
    expect(reduced.streakTarget).toBeLessThan(getRainProfile('standard').streakTarget);
    expect(reduced.slidingDropCount).toBe(0);
    expect(reduced.chromaticAberration).toBe(0);
  });
});
