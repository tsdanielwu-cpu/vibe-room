import { Camera, LockKey } from '@phosphor-icons/react';
import { MagicRings } from '../MagicRings/MagicRings';

interface WelcomeScreenProps {
  loading: boolean;
  error?: string;
  onStart: () => void;
  onDebugStart?: () => void;
}

export function WelcomeScreen({ loading, error, onStart, onDebugStart }: WelcomeScreenProps) {
  return <section className="welcome-screen" aria-labelledby="welcome-title">
    <MagicRings />
    <div className="welcome-scrim" />
    <header className="welcome-header">
      <div className="wordmark">VIBE<span>ROOM</span></div>
      <div className="privacy-chip"><LockKey size={14} weight="bold" /> 仅在此设备处理</div>
    </header>
    <div className="welcome-copy">
      <p className="welcome-kicker">AR EXPRESSION PLAYGROUND</p>
      <h1 id="welcome-title">让表情<br />改变天气</h1>
      <p className="welcome-body">微笑时下雨，大笑时烟花绽放。摆动头部与火花直接互动。</p>
      {error && <div className="inline-error" role="alert"><strong>无法开始体验</strong><span>{error}</span></div>}
      <button className="primary-button" type="button" onClick={onStart} disabled={loading}>
        <Camera size={20} weight="fill" />
        {loading ? '正在准备摄像头与模型' : error ? '重试' : '开启摄像头'}
      </button>
      {onDebugStart && <button className="debug-entry" type="button" onClick={onDebugStart}>{error ? '进入调试演示' : '无摄像头调试'}</button>}
    </div>
    <p className="permission-note">需要摄像头权限，不会请求麦克风。</p>
  </section>;
}
