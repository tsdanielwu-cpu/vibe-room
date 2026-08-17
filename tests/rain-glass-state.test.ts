import { describe, expect, it } from 'vitest';
import { RainIntensityController, createRainDropLayout } from '../src/effects/rain/rain-glass-state';
import { getRainProfile } from '../src/effects/rain/rain-profile';

describe('rain glass state', () => {
  it('keeps droplets sparse, deterministic and outside the central face-safe area', () => {
    const profile = getRainProfile('standard');
    const first = createRainDropLayout(profile, 42);
    const second = createRainDropLayout(profile, 42);
    expect(first).toEqual(second);
    expect(first).toHaveLength(profile.dropCount);
    expect(first.filter((drop) => drop.slideSpeed > 0)).toHaveLength(profile.slidingDropCount);
    expect(first.every((drop) => !(drop.x > 0.33 && drop.x < 0.67 && drop.y > 0.18 && drop.y < 0.62))).toBe(true);
  });

  it('ramps rain in quickly and lets lens droplets fade out more slowly', () => {
    const controller = new RainIntensityController(getRainProfile('standard'));
    controller.setActive(true);
    controller.update(0.1);
    expect(controller.environmentIntensity).toBeCloseTo(0.5, 1);
    expect(controller.glassIntensity).toBeGreaterThan(0);
    expect(controller.glassIntensity).toBeLessThan(controller.environmentIntensity);
    controller.update(1.6);
    expect(controller.environmentIntensity).toBe(1);
    expect(controller.glassIntensity).toBe(1);

    controller.setActive(false);
    controller.update(0.3);
    expect(controller.environmentIntensity).toBe(0);
    expect(controller.glassIntensity).toBeGreaterThan(0);
    controller.update(1.5);
    expect(controller.glassIntensity).toBe(0);
  });
});
