/* Ask before leaving a form with unsaved input. Covers links, Back/Forward
   (the router blocker) and reload / closing the tab (the browser's own
   "Leave site?" prompt, which is the only thing a page may show there).

   Leaving on purpose — Cancel, or the navigation after a successful save —
   goes through `leave(...)`, which lets that one navigation through. Pair
   with <LeaveGuardDialog blocker={guard.blocker} />. */
import { useCallback, useRef } from 'react';
import { useBlocker } from '@tanstack/react-router';

export const useLeaveGuard = (isDirty: boolean) => {
  const allowRef = useRef(false);
  const shouldBlock = () => isDirty && !allowRef.current;

  const blocker = useBlocker({
    shouldBlockFn: shouldBlock,
    enableBeforeUnload: shouldBlock,
    withResolver: true,
  });

  const leave = useCallback(async (go: () => unknown) => {
    allowRef.current = true;
    try {
      await go();
    } finally {
      allowRef.current = false;
    }
  }, []);

  return { blocker, leave };
};

export type LeaveGuardBlocker = ReturnType<typeof useLeaveGuard>['blocker'];
