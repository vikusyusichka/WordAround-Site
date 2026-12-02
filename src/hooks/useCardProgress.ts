/* The one place card progress is read and changed — shared by the small card,
   the full-screen card and Memorize.

   Changes land in the query cache at once (so tabs and counters move on the
   same click) and are saved to Firestore a moment later in a single write.
   Because every screen reads the same cache entry, a card sorted on one of
   them is already sorted when another one opens. */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useFolders';
import {
  applyStatusPatch,
  EMPTY_STATUSES,
  type CardStatuses,
  type StatusPatch,
} from '@/lib/cardProgress';
import { fetchCardProgress, queueProgressSave } from '@/lib/cardProgressService';

export const cardProgressKey = (uid: string | null, setId: string) =>
  ['cardProgress', uid, setId] as const;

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

export const useCardProgress = (setId: string): CardProgress => {
  const uid = useUid();
  const qc = useQueryClient();
  const key = cardProgressKey(uid, setId);

  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchCardProgress(uid as string, setId),
    enabled: !!uid,
    /* The cache is the source of truth while the app is open: it holds answers
       that are still waiting to be written, and a refetch would roll them back. */
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

  const write = useCallback(
    (next: CardStatuses) => {
      if (!uid) return;
      qc.setQueryData(cardProgressKey(uid, setId), next);
      queueProgressSave(uid, setId, next);
    },
    [qc, uid, setId],
  );

  const update = useCallback(
    (patch: StatusPatch) => {
      const current = qc.getQueryData<CardStatuses>(cardProgressKey(uid, setId)) ?? EMPTY_STATUSES;
      write(applyStatusPatch(current, patch));
    },
    [qc, uid, setId, write],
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
