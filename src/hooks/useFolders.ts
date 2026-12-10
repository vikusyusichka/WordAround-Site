/* Folder data hooks built on TanStack Query (reads cached + revalidated;
   mutations invalidate the list). Establishes the data-fetching pattern for the
   rest of Phase 3. Current uid comes from the session store. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import * as folderService from '@/lib/folderService';
import type { Folder } from '@/lib/models';
import { unpublishFolderIfShared } from '@/lib/sharedFolderService';

export const foldersKey = (uid: string | null) => ['folders', uid] as const;

export const useFoldersQuery = () => {
  const uid = useUid();
  return useQuery({
    queryKey: foldersKey(uid),
    queryFn: () => folderService.fetchFolders(uid as string),
    enabled: !!uid,
    /* Read again when the tab comes back: see useSetsQuery (QA). */
    refetchOnWindowFocus: true,
  });
};

export interface FolderInput {
  title: string;
  description: string;
  colorHex: string;
}

export const useCreateFolder = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async (input: FolderInput) => {
      const now = Date.now();
      const folder: Folder = {
        id: crypto.randomUUID(),
        ownerUID: uid as string,
        title: input.title.trim(),
        description: input.description.trim(),
        colorHex: input.colorHex,
        createdAt: now,
        updatedAt: now,
      };
      await folderService.createFolder(folder);
      return folder;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['folders'] }),
  });
};

export const useUpdateFolder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (folder: Folder) => {
      const updated = { ...folder, updatedAt: Date.now() };
      await folderService.updateFolder(updated);
      return updated;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['folders'] }),
  });
};

export const useDeleteFolder = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async (id: string) => {
      /* The shared copy goes first, so a deleted folder never leaves a
         working link. Best effort: it must not stop the delete. */
      await unpublishFolderIfShared(id, uid as string).catch((error: unknown) =>
        console.error('Removing the shared copy of a folder failed', error),
      );
      await folderService.deleteFolder(id, uid as string);
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['folders'] }),
        qc.invalidateQueries({ queryKey: ['sharedFolders'] }),
      ]),
  });
};

/** Saves a manual arrangement — `ids` in their display order. */
export const useReorderFolders = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: (ids: string[]) => folderService.reorderFolders(uid as string, ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['folders'] }),
  });
};
