import { Camera, LockKey } from '@phosphor-icons/react';
import type { WelcomeQualityPresetId } from '../../config/quality-presets';
import { qualityPresets, welcomeQualityPresetOrder } from '../../config/quality-presets';
import { MagicRings } from '../MagicRings/MagicRings';
import { OptionWheel } from '../OptionWheel/OptionWheel';

interface WelcomeScreenProps {
  loading: boolean;
  error?: string;
  quality: WelcomeQualityPresetId;
  onQualityChange: (quality: WelcomeQualityPresetId) => void;
  onStart: () => void;
  onDebugStart?: () => void;
}

export function WelcomeScreen({ loading, error, quality, onQualityChange, onStart, onDebugStart }: WelcomeScreenProps) {
  return <section className="welcome-screen" aria-labelledby="welcome-title">
    <MagicRings />
    <div className="welcome-scrim" />
    <header className="welcome-header">
      <div className="wordmark">VIBE<span>ROOM</span></div>
      <div className="privacy-chip"><LockKey size={14} weight="bold" /> 仅在此设备处理</div>
    </header>
    <div className="welcome-content">
      <div className="welcome-copy">
        <h1 id="welcome-title">天气<br />有了表情</h1>
        <p className="welcome-body">微笑触发雨幕，大笑触发烟花。晃动头部，与火花互动。</p>
        {error && <div className="inline-error" role="alert"><strong>无法开始体验</strong><span>{error}</span></div>}
        <button className="primary-button welcome-start" type="button" onClick={onStart} disabled={loading}>
          <Camera size={21} weight="fill" />
          {loading ? '正在进入直播间' : error ? '重试' : '进入直播间'}
        </button>
        {onDebugStart && <button className="debug-entry" type="button" onClick={onDebugStart}>{error ? '进入调试演示' : '无摄像头调试'}</button>}
      </div>
      <div className="welcome-quality">
        <p className="welcome-quality-label">动效强度</p>
        <div className="welcome-wheel-shell">
          <div className="welcome-wheel-axis" />
          <div className="welcome-wheel-focus" />
          <OptionWheel
            items={welcomeQualityPresetOrder.map((id) => qualityPresets[id].label)}
            defaultSelected={welcomeQualityPresetOrder.indexOf(quality)}
            loop
            onChange={(index) => onQualityChange(welcomeQualityPresetOrder[index])}
          />
        </div>
        <p className="permission-note">需要摄像头权限，不会请求麦克风。</p>
      </div>
    </div>
  </section>;
}
