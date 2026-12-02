import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useEscapeKey } from '@/hooks/useEscapeKey';

const Probe = ({ enabled, onEscape }: { enabled: boolean; onEscape: () => void }) => {
  useEscapeKey(enabled, onEscape);
  return null;
};

describe('useEscapeKey', () => {
  it('calls the latest handler on Escape only while enabled', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Probe enabled onEscape={first} />);
    rerender(<Probe enabled onEscape={second} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(second).toHaveBeenCalledTimes(1);

    rerender(<Probe enabled={false} onEscape={second} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('does not re-subscribe when only the handler changes', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const { rerender } = render(<Probe enabled onEscape={() => undefined} />);
    rerender(<Probe enabled onEscape={() => undefined} />);
    rerender(<Probe enabled onEscape={() => undefined} />);
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1);
    add.mockRestore();
  });
});
