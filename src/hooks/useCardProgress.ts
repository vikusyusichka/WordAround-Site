/* The one place card progress is read and changed — shared by the small card,
   the full-screen card and Memorize.

   Changes land in the query cache at once (so tabs and counters move on the
   same click) and are saved to Firestore a moment later in a single write.
   Because every screen reads the same cache entry, a card sorted on one of
   them is already sorted when another one opens. */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import {
  applyStatusPatch,
  EMPTY_STATUSES,
  type CardStatuses,
  type StatusPatch,
} from '@/lib/cardProgress';
import {
  fetchCardProgress,
  queueProgressSave,
  type ProgressScope,
} from '@/lib/cardProgressService';
import type { FlashcardSet } from '@/lib/models';

/* Own sets keep the key they always had; a shared set's progress is a
   different document, so it gets a key of its own. */
export const cardProgressKey = (uid: string | null, setId: string, scope: ProgressScope = 'own') =>
  scope === 'own'
    ? (['cardProgress', uid, setId] as const)
    : (['cardProgress', uid, setId, scope] as const);

/** Where a set's progress is kept: someone else's set is studied from a share. */
export const progressScopeFor = (set: Pick<FlashcardSet, 'sharedFrom'>): ProgressScope =>
  set.sharedFrom ? 'shared' : 'own';

export interface CardProgress {
  statuses: CardStatuses;
  /** True until the saved progress has been read (or failed to be). */
  isLoading: boolean;
  /** The saved progress could not be read; the screen works from empty. */
  isError: boolean;
  update: (patch: StatusPatch) => void;
  /** Forgets every card's progress in this set. */
  reset: () => void;
}

export const useCardProgress = (setId: string, scope: ProgressScope = 'own'): CardProgress => {
  const uid = useUid();
  const qc = useQueryClient();
  const key = cardProgressKey(uid, setId, scope);

  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchCardProgress(uid as string, setId, scope),
    enabled: !!uid,
    /* The cache is the source of truth while the app is open: it holds answers
       that are still waiting to be written, and a refetch would roll them back. */
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

  const write = useCallback(
    (next: CardStatuses) => {
      if (!uid) return;
      qc.setQueryData(cardProgressKey(uid, setId, scope), next);
      queueProgressSave(uid, setId, next, { scope });
    },
    [qc, uid, setId, scope],
  );

  const update = useCallback(
    (patch: StatusPatch) => {
      const current =
        qc.getQueryData<CardStatuses>(cardProgressKey(uid, setId, scope)) ?? EMPTY_STATUSES;
      write(applyStatusPatch(current, patch));
    },
    [qc, uid, setId, scope, write],
  );

  const reset = useCallback(() => write({}), [write]);

  return {
    statuses: query.data ?? EMPTY_STATUSES,
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    isError: query.isError,
    update,
    reset,
  };
};
