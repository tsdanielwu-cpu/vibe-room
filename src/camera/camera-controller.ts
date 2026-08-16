export type CameraErrorCode = 'permission-denied' | 'not-found' | 'busy' | 'unknown';

export class CameraError extends Error {
  constructor(public readonly code: CameraErrorCode, message: string) {
    super(message);
  }
}

export class CameraController {
  private stream: MediaStream | null = null;

  async start(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
    this.stop();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: deviceId ? undefined : 'user',
          deviceId: deviceId ? { exact: deviceId } : undefined,
        },
      });
      video.srcObject = this.stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      return this.stream;
    } catch (error) {
      this.stream = null;
      throw this.mapError(error);
    }
  }

  setEnabled(enabled: boolean): void {
    this.stream?.getVideoTracks().forEach((track) => { track.enabled = enabled; });
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  get active(): boolean {
    return Boolean(this.stream?.active);
  }

  private mapError(error: unknown): CameraError {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return new CameraError('permission-denied', '摄像头权限被拒绝');
    if (name === 'NotFoundError') return new CameraError('not-found', '未找到可用摄像头');
    if (name === 'NotReadableError' || name === 'AbortError') return new CameraError('busy', '摄像头可能正被其他应用占用');
    return new CameraError('unknown', error instanceof Error ? error.message : '无法启动摄像头');
  }
}
