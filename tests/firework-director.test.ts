import { describe, expect, it } from 'vitest';
import { FireworkDirector } from '../src/effects/fireworks/firework-director';

const safeField = {
  isBurstPointSafe: () => true,
  isCorridorSafe: () => true,
  findSafeBurstPoint: (point: { x: number; y: number }) => point,
};

describe('FireworkDirector', () => {
  it('schedules the first launch within 100ms and keeps the early cadence', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 1_000);

    expect(director.update(1_059)).toEqual([]);
    expect(director.update(1_060)).toHaveLength(1);
    expect(director.nextLaunchTime).toBe(1_960);
  });

  it('accelerates launches after 1.2 seconds without changing firework style', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 0);
    director.update(60);
    director.update(960);
    const commands = director.update(1_860);

    expect(commands).toHaveLength(1);
    expect(commands[0].style).toBe('spherical');
    expect(director.nextLaunchTime).toBe(2_410);
  });

  it('locks one palette for the full laugh session and advances next session', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 0);
    const first = director.update(60)[0];
    director.update(960);
    expect(director.paletteId).toBe(first.paletteId);

    director.setExpression('neutral', 1_000);
    expect(director.update(2_000)).toEqual([]);
    director.setExpression('laugh', 3_000);
    const second = director.update(3_060)[0];
    expect(second.paletteId).not.toBe(first.paletteId);
  });

  it('delays a due launch without consuming it while the Lottie pool is full', () => {
    const director = new FireworkDirector(safeField, () => 0);
    director.setExpression('laugh', 1_000);

    expect(director.update(1_060, false)).toEqual([]);
    expect(director.nextLaunchTime).toBe(1_180);
    expect(director.update(1_179, true)).toEqual([]);
    expect(director.update(1_180, true)).toHaveLength(1);
    expect(director.paletteId).toBe('rose');
  });

  it('falls back to a safe burst point when every launch corridor is blocked', () => {
    const blockedCorridorField = {
      isBurstPointSafe: () => true,
      isCorridorSafe: () => false,
      findSafeBurstPoint: () => ({ x: 0.1, y: 0.18 }),
    };
    const director = new FireworkDirector(blockedCorridorField, () => 0);
    director.setExpression('laugh', 1_000);

    const [command] = director.update(1_060);
    expect(command.target).toEqual({ x: 0.1, apexY: 0.18 });
  });
});
