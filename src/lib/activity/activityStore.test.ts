/* A finished exercise shows in homework progress at once.

   QA: after "Homework counted", going back to the class showed the old 0/3
   for a moment — the cached list was only marked stale, and the page drew it
   before the new read came back. logActivity now adds the exercise to every
   cached list of the sets and tests it belongs to. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDocs: vi.fn(),
  increment: vi.fn((n: number) => n),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  writeBatch: () => ({ set: vi.fn(), commit: () => Promise.resolve() }),
}));
vi.mock('@/lib/firebase', () => ({ auth: { currentUser: { uid: 'me' } }, db: {} }));
vi.mock('@/lib/firestore', () => ({
  activityDayDoc: vi.fn(),
  activityDaysCollection: vi.fn(),
  activityEventsCollection: vi.fn(),
}));

import { queryClient } from '@/lib/queryClient';

import { logActivity, refEventsKey } from './activityStore';
import type { ActivityEvent } from './model';

const earlier: ActivityEvent = {
  id: 'old',
  kind: 'setTest',
  refId: 'set-a',
  startedAt: 1,
  durationSec: 60,
  day: '2026-12-09',
} as ActivityEvent;

beforeEach(() => queryClient.clear());

describe('logActivity', () => {
  it('adds the exercise to cached homework lists that include its set', () => {
    const withSet = refEventsKey('me', ['set-b', 'set-a']);
    const otherSets = refEventsKey('me', ['set-c']);
    const otherLearner = refEventsKey('someone', ['set-a']);
    queryClient.setQueryData(withSet, [earlier]);
    queryClient.setQueryData(otherSets, []);
    queryClient.setQueryData(otherLearner, []);

    const logged = logActivity({ kind: 'setTest', refId: 'set-a', correct: 5, total: 5, percent: 100 });

    const list = queryClient.getQueryData<ActivityEvent[]>(withSet)!;
    expect(list.map((e) => e.id)).toEqual(['old', logged!.id]);
    expect(queryClient.getQueryData(otherSets)).toEqual([]);
    expect(queryClient.getQueryData(otherLearner)).toEqual([]);
  });

  it('a record that replaces an earlier one takes its place in the list', () => {
    const key = refEventsKey('me', ['set-a']);
    queryClient.setQueryData(key, [earlier]);
    logActivity({ kind: 'setTest', refId: 'set-a', percent: 80 }, { id: 'old', startedAt: 1, durationSec: 60 });
    const list = queryClient.getQueryData<ActivityEvent[]>(key)!;
    expect(list).toHaveLength(1);
    expect(list[0].id).not.toBe('old');
  });
});
