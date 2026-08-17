import type { RainProfile } from './rain-profile';

export interface RainDropState {
  x: number;
  y: number;
  radius: number;
  stretch: number;
  irregularity: number;
  highlightAngle: number;
  slideSpeed: number;
  revealAt: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const mulberry32 = (seed: number) => () => {
  let value = seed += 0x6D2B79F5;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) / 4_294_967_296;
};

const inFaceSafeArea = (x: number, y: number) => x > 0.33 && x < 0.67 && y > 0.18 && y < 0.62;

export function createRainDropLayout(profile: RainProfile, seed = 9_147): RainDropState[] {
  const random = mulberry32(seed);
  const drops: RainDropState[] = [];
  let attempts = 0;
  while (drops.length < profile.dropCount && attempts < profile.dropCount * 40) {
    attempts += 1;
    const x = 0.055 + random() * 0.89;
    const y = 0.055 + random() * 0.86;
    if (inFaceSafeArea(x, y)) continue;
    const index = drops.length;
    drops.push({
      x,
      y,
      radius: 0.009 + Math.pow(random(), 1.8) * 0.025,
      stretch: 1.05 + random() * 0.48,
      irregularity: random() * Math.PI * 2,
      highlightAngle: -0.9 + random() * 0.35,
      slideSpeed: index < profile.slidingDropCount ? 0.003 + random() * 0.004 : 0,
      revealAt: index / Math.max(1, profile.dropCount - 1),
    });
  }
  return drops;
}

export class RainIntensityController {
  environmentIntensity = 0;
  glassIntensity = 0;
  private active = false;

  constructor(private profile: RainProfile) {}

  setActive(active: boolean): void {
    this.active = active;
  }

  setProfile(profile: RainProfile): void {
    this.profile = profile;
  }

  update(dtSeconds: number): void {
    const environmentDuration = (this.active ? this.profile.environmentFadeInMs : this.profile.environmentFadeOutMs) / 1_000;
    const glassDuration = (this.active ? this.profile.glassFadeInMs : this.profile.glassFadeOutMs) / 1_000;
    const direction = this.active ? 1 : -1;
    this.environmentIntensity = clamp01(this.environmentIntensity + direction * dtSeconds / Math.max(0.001, environmentDuration));
    this.glassIntensity = clamp01(this.glassIntensity + direction * dtSeconds / Math.max(0.001, glassDuration));
  }
}
