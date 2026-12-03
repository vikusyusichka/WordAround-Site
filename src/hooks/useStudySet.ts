/* The set behind /sets/$id — one of mine, or someone else's opened from a
   share link. Own sets come from the sets list as they always did; only when
   the id isn't among them is the shared copy looked up, so studying my own
   sets costs nothing extra. */
import { useSetsQuery } from '@/hooks/useSets';
import { useSharedSet } from '@/hooks/useSharedSets';
import type { FlashcardSet } from '@/lib/models';
import { setFromShared } from '@/lib/sharedSetService';

export interface StudySetResult {
  set: FlashcardSet | undefined;
  /** False for someone else's shared set: study only, no editing. */
  isOwner: boolean;
  isLoading: boolean;
  isError: boolean;
}

export const useStudySet = (id: string): StudySetResult => {
  const own = useSetsQuery();
  const ownSet = own.data?.find((s) => s.id === id);
  const lookShared = own.isSuccess && !ownSet;
  const shared = useSharedSet(id, lookShared);

  if (ownSet) return { set: ownSet, isOwner: true, isLoading: false, isError: false };
  if (own.isLoading || (lookShared && shared.isLoading)) {
    return { set: undefined, isOwner: false, isLoading: true, isError: false };
  }
  if (own.isError || shared.isError) {
    return { set: undefined, isOwner: false, isLoading: false, isError: true };
  }
  return {
    set: shared.data ? setFromShared(shared.data) : undefined,
    isOwner: false,
    isLoading: false,
    isError: false,
  };
};
