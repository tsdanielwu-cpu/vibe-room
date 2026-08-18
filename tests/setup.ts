import '@testing-library/jest-dom/vitest';

const canvasContextStub = new Proxy({
  canvas: document.createElement('canvas'),
  fillStyle: '#000000',
  strokeStyle: '#000000',
  clearRect: () => undefined,
  fillRect: () => undefined,
  measureText: () => ({ width: 0 }),
}, {
  get(target, property) {
    if (property in target) return target[property as keyof typeof target];
    return () => undefined;
  },
});

Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  configurable: true,
  value: () => canvasContextStub,
});

if (!globalThis.requestAnimationFrame) {
  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16);
  globalThis.cancelAnimationFrame = (id: number) => window.clearTimeout(id);
}

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}
