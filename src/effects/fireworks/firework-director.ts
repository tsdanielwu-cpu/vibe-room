import type { ExpressionState } from '../../config/experience-config';
import { sampleRocketTarget, type FireworkStyle, type RocketTarget } from './fireworks-profile';

export type FireworkPaletteId = 'rose' | 'lake' | 'gold' | 'jade';

export interface FireworkLaunchCommand {
  paletteId: FireworkPaletteId;
  style: FireworkStyle;
  target: RocketTarget;
}

export interface FireworkSafetyField {
  isBurstPointSafe(point: { x: number; y: number }, margin?: number): boolean;
  isCorridorSafe(start: { x: number; y: number }, end: { x: number; y: number }, radius?: number): boolean;
  findSafeBurstPoint(preferred: { x: number; y: number }): { x: number; y: number } | null;
}

const PALETTES: FireworkPaletteId[] = ['rose', 'lake', 'gold', 'jade'];
const range = (random: () => number, min: number, max: number): number => min + random() * (max - min);

export class FireworkDirector {
  private expression: ExpressionState = 'neutral';
  private laughStartedAt = 0;
  private nextLaunchAt = Number.POSITIVE_INFINITY;
  private paletteCursor = 0;
  private currentPalette: FireworkPaletteId = PALETTES[0];
  private previousTarget?: RocketTarget;

  constructor(
    private readonly safetyField: FireworkSafetyField,
    private readonly random: () => number = Math.random,
  ) {}

  get paletteId(): FireworkPaletteId { return this.currentPalette; }
  get nextLaunchTime(): number { return this.nextLaunchAt; }

  setExpression(state: ExpressionState, now: number): void {
    if (state === 'laugh' && this.expression !== 'laugh') {
      this.laughStartedAt = now;
      this.nextLaunchAt = now + range(this.random, 80, 150);
      this.previousTarget = undefined;
      this.currentPalette = PALETTES[this.paletteCursor % PALETTES.length];
      this.paletteCursor += 1;
    }
    if (state !== 'laugh' && this.expression === 'laugh') this.nextLaunchAt = Number.POSITIVE_INFINITY;
    this.expression = state;
  }

  update(now: number, canLaunch = true): FireworkLaunchCommand[] {
    if (this.expression !== 'laugh' || now < this.nextLaunchAt) return [];
    if (!canLaunch) {
      this.nextLaunchAt = now + 120;
      return [];
    }
    const target = this.sampleSafeTarget();
    const elapsed = now - this.laughStartedAt;
    this.nextLaunchAt = now + (elapsed >= 1_200
      ? range(this.random, 550, 750)
      : range(this.random, 900, 1_100));
    if (!target) return [];
    this.previousTarget = target;
    return [{ paletteId: this.currentPalette, style: 'spherical', target }];
  }

  private sampleSafeTarget(): RocketTarget | null {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const target = sampleRocketTarget(this.random, this.previousTarget);
      const end = { x: target.x, y: target.apexY };
      const start = { x: target.x, y: 1.06 };
      if (this.safetyField.isBurstPointSafe(end) && this.safetyField.isCorridorSafe(start, end)) return target;
    }
    const preferred = this.previousTarget
      ? { x: this.previousTarget.x, y: this.previousTarget.apexY }
      : { x: this.random() < 0.5 ? 0.12 : 0.88, y: 0.22 };
    const fallback = this.safetyField.findSafeBurstPoint(preferred);
    if (!fallback || !this.safetyField.isCorridorSafe({ x: fallback.x, y: 1.06 }, fallback, 0.018)) return null;
    return { x: fallback.x, apexY: fallback.y };
  }
}
