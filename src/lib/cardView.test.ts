/* QA: a folder with a long description, in Grid on a 375px phone, stretched
   the page to 776px — the single phone column had no declared width and grew
   to the tile's widest unwrapped line. */
import { describe, expect, it } from 'vitest';

import { cardGridClass } from './cardView';

describe('cardGridClass', () => {
  it('declares the phone column, so it can shrink to the screen', () => {
    expect(cardGridClass('tile').split(' ')).toContain('grid-cols-1');
  });

  it('keeps the list a column of rows', () => {
    expect(cardGridClass('row')).toContain('flex-col');
  });
});
