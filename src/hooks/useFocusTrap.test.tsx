import { useRef, useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useFocusTrap } from './useFocusTrap';

const Panel = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);
  return (
    <div ref={ref}>
      <button type="button">First</button>
      <button type="button" onClick={onClose}>
        Last
      </button>
    </div>
  );
};

const Harness = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <button type="button">Behind</button>
      {open && <Panel onClose={() => setOpen(false)} />}
    </>
  );
};

/* jsdom has no layout, so getClientRects() is empty; give elements a box. */
const withLayout = () => {
  const original = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function () {
    return [{}] as unknown as DOMRectList;
  };
  return () => {
    Element.prototype.getClientRects = original;
  };
};

describe('useFocusTrap', () => {
  it('moves focus in, keeps Tab inside, and returns focus to the opener', async () => {
    const restore = withLayout();
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'First' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    restore();
  });
});
