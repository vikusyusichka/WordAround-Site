/* Close-on-Escape for dialogs and sheets.

   Every modal used to carry its own copy of this listener, re-subscribed
   whenever the parent passed a new `onClose` (usually an inline arrow, so on
   every parent render). The latest handler is read from a ref instead, so the
   listener is attached once per open. `target` stays per call site because
   document listeners run before window ones, which matters when dialogs nest. */
import { useEffect, useRef } from 'react';

export const useEscapeKey = (
  enabled: boolean,
  onEscape: () => void,
  target: 'window' | 'document' = 'window',
): void => {
  const handlerRef = useRef(onEscape);
  useEffect(() => {
    handlerRef.current = onEscape;
  });

  useEffect(() => {
    if (!enabled) return;
    const node: Window | Document = target === 'window' ? window : document;
    const onKey = (event: Event) => {
      if ((event as KeyboardEvent).key === 'Escape') handlerRef.current();
    };
    node.addEventListener('keydown', onKey);
    return () => node.removeEventListener('keydown', onKey);
  }, [enabled, target]);
};
