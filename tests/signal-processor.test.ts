import { describe, expect, it } from 'vitest';
import { composeSmileSignal } from '../src/vision/signal-processor';

describe('composeSmileSignal', () => {
  it('gives asymmetric smiles a useful contribution from the stronger corner', () => {
    const asymmetric = composeSmileSignal({ mouthSmileLeft: 0.5, mouthSmileRight: 0.05 });
    const symmetricAverageOnly = ((0.5 + 0.05) / 2) * 0.8;
    expect(asymmetric).toBeGreaterThan(symmetricAverageOnly);
    expect(asymmetric).toBeCloseTo(0.32, 5);
  });

  it('adds cheek tension as a restrained supporting signal', () => {
    const withoutCheeks = composeSmileSignal({ mouthSmileLeft: 0.2, mouthSmileRight: 0.2 });
    const withCheeks = composeSmileSignal({
      mouthSmileLeft: 0.2,
      mouthSmileRight: 0.2,
      cheekSquintLeft: 0.4,
      cheekSquintRight: 0.4,
    });
    expect(withCheeks - withoutCheeks).toBeCloseTo(0.072, 5);
  });
});
