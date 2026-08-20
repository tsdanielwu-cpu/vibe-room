import * as THREE from 'three';

const vertexShader = `
varying vec2 vUv;
varying vec2 vMaskUv;
uniform float uMirrorMask;
void main() {
  vUv = uv;
  vec4 clipPosition = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec2 screenUv = clipPosition.xy / clipPosition.w * 0.5 + 0.5;
  vMaskUv = vec2(mix(screenUv.x, 1.0 - screenUv.x, uMirrorMask), 1.0 - screenUv.y);
  gl_Position = clipPosition;
}`;

const fragmentShader = `
precision highp float;
uniform sampler2D uLottie;
uniform sampler2D uMask;
uniform float uHasMask;
varying vec2 vUv;
varying vec2 vMaskUv;
void main() {
  vec4 firework = texture2D(uLottie, vUv);
  float mask = texture2D(uMask, clamp(vMaskUv, 0.001, 0.999)).r;
  float occlusion = mix(1.0, 1.0 - smoothstep(0.38, 0.62, mask), uHasMask);
  gl_FragColor = vec4(firework.rgb, firework.a * occlusion);
}`;

export const createLottieBurstMaterial = (
  lottieTexture: THREE.Texture,
  maskTexture: THREE.Texture,
  hasMask = false,
): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms: {
    uLottie: { value: lottieTexture },
    uMask: { value: maskTexture },
    uHasMask: { value: hasMask ? 1 : 0 },
    uMirrorMask: { value: 1 },
  },
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  premultipliedAlpha: true,
  toneMapped: false,
});

export const setLottieBurstMask = (
  material: THREE.ShaderMaterial,
  texture: THREE.Texture,
  hasMask: boolean,
  mirrored = true,
): void => {
  material.uniforms.uMask.value = texture;
  material.uniforms.uHasMask.value = hasMask ? 1 : 0;
  material.uniforms.uMirrorMask.value = mirrored ? 1 : 0;
};
