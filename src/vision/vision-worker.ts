/// <reference lib="webworker" />
import { FaceLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark, VisionFrameResult, VisionWorkerRequest, VisionWorkerResponse } from './vision-types';

const worker = self as DedicatedWorkerGlobalScope;
let faceLandmarker: FaceLandmarker | null = null;
let poseLandmarker: PoseLandmarker | null = null;
let lastFrameAt = 0;
let smoothedFps = 0;

const post = (message: VisionWorkerResponse, transfer: Transferable[] = []) => worker.postMessage(message, transfer);

const toLandmarks = (landmarks: Array<{ x: number; y: number; z: number; visibility?: number; presence?: number }> = []): NormalizedLandmark[] =>
  landmarks.map(({ x, y, z, visibility, presence }) => ({ x, y, z, visibility, presence }));

worker.onmessage = async (event: MessageEvent<VisionWorkerRequest>) => {
  const message = event.data;
  try {
    if (message.type === 'init') {
      const vision = {
        wasmLoaderPath: message.wasmLoaderPath,
        wasmBinaryPath: message.wasmBinaryPath,
      };
      const createLandmarkers = async (delegate: 'GPU' | 'CPU') => Promise.all([
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: message.faceModelPath, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: message.poseModelPath, delegate },
          runningMode: 'VIDEO',
          numPoses: 1,
          outputSegmentationMasks: true,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
      ] as const);
      try {
        [faceLandmarker, poseLandmarker] = await createLandmarkers('GPU');
      } catch {
        faceLandmarker?.close(); poseLandmarker?.close();
        faceLandmarker = null; poseLandmarker = null;
        [faceLandmarker, poseLandmarker] = await createLandmarkers('CPU');
      }
      post({ type: 'ready' });
      return;
    }

    if (!faceLandmarker || !poseLandmarker) throw new Error('视觉模型尚未初始化');
    const { bitmap, timestamp } = message;
    const startedAt = performance.now();
    const face = faceLandmarker.detectForVideo(bitmap, timestamp);
    const pose = poseLandmarker.detectForVideo(bitmap, timestamp);
    bitmap.close();

    const blendshapes: Record<string, number> = {};
    face.faceBlendshapes[0]?.categories.forEach((category) => {
      blendshapes[category.categoryName] = category.score;
    });

    let maskValues: Float32Array | undefined;
    let maskWidth = 0;
    let maskHeight = 0;
    const mask = pose.segmentationMasks?.[0];
    if (mask) {
      maskValues = new Float32Array(mask.getAsFloat32Array());
      maskWidth = mask.width;
      maskHeight = mask.height;
      mask.close();
    }

    const elapsed = Math.max(1, performance.now() - startedAt);
    const wallElapsed = lastFrameAt ? Math.max(1, timestamp - lastFrameAt) : elapsed;
    const instantFps = 1000 / wallElapsed;
    smoothedFps = smoothedFps === 0 ? instantFps : smoothedFps * 0.8 + instantFps * 0.2;
    lastFrameAt = timestamp;

    const result: VisionFrameResult = {
      timestamp,
      blendshapes,
      faceLandmarks: toLandmarks(face.faceLandmarks[0]),
      poseLandmarks: toLandmarks(pose.landmarks[0]),
      mask: maskValues ? { width: maskWidth, height: maskHeight, values: maskValues } : undefined,
      visionFps: smoothedFps,
    };
    post({ type: 'result', result }, maskValues ? [maskValues.buffer] : []);
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : '视觉推理失败' });
  }
};

worker.addEventListener('close', () => {
  faceLandmarker?.close();
  poseLandmarker?.close();
});
