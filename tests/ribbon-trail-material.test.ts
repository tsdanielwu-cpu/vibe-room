import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRibbonTrailMaterial, setRibbonTrailMask } from '../src/effects/fireworks/ribbon-trail-material';

describe('createRibbonTrailMaterial', () => {
  it('creates an additive, mask-aware transparent material', () => {
    const mask = new THREE.Texture();
    const material = createRibbonTrailMaterial(mask, 0.55);
    expect(material.transparent).toBe(true);
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.depthWrite).toBe(false);
    expect(material.depthTest).toBe(false);
    expect(material.uniforms.uAlphaScale.value).toBe(0.55);

    const replacement = new THREE.Texture();
    setRibbonTrailMask(material, replacement, true);
    expect(material.uniforms.uMask.value).toBe(replacement);
    expect(material.uniforms.uHasMask.value).toBe(1);
  });
});
