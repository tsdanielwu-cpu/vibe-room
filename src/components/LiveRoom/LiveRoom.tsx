import { CameraRotate, GearSix, LockKey, Pause, Play, Smiley, Stop, X } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import type { ExpressionState } from '../../config/experience-config';
import type { QualityPresetId } from '../../config/quality-presets';
import { qualityPresetOrder, qualityPresets } from '../../config/quality-presets';
import type { RenderStats } from '../../effects/effect-renderer';
import { OptionWheel } from '../OptionWheel/OptionWheel';

interface LiveRoomProps {
  expression: ExpressionState;
  calibrated: boolean;
  calibrationProgress: number;
  faceTracked: boolean;
  bodyTracked: boolean;
  visionFps: number;
  renderStats: RenderStats;
  quality: QualityPresetId;
  paused: boolean;
  debug: boolean;
  visionWarning?: string;
  onApplyQuality: (quality: QualityPresetId) => void;
  onPauseToggle: () => void;
  onRecalibrate: () => void;
  onStop: () => void;
  onDebugExpression: (state: ExpressionState) => void;
}

const expressionCopy: Record<ExpressionState, { title: string; detail: string; prompt: string }> = {
  neutral: { title: '等待表情', detail: '看向镜头，先试着微笑', prompt: '微笑时，雨幕会从画面上方落下。' },
  smile: { title: '微笑中', detail: '雨幕已激活，继续保持', prompt: '再笑开一点，触发烟花。' },
  laugh: { title: '大笑中', detail: '同色系球形烟花持续升起', prompt: '摆动头部推开火花，感受粒子弹性反射。' },
};

export function LiveRoom(props: LiveRoomProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stagedQuality, setStagedQuality] = useState<QualityPresetId>(props.quality);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  const time = useMemo(() => `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`, [elapsed]);
  const copy = expressionCopy[props.expression];
  const trackingLabel = props.bodyTracked ? '轮廓碰撞已就绪' : '正在寻找身体轮廓';

  return <section className="live-room" aria-label="AR 互动直播间">
    <header className="live-topbar">
      <div className="wordmark">VIBE<span>ROOM</span></div>
      <div className="live-status"><i /> LOCAL LIVE <span>{time}</span></div>
      <div className="top-actions">
        <button className="icon-button" type="button" aria-label="切换摄像头"><CameraRotate size={19} /></button>
        <button className="icon-button" type="button" aria-label="打开特效设置" onClick={() => setSettingsOpen(true)}><GearSix size={19} /></button>
      </div>
    </header>

    <aside className="play-guide surface-panel">
      <h2>用表情控制天气</h2>
      <div className="guide-row"><span className="face-glyph"><Smiley size={19} /></span><p><strong>保持微笑</strong><small>雨幕持续落下</small></p></div>
      <div className="guide-row"><span className="face-glyph"><Smiley size={19} weight="fill" /></span><p><strong>放声大笑</strong><small>球形烟花从下方升起</small></p></div>
    </aside>

    <aside className="tracking-rail">
      <div className="surface-panel signal-panel">
        <div className="panel-label"><span>当前表情</span><i className={props.faceTracked ? 'signal-ready' : ''} /></div>
        <strong className="signal-title">{props.calibrated ? copy.title : '正在校准'}</strong>
        <small>{props.calibrated ? copy.detail : `保持自然表情 ${Math.round(props.calibrationProgress * 100)}%`}</small>
      </div>
      <div className="surface-panel signal-panel">
        <div className="panel-label"><span>身体追踪</span><b>{props.bodyTracked ? '稳定' : '等待'}</b></div>
        <strong className="tracking-title">{trackingLabel}</strong>
        <small>{props.bodyTracked ? '头部、躯干与可见肢体已识别' : '请退后一点，让上半身进入画面'}</small>
      </div>
      <div className="privacy-panel"><span className="privacy-lock"><LockKey size={15} weight="bold" /></span><span><strong>仅在此设备处理</strong>摄像头画面和识别结果不会上传。</span></div>
      {props.visionWarning && <div className="warning-panel" role="status">{props.visionWarning}</div>}
    </aside>

    <footer className="live-bottom">
      <div className="live-prompt"><strong>{props.paused ? '体验已暂停' : copy.prompt}</strong><span>{props.paused ? '恢复后继续使用表情控制特效。' : '表情持续时，对应特效会持续。'}</span></div>
      <div className="control-cluster">
        <button className="secondary-button" type="button" onClick={props.onPauseToggle}>{props.paused ? <Play size={17} weight="fill" /> : <Pause size={17} weight="fill" />}{props.paused ? '继续' : '暂停'}</button>
        <button className="primary-button compact" type="button" onClick={props.onRecalibrate}>重新校准</button>
        <button className="icon-button" type="button" aria-label="停止摄像头" onClick={props.onStop}><Stop size={18} weight="fill" /></button>
      </div>
      {props.debug && <div className="performance-readout">RENDER {Math.round(props.renderStats.fps)} FPS<br />VISION {Math.round(props.visionFps)} FPS<br />{props.renderStats.particles} PARTICLES</div>}
    </footer>

    {props.debug && <div className="debug-controls" aria-label="调试表情">
      {(['neutral', 'smile', 'laugh'] as ExpressionState[]).map((state) => <button key={state} onClick={() => props.onDebugExpression(state)}>{state}</button>)}
    </div>}

    {settingsOpen && <div className="settings-backdrop" role="presentation" onMouseDown={() => setSettingsOpen(false)}>
      <aside className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="quality-title" onMouseDown={(event) => event.stopPropagation()}>
        <header><h2 id="quality-title">特效强度</h2><button className="icon-button" aria-label="关闭设置" onClick={() => setSettingsOpen(false)}><X size={19} /></button></header>
        <div className="wheel-shell"><div className="wheel-axis" /><div className="wheel-focus" /><OptionWheel items={qualityPresetOrder.map((id) => qualityPresets[id].label)} defaultSelected={qualityPresetOrder.indexOf(props.quality)} onChange={(index) => setStagedQuality(qualityPresetOrder[index])} /></div>
        <div className="quality-description"><strong>{qualityPresets[stagedQuality].label}</strong><span>{stagedQuality === 'standard' ? '平衡粒子密度、发光尾迹和身体碰撞精度。' : stagedQuality === 'high' ? '更多烟花和尾迹，适合性能充足的设备。' : stagedQuality === 'reduced' ? '降低闪烁、尾迹与粒子数量。' : '减少 GPU 压力并保持表情识别稳定。'}</span></div>
        <button className="settings-apply" type="button" onClick={() => { props.onApplyQuality(stagedQuality); setSettingsOpen(false); }}>应用强度</button>
      </aside>
    </div>}
  </section>;
}
