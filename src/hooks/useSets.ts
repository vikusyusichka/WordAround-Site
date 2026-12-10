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
import { SetEditConflictError, buildSetInfoPatch, conflictingFields } from '@/lib/setInfoPatch';
import type { Flashcard, FlashcardSet } from '@/lib/models';
import {
  applySetVisibility,
  fetchSharedSet,
  publishSet,
  refreshSharedSet,
  unpublishIfShared,
} from '@/lib/sharedSetService';
import { privacyLabelFor } from '@/lib/sharing';
import { currentOwnerName, logShareError, mySharedSetsKey } from '@/hooks/useSharedSets';
import { useUid } from '@/hooks/useUid';

export const setsKey = (uid: string | null) => ['sets', uid] as const;

/* The library is read again when the tab comes back (once it is older than
   the 30 s stale time): a set or folder added or removed in another tab, or
   on the phone, showed up only after a reload (QA). Unchanged data keeps its
   objects, so nothing on screen re-renders for nothing. */
export const useSetsQuery = () => {
  const uid = useUid();
  return useQuery({
    queryKey: setsKey(uid),
    queryFn: () => setService.fetchSets(uid as string),
    enabled: !!uid,
    refetchOnWindowFocus: true,
  });
};

/** Sets assigned to a folder (by id, matching iOS FolderDetailViewModel). */
export const useFolderSetsQuery = (folderID: string) => {
  const uid = useUid();
  return useQuery({
    queryKey: ['sets', uid, 'folder', folderID],
    queryFn: () => setService.fetchSetsByFolder(folderID, uid as string),
    enabled: !!uid,
    refetchOnWindowFocus: true,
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
  /** The set and the form as the editor opened them (see lib/setInfoPatch). */
  set: FlashcardSet;
  baseValues: SetInfoValues;
  values: SetInfoValues;
  /** Save even over fields changed elsewhere — the person chose their version. */
  force?: boolean;
}

/* Title, description, visibility, colour, icon and folder — the cards have
   their own editor on the set screen, so this deliberately leaves them alone.
   Only the fields changed in this editor are written; one also changed in
   another tab or on another device since it opened stops the save with a
   SetEditConflictError, until it is saved again with `force`. */
export const useUpdateSet = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({ set, baseValues, values, force = false }: UpdateSetInput) => {
      const errorKey = validateSetInfo(values);
      if (errorKey) throw new CreateSetError(errorKey);

      const patch = buildSetInfoPatch({ base: set, baseValues, values });
      if (Object.keys(patch).length === 0) return;

      /* The set as it is now. Offline with nothing cached, the save still
         goes out (Firestore queues it); it just can't be checked first. */
      const server = (await setService.fetchSet(uid as string, set.id).catch(() => null)) ?? set;
      if (!force) {
        const conflicts = conflictingFields(set, server, patch);
        if (conflicts.length > 0) throw new SetEditConflictError(conflicts);
      }
      const updatedAt = await setService.updateSetInfo(uid as string, set.id, patch);

      /* The copy follows: a new title for a shared set, or sharing switched
         on or off. Built from the set as it is now plus this edit, so the
         copy does not bring back what this editor had seen. Unlike the cards'
         best-effort refresh, a visibility the owner just chose must not fail
         silently. */
      const updated: FlashcardSet = { ...server, ...patch, updatedAt };
      const previousVisibility = baseValues.visibility;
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

/** Persist one card edit (add/edit/delete), applied to the set's cards as
    they are now — see setService.saveCardChange. */
export const useUpdateSetCards = () => {
  const qc = useQueryClient();
  const uid = useUid();
  return useMutation({
    mutationFn: async ({ setId, change }: { setId: string; change: setService.CardChange }) => {
      const { cards, updatedAt } = await setService.saveCardChange(uid as string, setId, change);
      /* A shared set's copy follows its cards — best effort; see logShareError. */
      const set = qc.getQueryData<FlashcardSet[]>(setsKey(uid))?.find((s) => s.id === setId);
      if (set) {
        refreshSharedSet({ ...set, cards, updatedAt }, currentOwnerName()).catch(logShareError);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sets'] }),
  });
};
