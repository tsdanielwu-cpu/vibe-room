import { describe, expect, it } from 'vitest';
import { FireworkDirector } from '../src/effects/fireworks/firework-director';

const safeField = {
  isBurstPointSafe: () => true,
  isCorridorSafe: () => true,
  findSafeBurstPoint: (point: { x: number; y: number }) => point,
};

describe('FireworkDirector', () => {
  it('schedules the first launch within 150ms and keeps the early cadence', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 1_000);

    expect(director.update(1_079)).toEqual([]);
    expect(director.update(1_080)).toHaveLength(1);
    expect(director.nextLaunchTime).toBe(1_980);
  });

  it('accelerates launches after 1.2 seconds without changing firework style', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 0);
    director.update(80);
    director.update(980);
    const commands = director.update(1_880);

    expect(commands).toHaveLength(1);
    expect(commands[0].style).toBe('spherical');
    expect(director.nextLaunchTime).toBe(2_430);
  });

  it('locks one palette for the full laugh session and advances next session', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 0);
    const first = director.update(80)[0];
    director.update(980);
    expect(director.paletteId).toBe(first.paletteId);

    director.setExpression('neutral', 1_000);
    expect(director.update(2_000)).toEqual([]);
    director.setExpression('laugh', 3_000);
    const second = director.update(3_080)[0];
    expect(second.paletteId).not.toBe(first.paletteId);
  });

  it('delays a due launch without consuming it while the Lottie pool is full', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 1_000);

    expect(director.update(1_080, false)).toEqual([]);
    expect(director.nextLaunchTime).toBe(1_200);
    expect(director.update(1_199, true)).toEqual([]);
    expect(director.update(1_200, true)).toHaveLength(1);
    expect(director.paletteId).toBe('rose');
  });
});
