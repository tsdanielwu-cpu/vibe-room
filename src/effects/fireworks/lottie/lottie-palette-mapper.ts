import type { FireworkPaletteId } from '../firework-director';
import type { LottieAnimationData } from './lottie-types';

type Rgba = readonly [number, number, number, number];

export const LOTTIE_PALETTES: Record<FireworkPaletteId, readonly [Rgba, Rgba, Rgba]> = {
  rose: [
    [1, 0.93, 0.98, 1],
    [1, 0.42, 0.72, 1],
    [0.93, 0.08, 0.46, 1],
  ],
  lake: [
    [0.91, 0.99, 1, 1],
    [0.3, 0.82, 1, 1],
    [0.05, 0.42, 0.95, 1],
  ],
  gold: [
    [1, 0.98, 0.86, 1],
    [1, 0.73, 0.25, 1],
    [0.95, 0.36, 0.04, 1],
  ],
  jade: [
    [0.9, 1, 0.95, 1],
    [0.28, 0.93, 0.61, 1],
    [0.02, 0.55, 0.34, 1],
  ],
};

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

const isNumberArray = (value: unknown): value is number[] => (
  Array.isArray(value) && value.length >= 3 && value.every((entry) => typeof entry === 'number')
);

const tint = (source: number[], target: Rgba): number[] => [
  target[0],
  target[1],
  target[2],
  source[3] ?? target[3],
];

const mapColorProperty = (property: Record<string, unknown>, palette: readonly [Rgba, Rgba, Rgba]): void => {
  if (property.a === 0 && isNumberArray(property.k)) {
    property.k = tint(property.k, palette[1]);
    return;
  }
  if (property.a !== 1 || !Array.isArray(property.k)) return;
  const frames = property.k.filter(isRecord);
  const last = Math.max(1, frames.length - 1);
  frames.forEach((frame, index) => {
    const shadeIndex = Math.min(2, Math.round((index / last) * 2));
    if (isNumberArray(frame.s)) frame.s = tint(frame.s, palette[shadeIndex]);
    if (isNumberArray(frame.e)) {
      const nextShade = Math.min(2, Math.round(((index + 1) / last) * 2));
      frame.e = tint(frame.e, palette[nextShade]);
    }
  });
};

const visit = (value: unknown, palette: readonly [Rgba, Rgba, Rgba]): void => {
  if (Array.isArray(value)) {
    value.forEach((entry) => visit(entry, palette));
    return;
  }
  if (!isRecord(value)) return;
  if (value.ty === 'st' && isRecord(value.c)) mapColorProperty(value.c, palette);
  Object.values(value).forEach((entry) => visit(entry, palette));
};

export const mapLottiePalette = (
  source: LottieAnimationData,
  paletteId: FireworkPaletteId,
): LottieAnimationData => {
  const mapped = structuredClone(source);
  visit(mapped, LOTTIE_PALETTES[paletteId]);
  return mapped;
};

export const createMappedLottiePalettes = (
  source: LottieAnimationData,
): Record<FireworkPaletteId, LottieAnimationData> => ({
  rose: mapLottiePalette(source, 'rose'),
  lake: mapLottiePalette(source, 'lake'),
  gold: mapLottiePalette(source, 'gold'),
  jade: mapLottiePalette(source, 'jade'),
});

