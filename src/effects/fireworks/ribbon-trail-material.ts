import * as THREE from 'three';

const vertexShader = `
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform float uMirrorMask;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  vec2 screenUv = vec2((position.x + 1.0) * 0.5, (1.0 - position.y) * 0.5);
  vMaskUv = vec2(mix(screenUv.x, 1.0 - screenUv.x, uMirrorMask), screenUv.y);
  gl_Position = vec4(position, 1.0);
}`;

const fragmentShader = `
varying vec3 vColor;
varying float vAlpha;
varying vec2 vMaskUv;
uniform sampler2D uMask;
uniform float uHasMask;
uniform float uAlphaScale;
void main() {
  float mask = texture2D(uMask, clamp(vMaskUv, 0.001, 0.999)).r;
  float occlusion = mix(1.0, 1.0 - smoothstep(0.42, 0.62, mask), uHasMask);
  gl_FragColor = vec4(vColor, vAlpha * uAlphaScale * occlusion);
}`;

export const createRibbonTrailMaterial = (
  maskTexture: THREE.Texture,
  alphaScale = 1,
): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms: {
    uMask: { value: maskTexture },
    uHasMask: { value: 0 },
    uAlphaScale: { value: alphaScale },
    uMirrorMask: { value: 1 },
  },
  transparent: true,
  vertexColors: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
});

export const setRibbonTrailMask = (
  material: THREE.ShaderMaterial,
  texture: THREE.Texture,
  hasMask: boolean,
  mirrored = true,
): void => {
  material.uniforms.uMask.value = texture;
  material.uniforms.uHasMask.value = hasMask ? 1 : 0;
  material.uniforms.uMirrorMask.value = mirrored ? 1 : 0;
};
