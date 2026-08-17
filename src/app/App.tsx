import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExpressionSnapshot } from './experience-state';
import { CameraController, CameraError } from '../camera/camera-controller';
import type { ExpressionState } from '../config/experience-config';
import type { QualityPresetId } from '../config/quality-presets';
import { EffectRenderer, type RenderStats } from '../effects/effect-renderer';
import { LiveRoom } from '../components/LiveRoom/LiveRoom';
import { WelcomeScreen } from '../components/WelcomeScreen/WelcomeScreen';
import { SignalProcessor } from '../vision/signal-processor';
import { VisionClient } from '../vision/vision-client';
import type { VisionFrameResult } from '../vision/vision-types';

type Phase = 'welcome' | 'starting' | 'live' | 'error';
const initialSnapshot: ExpressionSnapshot = { state: 'neutral', calibrated: false, calibrationProgress: 0, smileScore: 0, laughScore: 0 };

export function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef(new CameraController());
  const visionRef = useRef<VisionClient | null>(null);
  const signalRef = useRef(new SignalProcessor());
  const rendererRef = useRef<EffectRenderer | null>(null);
  const phaseRef = useRef<Phase>('welcome');
  const pausedRef = useRef(false);
  const [phase, setPhaseState] = useState<Phase>('welcome');
  const [error, setError] = useState<string>();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [faceTracked, setFaceTracked] = useState(false);
  const [bodyTracked, setBodyTracked] = useState(false);
  const [visionFps, setVisionFps] = useState(0);
  const [renderStats, setRenderStats] = useState<RenderStats>({ fps: 0, particles: 0 });
  const [quality, setQuality] = useState<QualityPresetId>(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced';
    const mobileLike = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    return mobileLike ? 'standard' : 'high';
  });
  const [paused, setPaused] = useState(false);
  const [visionWarning, setVisionWarning] = useState<string>();
  const debug = new URLSearchParams(window.location.search).get('debug') === '1';

  const setPhase = (next: Phase) => { phaseRef.current = next; setPhaseState(next); };

  const handleVisionResult = useCallback((result: VisionFrameResult) => {
    const next = signalRef.current.update(result.blendshapes, result.timestamp, result.faceLandmarks.length > 0);
    setSnapshot(next);
    setFaceTracked(result.faceLandmarks.length > 0);
    setBodyTracked(result.poseLandmarks.length > 0);
    setVisionFps(result.visionFps);
    rendererRef.current?.setExpression(pausedRef.current ? 'neutral' : next.state);
    rendererRef.current?.setTracking(result.poseLandmarks, result.mask, result.timestamp, result.faceLandmarks);
  }, []);

  const startVisionLoop = useCallback(() => {
    if (!videoRef.current || !visionRef.current || pausedRef.current) return;
    visionRef.current.start(videoRef.current, handleVisionResult, (visionError) => setVisionWarning(visionError.message));
  }, [handleVisionResult]);

  const startExperience = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setError(undefined); setVisionWarning(undefined); setPhase('starting');
    try {
      await cameraRef.current.start(videoRef.current);
      rendererRef.current?.dispose();
      rendererRef.current = new EffectRenderer(canvasRef.current, videoRef.current);
      rendererRef.current.setQuality(quality);
      rendererRef.current.onStats(setRenderStats);
      rendererRef.current.start();
      visionRef.current?.dispose();
      visionRef.current = new VisionClient();
      try {
        await visionRef.current.init();
        setPhase('live');
        startVisionLoop();
      } catch (visionError) {
        const message = visionError instanceof Error ? visionError.message : '视觉模型加载失败';
        if (debug) {
          setVisionWarning(`视觉模型未就绪，已进入调试模式：${message}`);
          setPhase('live');
        } else {
          throw new Error(`视觉模型加载失败：${message}`);
        }
      }
    } catch (startError) {
      rendererRef.current?.dispose(); rendererRef.current = null;
      if (startError instanceof CameraError) setError(startError.message);
      else setError(startError instanceof Error ? startError.message : '无法启动体验');
      setPhase('error');
    }
  }, [debug, quality, startVisionLoop]);

  const stopExperience = useCallback(() => {
    visionRef.current?.dispose(); visionRef.current = null;
    rendererRef.current?.dispose(); rendererRef.current = null;
    cameraRef.current.stop();
    if (videoRef.current) videoRef.current.srcObject = null;
    signalRef.current.reset(); setSnapshot(initialSnapshot); pausedRef.current = false; setPaused(false); setPhase('welcome');
  }, []);

  const startDebugExperience = useCallback(async () => {
    if (!canvasRef.current || !videoRef.current) return;
    rendererRef.current?.dispose();
    rendererRef.current = new EffectRenderer(canvasRef.current, videoRef.current);
    rendererRef.current.setQuality(quality);
    rendererRef.current.onStats(setRenderStats);
    rendererRef.current.start();
    rendererRef.current.setDebugSilhouette();
    setBodyTracked(true);
    setSnapshot({ ...initialSnapshot, calibrated: true, calibrationProgress: 1 });
    setVisionWarning('正在验证本地视觉模型，调试表情按钮已可使用。');
    setError(undefined);
    setPhase('live');
    visionRef.current?.dispose();
    visionRef.current = new VisionClient();
    try {
      await visionRef.current.init();
      setVisionWarning('本地视觉模型已就绪。当前调试演示不读取摄像头帧。');
    } catch (visionError) {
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
    <video ref={videoRef} className="camera-feed" autoPlay muted playsInline aria-label="摄像头预览" />
    <canvas ref={canvasRef} className="effect-canvas" aria-hidden="true" />
    {(phase === 'welcome' || phase === 'starting' || phase === 'error') && <WelcomeScreen loading={phase === 'starting'} error={phase === 'error' ? error : undefined} onStart={startExperience} onDebugStart={debug && phase !== 'starting' ? startDebugExperience : undefined} />}
    {phase === 'live' && <LiveRoom expression={snapshot.state} calibrated={snapshot.calibrated} calibrationProgress={snapshot.calibrationProgress} faceTracked={faceTracked} bodyTracked={bodyTracked} visionFps={visionFps} renderStats={renderStats} quality={quality} paused={paused} debug={debug} visionWarning={visionWarning}
      onApplyQuality={(next) => { setQuality(next); rendererRef.current?.setQuality(next); }}
      onPauseToggle={() => { const next = !pausedRef.current; pausedRef.current = next; setPaused(next); rendererRef.current?.setExpression(next ? 'neutral' : snapshot.state); if (next) visionRef.current?.stopLoop(); else startVisionLoop(); }}
      onRecalibrate={() => { signalRef.current.reset(); setSnapshot(initialSnapshot); }} onStop={stopExperience}
      onDebugExpression={(state: ExpressionState) => { const next = { ...snapshot, state, calibrated: true, calibrationProgress: 1 }; setSnapshot(next); rendererRef.current?.setExpression(state); }} />}
  </main>;
}
