/* Flashcard-set data hooks (TanStack Query), same pattern as useFolders.
   useCreateSet runs the full save use-case: validate → upload card images to
   Storage → build the FlashcardSet → write to Firestore → invalidate. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { auth } from '@/lib/firebase';
import * as setService from '@/lib/setService';
import { uploadCardImage } from '@/lib/setImageService';
import {
  validateCreateSet,
  validateSetInfo,
  type CreateSetDraft,
  type SetInfoValues,
} from '@/lib/createSetValidation';
import { resolveIcon } from '@/lib/iconSuggester';
import { SET_COLOR_HEX } from '@/lib/setColors';
import type { Flashcard, FlashcardSet } from '@/lib/models';
import {
  applySetVisibility,
  fetchSharedSet,
  publishSet,
  refreshSharedSet,
  unpublishIfShared,
} from '@/lib/sharedSetService';
import { privacyLabelFor, type ShareVisibility } from '@/lib/sharing';
import { currentOwnerName, logShareError, mySharedSetsKey } from '@/hooks/useSharedSets';
import { useUid } from '@/hooks/useUid';

export const setsKey = (uid: string | null) => ['sets', uid] as const;

export const useSetsQuery = () => {
  const uid = useUid();
  return useQuery({
    queryKey: setsKey(uid),
    queryFn: () => setService.fetchSets(uid as string),
    enabled: !!uid,
  });
};

/** Sets assigned to a folder (by id, matching iOS FolderDetailViewModel). */
export const useFolderSetsQuery = (folderID: string) => {
  const uid = useUid();
  return useQuery({
    queryKey: ['sets', uid, 'folder', folderID],
    queryFn: () => setService.fetchSetsByFolder(folderID, uid as string),
    enabled: !!uid,
  });
};

/** Thrown with an i18n error key when the draft is invalid. */
export class CreateSetError extends Error {}

export const useCreateSet = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async (draft: CreateSetDraft): Promise<FlashcardSet> => {
      const { errorKey, validCards } = validateCreateSet(draft);
      if (errorKey) throw new CreateSetError(errorKey);

      const ownerUID = uid as string;
      const setId = crypto.randomUUID();
      const now = Date.now();

      const cards: Flashcard[] = [];
      for (const c of validCards) {
        let imageURL = c.imageURL ?? undefined;
        if (c.imageFile) {
          imageURL = await uploadCardImage(ownerUID, setId, c.id, c.imageFile);
        }
        cards.push({
          id: c.id,
          word: c.word.trim(),
          translation: c.translation.trim(),
          example: c.example.trim(),
          imageURL,
        });
      }

      const set: FlashcardSet = {
        id: setId,
        ownerUID,
        ownerEmail: auth.currentUser?.email ?? '',
        title: draft.title.trim(),
        description: draft.description.trim(),
        privacy: privacyLabelFor(draft.visibility),
        folderID: draft.folderID,
        folderName: draft.folderName,
        colorHex: SET_COLOR_HEX[draft.colorId],
        icon: { type: 'systemName', value: resolveIcon(draft.iconName, draft.title) },
        cards,
        createdAt: now,
        updatedAt: now,
      };

      await setService.createSet(set);
      /* Shared from the start: publish its copy. The set is saved regardless;
         if this fails it simply starts out private, which the share dialog
         then shows truthfully. */
      if (draft.visibility !== 'private') {
        await publishSet(set, draft.visibility, currentOwnerName(), null).catch(logShareError);
      }
      return set;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) });
      return qc.invalidateQueries({ queryKey: ['sets'] });
    },
  });
};

interface UpdateSetInput {
  set: FlashcardSet;
  values: SetInfoValues;
  /** Who could see the set before this edit, to tell whether it changed. */
  previousVisibility: ShareVisibility;
}

/* Title, description, visibility, colour, icon and folder — the cards have
   their own editor on the set screen, so this deliberately leaves them alone. */
export const useUpdateSet = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({ set, values, previousVisibility }: UpdateSetInput) => {
      const errorKey = validateSetInfo(values);
      if (errorKey) throw new CreateSetError(errorKey);

      const info = {
        title: values.title.trim(),
        description: values.description.trim(),
        /* iOS's own label. Left as it was unless the visibility changed, so
           an old "Public" set that was never actually shared isn't relabelled
           just because its title was edited. */
        privacy:
          values.visibility === previousVisibility ? set.privacy : privacyLabelFor(values.visibility),
        folderID: values.folderID,
        folderName: values.folderName,
        colorHex: SET_COLOR_HEX[values.colorId],
        /* resolveIcon as on create, so what the preview card shows is what
           gets stored — the default icon still means "suggest from the title". */
        icon: {
          type: 'systemName' as const,
          value: resolveIcon(values.iconName, values.title),
        },
      };
      const updatedAt = await setService.updateSetInfo(uid as string, set.id, info);

      /* The copy follows: a new title for a shared set, or sharing switched
         on or off. Unlike the cards' best-effort refresh, a visibility the
         owner just chose must not fail silently. */
      const updated: FlashcardSet = { ...set, ...info, updatedAt };
      if (values.visibility !== previousVisibility || values.visibility !== 'private') {
        try {
          const previous = await fetchSharedSet(set.id);
          await applySetVisibility(updated, values.visibility, currentOwnerName(), previous);
        } catch (error) {
          logShareError(error);
          if (values.visibility !== previousVisibility) throw new CreateSetError('share.saveError');
        }
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) });
      return qc.invalidateQueries({ queryKey: ['sets'] });
    },
  });
};

export const useDeleteSet = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async (id: string) => {
      /* The shared copy goes first, so a deleted set never leaves a working
         link behind. If it can't even be checked (no network), the set is
         still deleted: the copy is then an orphan the owner can't see, but
         holding their delete hostage to it would be worse. */
      await unpublishIfShared(id, uid as string).catch(logShareError);
      await setService.deleteSet(id, uid as string);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mySharedSetsKey(uid) });
      return qc.invalidateQueries({ queryKey: ['sets'] });
    },
  });
};

/** Saves a manual arrangement — `ids` in their display order. */
export const useReorderSets = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: (ids: string[]) => setService.reorderSets(uid as string, ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sets'] }),
  });
};

/** Persist card edits (add/edit/delete) for a set. */
export const useUpdateSetCards = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({ setId, cards }: { setId: string; cards: Flashcard[] }) => {
      const updatedAt = await setService.updateSetCards(uid as string, setId, cards);
      /* A shared set's copy follows its cards — best effort; see logShareError. */
      const set = qc.getQueryData<FlashcardSet[]>(setsKey(uid))?.find((s) => s.id === setId);
      if (set) {
        refreshSharedSet({ ...set, cards, updatedAt }, currentOwnerName()).catch(logShareError);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sets'] }),
  });
};
