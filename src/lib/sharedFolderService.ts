/* Shared folders — sharedFolders/{folderId}.

   Like a shared set, a shared folder is a copy that everyone else reads: its
   name, colour and the ids of the sets in it, without the owner's email. The
   folder itself stays under users/{uid}/folders (shared with iOS).

   Sharing a folder shares what is in it: a set of the folder that is still
   private is shared by link, so the folder's link opens every set in it. Sets
   that were already shared keep their own setting, and making the folder
   private again leaves the sets as they are — each set has its own Share. */
import { deleteDoc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

import { millisToTs, sharedFolderDoc, sharedFoldersCollection, tsToMillis } from '@/lib/firestore';
import type { FlashcardSet, Folder } from '@/lib/models';
import { fetchMySharedSets, publishSet, type SharedSet } from '@/lib/sharedSetService';
import { buildSearchTokens, isSharedVisibility, type SharedVisibility } from '@/lib/sharing';

export interface SharedFolder {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  colorHex: string;
  /** The sets in the folder when it was last copied, in the owner's order. */
  setIds: string[];
  visibility: SharedVisibility;
  sharedAt: number;
  updatedAt: number;
}

/** The document for `folder` shared with `visibility`. Pure, for testing. */
export const sharedFolderData = (
  folder: Folder,
  setIds: string[],
  visibility: SharedVisibility,
  ownerName: string,
  now: number,
  sharedAt: number = now,
): Record<string, unknown> => ({
  id: folder.id,
  ownerId: folder.ownerUID,
  ownerName,
  title: folder.title,
  description: folder.description,
  colorHex: folder.colorHex,
  setIds,
  visibility,
  searchTokens: buildSearchTokens(folder.title),
  sharedAt: millisToTs(sharedAt),
  updatedAt: millisToTs(now),
});

export const sharedFolderFromFirestore = (
  data: Record<string, unknown>,
  docId: string,
): SharedFolder | null => {
  if (!isSharedVisibility(data.visibility)) return null;
  return {
    id: docId,
    ownerId: String(data.ownerId ?? ''),
    ownerName: String(data.ownerName ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    colorHex: String(data.colorHex ?? '#4169F5'),
    setIds: Array.isArray(data.setIds)
      ? data.setIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [],
    visibility: data.visibility,
    sharedAt: tsToMillis(data.sharedAt),
    updatedAt: tsToMillis(data.updatedAt),
  };
};

export const fetchSharedFolder = async (folderId: string): Promise<SharedFolder | null> => {
  const snapshot = await getDoc(sharedFolderDoc(folderId));
  return snapshot.exists() ? sharedFolderFromFirestore(snapshot.data(), snapshot.id) : null;
};

export const fetchMySharedFolders = async (uid: string): Promise<SharedFolder[]> => {
  const snapshot = await getDocs(query(sharedFoldersCollection(), where('ownerId', '==', uid)));
  return snapshot.docs
    .map((d) => sharedFolderFromFirestore(d.data(), d.id))
    .filter((f): f is SharedFolder => f !== null);
};

export const unpublishFolder = async (folderId: string): Promise<void> => {
  await deleteDoc(sharedFolderDoc(folderId));
};

/** The sets of the folder that nobody else can open yet. Pure, for testing. */
export const setsToShareWithFolder = (
  sets: FlashcardSet[],
  sharedSetIds: ReadonlySet<string>,
): FlashcardSet[] => sets.filter((set) => !sharedSetIds.has(set.id));

/**
 * Shares the folder with `visibility`: its private sets by link first, then
 * the folder's own copy, so the link never points at sets nobody can open.
 * `private` deletes the folder's copy only.
 */
export const applyFolderVisibility = async (
  folder: Folder,
  sets: FlashcardSet[],
  visibility: SharedVisibility | 'private',
  ownerName: string,
  previous: SharedFolder | null,
  now: number = Date.now(),
): Promise<void> => {
  if (visibility === 'private') {
    if (previous) await unpublishFolder(folder.id);
    return;
  }
  const alreadyShared = new Set(
    (await fetchMySharedSets(folder.ownerUID)).map((s: SharedSet) => s.id),
  );
  for (const set of setsToShareWithFolder(sets, alreadyShared)) {
    await publishSet(set, 'link', ownerName, null, now);
  }
  await setDoc(
    sharedFolderDoc(folder.id),
    sharedFolderData(
      folder,
      sets.map((s) => s.id),
      visibility,
      ownerName,
      now,
      previous?.sharedAt ?? now,
    ),
  );
};

/** True when the folder's copy no longer matches the folder: renamed,
    recoloured, or sets added, removed or reordered. Pure, for testing. */
export const isSharedFolderStale = (
  folder: Folder,
  sets: FlashcardSet[],
  shared: SharedFolder,
): boolean =>
  shared.title !== folder.title ||
  shared.description !== folder.description ||
  shared.colorHex !== folder.colorHex ||
  shared.setIds.length !== sets.length ||
  shared.setIds.some((id, i) => sets[i]?.id !== id);

/** Sets added to the folder since its copy was made that nobody can open
    yet. A set that was in the copy and is private now was made private on
    purpose, so it is left alone. Pure, for testing. */
export const newSetsToShare = (
  sets: FlashcardSet[],
  shared: SharedFolder,
  sharedSetIds: ReadonlySet<string>,
): FlashcardSet[] => {
  const known = new Set(shared.setIds);
  return sets.filter((set) => !known.has(set.id) && !sharedSetIds.has(set.id));
};

/** Brings the folder's copy up to date (see isSharedFolderStale), sharing
    sets that were added to it by link. */
export const refreshSharedFolder = async (
  folder: Folder,
  sets: FlashcardSet[],
  shared: SharedFolder,
  sharedSetIds: ReadonlySet<string>,
  ownerName: string,
  now: number = Date.now(),
): Promise<void> => {
  for (const set of newSetsToShare(sets, shared, sharedSetIds)) {
    await publishSet(set, 'link', ownerName, null, now);
  }
  await setDoc(
    sharedFolderDoc(folder.id),
    sharedFolderData(
      folder,
      sets.map((s) => s.id),
      shared.visibility,
      ownerName,
      now,
      shared.sharedAt,
    ),
  );
};

/** Deletes the folder's copy, if there is one of the owner's. */
export const unpublishFolderIfShared = async (folderId: string, ownerUID: string): Promise<void> => {
  const previous = await fetchSharedFolder(folderId);
  if (previous && previous.ownerId === ownerUID) await unpublishFolder(folderId);
};
