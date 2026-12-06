/* Keyboard focus for a modal panel (drawer, dialog) while `active`:
   - moves focus into the panel if it is not there yet,
   - keeps Tab / Shift+Tab cycling inside it instead of wandering to the page
     behind,
   - hands focus back to whatever opened it when the panel closes, unless the
     user has already put focus somewhere else on the page.

   The opener is noted in a layout effect, before any effect of the dialog
   focuses a particular field (Cancel, a name box). Everything else runs as a
   normal effect: React puts focus back on the element it had before a commit,
   so focus handed back any earlier (while the closing panel is still on the
   page, fading out) was taken straight back into the panel.

   A dialog opened over another one (a confirm over a sheet) takes Tab over
   until it closes: only the newest open panel answers it. */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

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

/** Open panels, oldest first; the last one owns Tab. */
const openPanels: HTMLElement[] = [];

export const useFocusTrap = (ref: RefObject<HTMLElement | null>, active: boolean): void => {
  const openerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!active) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [active]);

  useEffect(() => {
    const container = ref.current;
    if (!active || !container) return;

    const opener = openerRef.current;
    if (!container.contains(document.activeElement)) focusablesIn(container)[0]?.focus();
    openPanels.push(container);

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || openPanels[openPanels.length - 1] !== container) return;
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
      const index = openPanels.lastIndexOf(container);
      if (index >= 0) openPanels.splice(index, 1);
      const now = document.activeElement;
      const focusIsLost = !now || now === document.body || container.contains(now);
      if (opener?.isConnected && !container.contains(opener) && focusIsLost) opener.focus();
    };
  }, [active, ref]);
};
