import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OptionWheel } from '../src/components/OptionWheel/OptionWheel';

describe('OptionWheel', () => {
  it('supports arrow-key selection and reports the staged option', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<div style={{ height: 400 }}><OptionWheel items={['柔和', '标准', '高能']} defaultSelected={1} onChange={onChange} /></div>);
    const wheel = screen.getByRole('listbox', { name: '特效强度' });
    await user.click(wheel);
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith(2, '高能');
    expect(screen.getByRole('option', { name: '高能' })).toHaveAttribute('aria-selected', 'true');
  });
});
