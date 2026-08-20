export type CameraErrorCode = 'permission-denied' | 'not-found' | 'busy' | 'unknown';

export class CameraError extends Error {
  constructor(public readonly code: CameraErrorCode, message: string) {
    super(message);
  }
}

export type CameraFacingMode = 'user' | 'environment';

export interface CameraSession {
  stream: MediaStream;
  facingMode: CameraFacingMode;
  mirrored: boolean;
  canSwitch: boolean;
}

export class CameraController {
  private stream: MediaStream | null = null;
  private devices: MediaDeviceInfo[] = [];
  private currentDeviceId?: string;
  private currentFacingMode: CameraFacingMode = 'user';

  async start(video: HTMLVideoElement): Promise<CameraSession> {
    this.stop();
    try {
      await this.open(video, { facingMode: 'user' });
      await this.refreshDevices();
      return this.session();
    } catch (error) {
      this.stream = null;
      throw this.mapError(error);
    }
  }

  async switchCamera(video: HTMLVideoElement): Promise<CameraSession> {
    if (!this.stream?.active || !this.currentDeviceId) throw new CameraError('not-found', '摄像头尚未启动');
    if (!this.canSwitch) throw new CameraError('not-found', '当前设备只有一个镜头');

    const originalDeviceId = this.currentDeviceId;
    const originalFacingMode = this.currentFacingMode;
    const currentIndex = Math.max(0, this.devices.findIndex((device) => device.deviceId === originalDeviceId));
    const target = this.devices[(currentIndex + 1) % this.devices.length];
    this.stopStream();
    try {
      await this.open(video, { deviceId: target.deviceId, facingMode: this.inferFacingMode(target, originalFacingMode === 'user' ? 'environment' : 'user') });
      return this.session();
    } catch (error) {
      try {
        await this.open(video, { deviceId: originalDeviceId, facingMode: originalFacingMode });
      } catch {
        this.stream = null;
      }
      throw this.mapError(error);
    }
  }

  setEnabled(enabled: boolean): void {
    this.stream?.getVideoTracks().forEach((track) => { track.enabled = enabled; });
  }

  stop(): void {
    this.stopStream();
    this.devices = [];
    this.currentDeviceId = undefined;
    this.currentFacingMode = 'user';
  }

  get active(): boolean {
    return Boolean(this.stream?.active);
  }

  get canSwitch(): boolean {
    return this.devices.filter((device) => Boolean(device.deviceId)).length > 1;
  }

  get facingMode(): CameraFacingMode {
    return this.currentFacingMode;
  }

  get mirrored(): boolean {
    return this.currentFacingMode === 'user';
  }

  private async open(
    video: HTMLVideoElement,
    selection: { deviceId?: string; facingMode: CameraFacingMode },
  ): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 },
        facingMode: selection.deviceId ? undefined : { ideal: selection.facingMode },
        deviceId: selection.deviceId ? { exact: selection.deviceId } : undefined,
      },
    });
    const settings = stream.getVideoTracks()[0]?.getSettings();
    this.stream = stream;
    this.currentDeviceId = settings?.deviceId || selection.deviceId;
    this.currentFacingMode = settings?.facingMode === 'environment' || settings?.facingMode === 'user'
      ? settings.facingMode
      : selection.facingMode;
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
  }

  private async refreshDevices(): Promise<void> {
    try {
      this.devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
      if (!this.currentDeviceId) this.currentDeviceId = this.devices[0]?.deviceId;
    } catch {
      this.devices = [];
    }
  }

  private inferFacingMode(device: MediaDeviceInfo, fallback: CameraFacingMode): CameraFacingMode {
    const label = device.label.toLowerCase();
    if (/back|rear|environment|后置|背面/.test(label)) return 'environment';
    if (/front|facetime|user|前置|正面/.test(label)) return 'user';
    return fallback;
  }

  private session(): CameraSession {
    if (!this.stream) throw new CameraError('not-found', '摄像头尚未启动');
    return {
      stream: this.stream,
      facingMode: this.currentFacingMode,
      mirrored: this.mirrored,
      canSwitch: this.canSwitch,
    };
  }

  private stopStream(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private mapError(error: unknown): CameraError {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return new CameraError('permission-denied', '摄像头权限被拒绝');
    if (name === 'NotFoundError') return new CameraError('not-found', '未找到可用摄像头');
    if (name === 'NotReadableError' || name === 'AbortError') return new CameraError('busy', '摄像头可能正被其他应用占用');
    return new CameraError('unknown', error instanceof Error ? error.message : '无法启动摄像头');
  }
}
