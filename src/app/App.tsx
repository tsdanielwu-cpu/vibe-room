import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExpressionSnapshot } from './experience-state';
import { CameraController, CameraError } from '../camera/camera-controller';
import type { ExpressionState } from '../config/experience-config';
import { getInitialWelcomeQuality, type WelcomeQualityPresetId } from '../config/quality-presets';
import type { EffectRenderer, RenderStats } from '../effects/effect-renderer';
import { LiveRoom } from '../components/LiveRoom/LiveRoom';
import { WelcomeScreen } from '../components/WelcomeScreen/WelcomeScreen';
import { SignalProcessor } from '../vision/signal-processor';
import { VisionClient } from '../vision/vision-client';
import type { VisionFrameResult } from '../vision/vision-types';

type Phase = 'welcome' | 'starting' | 'live' | 'error';
const initialSnapshot: ExpressionSnapshot = { state: 'neutral', calibrated: false, calibrationProgress: 0, smileScore: 0, laughScore: 0 };
const VISION_UI_INTERVAL_MS = 200;

let effectRendererModulePromise: Promise<typeof import('../effects/effect-renderer')> | undefined;

function loadEffectRendererModule() {
  effectRendererModulePromise ??= import('../effects/effect-renderer');
  return effectRendererModulePromise;
}

export function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef(new CameraController());
  const visionRef = useRef<VisionClient | null>(null);
  const signalRef = useRef(new SignalProcessor());
  const rendererRef = useRef<EffectRenderer | null>(null);
  const phaseRef = useRef<Phase>('welcome');
  const pausedRef = useRef(false);
  const mobileLikeRef = useRef(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760);
  const cameraMirroredRef = useRef(true);
  const sessionRef = useRef(0);
  const snapshotRef = useRef(initialSnapshot);
  const visionUiRef = useRef({ lastCommitAt: 0, faceTracked: false, bodyTracked: false });
  const [phase, setPhaseState] = useState<Phase>('welcome');
  const [error, setError] = useState<string>();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [faceTracked, setFaceTracked] = useState(false);
  const [bodyTracked, setBodyTracked] = useState(false);
  const [visionFps, setVisionFps] = useState(0);
  const [renderStats, setRenderStats] = useState<RenderStats>({ fps: 0, particles: 0 });
  const [quality, setQuality] = useState<WelcomeQualityPresetId>(() => {
    return getInitialWelcomeQuality({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      mobileLike: mobileLikeRef.current,
    });
  });
  const [paused, setPaused] = useState(false);
  const [cameraMirrored, setCameraMirrored] = useState(true);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [visionWarning, setVisionWarning] = useState<string>();
  const debug = new URLSearchParams(window.location.search).get('debug') === '1';

  const setPhase = (next: Phase) => { phaseRef.current = next; setPhaseState(next); };

  const handleVisionResult = useCallback((result: VisionFrameResult) => {
    const hasFace = result.faceLandmarks.length > 0;
    const hasBody = result.poseLandmarks.length > 0;
    const previous = snapshotRef.current;
    const next = signalRef.current.update(result.blendshapes, result.timestamp, hasFace);
    snapshotRef.current = next;

    const ui = visionUiRef.current;
    const criticalUiChange = previous.state !== next.state
      || previous.calibrated !== next.calibrated
      || ui.faceTracked !== hasFace
      || ui.bodyTracked !== hasBody;
    if (criticalUiChange || result.timestamp - ui.lastCommitAt >= VISION_UI_INTERVAL_MS) {
      ui.lastCommitAt = result.timestamp;
      ui.faceTracked = hasFace;
      ui.bodyTracked = hasBody;
      setSnapshot(next);
      setFaceTracked(hasFace);
      setBodyTracked(hasBody);
      setVisionFps(result.visionFps);
    }
    rendererRef.current?.setExpression(pausedRef.current ? 'neutral' : next.state);
    rendererRef.current?.setTracking(result.poseLandmarks, result.mask, result.timestamp, result.faceLandmarks);
  }, []);

  const startVisionLoop = useCallback(() => {
    if (!videoRef.current || !visionRef.current || pausedRef.current) return;
    visionRef.current.start(videoRef.current, handleVisionResult, (visionError) => setVisionWarning(visionError.message));
  }, [handleVisionResult]);

  const startExperience = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const sessionId = ++sessionRef.current;
    setError(undefined); setVisionWarning(undefined); setPhase('starting');
    try {
      const [{ EffectRenderer }, cameraSession] = await Promise.all([
        loadEffectRendererModule(),
        cameraRef.current.start(videoRef.current),
      ]);
      if (sessionRef.current !== sessionId) return;
      rendererRef.current?.dispose();
      rendererRef.current = new EffectRenderer(canvasRef.current, videoRef.current, mobileLikeRef.current);
      cameraMirroredRef.current = cameraSession.mirrored;
      setCameraMirrored(cameraSession.mirrored);
      setCanSwitchCamera(cameraSession.canSwitch);
      rendererRef.current.setMirrored(cameraSession.mirrored);
      rendererRef.current.setQuality(quality);
      rendererRef.current.onStats(setRenderStats);
      rendererRef.current.start();
      visionRef.current?.dispose();
      visionRef.current = new VisionClient();
      try {
        await visionRef.current.init();
        if (sessionRef.current !== sessionId) return;
        setPhase('live');
        startVisionLoop();
      } catch (visionError) {
        if (sessionRef.current !== sessionId) return;
        const message = visionError instanceof Error ? visionError.message : '视觉模型加载失败';
        if (debug) {
          setVisionWarning(`视觉模型未就绪，已进入调试模式：${message}`);
          setPhase('live');
        } else {
          throw new Error(`视觉模型加载失败：${message}`);
        }
      }
    } catch (startError) {
      if (sessionRef.current !== sessionId) return;
      visionRef.current?.dispose(); visionRef.current = null;
      rendererRef.current?.dispose(); rendererRef.current = null;
      cameraRef.current.stop();
      if (videoRef.current) videoRef.current.srcObject = null;
      if (startError instanceof CameraError) setError(startError.message);
      else setError(startError instanceof Error ? startError.message : '无法启动体验');
      setPhase('error');
    }
  }, [debug, quality, startVisionLoop]);

  const stopExperience = useCallback(() => {
    sessionRef.current += 1;
    visionRef.current?.dispose(); visionRef.current = null;
    rendererRef.current?.dispose(); rendererRef.current = null;
    cameraRef.current.stop();
    if (videoRef.current) videoRef.current.srcObject = null;
    signalRef.current.reset();
    snapshotRef.current = initialSnapshot;
    visionUiRef.current = { lastCommitAt: 0, faceTracked: false, bodyTracked: false };
    setSnapshot(initialSnapshot); setFaceTracked(false); setBodyTracked(false); setVisionFps(0); setRenderStats({ fps: 0, particles: 0 });
    pausedRef.current = false; setPaused(false); setPhase('welcome');
    cameraMirroredRef.current = true; setCameraMirrored(true); setCanSwitchCamera(false); setCameraSwitching(false);
  }, []);

  const switchCamera = useCallback(async () => {
    const video = videoRef.current;
    if (!video || phaseRef.current !== 'live' || cameraSwitching) return;
    setCameraSwitching(true);
    setVisionWarning(undefined);
    visionRef.current?.stopLoop();
    try {
      const cameraSession = await cameraRef.current.switchCamera(video);
      cameraMirroredRef.current = cameraSession.mirrored;
      setCameraMirrored(cameraSession.mirrored);
      setCanSwitchCamera(cameraSession.canSwitch);
      rendererRef.current?.setMirrored(cameraSession.mirrored);
      signalRef.current.reset();
      snapshotRef.current = initialSnapshot;
      visionUiRef.current = { lastCommitAt: 0, faceTracked: false, bodyTracked: false };
      setSnapshot(initialSnapshot);
      setFaceTracked(false);
      setBodyTracked(false);
    } catch (switchError) {
      setCanSwitchCamera(cameraRef.current.canSwitch);
      setVisionWarning(switchError instanceof CameraError ? switchError.message : '切换摄像头失败，请重试');
    } finally {
      setCameraSwitching(false);
      if (!pausedRef.current && phaseRef.current === 'live') startVisionLoop();
    }
  }, [cameraSwitching, startVisionLoop]);

  const startDebugExperience = useCallback(async () => {
    if (!canvasRef.current || !videoRef.current) return;
    const sessionId = ++sessionRef.current;
    setError(undefined); setVisionWarning(undefined); setPhase('starting');
    try {
      const { EffectRenderer } = await loadEffectRendererModule();
      if (sessionRef.current !== sessionId) return;
      rendererRef.current?.dispose();
      rendererRef.current = new EffectRenderer(canvasRef.current, videoRef.current, mobileLikeRef.current);
      rendererRef.current.setQuality(quality);
      rendererRef.current.onStats(setRenderStats);
      rendererRef.current.start();
      rendererRef.current.setDebugSilhouette();
      const debugSnapshot = { ...initialSnapshot, calibrated: true, calibrationProgress: 1 };
      snapshotRef.current = debugSnapshot;
      visionUiRef.current.faceTracked = true;
      visionUiRef.current.bodyTracked = true;
      setFaceTracked(true);
      setBodyTracked(true);
      setSnapshot(debugSnapshot);
      setVisionWarning('正在验证本地视觉模型，调试表情按钮已可使用。');
      setPhase('live');
      visionRef.current?.dispose();
      visionRef.current = new VisionClient();
      await visionRef.current.init();
      if (sessionRef.current !== sessionId) return;
      setVisionWarning('本地视觉模型已就绪。当前调试演示不读取摄像头帧。');
    } catch (visionError) {
      if (sessionRef.current !== sessionId) return;
      if (!rendererRef.current) {
        setError(visionError instanceof Error ? visionError.message : '无法启动调试体验');
        setPhase('error');
        return;
      }
      setVisionWarning(`视觉模型验证失败，手动特效仍可使用：${visionError instanceof Error ? visionError.message : '未知错误'}`);
    }
  }, [quality]);

  useEffect(() => {
    const onResize = () => rendererRef.current?.resize();
    const onVisibility = () => {
      const visible = !document.hidden;
      cameraRef.current.setEnabled(visible);
      if (!visible) { visionRef.current?.stopLoop(); rendererRef.current?.stop(); }
      else if (phaseRef.current === 'live') { rendererRef.current?.start(); startVisionLoop(); }
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVisibility); stopExperience(); };
  }, [startVisionLoop, stopExperience]);

  useEffect(() => {
    if (phase === 'live') startVisionLoop();
  }, [phase, startVisionLoop]);

  return <main className={`app-shell phase-${phase}`}>
    <video ref={videoRef} className={`camera-feed ${cameraMirrored ? 'is-mirrored' : ''}`} autoPlay muted playsInline aria-label="摄像头预览" />
    <canvas ref={canvasRef} className="effect-canvas" aria-hidden="true" />
    {(phase === 'welcome' || phase === 'starting' || phase === 'error') && <WelcomeScreen loading={phase === 'starting'} error={phase === 'error' ? error : undefined} quality={quality} onQualityChange={setQuality} onStart={startExperience} onDebugStart={debug && phase !== 'starting' ? startDebugExperience : undefined} />}
    {phase === 'live' && <LiveRoom expression={snapshot.state} calibrated={snapshot.calibrated} calibrationProgress={snapshot.calibrationProgress} faceTracked={faceTracked} bodyTracked={bodyTracked} visionFps={visionFps} renderStats={renderStats} paused={paused} cameraSwitching={cameraSwitching} canSwitchCamera={canSwitchCamera} debug={debug} visionWarning={visionWarning} onSwitchCamera={switchCamera}
      onPauseToggle={() => { const next = !pausedRef.current; pausedRef.current = next; setPaused(next); rendererRef.current?.setExpression(next ? 'neutral' : snapshotRef.current.state); if (next) visionRef.current?.stopLoop(); else startVisionLoop(); }}
      onRecalibrate={() => { signalRef.current.reset(); snapshotRef.current = initialSnapshot; visionUiRef.current.lastCommitAt = 0; setSnapshot(initialSnapshot); }} onStop={stopExperience}
      onDebugExpression={(state: ExpressionState) => { const next = { ...snapshotRef.current, state, calibrated: true, calibrationProgress: 1 }; snapshotRef.current = next; setSnapshot(next); rendererRef.current?.setExpression(state); }} />}
  </main>;
}
