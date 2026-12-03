/* Shared folders (see lib/sharedFolderService.ts).

   The owner's side: who can see each of my folders (useMySharedFolders),
   changing it (useFolderVisibility), and keeping the copy in step when the
   folder or its sets change (useKeepSharedFolderFresh).

   The reader's side: a shared folder and the shared sets in it. */
import { useEffect, useRef } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  currentOwnerName,
  logShareError,
  mySharedSetsKey,
  sharedSetKey,
  useMySharedSets,
} from '@/hooks/useSharedSets';
import { useUid } from '@/hooks/useUid';
import type { FlashcardSet, Folder } from '@/lib/models';
import {
  applyFolderVisibility,
  fetchMySharedFolders,
  fetchSharedFolder,
  isSharedFolderStale,
  newSetsToShare,
  refreshSharedFolder,
  type SharedFolder,
} from '@/lib/sharedFolderService';
import { fetchSharedSet, type SharedSet } from '@/lib/sharedSetService';
import type { ShareVisibility } from '@/lib/sharing';

export const sharedFolderKey = (id: string) => ['sharedFolder', id] as const;
export const mySharedFoldersKey = (uid: string | null) => ['sharedFolders', 'mine', uid] as const;

/** Someone's shared folder, by id. Works signed out. Null data = not shared. */
export const useSharedFolder = (id: string) =>
  useQuery({
    queryKey: sharedFolderKey(id),
    queryFn: () => fetchSharedFolder(id),
    enabled: id.length > 0,
  });

/** The shared sets of a shared folder, in the folder's order. A set its owner
    has since made private is simply left out. */
export const useSharedFolderSets = (setIds: string[]) =>
  useQueries({
    queries: setIds.map((id) => ({
      queryKey: sharedSetKey(id),
      queryFn: () => fetchSharedSet(id),
    })),
    combine: (results) => ({
      sets: results
        .map((r) => r.data)
        .filter((s): s is SharedSet => s !== null && s !== undefined),
      isLoading: results.some((r) => r.isLoading),
      isError: results.length > 0 && results.every((r) => r.isError),
    }),
  });

/** Every folder I have shared, keyed by folder id. */
export const useMySharedFolders = () => {
  const uid = useUid();
  return useQuery({
    queryKey: mySharedFoldersKey(uid),
    queryFn: async () => {
      const shared = await fetchMySharedFolders(uid as string);
      return new Map(shared.map((f) => [f.id, f]));
    },
    enabled: !!uid,
  });
};

export const folderVisibilityOf = (shared: SharedFolder | null | undefined): ShareVisibility =>
  shared?.visibility ?? 'private';

/** Changes who can see one of my folders (and, when sharing, its private sets). */
export const useFolderVisibility = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({
      folder,
      sets,
      visibility,
    }: {
      folder: Folder;
      sets: FlashcardSet[];
      visibility: ShareVisibility;
    }) => {
      const previous = await fetchSharedFolder(folder.id);
      await applyFolderVisibility(folder, sets, visibility, currentOwnerName(), previous);
    },
    onSettled: (_data, _error, { folder }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: mySharedFoldersKey(uid) }),
        qc.invalidateQueries({ queryKey: sharedFolderKey(folder.id) }),
        qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) }),
        qc.invalidateQueries({ queryKey: ['sharedSet'] }),
      ]),
  });
};

/**
 * Re-copies a shared folder of mine when it no longer matches: renamed, or
 * sets added or taken out (on the web or on the iPhone). Sets added since are
 * shared by link. Once per folder per mount.
 */
export const useKeepSharedFolderFresh = (folder: Folder, sets: FlashcardSet[] | undefined) => {
  const qc = useQueryClient();
  const uid = useUid();
  const folders = useMySharedFolders();
  const mySets = useMySharedSets();
  const attempted = useRef<string | null>(null);
  const shared = folders.data?.get(folder.id);

  useEffect(() => {
    if (!sets || !shared || !mySets.data || attempted.current === folder.id) return;
    const sharedSetIds = new Set(mySets.data.keys());
    const needsSets = newSetsToShare(sets, shared, sharedSetIds).length > 0;
    if (!needsSets && !isSharedFolderStale(folder, sets, shared)) return;
    attempted.current = folder.id;
    refreshSharedFolder(folder, sets, shared, sharedSetIds, currentOwnerName())
      .then(() =>
        Promise.all([
          qc.invalidateQueries({ queryKey: mySharedFoldersKey(uid) }),
          qc.invalidateQueries({ queryKey: sharedFolderKey(folder.id) }),
          qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) }),
        ]),
      )
      .catch(logShareError);
  }, [folder, sets, shared, mySets.data, qc, uid]);
};
