/* The activity log hears about an exercise once, when it ends — not on
   every answer, and not for a round that was finished on an earlier visit. */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/cardProgressService', () => ({
  fetchCardProgress: vi.fn().mockResolvedValue({}),
  queueProgressSave: vi.fn(),
}));
vi.mock('@/hooks/useUid', () => ({ useUid: () => 'u1' }));
vi.mock('@/hooks/useSets', () => ({ useUpdateSetCards: () => ({ mutate: vi.fn() }) }));
vi.mock('@/lib/speech', () => ({ speak: vi.fn() }));
const store = vi.hoisted(() => ({ logActivity: vi.fn() }));
vi.mock('@/lib/activity/activityStore', () => store);

import { useStudySession } from './useStudySession';
import { useSetTest } from './useSetTest';
import { cardProgressKey } from './useCardProgress';
import type { Assignment } from '@/lib/assignments/model';
import type { CardStatuses } from '@/lib/cardProgress';
import type { FlashcardSet } from '@/lib/models';

const set: FlashcardSet = {
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'Animals',
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards: [
    { id: 'a', word: 'cat', translation: 'кіт', example: '' },
    { id: 'b', word: 'dog', translation: 'пес', example: '' },
    { id: 'c', word: 'cow', translation: 'корова', example: '' },
  ],
  createdAt: 0,
  updatedAt: 0,
};

const wrapperWith = (saved: CardStatuses) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(cardProgressKey('u1', 's1'), saved);
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

describe('activity logging', () => {
  beforeEach(() => {
    store.logActivity.mockClear();
    localStorage.clear();
  });

  it('a flashcard round answered to the end is logged once', () => {
    const { result } = renderHook(() => useStudySession(set), { wrapper: wrapperWith({}) });
    act(() => result.current.answer('known'));
    act(() => result.current.answer('unknown'));
    expect(store.logActivity).not.toHaveBeenCalled();
    act(() => result.current.answer('known'));

    expect(result.current.state.isShowingRoundFinish).toBe(true);
    expect(store.logActivity).toHaveBeenCalledTimes(1);
    expect(store.logActivity.mock.calls[0][0]).toMatchObject({
      kind: 'flashcards',
      refId: 's1',
      title: 'Animals',
      correct: 2,
      total: 3,
    });
    expect(typeof store.logActivity.mock.calls[0][0].startedAt).toBe('number');
  });

  it('a round that opens already finished is not a practice', () => {
    renderHook(() => useStudySession(set), {
      wrapper: wrapperWith({ a: 'mastered', b: 'learning', c: 'mastered' }),
    });
    expect(store.logActivity).not.toHaveBeenCalled();
  });

  it('a set test is logged when handed in, with its mark', () => {
    const { result } = renderHook(() => useSetTest(set));
    act(() => result.current.changeSettings({ count: 3, direction: 'wordToTranslation', types: ['written'] }));
    act(() => result.current.start());
    const [first] = result.current.questions;
    act(() => result.current.answer(first.index, first.expected));
    expect(store.logActivity).not.toHaveBeenCalled();
    act(() => result.current.submit());

    expect(store.logActivity).toHaveBeenCalledTimes(1);
    expect(store.logActivity.mock.calls[0][0]).toMatchObject({
      kind: 'setTest',
      refId: 's1',
      title: 'Animals',
      correct: 1,
      total: 3,
      percent: 33,
    });
    expect(store.logActivity.mock.calls[0][0]).not.toHaveProperty('assignmentId');
  });

  /* QA: one test closed two assignments on the same set. */
  it('a set test started from homework is logged for that homework', () => {
    const homework: Assignment = {
      id: 'hw1',
      classId: 'c1',
      type: 'set',
      targetId: 's1',
      title: 'Animals',
      sets: [{ id: 's1', title: 'Animals' }],
      mode: 'setTest',
      count: 1,
      minPercent: null,
      minQuestions: null,
      dueAt: Date.now() + 86_400_000,
      createdAt: 0,
      note: '',
    };
    const { result } = renderHook(() => useSetTest(set, Date.now, homework));
    act(() => result.current.start());
    act(() => result.current.submit());
    expect(store.logActivity.mock.calls[0][0]).toMatchObject({ kind: 'setTest', refId: 's1', assignmentId: 'hw1' });
  });
});
