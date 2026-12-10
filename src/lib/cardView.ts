/* The list/grid preference behind the library screens' view switch, and the
   one grid definition they share so folders, sets and notes stay in step.
   Each screen keeps its own choice — someone may want folders as tiles and
   sets as a list, and one shared setting would be a guess about which. */
import { useState } from 'react';

export type CardView = 'row' | 'tile';

const storageKeyFor = (screen: string) => `wa.view.${screen}`;

export const useCardView = (screen: string): [CardView, (next: CardView) => void] => {
  const [view, setView] = useState<CardView>(() => {
    try {
      return localStorage.getItem(storageKeyFor(screen)) === 'tile' ? 'tile' : 'row';
    } catch {
      return 'row';
    }
  });

  const choose = (next: CardView) => {
    setView(next);
    try {
      localStorage.setItem(storageKeyFor(screen), next);
    } catch {
      /* a view preference is never worth failing over */
    }
  };

  return [view, choose];
};

/* Column counts follow iOS: 2 up on a phone, 4 on an iPad, and nothing wider.
   The second column arrives at md (700px — this project's isPadLike
   breakpoint) rather than sm, so a 640px-wide window keeps one readable column
   instead of two cramped ones. A fifth column used to appear on very wide
   screens; iOS caps at four, and past that the cards were smaller than the
   text inside them needed.

   The phone's single column is set explicitly (grid-cols-1 is minmax(0, 1fr)):
   with no columns declared, the implicit column grew to a tile's widest
   unwrapped line, so a folder with a long description stretched the page to
   776px and pushed Edit and Delete off screen (QA). */
export const cardGridClass = (view: CardView) =>
  view === 'tile'
    ? 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4'
    : 'flex flex-col gap-(--spacing-home-sets-gap)';
