import type { CollisionHit, MovingParticle } from '../../physics/collision-field';

export type SimulatedParticleKind = 'rocket' | 'shell' | 'ember' | 'flash' | 'smoke';

export interface SimulatedFireworkParticle extends MovingParticle {
  active: boolean;
  kind: SimulatedParticleKind;
  life: number;
  gravity: number;
  drag: number;
  targetY: number;
  collisionCooldown: number;
  impactGlow: number;
}

export interface FireworkCollisionResolver {
  resolveHead(particle: MovingParticle, restitution: number, tangentRetention: number, bodyMomentum: number, now?: number): CollisionHit | null;
  resolveSilhouette(particle: MovingParticle, restitution: number, tangentRetention: number, bodyMomentum: number, now?: number): CollisionHit | null;
}

export type SimulationResult = 'active' | 'burst' | 'expired';

export class FireworkSimulator {
  constructor(private readonly collision: FireworkCollisionResolver) {}

  step(particle: SimulatedFireworkParticle, dt: number, now = performance.now()): SimulationResult {
    particle.life -= dt;
    particle.collisionCooldown = Math.max(0, particle.collisionCooldown - dt);
    particle.impactGlow = Math.max(0, particle.impactGlow - dt / 0.32);
    if (particle.life <= 0 || particle.y > 1.45 || particle.x < -0.24 || particle.x > 1.24) {
      particle.active = false;
      return 'expired';
    }

    particle.previousX = particle.x;
    particle.previousY = particle.y;
    if (particle.kind === 'flash') return 'active';

    const damping = Math.exp(-particle.drag * dt);
    particle.vx *= damping;
    particle.vy = particle.vy * damping + particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;

    if (particle.kind === 'rocket' && (particle.y <= particle.targetY || particle.vy >= 0)) return 'burst';

    if ((particle.kind === 'shell' || particle.kind === 'ember') && particle.collisionCooldown <= 0) {
      const headHit = this.collision.resolveHead(particle, 0.78, 0.9, 0.55, now);
      const hit = headHit ?? this.collision.resolveSilhouette(particle, 0.42, 0.9, 0.25, now);
      if (hit) {
        particle.collisionCooldown = 0.07;
        particle.impactGlow = 1;
      }
    }
    return 'active';
  }
}
