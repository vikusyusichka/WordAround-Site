import { useEffect, useRef, useState } from 'react';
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

  /* A confirm over a sheet: Tab belongs to the confirm until it closes, then
     to the sheet again, and focus goes back to where the confirm came from. */
  it('only the newest open panel answers Tab', async () => {
    const restore = withLayout();
    const user = userEvent.setup();
    const Confirm = ({ onClose }: { onClose: () => void }) => {
      const ref = useRef<HTMLDivElement>(null);
      useFocusTrap(ref, true);
      return (
        <div ref={ref}>
          <button type="button">Yes</button>
          <button type="button" onClick={onClose}>
            No
          </button>
        </div>
      );
    };
    const Sheet = () => {
      const ref = useRef<HTMLDivElement>(null);
      const [asking, setAsking] = useState(false);
      useFocusTrap(ref, true);
      return (
        <>
          <div ref={ref}>
            <button type="button">Field</button>
            <button type="button" onClick={() => setAsking(true)}>
              Delete
            </button>
          </div>
          {asking && <Confirm onClose={() => setAsking(false)} />}
        </>
      );
    };
    render(<Sheet />);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'No' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Field' })).toHaveFocus();
    restore();
  });

  /* A closing panel stays on the page while it fades out (AnimatePresence).
     React puts focus back where it was before each commit, so handing it to
     the opener inside that commit was undone and focus stayed in the panel. */
  it('hands focus back while the closing panel is still on the page', async () => {
    const restore = withLayout();
    const user = userEvent.setup();
    const Fading = () => {
      const [open, setOpen] = useState(false);
      const ref = useRef<HTMLDivElement>(null);
      useFocusTrap(ref, open);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <div ref={ref} data-open={open}>
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </>
      );
    };
    render(<Fading />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    restore();
  });

  /* QA: Tab from the set picker reached the page behind it. */
  it('remembers the opener even when the dialog focuses its own button', async () => {
    const restore = withLayout();
    const user = userEvent.setup();
    const Dialog = ({ onClose }: { onClose: () => void }) => {
      const ref = useRef<HTMLDivElement>(null);
      const cancel = useRef<HTMLButtonElement>(null);
      useEffect(() => cancel.current?.focus(), []);
      useFocusTrap(ref, true);
      return (
        <div ref={ref}>
          <button type="button">Confirm</button>
          <button type="button" ref={cancel} onClick={onClose}>
            Cancel
          </button>
        </div>
      );
    };
    const Page = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          {open && <Dialog onClose={() => setOpen(false)} />}
        </>
      );
    };
    render(<Page />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    restore();
  });
});
