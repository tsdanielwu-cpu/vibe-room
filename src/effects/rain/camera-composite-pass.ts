import * as THREE from 'three';

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = `
precision highp float;
uniform sampler2D uVideo;
uniform vec2 uVideoSize;
uniform vec2 uResolution;
uniform float uHasVideo;
uniform float uMirror;
uniform float uTime;
varying vec2 vUv;

vec3 debugBackdrop(vec2 uv) {
  vec2 p = uv - 0.5;
  float vignette = smoothstep(0.82, 0.18, length(p * vec2(0.86, 1.0)));
  vec3 top = vec3(0.18, 0.205, 0.225);
  vec3 bottom = vec3(0.012, 0.014, 0.02);
  vec3 color = mix(bottom, top, smoothstep(0.0, 1.0, uv.y));
  float figure = 1.0 - smoothstep(0.18, 0.23, length(vec2((uv.x - 0.52) * 0.72, uv.y - 0.43)));
  color = mix(color, vec3(0.035, 0.04, 0.052), figure * 0.78);
  vec2 redLight = (uv - vec2(0.22, 0.18)) * vec2(uResolution.x / uResolution.y, 1.0);
  vec2 amberLight = (uv - vec2(0.73, 0.24)) * vec2(uResolution.x / uResolution.y, 1.0);
  color += vec3(0.34, 0.025, 0.05) * exp(-dot(redLight, redLight) * 210.0);
  color += vec3(0.24, 0.07, 0.018) * exp(-dot(amberLight, amberLight) * 260.0);
  return color * (0.38 + vignette * 0.78);
}

void main() {
  vec2 uv = vUv;
  float videoAspect = max(0.001, uVideoSize.x / max(1.0, uVideoSize.y));
  float viewportAspect = max(0.001, uResolution.x / max(1.0, uResolution.y));
  if (viewportAspect > videoAspect) {
    uv.y = (uv.y - 0.5) * (videoAspect / viewportAspect) + 0.5;
  } else {
    uv.x = (uv.x - 0.5) * (viewportAspect / videoAspect) + 0.5;
  }
  uv.x = mix(uv.x, 1.0 - uv.x, uMirror);
  vec3 videoColor = texture2D(uVideo, clamp(uv, 0.001, 0.999)).rgb;
  vec3 color = mix(debugBackdrop(vUv), videoColor, uHasVideo);
  gl_FragColor = vec4(color, 1.0);
}`;

export class CameraCompositePass {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly material: THREE.ShaderMaterial;
  private readonly texture: THREE.VideoTexture;

  constructor(private readonly video: HTMLVideoElement) {
    this.texture = new THREE.VideoTexture(video);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uVideo: { value: this.texture },
        uVideoSize: { value: new THREE.Vector2(16, 9) },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uHasVideo: { value: 0 },
        uMirror: { value: 1 },
        uTime: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(this.geometry, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  setMirrored(mirrored: boolean): void {
    this.material.uniforms.uMirror.value = mirrored ? 1 : 0;
  }

  resize(width: number, height: number): void {
    this.material.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, now: number): void {
    const hasVideo = this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && this.video.videoWidth > 0;
    this.material.uniforms.uHasVideo.value = hasVideo ? 1 : 0;
    this.material.uniforms.uTime.value = now * 0.001;
    if (hasVideo) this.material.uniforms.uVideoSize.value.set(this.video.videoWidth, this.video.videoHeight);
    renderer.setRenderTarget(target);
    renderer.clear(true, true, true);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.texture.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
