import type { NormalizedLandmark, SegmentationMaskData } from '../vision/vision-types';

export interface Vec2 { x: number; y: number }
export interface MovingParticle {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vx: number;
  vy: number;
}

interface CircleCollider { kind: 'circle'; center: Vec2; radius: number; velocity: Vec2 }
interface CapsuleCollider { kind: 'capsule'; start: Vec2; end: Vec2; radius: number; velocity: Vec2 }
type Collider = CircleCollider | CapsuleCollider;

const visible = (landmark?: NormalizedLandmark) => Boolean(landmark && (landmark.visibility ?? 1) > 0.45);
const midpoint = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const mirrored = (landmark: NormalizedLandmark): Vec2 => ({ x: 1 - landmark.x, y: landmark.y });

const closestPoint = (point: Vec2, start: Vec2, end: Vec2): Vec2 => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq));
  return { x: start.x + dx * t, y: start.y + dy * t };
};

export class CollisionField {
  private colliders: Collider[] = [];
  private previousCenters: Vec2[] = [];
  private mask?: SegmentationMaskData;
  private updatedAt = 0;

  update(landmarks: NormalizedLandmark[], mask: SegmentationMaskData | undefined, timestamp: number): void {
    const next: Collider[] = [];
    const dt = this.updatedAt ? Math.max(0.001, (timestamp - this.updatedAt) / 1000) : 1 / 30;
    const addCircle = (center: Vec2, radius: number) => {
      const previous = this.previousCenters[next.length] ?? center;
      next.push({ kind: 'circle', center, radius, velocity: { x: (center.x - previous.x) / dt, y: (center.y - previous.y) / dt } });
    };
    const addCapsule = (start: Vec2, end: Vec2, radius: number) => {
      const center = midpoint(start, end);
      const previous = this.previousCenters[next.length] ?? center;
      next.push({ kind: 'capsule', start, end, radius, velocity: { x: (center.x - previous.x) / dt, y: (center.y - previous.y) / dt } });
    };

    if (landmarks.length >= 29) {
      const point = (index: number) => mirrored(landmarks[index]);
      if (visible(landmarks[7]) && visible(landmarks[8])) {
        const leftEar = point(7);
        const rightEar = point(8);
        addCircle(midpoint(leftEar, rightEar), Math.max(0.055, distance(leftEar, rightEar) * 0.72));
      }

      const limbPairs: Array<[number, number, number]> = [
        [11, 13, 0.035], [13, 15, 0.03], [12, 14, 0.035], [14, 16, 0.03],
        [23, 25, 0.052], [25, 27, 0.045], [24, 26, 0.052], [26, 28, 0.045],
      ];
      limbPairs.forEach(([a, b, radius]) => {
        if (visible(landmarks[a]) && visible(landmarks[b])) addCapsule(point(a), point(b), radius);
      });

      if ([11, 12, 23, 24].every((index) => visible(landmarks[index]))) {
        const shoulders = midpoint(point(11), point(12));
        const hips = midpoint(point(23), point(24));
        const shoulderWidth = distance(point(11), point(12));
        addCapsule(shoulders, hips, Math.max(0.075, shoulderWidth * 0.38));
      }
    }

    this.colliders = next;
    this.previousCenters = next.map((collider) => collider.kind === 'circle' ? collider.center : midpoint(collider.start, collider.end));
    this.mask = mask;
    this.updatedAt = timestamp;
  }

  clear(): void {
    this.colliders = [];
    this.previousCenters = [];
    this.mask = undefined;
  }

  resolve(particle: MovingParticle, restitution = 0.55): boolean {
    for (const collider of this.colliders) {
      const center = collider.kind === 'circle'
        ? collider.center
        : closestPoint(particle, collider.start, collider.end);
      const dx = particle.x - center.x;
      const dy = particle.y - center.y;
      const dist = Math.hypot(dx, dy);
      if (dist > collider.radius || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      particle.x = center.x + nx * collider.radius;
      particle.y = center.y + ny * collider.radius;
      this.reflect(particle, nx, ny, collider.velocity, restitution);
      return true;
    }

    const normal = this.maskNormal(particle.x, particle.y);
    if (!normal) return false;
    particle.x = particle.previousX;
    particle.y = particle.previousY;
    this.reflect(particle, normal.x, normal.y, { x: 0, y: 0 }, restitution);
    return true;
  }

  private reflect(particle: MovingParticle, nx: number, ny: number, bodyVelocity: Vec2, restitution: number): void {
    const relativeX = particle.vx - bodyVelocity.x * 0.18;
    const relativeY = particle.vy - bodyVelocity.y * 0.18;
    const toward = relativeX * nx + relativeY * ny;
    if (toward >= 0) return;
    particle.vx -= (1 + restitution) * toward * nx;
    particle.vy -= (1 + restitution) * toward * ny;
    particle.vx += bodyVelocity.x * 0.18;
    particle.vy += bodyVelocity.y * 0.18;
  }

  private maskNormal(x: number, y: number): Vec2 | null {
    const mask = this.mask;
    if (!mask || x < 0 || x > 1 || y < 0 || y > 1) return null;
    const sample = (sx: number, sy: number) => {
      const px = Math.max(0, Math.min(mask.width - 1, Math.round((1 - sx) * (mask.width - 1))));
      const py = Math.max(0, Math.min(mask.height - 1, Math.round(sy * (mask.height - 1))));
      return mask.values[py * mask.width + px] ?? 0;
    };
    if (sample(x, y) < 0.55) return null;
    const stepX = 1 / mask.width;
    const stepY = 1 / mask.height;
    const gx = sample(x - stepX, y) - sample(x + stepX, y);
    const gy = sample(x, y - stepY) - sample(x, y + stepY);
    const length = Math.hypot(gx, gy);
    if (length < 0.001) return { x: 0, y: -1 };
    return { x: gx / length, y: gy / length };
  }
}
