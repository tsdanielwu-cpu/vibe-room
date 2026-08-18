import { describe, expect, it, vi } from 'vitest';
import { FireworkSimulator, type SimulatedFireworkParticle } from '../src/effects/fireworks/firework-simulator';

const particle = (): SimulatedFireworkParticle => ({
  active: true,
  kind: 'shell',
  x: 0.48,
  y: 0.3,
  previousX: 0.52,
  previousY: 0.3,
  vx: -0.4,
  vy: 0,
  life: 4,
  gravity: 0.1,
  drag: 0.3,
  targetY: 0,
  collisionCooldown: 0,
});

describe('FireworkSimulator', () => {
  it('uses strong head reflection and a 70ms collision cooldown', () => {
    const collision = {
      resolveHead: vi.fn(() => ({ point: { x: 0.5, y: 0.3 }, normal: { x: 1, y: 0 }, bodyVelocity: { x: 0.2, y: 0 } })),
      resolveSilhouette: vi.fn(() => null),
    };
    const simulator = new FireworkSimulator(collision);
    const value = particle();
    simulator.step(value, 1 / 60, 200);

    expect(collision.resolveHead).toHaveBeenCalledWith(value, 0.78, 0.9, 0.55, 200);
    expect(collision.resolveSilhouette).not.toHaveBeenCalled();
    expect(value.collisionCooldown).toBeCloseTo(0.07);
  });

  it('falls back to softer full-body reflection', () => {
    const collision = {
      resolveHead: vi.fn(() => null),
      resolveSilhouette: vi.fn(() => ({ point: { x: 0.5, y: 0.4 }, normal: { x: 1, y: 0 }, bodyVelocity: { x: 0, y: 0 } })),
    };
    const simulator = new FireworkSimulator(collision);
    const value = particle();
    simulator.step(value, 1 / 60, 200);

    expect(collision.resolveSilhouette).toHaveBeenCalledWith(value, 0.42, 0.9, 0.25, 200);
    expect(value.collisionCooldown).toBeCloseTo(0.07);
  });
});
