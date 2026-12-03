/* Shared sets, both sides of the link.

   The owner's side: who can see each of my sets (useMySharedSets), changing it
   (useSetVisibility), and keeping the shared copy in step with the set when it
   was changed somewhere that doesn't know about sharing (useKeepSharedCopyFresh).

   The reader's side: opening a shared set (useSharedSet) and saving a copy of
   it to their own library (useSaveSharedCopy). */
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import { auth } from '@/lib/firebase';
import type { FlashcardSet } from '@/lib/models';
import * as setService from '@/lib/setService';
import {
  applySetVisibility,
  copyOfSharedSet,
  fetchMySharedSets,
  fetchSharedSet,
  isSharedCopyStale,
  publishSet,
  type SharedSet,
} from '@/lib/sharedSetService';
import type { ShareVisibility } from '@/lib/sharing';
import { useSessionStore } from '@/stores/sessionStore';

export const sharedSetKey = (id: string) => ['sharedSet', id] as const;
export const mySharedSetsKey = (uid: string | null) => ['sharedSets', 'mine', uid] as const;

/** The author name a shared set carries: the account's display name, or none. */
export const currentOwnerName = (): string => useSessionStore.getState().currentName ?? '';

/* The shared copy is a convenience on top of the set, never a reason for the
   set's own save to fail: when it can't be written, the set is still saved and
   the copy is caught up the next time the owner opens the set. */
export const logShareError = (error: unknown): void => {
  console.error('Updating the shared copy of a set failed', error);
};

const invalidateSharing = (qc: QueryClient, uid: string | null, setId: string) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) }),
    qc.invalidateQueries({ queryKey: sharedSetKey(setId) }),
  ]);

/** Someone's shared set, by id. Works signed out. Null data = not shared. */
export const useSharedSet = (id: string, enabled = true) =>
  useQuery({
    queryKey: sharedSetKey(id),
    queryFn: () => fetchSharedSet(id),
    enabled: enabled && id.length > 0,
  });

/** Every set I have shared, keyed by set id. */
export const useMySharedSets = () => {
  const uid = useUid();
  return useQuery({
    queryKey: mySharedSetsKey(uid),
    queryFn: async () => {
      const shared = await fetchMySharedSets(uid as string);
      return new Map(shared.map((s) => [s.id, s]));
    },
    enabled: !!uid,
  });
};

/** How one of my sets is shared, given what useMySharedSets returned. */
export const visibilityOf = (shared: SharedSet | null | undefined): ShareVisibility =>
  shared?.visibility ?? 'private';

/** Changes who can see one of my sets. */
export const useSetVisibility = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({ set, visibility }: { set: FlashcardSet; visibility: ShareVisibility }) => {
      const previous = await fetchSharedSet(set.id);
      await applySetVisibility(set, visibility, currentOwnerName(), previous);
    },
    onSettled: (_data, _error, { set }) => invalidateSharing(qc, uid, set.id),
  });
};

/**
 * Re-copies a shared set of mine when the set is newer than its copy — after
 * an edit on the iPhone, or a save whose copy failed. Once per set per mount.
 */
export const useKeepSharedCopyFresh = (set: FlashcardSet | undefined) => {
  const qc = useQueryClient();
  const uid = useUid();
  const mine = useMySharedSets();
  const attempted = useRef<string | null>(null);
  const shared = set ? mine.data?.get(set.id) : undefined;

  useEffect(() => {
    if (!set || set.sharedFrom || !shared || attempted.current === set.id) return;
    if (!isSharedCopyStale(set, shared)) return;
    attempted.current = set.id;
    publishSet(set, shared.visibility, currentOwnerName(), shared)
      .then(() => invalidateSharing(qc, uid, set.id))
      .catch(logShareError);
  }, [set, shared, qc, uid]);
};

/** Saves a private copy of someone's shared set into my library. */
export const useSaveSharedCopy = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async (
      shared: Pick<SharedSet, 'title' | 'description' | 'colorHex' | 'icon' | 'cards'>,
    ): Promise<FlashcardSet> => {
      const copy = copyOfSharedSet(
        shared,
        uid as string,
        auth.currentUser?.email ?? '',
        crypto.randomUUID(),
        Date.now(),
      );
      await setService.createSet(copy);
      return copy;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sets'] }),
  });
};
