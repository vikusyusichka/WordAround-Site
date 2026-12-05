/* Keyboard focus for a modal panel (drawer, dialog) while `active`:
   - moves focus into the panel if it is not there yet,
   - keeps Tab / Shift+Tab cycling inside it instead of wandering to the page
     behind,
   - hands focus back to whatever opened it when the panel closes, unless the
     user has already put focus somewhere else on the page.

   Call it before any effect of the same component that focuses a particular
   field, so the opener is remembered rather than that field. */
import { useEffect, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const focusablesIn = (container: HTMLElement): HTMLElement[] =>
  [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0,
  );

export const useFocusTrap = (ref: RefObject<HTMLElement | null>, active: boolean): void => {
  useEffect(() => {
    const container = ref.current;
    if (!active || !container) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!container.contains(document.activeElement)) focusablesIn(container)[0]?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = focusablesIn(container);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const outside = !container.contains(current);
      if (event.shiftKey && (outside || current === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      const now = document.activeElement;
      const focusIsLost = !now || now === document.body || container.contains(now);
      if (opener?.isConnected && focusIsLost) opener.focus();
    };
  }, [active, ref]);
};
