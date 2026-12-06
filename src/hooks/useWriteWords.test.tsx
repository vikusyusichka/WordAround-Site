/* QA: Write words, "Round complete!", Try again, "Round complete!" again —
   My stats went up by one, not two. */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ logActivity: vi.fn() }));
vi.mock('@/lib/activity/activityStore', () => store);
const stats = vi.hoisted(() => ({ recordPractice: vi.fn() }));
vi.mock('@/lib/dailyPracticeStats', () => stats);

import type { FlashcardSet } from '@/lib/models';
import { correctAnswer } from '@/lib/writingSession';

const set: FlashcardSet = {
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'Words',
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards: [
    { id: 'a', word: 'casa', translation: 'house', example: '' },
    { id: 'b', word: 'perro', translation: 'dog', example: '' },
  ],
  createdAt: 0,
  updatedAt: 0,
};
vi.mock('@/hooks/useSets', () => ({
  useSetsQuery: () => ({ data: [set], isLoading: false, isError: false }),
}));

import { useWriteWords } from './useWriteWords';

type Hook = { current: ReturnType<typeof useWriteWords> };

const playRound = (result: Hook) => {
  for (let i = 0; i < set.cards.length; i += 1) {
    act(() => result.current.actions.type(correctAnswer(result.current.state)));
    act(() => result.current.actions.submit());
    act(() => {
      vi.advanceTimersByTime(800);
    });
  }
};

describe('useWriteWords — every round counts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    store.logActivity.mockClear();
    stats.recordPractice.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('logs the first round and the one after Try again', () => {
    const { result } = renderHook(() => useWriteWords('s1'));
    playRound(result);
    expect(result.current.state.isRoundCompleted).toBe(true);
    expect(store.logActivity).toHaveBeenCalledTimes(1);

    act(() => result.current.actions.restart());
    expect(store.logActivity).toHaveBeenCalledTimes(1);
    playRound(result);
    expect(result.current.state.isRoundCompleted).toBe(true);
    expect(store.logActivity).toHaveBeenCalledTimes(2);
    expect(stats.recordPractice).toHaveBeenCalledTimes(2);
    expect(store.logActivity).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'writeWords', correct: 2, total: 2, words: 2 }),
    );
  });

  it('still logs a finished round only once', () => {
    const { result, rerender } = renderHook(() => useWriteWords('s1'));
    playRound(result);
    rerender();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(store.logActivity).toHaveBeenCalledTimes(1);
  });
});
