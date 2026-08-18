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

  it('continuously detects a fast spark crossing the face ellipse', () => {
    const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })) as NormalizedLandmark[];
    face[10] = { x: 0.5, y: 0.3, z: 0 };
    face[152] = { x: 0.5, y: 0.7, z: 0 };
    face[234] = { x: 0.65, y: 0.5, z: 0 };
    face[454] = { x: 0.35, y: 0.5, z: 0 };
    const field = new CollisionField();
    field.update([], undefined, 100, face);
    const particle = { x: 0.35, y: 0.5, previousX: 0.7, previousY: 0.5, vx: -1.2, vy: 0 };

    const hit = field.resolveHead(particle);

    expect(hit).not.toBeNull();
    expect(particle.vx).toBeGreaterThan(0);
    expect(hit?.normal.x).toBeGreaterThan(0);
  });

  it('transfers tracked head motion into the reflected spark', () => {
    const first = blankLandmarks();
    first[7] = { x: 0.56, y: 0.3, z: 0, visibility: 1 };
    first[8] = { x: 0.44, y: 0.3, z: 0, visibility: 1 };
    const second = blankLandmarks();
    second[7] = { x: 0.5, y: 0.3, z: 0, visibility: 1 };
    second[8] = { x: 0.38, y: 0.3, z: 0, visibility: 1 };
    const field = new CollisionField();
    field.update(first, undefined, 100);
    field.update(second, undefined, 200);
    const particle = { x: 0.5, y: 0.3, previousX: 0.7, previousY: 0.3, vx: -0.3, vy: 0 };

    const hit = field.resolveHead(particle, 0.5, 0.78, 0.4, 200);

    expect(hit).not.toBeNull();
    expect(hit!.bodyVelocity.x).toBeGreaterThan(0);
    expect(particle.vx).toBeGreaterThan(0);
  });

  it('ignores stale tracked head velocity after 250ms', () => {
    const first = blankLandmarks();
    first[7] = { x: 0.56, y: 0.3, z: 0, visibility: 1 };
    first[8] = { x: 0.44, y: 0.3, z: 0, visibility: 1 };
    const second = blankLandmarks();
    second[7] = { x: 0.5, y: 0.3, z: 0, visibility: 1 };
    second[8] = { x: 0.38, y: 0.3, z: 0, visibility: 1 };
    const field = new CollisionField();
    field.update(first, undefined, 100);
    field.update(second, undefined, 200);
    const particle = { x: 0.5, y: 0.3, previousX: 0.7, previousY: 0.3, vx: -0.3, vy: 0 };

    const hit = field.resolveHead(particle, 0.78, 0.9, 0.55, 451);

    expect(hit).not.toBeNull();
    expect(hit?.bodyVelocity).toEqual({ x: 0, y: 0 });
  });

  it('rejects burst points and launch corridors near the segmented person', () => {
    const width = 40;
    const height = 40;
    const values = new Float32Array(width * height);
    for (let y = 8; y < 36; y += 1) for (let x = 15; x < 25; x += 1) values[y * width + x] = 1;
    const field = new CollisionField();
    field.update([], { width, height, values }, 100);

    expect(field.isBurstPointSafe({ x: 0.5, y: 0.3 })).toBe(false);
    expect(field.isBurstPointSafe({ x: 0.12, y: 0.2 })).toBe(true);
    expect(field.isCorridorSafe({ x: 0.5, y: 1.05 }, { x: 0.5, y: 0.18 })).toBe(false);
    expect(field.isCorridorSafe({ x: 0.1, y: 1.05 }, { x: 0.1, y: 0.18 })).toBe(true);
  });

  it('reflects a fast spark from the full segmentation silhouette', () => {
    const width = 32;
    const height = 32;
    const values = new Float32Array(width * height);
    for (let y = 8; y < 28; y += 1) for (let x = 11; x < 21; x += 1) values[y * width + x] = 1;
    const field = new CollisionField();
    field.update([], { width, height, values }, 100);
    const particle = { x: 0.4, y: 0.5, previousX: 0.8, previousY: 0.5, vx: -1.4, vy: 0 };

    const hit = field.resolveSilhouette(particle);

    expect(hit).not.toBeNull();
    expect(particle.vx).toBeGreaterThan(0);
  });
});
