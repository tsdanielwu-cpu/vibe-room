import { describe, expect, it } from 'vitest';
import { writeRibbonTrail } from '../src/effects/fireworks/ribbon-trail-geometry';

const buffers = (vertices = 24) => ({
  positions: new Float32Array(vertices * 3),
  colors: new Float32Array(vertices * 3),
  alphas: new Float32Array(vertices),
});

describe('writeRibbonTrail', () => {
  it('writes two tapered triangles for each history segment', () => {
    const output = buffers();
    const count = writeRibbonTrail({
      historyX: new Float32Array([0.5, 0.4, 0.3]),
      historyY: new Float32Array([0.5, 0.5, 0.5]),
      count: 3,
      widthCss: 10,
      cssWidth: 100,
      cssHeight: 100,
      color: { r: 1, g: 0.25, b: 0.5 },
      alpha: 0.8,
    }, output, 0);

    expect(count).toBe(12);
    expect(output.positions[1]).toBeCloseTo(-0.1);
    expect(output.positions[4]).toBeCloseTo(0.1);
    expect(output.alphas[0]).toBeCloseTo(0.8);
    expect(output.alphas[11]).toBeCloseTo(0);
  });

  it('converts CSS width using both viewport axes', () => {
    const output = buffers();
    writeRibbonTrail({
      historyX: new Float32Array([0.5, 0.5]),
      historyY: new Float32Array([0.5, 0.4]),
      count: 2,
      widthCss: 8,
      cssWidth: 200,
      cssHeight: 100,
      color: { r: 1, g: 1, b: 1 },
      alpha: 1,
    }, output, 0);
    expect(Math.abs(output.positions[0] - output.positions[3])).toBeCloseTo(0.08);
  });

  it('never writes NaN for repeated history points', () => {
    const output = buffers();
    const count = writeRibbonTrail({
      historyX: new Float32Array([0.5, 0.5, 0.5]),
      historyY: new Float32Array([0.5, 0.5, 0.5]),
      count: 3,
      widthCss: 8,
      cssWidth: 0,
      cssHeight: Number.NaN,
      color: { r: 0.2, g: 0.3, b: 0.4 },
      alpha: 1,
    }, output, 0);
    expect(count).toBe(12);
    expect([...output.positions.slice(0, count * 3)].every(Number.isFinite)).toBe(true);
    expect([...output.alphas.slice(0, count)].every(Number.isFinite)).toBe(true);
  });
});
