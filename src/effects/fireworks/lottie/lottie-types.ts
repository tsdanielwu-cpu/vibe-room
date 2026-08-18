export interface LottieAnimationData {
  v: string;
  fr: number;
  ip: number;
  op: number;
  w: number;
  h: number;
  assets?: LottieAsset[];
  layers?: LottieLayer[];
  [key: string]: unknown;
}

export interface LottieAsset {
  id?: string;
  p?: string;
  u?: string;
  layers?: LottieLayer[];
  [key: string]: unknown;
}

export interface LottieLayer {
  ty?: number;
  refId?: string;
  shapes?: unknown[];
  [key: string]: unknown;
}

export interface LottieQualityProfile {
  resolution: number;
  maxInstances: number;
  textureFps: number;
}

