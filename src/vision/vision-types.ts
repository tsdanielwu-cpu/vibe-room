export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface SegmentationMaskData {
  width: number;
  height: number;
  values: Float32Array;
}

export interface VisionFrameResult {
  timestamp: number;
  blendshapes: Record<string, number>;
  faceLandmarks: NormalizedLandmark[];
  poseLandmarks: NormalizedLandmark[];
  mask?: SegmentationMaskData;
  visionFps: number;
}

export type VisionWorkerRequest =
  | {
      type: 'init';
      wasmLoaderPath: string;
      wasmBinaryPath: string;
      faceModelPath: string;
      poseModelPath: string;
    }
  | { type: 'frame'; bitmap: ImageBitmap; timestamp: number };

export type VisionWorkerResponse =
  | { type: 'ready' }
  | { type: 'result'; result: VisionFrameResult }
  | { type: 'error'; message: string };
