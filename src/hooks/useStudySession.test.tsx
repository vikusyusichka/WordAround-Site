import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({
  fetchCardProgress: vi.fn().mockResolvedValue({}),
  queueProgressSave: vi.fn(),
}));
vi.mock('@/lib/cardProgressService', () => service);
vi.mock('@/hooks/useUid', () => ({ useUid: () => 'u1' }));
const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useSets', () => ({
  useUpdateSetCards: () => ({ mutate, isPending: false }),
}));

import { cardProgressKey, useCardProgress } from './useCardProgress';
import { useStudySession } from './useStudySession';
import type { CardStatuses } from '@/lib/cardProgress';
import type { FlashcardSet } from '@/lib/models';

const set: FlashcardSet = {
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'T',
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards: ['a', 'b', 'c'].map((id) => ({ id, word: id, translation: `${id}-tr`, example: '' })),
  createdAt: 0,
  updatedAt: 0,
};

const setup = (saved: CardStatuses = {}) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(cardProgressKey('u1', 's1'), saved);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  /* `study` drives the small card AND the full-screen card; `elsewhere`
     stands for any other screen reading the same set (Memorize). */
  return renderHook(() => ({ study: useStudySession(set), elsewhere: useCardProgress('s1') }), {
    wrapper,
  });
};

describe('useStudySession — one progress store for every screen', () => {
  beforeEach(() => {
    service.queueProgressSave.mockClear();
    mutate.mockClear();
  });

  it('Know → Mastered, Don’t know → Studied, everywhere at once, then saved', () => {
    const { result } = setup();
    act(() => result.current.study.answer('known'));
    act(() => result.current.study.answer('unknown'));
    expect(result.current.elsewhere.statuses).toEqual({ a: 'mastered', b: 'learning' });
    expect(result.current.study.counts).toEqual({ all: 3, studied: 1, remaining: 1, mastered: 1 });
    expect(result.current.study.stats).toMatchObject({ known: 1, learning: 1, answered: 2 });
    expect(service.queueProgressSave).toHaveBeenLastCalledWith('u1', 's1', {
      a: 'mastered',
      b: 'learning',
    }, { scope: 'own' });
  });

  it('undo puts the card’s saved status back too', () => {
    const { result } = setup({ a: 'learning' });
    // a is already Studied from last time, so the round opens on b
    expect(result.current.study.card?.id).toBe('b');
    act(() => result.current.study.answer('known'));
    act(() => result.current.study.back());
    expect(result.current.elsewhere.statuses).toEqual({ a: 'learning' });
    expect(result.current.study.card?.id).toBe('b');
  });

  it('progress off: answering only pages and saves nothing', () => {
    const { result } = setup();
    act(() => result.current.study.setTrackProgress(false));
    act(() => result.current.study.answer('known'));
    expect(result.current.study.card?.id).toBe('b');
    expect(result.current.elsewhere.statuses).toEqual({});
    expect(service.queueProgressSave).not.toHaveBeenCalled();
  });

  /* The query cache tells its readers on the next tick, hence waitFor. */
  it('a change made elsewhere shows in the tabs here', async () => {
    const { result } = setup();
    act(() => result.current.elsewhere.update({ c: 'mastered' }));
    await waitFor(() => expect(result.current.study.counts.mastered).toBe(1));
    expect(result.current.study.statuses.c).toBe('mastered');
  });

  it('the heart flips Mastered ↔ Studied', async () => {
    const { result } = setup();
    act(() => result.current.study.toggleMastered('c'));
    await waitFor(() => expect(result.current.study.statuses.c).toBe('mastered'));
    act(() => result.current.study.toggleMastered('c'));
    await waitFor(() => expect(result.current.study.statuses.c).toBe('learning'));
  });

  it('end of round: study the Studied cards again, or restart and clear the set', () => {
    const { result } = setup();
    act(() => result.current.study.answer('unknown'));
    act(() => result.current.study.answer('known'));
    act(() => result.current.study.answer('unknown'));
    expect(result.current.study.state.isShowingRoundFinish).toBe(true);
    expect(result.current.study.learningCount).toBe(2);

    act(() => result.current.study.studyLearning());
    expect(result.current.study.state.activeRoundCardIDs).toEqual(['a', 'c']);
    expect(result.current.study.stats.answered).toBe(0);
    // their saved status stays until they are answered again
    expect(result.current.study.statuses).toEqual({ a: 'learning', b: 'mastered', c: 'learning' });

    act(() => result.current.study.restart());
    expect(result.current.elsewhere.statuses).toEqual({});
    expect(result.current.study.state.activeRoundCardIDs).toEqual(['a', 'b', 'c']);
    expect(service.queueProgressSave).toHaveBeenLastCalledWith('u1', 's1', {}, { scope: 'own' });
  });

  it('deleting a card forgets its progress and saves the change', () => {
    const { result } = setup({ b: 'mastered' });
    act(() => result.current.study.deleteCard('b'));
    expect(result.current.study.statuses).toEqual({});
    expect(result.current.study.state.cards).toEqual([set.cards[0], set.cards[2]]);
    /* The one change, not this screen's list — which would undo cards
       changed in another tab meanwhile. */
    expect(mutate).toHaveBeenCalledWith({ setId: 's1', change: { type: 'delete', cardId: 'b' } });
  });

  it('adding and editing save just that card', () => {
    const { result } = setup({});
    const added = { id: 'n', word: 'new', translation: 'nuevo', example: '' };
    act(() => result.current.study.addCard(added));
    expect(mutate).toHaveBeenLastCalledWith({ setId: 's1', change: { type: 'add', card: added } });
    const edited = { ...set.cards[0], word: 'changed' };
    act(() => result.current.study.saveEdit(edited));
    expect(mutate).toHaveBeenLastCalledWith({ setId: 's1', change: { type: 'edit', card: edited } });
  });
});
