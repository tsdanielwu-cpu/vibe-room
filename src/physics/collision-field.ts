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

export interface CollisionHit { point: Vec2; normal: Vec2; bodyVelocity: Vec2 }

interface CircleCollider { kind: 'circle'; center: Vec2; radius: number; velocity: Vec2; role: 'head' | 'body' }
interface EllipseCollider { kind: 'ellipse'; center: Vec2; radiusX: number; radiusY: number; velocity: Vec2; role: 'head' }
interface CapsuleCollider { kind: 'capsule'; start: Vec2; end: Vec2; radius: number; velocity: Vec2; role: 'body' }
type Collider = CircleCollider | EllipseCollider | CapsuleCollider;

const visible = (landmark?: NormalizedLandmark) => Boolean(landmark && (landmark.visibility ?? 1) > 0.45);
const midpoint = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const oriented = (landmark: NormalizedLandmark, mirrored: boolean): Vec2 => ({ x: mirrored ? 1 - landmark.x : landmark.x, y: landmark.y });
const centerOf = (collider: Collider): Vec2 => collider.kind === 'capsule'
  ? midpoint(collider.start, collider.end)
  : collider.center;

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
  private mirrored = true;

  setMirrored(mirrored: boolean): void {
    if (this.mirrored === mirrored) return;
    this.mirrored = mirrored;
    this.previousCenters = [];
  }

  update(
    landmarks: NormalizedLandmark[],
    mask: SegmentationMaskData | undefined,
    timestamp: number,
    faceLandmarks: NormalizedLandmark[] = [],
  ): void {
    const next: Collider[] = [];
    const dt = this.updatedAt ? Math.max(0.001, (timestamp - this.updatedAt) / 1000) : 1 / 30;
    const addCircle = (center: Vec2, radius: number, role: CircleCollider['role']) => {
      const previous = this.previousCenters[next.length] ?? center;
      next.push({ kind: 'circle', center, radius, role, velocity: { x: (center.x - previous.x) / dt, y: (center.y - previous.y) / dt } });
    };
    const addEllipse = (center: Vec2, radiusX: number, radiusY: number) => {
      const previous = this.previousCenters[next.length] ?? center;
      next.push({ kind: 'ellipse', center, radiusX, radiusY, role: 'head', velocity: { x: (center.x - previous.x) / dt, y: (center.y - previous.y) / dt } });
    };
    const addCapsule = (start: Vec2, end: Vec2, radius: number) => {
      const center = midpoint(start, end);
      const previous = this.previousCenters[next.length] ?? center;
      next.push({ kind: 'capsule', start, end, radius, role: 'body', velocity: { x: (center.x - previous.x) / dt, y: (center.y - previous.y) / dt } });
    };

    const hasFaceOval = faceLandmarks.length > 454 && [10, 152, 234, 454].every((index) => visible(faceLandmarks[index]));
    if (hasFaceOval) {
      const facePoint = (index: number) => oriented(faceLandmarks[index], this.mirrored);
      const top = facePoint(10);
      const bottom = facePoint(152);
      const left = facePoint(234);
      const right = facePoint(454);
      const center = { x: (left.x + right.x) / 2, y: (top.y + bottom.y) / 2 };
      addEllipse(
        center,
        Math.max(0.055, Math.abs(right.x - left.x) * 0.56),
        Math.max(0.075, Math.abs(bottom.y - top.y) * 0.56),
      );
    }

    if (landmarks.length >= 29) {
      const point = (index: number) => oriented(landmarks[index], this.mirrored);
      if (!hasFaceOval && visible(landmarks[7]) && visible(landmarks[8])) {
        const leftEar = point(7);
        const rightEar = point(8);
        addCircle(midpoint(leftEar, rightEar), Math.max(0.055, distance(leftEar, rightEar) * 0.72), 'head');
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
    this.previousCenters = next.map(centerOf);
    this.mask = mask;
    this.updatedAt = timestamp;
  }

  clear(): void {
    this.colliders = [];
    this.previousCenters = [];
    this.mask = undefined;
  }

  isBurstPointSafe(point: Vec2, margin = 0.065): boolean {
    if (point.x < 0.055 || point.x > 0.945 || point.y < 0.055 || point.y > 0.58) return false;
    return !this.isOccupied(point.x, point.y, margin);
  }

  isCorridorSafe(start: Vec2, end: Vec2, radius = 0.028): boolean {
    const samples = 24;
    for (let index = 2; index <= samples; index += 1) {
      const t = index / samples;
      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;
      if (y > 1 || y < 0) continue;
      if (this.isOccupied(x, y, radius)) return false;
    }
    return true;
  }

  findSafeBurstPoint(preferred: Vec2): Vec2 | null {
    const offsets: Vec2[] = [
      { x: 0, y: 0 }, { x: -0.08, y: 0 }, { x: 0.08, y: 0 },
      { x: -0.16, y: -0.03 }, { x: 0.16, y: -0.03 },
      { x: -0.24, y: -0.07 }, { x: 0.24, y: -0.07 },
      { x: 0, y: -0.12 },
    ];
    for (const offset of offsets) {
      const point = {
        x: Math.max(0.06, Math.min(0.94, preferred.x + offset.x)),
        y: Math.max(0.06, Math.min(0.56, preferred.y + offset.y)),
      };
      if (this.isBurstPointSafe(point)) return point;
    }
    const fallback = [
      { x: 0.1, y: 0.18 }, { x: 0.9, y: 0.18 },
      { x: 0.16, y: 0.32 }, { x: 0.84, y: 0.32 },
    ];
    return fallback.find((point) => this.isBurstPointSafe(point, 0.045)) ?? null;
  }

  resolve(particle: MovingParticle, restitution = 0.55): boolean {
    for (const collider of this.colliders) {
      const center = collider.kind === 'capsule'
        ? closestPoint(particle, collider.start, collider.end)
        : collider.center;
      const dx = particle.x - center.x;
      const dy = particle.y - center.y;
      const scaledX = collider.kind === 'ellipse' ? dx / collider.radiusX : dx;
      const scaledY = collider.kind === 'ellipse' ? dy / collider.radiusY : dy;
      const dist = Math.hypot(scaledX, scaledY);
      const radius = collider.kind === 'ellipse' ? 1 : collider.radius;
      if (dist > radius || dist === 0) continue;
      const boundaryX = scaledX / dist;
      const boundaryY = scaledY / dist;
      const rawNx = collider.kind === 'ellipse' ? boundaryX / collider.radiusX : boundaryX;
      const rawNy = collider.kind === 'ellipse' ? boundaryY / collider.radiusY : boundaryY;
      const normalLength = Math.hypot(rawNx, rawNy) || 1;
      const nx = rawNx / normalLength;
      const ny = rawNy / normalLength;
      if (collider.kind === 'ellipse') {
        particle.x = center.x + boundaryX * collider.radiusX;
        particle.y = center.y + boundaryY * collider.radiusY;
      } else {
        particle.x = center.x + boundaryX * collider.radius;
        particle.y = center.y + boundaryY * collider.radius;
      }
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

  resolveHead(
    particle: MovingParticle,
    restitution = 0.5,
    tangentRetention = 0.78,
    bodyMomentum = 0.32,
    now = performance.now(),
  ): CollisionHit | null {
    const head = this.colliders.find((collider) => collider.role === 'head');
    if (!head || head.kind === 'capsule') return null;
    const ellipse: EllipseCollider = head.kind === 'ellipse'
      ? head
      : { kind: 'ellipse', center: head.center, radiusX: head.radius, radiusY: head.radius, velocity: head.velocity, role: 'head' };
    const rawHit = this.sweptEllipseHit(particle, ellipse);
    const hit = rawHit ? this.withFreshVelocity(rawHit, now) : null;
    if (!hit) return null;

    this.applyDetailedReflection(particle, hit, restitution, tangentRetention, bodyMomentum);
    return hit;
  }

  resolveSilhouette(
    particle: MovingParticle,
    restitution = 0.5,
    tangentRetention = 0.78,
    bodyMomentum = 0.32,
    now = performance.now(),
  ): CollisionHit | null {
    const maskHitRaw = this.sweptMaskHit(particle);
    const maskHit = maskHitRaw ? this.withFreshVelocity(maskHitRaw, now) : null;
    if (maskHit) {
      this.applyDetailedReflection(particle, maskHit, restitution, tangentRetention, bodyMomentum);
      return maskHit;
    }

    for (const collider of this.colliders) {
      const rawHit = this.sweptColliderHit(particle, collider);
      const hit = rawHit ? this.withFreshVelocity(rawHit, now) : null;
      if (!hit) continue;
      this.applyDetailedReflection(particle, hit, restitution, tangentRetention, bodyMomentum);
      return hit;
    }
    return null;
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

  private sweptEllipseHit(particle: MovingParticle, collider: EllipseCollider): CollisionHit | null {
    const startX = (particle.previousX - collider.center.x) / collider.radiusX;
    const startY = (particle.previousY - collider.center.y) / collider.radiusY;
    const endX = (particle.x - collider.center.x) / collider.radiusX;
    const endY = (particle.y - collider.center.y) / collider.radiusY;
    const dx = endX - startX;
    const dy = endY - startY;
    const a = dx * dx + dy * dy;
    const b = 2 * (startX * dx + startY * dy);
    const c = startX * startX + startY * startY - 1;
    const discriminant = b * b - 4 * a * c;
    let t = Number.NaN;
    if (a > 1e-8 && discriminant >= 0) {
      const root = Math.sqrt(discriminant);
      const first = (-b - root) / (2 * a);
      const second = (-b + root) / (2 * a);
      if (first >= 0 && first <= 1) t = first;
      else if (second >= 0 && second <= 1) t = second;
    }

    const endInside = endX * endX + endY * endY <= 1;
    if (!Number.isFinite(t) && !endInside) return null;
    const sampleX = Number.isFinite(t) ? startX + dx * t : endX;
    const sampleY = Number.isFinite(t) ? startY + dy * t : endY;
    const sampleLength = Math.hypot(sampleX, sampleY) || 1;
    const unitX = sampleX / sampleLength;
    const unitY = sampleY / sampleLength;
    const rawNx = unitX / collider.radiusX;
    const rawNy = unitY / collider.radiusY;
    const normalLength = Math.hypot(rawNx, rawNy) || 1;
    return {
      point: {
        x: collider.center.x + unitX * collider.radiusX,
        y: collider.center.y + unitY * collider.radiusY,
      },
      normal: { x: rawNx / normalLength, y: rawNy / normalLength },
      bodyVelocity: collider.velocity,
    };
  }

  private sweptMaskHit(particle: MovingParticle): CollisionHit | null {
    if (!this.mask) return null;
    const travel = Math.hypot(particle.x - particle.previousX, particle.y - particle.previousY);
    const steps = Math.max(4, Math.min(18, Math.ceil(travel / 0.012)));
    let outsideT = 0;
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      const x = particle.previousX + (particle.x - particle.previousX) * t;
      const y = particle.previousY + (particle.y - particle.previousY) * t;
      if (this.maskValue(x, y) < 0.55) {
        outsideT = t;
        continue;
      }
      let low = outsideT;
      let high = t;
      for (let iteration = 0; iteration < 6; iteration += 1) {
        const middle = (low + high) / 2;
        const mx = particle.previousX + (particle.x - particle.previousX) * middle;
        const my = particle.previousY + (particle.y - particle.previousY) * middle;
        if (this.maskValue(mx, my) >= 0.55) high = middle;
        else low = middle;
      }
      const point = {
        x: particle.previousX + (particle.x - particle.previousX) * high,
        y: particle.previousY + (particle.y - particle.previousY) * high,
      };
      const normal = this.maskNormal(point.x, point.y) ?? { x: 0, y: -1 };
      return { point, normal, bodyVelocity: this.nearestBodyVelocity(point) };
    }
    return null;
  }

  private sweptColliderHit(particle: MovingParticle, collider: Collider): CollisionHit | null {
    if (collider.kind === 'circle' || collider.kind === 'ellipse') {
      const ellipse: EllipseCollider = collider.kind === 'ellipse'
        ? collider
        : { kind: 'ellipse', center: collider.center, radiusX: collider.radius, radiusY: collider.radius, velocity: collider.velocity, role: 'head' };
      return this.sweptEllipseHit(particle, ellipse);
    }
    const steps = 10;
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      const point = {
        x: particle.previousX + (particle.x - particle.previousX) * t,
        y: particle.previousY + (particle.y - particle.previousY) * t,
      };
      const center = closestPoint(point, collider.start, collider.end);
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      const length = Math.hypot(dx, dy);
      if (length > collider.radius || length === 0) continue;
      return {
        point: { x: center.x + (dx / length) * collider.radius, y: center.y + (dy / length) * collider.radius },
        normal: { x: dx / length, y: dy / length },
        bodyVelocity: collider.velocity,
      };
    }
    return null;
  }

  private applyDetailedReflection(
    particle: MovingParticle,
    hit: CollisionHit,
    restitution: number,
    tangentRetention: number,
    bodyMomentum: number,
  ): void {
    particle.x = hit.point.x + hit.normal.x * 0.0015;
    particle.y = hit.point.y + hit.normal.y * 0.0015;
    const relativeX = particle.vx - hit.bodyVelocity.x * bodyMomentum;
    const relativeY = particle.vy - hit.bodyVelocity.y * bodyMomentum;
    const normalSpeed = relativeX * hit.normal.x + relativeY * hit.normal.y;
    const tangentX = relativeX - normalSpeed * hit.normal.x;
    const tangentY = relativeY - normalSpeed * hit.normal.y;
    const outgoingNormal = normalSpeed < 0 ? -normalSpeed * restitution : normalSpeed;
    particle.vx = tangentX * tangentRetention + hit.normal.x * outgoingNormal + hit.bodyVelocity.x * bodyMomentum;
    particle.vy = tangentY * tangentRetention + hit.normal.y * outgoingNormal + hit.bodyVelocity.y * bodyMomentum;
  }

  private isOccupied(x: number, y: number, margin: number): boolean {
    const offsets: Vec2[] = [
      { x: 0, y: 0 },
      { x: margin, y: 0 }, { x: -margin, y: 0 }, { x: 0, y: margin }, { x: 0, y: -margin },
      { x: margin * 0.72, y: margin * 0.72 }, { x: -margin * 0.72, y: margin * 0.72 },
      { x: margin * 0.72, y: -margin * 0.72 }, { x: -margin * 0.72, y: -margin * 0.72 },
    ];
    if (this.mask && offsets.some((offset) => this.maskValue(x + offset.x, y + offset.y) >= 0.45)) return true;
    return this.colliders.some((collider) => {
      if (collider.kind === 'ellipse') {
        const dx = (x - collider.center.x) / (collider.radiusX + margin);
        const dy = (y - collider.center.y) / (collider.radiusY + margin);
        return dx * dx + dy * dy <= 1;
      }
      const center = collider.kind === 'circle' ? collider.center : closestPoint({ x, y }, collider.start, collider.end);
      return distance({ x, y }, center) <= collider.radius + margin;
    });
  }

  private nearestBodyVelocity(point: Vec2): Vec2 {
    let best: { distance: number; velocity: Vec2 } | undefined;
    for (const collider of this.colliders) {
      const center = collider.kind === 'capsule' ? closestPoint(point, collider.start, collider.end) : collider.center;
      const candidate = distance(point, center);
      if (!best || candidate < best.distance) best = { distance: candidate, velocity: collider.velocity };
    }
    return best?.velocity ?? { x: 0, y: 0 };
  }

  private withFreshVelocity(hit: CollisionHit, now: number): CollisionHit {
    if (now - this.updatedAt <= 250) return hit;
    return { ...hit, bodyVelocity: { x: 0, y: 0 } };
  }

  private maskValue(x: number, y: number): number {
    const mask = this.mask;
    if (!mask || x < 0 || x > 1 || y < 0 || y > 1) return 0;
    const orientedX = this.mirrored ? 1 - x : x;
    const px = Math.max(0, Math.min(mask.width - 1, Math.round(orientedX * (mask.width - 1))));
    const py = Math.max(0, Math.min(mask.height - 1, Math.round(y * (mask.height - 1))));
    return mask.values[py * mask.width + px] ?? 0;
  }

  private maskNormal(x: number, y: number): Vec2 | null {
    const mask = this.mask;
    if (!mask || x < 0 || x > 1 || y < 0 || y > 1) return null;
    if (this.maskValue(x, y) < 0.45) return null;
    const stepX = 1 / mask.width;
    const stepY = 1 / mask.height;
    const gx = this.maskValue(x - stepX, y) - this.maskValue(x + stepX, y);
    const gy = this.maskValue(x, y - stepY) - this.maskValue(x, y + stepY);
    const length = Math.hypot(gx, gy);
    if (length < 0.001) return { x: 0, y: -1 };
    return { x: gx / length, y: gy / length };
  }
}
