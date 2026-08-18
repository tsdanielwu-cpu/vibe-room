import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WelcomeScreen } from '../src/components/WelcomeScreen/WelcomeScreen';

vi.mock('../src/components/MagicRings/MagicRings', () => ({
  MagicRings: () => <div data-testid="magic-rings" />,
}));

afterEach(cleanup);

describe('WelcomeScreen', () => {
  it('shows the approved two-line copy, primary action and three quality choices', () => {
    render(<WelcomeScreen loading={false} quality="standard" onQualityChange={vi.fn()} onStart={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '天气有了表情' })).toBeInTheDocument();
    expect(screen.getByText('微笑触发雨幕，大笑触发烟花。晃动头部，与火花互动。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '进入直播间' })).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['柔和', '标准', '高能']);
    expect(screen.getByText('动效强度')).toBeInTheDocument();
    expect(screen.getByTestId('magic-rings')).toBeInTheDocument();
  });

  it('reports a newly selected quality without an apply step', async () => {
    const onQualityChange = vi.fn();
    const user = userEvent.setup();
    render(<WelcomeScreen loading={false} quality="standard" onQualityChange={onQualityChange} onStart={vi.fn()} />);

    await user.click(screen.getByRole('option', { name: '高能' }));
    expect(onQualityChange).toHaveBeenLastCalledWith('high');
  });

  it('keeps loading, error and debug states usable', () => {
    const { rerender } = render(<WelcomeScreen loading quality="soft" onQualityChange={vi.fn()} onStart={vi.fn()} />);
    expect(screen.getByRole('button', { name: '正在进入直播间' })).toBeDisabled();

    rerender(<WelcomeScreen loading={false} error="摄像头不可用" quality="soft" onQualityChange={vi.fn()} onStart={vi.fn()} onDebugStart={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('摄像头不可用');
    expect(screen.getByRole('button', { name: '重试' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '进入调试演示' })).toBeEnabled();
  });
});
