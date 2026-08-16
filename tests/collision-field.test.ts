import { describe, expect, it } from 'vitest';
import { CollisionField } from '../src/physics/collision-field';
import type { NormalizedLandmark } from '../src/vision/vision-types';

const blankLandmarks = () => Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 })) as NormalizedLandmark[];

describe('CollisionField', () => {
  it('reflects a particle that enters the tracked head collider', () => {
    const landmarks = blankLandmarks();
    landmarks[7] = { x: 0.56, y: 0.3, z: 0, visibility: 1 };
    landmarks[8] = { x: 0.44, y: 0.3, z: 0, visibility: 1 };
    const field = new CollisionField();
    field.update(landmarks, undefined, 100);
    const particle = { x: 0.55, y: 0.3, previousX: 0.6, previousY: 0.3, vx: -0.4, vy: 0 };
    expect(field.resolve(particle)).toBe(true);
    expect(particle.vx).toBeGreaterThan(0);
  });

  it('uses a mirrored segmentation mask as a fallback collider', () => {
    const values = new Float32Array(16);
    values[2 * 4 + 1] = 1;
    const field = new CollisionField();
    field.update([], { width: 4, height: 4, values }, 100);
    const particle = { x: 0.66, y: 0.66, previousX: 0.66, previousY: 0.55, vx: 0, vy: 0.4 };
    expect(field.resolve(particle)).toBe(true);
  });
});
