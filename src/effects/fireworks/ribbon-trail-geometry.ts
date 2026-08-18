export interface RibbonTrailColor { r: number; g: number; b: number }

export interface RibbonTrailInput {
  historyX: Float32Array;
  historyY: Float32Array;
  count: number;
  widthCss: number;
  cssWidth: number;
  cssHeight: number;
  color: RibbonTrailColor;
  alpha: number;
}

export interface RibbonTrailBuffers {
  positions: Float32Array;
  colors: Float32Array;
  alphas: Float32Array;
}

const safeDimension = (value: number): number => Number.isFinite(value) && value > 0 ? value : 1;
const clipX = (x: number): number => x * 2 - 1;
const clipY = (y: number): number => 1 - y * 2;

export const writeRibbonTrail = (
  input: RibbonTrailInput,
  buffers: RibbonTrailBuffers,
  vertexOffset: number,
): number => {
  const count = Math.max(0, Math.min(input.count, input.historyX.length, input.historyY.length));
  if (count < 2) return 0;
  const width = safeDimension(input.cssWidth);
  const height = safeDimension(input.cssHeight);
  const ribbonWidth = Math.max(0, Number.isFinite(input.widthCss) ? input.widthCss : 0);
  let written = 0;
  let fallbackNormalX = 0;
  let fallbackNormalY = 1;

  const writeVertex = (x: number, y: number, alpha: number): void => {
    const vertex = vertexOffset + written;
    const positionOffset = vertex * 3;
    buffers.positions[positionOffset] = clipX(x);
    buffers.positions[positionOffset + 1] = clipY(y);
    buffers.positions[positionOffset + 2] = 0;
    buffers.colors[positionOffset] = input.color.r;
    buffers.colors[positionOffset + 1] = input.color.g;
    buffers.colors[positionOffset + 2] = input.color.b;
    buffers.alphas[vertex] = Math.max(0, Number.isFinite(alpha) ? alpha : 0);
    written += 1;
  };

  for (let segment = 0; segment < count - 1; segment += 1) {
    const x0 = input.historyX[segment];
    const y0 = input.historyY[segment];
    const x1 = input.historyX[segment + 1];
    const y1 = input.historyY[segment + 1];
    const dxPixels = (x0 - x1) * width;
    const dyPixels = (y0 - y1) * height;
    const length = Math.hypot(dxPixels, dyPixels);
    if (length > 1e-4) {
      fallbackNormalX = -dyPixels / length;
      fallbackNormalY = dxPixels / length;
    }

    const startProgress = segment / (count - 1);
    const endProgress = (segment + 1) / (count - 1);
    const startHalfWidth = ribbonWidth * 0.5 * (1 - startProgress * 0.85);
    const endHalfWidth = ribbonWidth * 0.5 * (1 - endProgress * 0.85);
    const startXOffset = fallbackNormalX * startHalfWidth / width;
    const startYOffset = fallbackNormalY * startHalfWidth / height;
    const endXOffset = fallbackNormalX * endHalfWidth / width;
    const endYOffset = fallbackNormalY * endHalfWidth / height;
    const startAlpha = input.alpha * Math.pow(1 - startProgress, 1.15);
    const endAlpha = input.alpha * Math.pow(1 - endProgress, 1.15);

    writeVertex(x0 + startXOffset, y0 + startYOffset, startAlpha);
    writeVertex(x0 - startXOffset, y0 - startYOffset, startAlpha);
    writeVertex(x1 + endXOffset, y1 + endYOffset, endAlpha);
    writeVertex(x1 + endXOffset, y1 + endYOffset, endAlpha);
    writeVertex(x0 - startXOffset, y0 - startYOffset, startAlpha);
    writeVertex(x1 - endXOffset, y1 - endYOffset, endAlpha);
  }
  return written;
};
