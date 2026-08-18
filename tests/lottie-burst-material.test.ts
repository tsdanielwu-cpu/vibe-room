import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLottieBurstMaterial, setLottieBurstMask } from '../src/effects/fireworks/lottie/lottie-burst-material';

describe('lottie burst material', () => {
  it('uses additive transparent rendering and toggles the silhouette mask', () => {
    const lottieTexture = new THREE.Texture();
    const firstMask = new THREE.Texture();
    const material = createLottieBurstMaterial(lottieTexture, firstMask);

    expect(material.transparent).toBe(true);
    expect(material.depthTest).toBe(false);
    expect(material.depthWrite).toBe(false);
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.uniforms.uHasMask.value).toBe(0);

    const nextMask = new THREE.Texture();
    setLottieBurstMask(material, nextMask, true);
    expect(material.uniforms.uMask.value).toBe(nextMask);
    expect(material.uniforms.uHasMask.value).toBe(1);
  });
});

