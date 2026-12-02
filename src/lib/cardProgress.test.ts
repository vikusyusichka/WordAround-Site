import { describe, expect, it } from 'vitest';

import {
  applyStatusPatch,
  cardsForFilter,
  filterOf,
  progressCounts,
  statusForAnswer,
  toggledMastered,
} from './cardProgress';
import type { Flashcard } from './models';

const card = (id: string): Flashcard => ({ id, word: id, translation: id, example: '' });
const cards = [card('a'), card('b'), card('c'), card('d')];

describe('cardProgress', () => {
  it('maps Know to Mastered and Don’t know to Studied', () => {
    expect(statusForAnswer('known')).toBe('mastered');
    expect(statusForAnswer('unknown')).toBe('learning');
  });

  it('puts every card in exactly one tab, and All is all of them', () => {
    const statuses = { a: 'mastered', b: 'learning' } as const;
    expect(filterOf(statuses, 'a')).toBe('mastered');
    expect(filterOf(statuses, 'b')).toBe('studied');
    expect(filterOf(statuses, 'c')).toBe('remaining');
    const counts = progressCounts(cards, statuses);
    expect(counts).toEqual({ all: 4, studied: 1, remaining: 2, mastered: 1 });
    expect(counts.studied + counts.remaining + counts.mastered).toBe(counts.all);
  });

  it('ignores progress left behind by a deleted card', () => {
    expect(progressCounts(cards, { gone: 'mastered' }).mastered).toBe(0);
  });

  it('lists the cards of a tab in set order', () => {
    const statuses = { c: 'learning', a: 'learning' } as const;
    expect(cardsForFilter(cards, statuses, 'studied').map((c) => c.id)).toEqual(['a', 'c']);
    expect(cardsForFilter(cards, statuses, 'remaining').map((c) => c.id)).toEqual(['b', 'd']);
    expect(cardsForFilter(cards, statuses, 'all')).toBe(cards);
  });

  it('applies a patch without touching the original, and null forgets a card', () => {
    const before = { a: 'mastered', b: 'learning' } as const;
    const after = applyStatusPatch(before, { a: null, c: 'mastered' });
    expect(after).toEqual({ b: 'learning', c: 'mastered' });
    expect(before).toEqual({ a: 'mastered', b: 'learning' });
  });

  it('the heart flips Mastered and Studied', () => {
    expect(toggledMastered({}, 'a')).toBe('mastered');
    expect(toggledMastered({ a: 'learning' }, 'a')).toBe('mastered');
    expect(toggledMastered({ a: 'mastered' }, 'a')).toBe('learning');
  });
});
