/* How much of the bottom of the page an on-screen keyboard covers, in CSS
   pixels — 0 on a computer or with the keyboard closed. A bar that sticks to
   the bottom of the page adds it to its offset so it stays above the
   keyboard: iPhone keeps the page its full height and slides the keyboard
   over it, so without this the bar would sit behind the keys.

   Pinch-zoom shrinks the visible area too; that is not a keyboard, so while
   zoomed in the inset stays 0. */
import { useEffect, useState } from 'react';

export const useKeyboardInset = (): number => {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      if (viewport.scale > 1.01) {
        setInset(0);
        return;
      }
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      setInset(covered > 1 ? Math.round(covered) : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return inset;
};
