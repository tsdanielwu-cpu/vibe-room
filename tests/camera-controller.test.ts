import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraController, CameraError } from '../src/camera/camera-controller';

const makeTrack = (deviceId: string, facingMode: 'user' | 'environment') => ({
  stop: vi.fn(),
  enabled: true,
  getSettings: () => ({ deviceId, facingMode }),
});

const makeStream = (track: ReturnType<typeof makeTrack>) => ({
  active: true,
  getTracks: () => [track],
  getVideoTracks: () => [track],
}) as unknown as MediaStream;

const makeVideo = () => {
  const video = document.createElement('video');
  vi.spyOn(video, 'play').mockResolvedValue();
  return video;
};

describe('CameraController', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('enumerates cameras after permission and switches to the next device', async () => {
    const front = makeTrack('front', 'user');
    const rear = makeTrack('rear', 'environment');
    const getUserMedia = vi.fn()
      .mockResolvedValueOnce(makeStream(front))
      .mockResolvedValueOnce(makeStream(rear));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'videoinput', deviceId: 'front', label: 'Front Camera' },
          { kind: 'videoinput', deviceId: 'rear', label: 'Back Camera' },
        ]),
      },
    });
    const controller = new CameraController();
    const video = makeVideo();

    await controller.start(video);
    const result = await controller.switchCamera(video);

    expect(front.stop).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenLastCalledWith(expect.objectContaining({
      video: expect.objectContaining({ deviceId: { exact: 'rear' } }),
    }));
    expect(result.facingMode).toBe('environment');
    expect(result.mirrored).toBe(false);
    expect(controller.canSwitch).toBe(true);
  });

  it('reports a single-camera device without stopping the active stream', async () => {
    const front = makeTrack('front', 'user');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(makeStream(front)),
        enumerateDevices: vi.fn().mockResolvedValue([{ kind: 'videoinput', deviceId: 'front', label: 'Front Camera' }]),
      },
    });
    const controller = new CameraController();
    const video = makeVideo();
    await controller.start(video);

    await expect(controller.switchCamera(video)).rejects.toEqual(expect.objectContaining<Partial<CameraError>>({ code: 'not-found' }));
    expect(front.stop).not.toHaveBeenCalled();
  });

  it('restores the original camera when switching fails', async () => {
    const front = makeTrack('front', 'user');
    const restoredFront = makeTrack('front', 'user');
    const getUserMedia = vi.fn()
      .mockResolvedValueOnce(makeStream(front))
      .mockRejectedValueOnce(new DOMException('busy', 'NotReadableError'))
      .mockResolvedValueOnce(makeStream(restoredFront));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'videoinput', deviceId: 'front', label: 'Front Camera' },
          { kind: 'videoinput', deviceId: 'rear', label: 'Back Camera' },
        ]),
      },
    });
    const controller = new CameraController();
    const video = makeVideo();
    await controller.start(video);

    await expect(controller.switchCamera(video)).rejects.toEqual(expect.objectContaining<Partial<CameraError>>({ code: 'busy' }));
    expect(getUserMedia).toHaveBeenCalledTimes(3);
    expect(video.srcObject).toBeTruthy();
    expect(controller.facingMode).toBe('user');
  });
});
