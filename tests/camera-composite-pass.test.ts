import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraCompositePass } from '../src/effects/rain/camera-composite-pass';

describe('CameraCompositePass', () => {
  it('lets the render target own its viewport on high-DPI canvases', () => {
    const pass = new CameraCompositePass(document.createElement('video'));
    pass.resize(1920, 1080);
    const renderer = {
      setRenderTarget: vi.fn(),
      clear: vi.fn(),
      render: vi.fn(),
      setViewport: vi.fn(),
    } as unknown as THREE.WebGLRenderer;
    const target = new THREE.WebGLRenderTarget(1920, 1080);

    pass.render(renderer, target, 0);

    expect((renderer.setViewport as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
    target.dispose();
    pass.dispose();
  });
});
