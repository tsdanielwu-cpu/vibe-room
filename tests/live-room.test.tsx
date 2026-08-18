import { cleanup, render, screen } from '@testing-library/react';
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
      debug={false}
      onPauseToggle={vi.fn()}
      onRecalibrate={vi.fn()}
      onStop={vi.fn()}
      onDebugExpression={vi.fn()}
    />);

    expect(screen.getByRole('button', { name: '切换摄像头' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '打开特效设置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: '特效强度' })).not.toBeInTheDocument();
  });
});
