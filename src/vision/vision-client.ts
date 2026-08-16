import { visionConfig } from '../config/experience-config';
import type { VisionFrameResult, VisionWorkerResponse } from './vision-types';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';

export class VisionClient {
  private worker: Worker | null = null;
  private ready = false;
  private framePending = false;
  private animationFrame = 0;
  private lastSentAt = 0;
  private resultHandler: ((result: VisionFrameResult) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;

  async init(): Promise<void> {
    if (this.worker && this.ready) return;
    this.worker = new Worker(new URL('./vision-worker.ts', import.meta.url), { type: 'module' });
    await new Promise<void>((resolve, reject) => {
      if (!this.worker) return reject(new Error('无法创建视觉 Worker'));
      const onMessage = (event: MessageEvent<VisionWorkerResponse>) => {
        if (event.data.type === 'ready') {
          this.ready = true;
          this.worker?.removeEventListener('message', onMessage);
          resolve();
        } else if (event.data.type === 'error') {
          this.worker?.removeEventListener('message', onMessage);
          reject(new Error(event.data.message));
        }
      };
      this.worker.addEventListener('message', onMessage, { once: false });
      this.worker.addEventListener('error', (event) => reject(new Error(event.message)), { once: true });
      this.worker.postMessage({
        type: 'init',
        wasmLoaderPath,
        wasmBinaryPath,
        faceModelPath: visionConfig.faceModelPath,
        poseModelPath: visionConfig.poseModelPath,
      });
    });

    if (!this.worker) return;
    this.worker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
      if (event.data.type === 'result') {
        this.framePending = false;
        this.resultHandler?.(event.data.result);
      } else if (event.data.type === 'error') {
        this.framePending = false;
        this.errorHandler?.(new Error(event.data.message));
      }
    };
  }

  start(
    video: HTMLVideoElement,
    onResult: (result: VisionFrameResult) => void,
    onError: (error: Error) => void,
  ): void {
    this.stopLoop();
    this.resultHandler = onResult;
    this.errorHandler = onError;

    const tick = async (now: number) => {
      this.animationFrame = requestAnimationFrame(tick);
      if (!this.ready || !this.worker || this.framePending || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      if (now - this.lastSentAt < visionConfig.targetIntervalMs) return;
      this.lastSentAt = now;
      try {
        const bitmap = await createImageBitmap(video);
        this.framePending = true;
        this.worker.postMessage({ type: 'frame', bitmap, timestamp: performance.now() }, [bitmap]);
      } catch (error) {
        this.framePending = false;
        onError(error instanceof Error ? error : new Error('无法读取摄像头帧'));
      }
    };
    this.animationFrame = requestAnimationFrame(tick);
  }

  stopLoop(): void {
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.framePending = false;
  }

  dispose(): void {
    this.stopLoop();
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
  }
}
