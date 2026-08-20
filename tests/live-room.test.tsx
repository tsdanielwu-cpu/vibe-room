import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveRoom } from '../src/components/LiveRoom/LiveRoom';

afterEach(cleanup);

describe('LiveRoom', () => {
  it('removes the live quality settings entry while keeping camera controls', () => {
    render(<LiveRoom
      expression="neutral"
      calibrated
      calibrationProgress={1}
      faceTracked
      bodyTracked
      visionFps={30}
      renderStats={{ fps: 60, particles: 0 }}
      paused={false}
      cameraSwitching={false}
      canSwitchCamera
      debug={false}
      onSwitchCamera={vi.fn()}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);

    expect(screen.getByRole('button', { name: '切换摄像头' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '打开特效设置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: '特效强度' })).not.toBeInTheDocument();
  });

  it('keeps one bottom control and exposes secondary actions inside tracking details', () => {
    render(<LiveRoom
      expression="smile"
      calibrated
      calibrationProgress={1}
      faceTracked
      bodyTracked
      visionFps={30}
      renderStats={{ fps: 60, particles: 120 }}
      paused={false}
      cameraSwitching={false}
      canSwitchCamera
      debug={false}
      onSwitchCamera={vi.fn()}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);

    expect(screen.getByTestId('live-bottom-controls').querySelectorAll('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '暂停' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重新校准' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '退出直播间' })).toBeInTheDocument();
  });

  it('collapses tracking details into a tappable status bar', () => {
    render(<LiveRoom
      expression="laugh"
      calibrated
      calibrationProgress={1}
      faceTracked
      bodyTracked
      visionFps={30}
      renderStats={{ fps: 60, particles: 220 }}
      paused={false}
      cameraSwitching={false}
      canSwitchCamera
      debug={false}
      onSwitchCamera={vi.fn()}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);

    const toggle = screen.getByRole('button', { name: '查看识别详情' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('tracking-rail')).toHaveClass('is-collapsed');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('tracking-rail')).toHaveClass('is-expanded');
  });

  it('wires the camera switch action and disables it when unavailable', () => {
    const onSwitchCamera = vi.fn();
    const { rerender } = render(<LiveRoom
      expression="neutral"
      calibrated
      calibrationProgress={1}
      faceTracked
      bodyTracked={false}
      visionFps={30}
      renderStats={{ fps: 60, particles: 0 }}
      paused={false}
      cameraSwitching={false}
      canSwitchCamera
      debug={false}
      onSwitchCamera={onSwitchCamera}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);

    fireEvent.click(screen.getByRole('button', { name: '切换摄像头' }));
    expect(onSwitchCamera).toHaveBeenCalledOnce();

    rerender(<LiveRoom
      expression="neutral"
      calibrated
      calibrationProgress={1}
      faceTracked
      bodyTracked={false}
      visionFps={30}
      renderStats={{ fps: 60, particles: 0 }}
      paused={false}
      cameraSwitching={false}
      canSwitchCamera={false}
      debug={false}
      onSwitchCamera={onSwitchCamera}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);
    expect(screen.getByRole('button', { name: '当前设备只有一个镜头' })).toBeDisabled();
  });
});
