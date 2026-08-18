import { describe, expect, it } from 'vitest';
import source from '../src/assets/fireworks/Fireworks.json';
import {
  LOTTIE_PALETTES,
  createMappedLottiePalettes,
  mapLottiePalette,
} from '../src/effects/fireworks/lottie/lottie-palette-mapper';
import type { LottieAnimationData } from '../src/effects/fireworks/lottie/lottie-types';

const animation = source as LottieAnimationData;

const strokeColors = (value: unknown): number[][] => {
  const colors: number[][] = [];
  const visit = (entry: unknown): void => {
    if (Array.isArray(entry)) {
      entry.forEach(visit);
      return;
    }
    if (!entry || typeof entry !== 'object') return;
    const node = entry as Record<string, unknown>;
    if (node.ty === 'st' && node.c && typeof node.c === 'object') {
      const property = node.c as { a?: number; k?: unknown };
      if (property.a === 0 && Array.isArray(property.k)) colors.push(property.k as number[]);
      if (property.a === 1 && Array.isArray(property.k)) {
        for (const frame of property.k as Array<{ s?: number[]; e?: number[] }>) {
          if (frame.s) colors.push(frame.s);
          if (frame.e) colors.push(frame.e);
        }
      }
    }
    Object.values(node).forEach(visit);
  };
  visit(value);
  return colors;
};

describe('lottie palette mapper', () => {
  it('maps every session palette without mutating the approved source', () => {
    const before = structuredClone(animation);
    const mapped = createMappedLottiePalettes(animation);

    expect(animation).toEqual(before);
    expect(Object.keys(mapped)).toEqual(['rose', 'lake', 'gold', 'jade']);
    for (const [paletteId, result] of Object.entries(mapped)) {
      const colors = strokeColors(result);
      expect(colors).toHaveLength(3);
      expect(colors[0].slice(0, 3)).toEqual(LOTTIE_PALETTES[paletteId as keyof typeof LOTTIE_PALETTES][0].slice(0, 3));
      expect(colors[2].slice(0, 3)).toEqual(LOTTIE_PALETTES[paletteId as keyof typeof LOTTIE_PALETTES][2].slice(0, 3));
    }
  });

  it('preserves animation timing, geometry and opacity while changing stroke RGB', () => {
    const result = mapLottiePalette(animation, 'lake');
    const stripStrokeRgb = (value: unknown): unknown => {
      const clone = structuredClone(value) as Record<string, unknown>;
      const visit = (entry: unknown): void => {
        if (Array.isArray(entry)) return entry.forEach(visit);
        if (!entry || typeof entry !== 'object') return;
        const node = entry as Record<string, unknown>;
        if (node.ty === 'st' && node.c && typeof node.c === 'object') {
          const property = node.c as { a?: number; k?: unknown };
          if (property.a === 0 && Array.isArray(property.k)) property.k = ['rgb', property.k[3] ?? 1];
          if (property.a === 1 && Array.isArray(property.k)) {
            property.k = (property.k as Array<Record<string, unknown>>).map((frame) => ({
              ...frame,
              ...(Array.isArray(frame.s) ? { s: ['rgb', frame.s[3] ?? 1] } : {}),
              ...(Array.isArray(frame.e) ? { e: ['rgb', frame.e[3] ?? 1] } : {}),
            }));
          }
        }
        Object.values(node).forEach(visit);
      };
      visit(clone);
      return clone;
    };

    expect(stripStrokeRgb(result)).toEqual(stripStrokeRgb(animation));
  });
});
