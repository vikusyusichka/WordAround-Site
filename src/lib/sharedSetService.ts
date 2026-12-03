/* Shared sets — sharedSets/{setId}.

   When the owner shares a set by link or publicly, a copy of it is written
   here, and that copy is what everyone else reads. The set itself stays where
   it always was (users/{uid}/flashcardSets, shared with iOS) under owner-only
   rules, so sharing never opens up the owner's own data, and the copy leaves
   out what others have no business seeing (the owner's email, their folder).

   Making a set private deletes the copy. The copy remembers which version of
   the set it was made from (`sourceUpdatedAt`), so a set changed elsewhere —
   say on the iPhone, which knows nothing of sharing — can be spotted as newer
   and copied again. */
import {
  deleteDoc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';

import { millisToTs, sharedSetDoc, sharedSetsCollection, tsToMillis } from '@/lib/firestore';
import type { Flashcard, FlashcardSet, SetIconType } from '@/lib/models';
import { cardFromFirestore, cardToFirestore, iconFromFirestore } from '@/lib/setService';
import { buildSearchTokens, isSharedVisibility, type SharedVisibility } from '@/lib/sharing';

export interface SharedSet {
  id: string;
  ownerId: string;
  /** The owner's display name when it was shared; may be empty. */
  ownerName: string;
  title: string;
  description: string;
  colorHex: string;
  icon: SetIconType;
  cards: Flashcard[];
  cardCount: number;
  visibility: SharedVisibility;
  /** The set's own updatedAt when this copy was made. */
  sourceUpdatedAt: number;
  /** When it was first shared. */
  sharedAt: number;
  /** When this copy was last written. */
  updatedAt: number;
}

/** The document for `set` shared with `visibility`. Pure, for testing. */
export const sharedSetData = (
  set: FlashcardSet,
  visibility: SharedVisibility,
  ownerName: string,
  now: number,
  sharedAt: number = now,
): Record<string, unknown> => ({
  id: set.id,
  ownerId: set.ownerUID,
  ownerName,
  title: set.title,
  description: set.description,
  colorHex: set.colorHex,
  icon: { type: set.icon.type, value: set.icon.value },
  cards: set.cards.map(cardToFirestore),
  cardCount: set.cards.length,
  visibility,
  searchTokens: buildSearchTokens(set.title),
  sourceUpdatedAt: millisToTs(set.updatedAt),
  sharedAt: millisToTs(sharedAt),
  updatedAt: millisToTs(now),
});

export const sharedSetFromFirestore = (
  data: Record<string, unknown>,
  docId: string,
): SharedSet | null => {
  /* A copy is only ever written as link or public (the rules insist), so
     anything else is not a copy we should show. */
  if (!isSharedVisibility(data.visibility)) return null;
  const cards = Array.isArray(data.cards)
    ? (data.cards as Record<string, unknown>[]).map(cardFromFirestore)
    : [];
  return {
    id: docId,
    ownerId: String(data.ownerId ?? ''),
    ownerName: String(data.ownerName ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    colorHex: String(data.colorHex ?? '#FF5759'),
    icon: iconFromFirestore(data.icon),
    cards,
    cardCount: typeof data.cardCount === 'number' ? data.cardCount : cards.length,
    visibility: data.visibility,
    sourceUpdatedAt: tsToMillis(data.sourceUpdatedAt),
    sharedAt: tsToMillis(data.sharedAt),
    updatedAt: tsToMillis(data.updatedAt),
  };
};

/** Someone else's shared set, in the shape the study screens take. */
export const setFromShared = (shared: SharedSet): FlashcardSet => ({
  id: shared.id,
  ownerUID: shared.ownerId,
  ownerEmail: '',
  title: shared.title,
  description: shared.description,
  privacy: 'Public',
  folderID: null,
  folderName: null,
  colorHex: shared.colorHex,
  icon: shared.icon,
  cards: shared.cards,
  createdAt: shared.sharedAt,
  updatedAt: shared.sourceUpdatedAt,
  sharedFrom: { ownerId: shared.ownerId, ownerName: shared.ownerName },
});

/** A private copy of a shared set for the reader's own library. */
export const copyOfSharedSet = (
  shared: Pick<SharedSet, 'title' | 'description' | 'colorHex' | 'icon' | 'cards'>,
  ownerUID: string,
  ownerEmail: string,
  id: string,
  now: number,
): FlashcardSet => ({
  id,
  ownerUID,
  ownerEmail,
  title: shared.title,
  description: shared.description,
  privacy: 'Private',
  folderID: null,
  folderName: null,
  colorHex: shared.colorHex,
  icon: shared.icon,
  cards: shared.cards.map((card) => ({ ...card })),
  createdAt: now,
  updatedAt: now,
});

/** The shared copy of a set, or null when it isn't shared (or doesn't exist). */
export const fetchSharedSet = async (setId: string): Promise<SharedSet | null> => {
  const snapshot = await getDoc(sharedSetDoc(setId));
  return snapshot.exists() ? sharedSetFromFirestore(snapshot.data(), snapshot.id) : null;
};

/** Every set this user has shared, by link or publicly. */
export const fetchMySharedSets = async (uid: string): Promise<SharedSet[]> => {
  const snapshot = await getDocs(query(sharedSetsCollection(), where('ownerId', '==', uid)));
  return snapshot.docs
    .map((d) => sharedSetFromFirestore(d.data(), d.id))
    .filter((s): s is SharedSet => s !== null);
};

/** Writes (or rewrites) the shared copy. `previous` keeps the first-shared date. */
export const publishSet = async (
  set: FlashcardSet,
  visibility: SharedVisibility,
  ownerName: string,
  previous: SharedSet | null,
  now: number = Date.now(),
): Promise<void> => {
  await setDoc(
    sharedSetDoc(set.id),
    sharedSetData(set, visibility, ownerName, now, previous?.sharedAt ?? now),
  );
};

/** Stops sharing: the copy is deleted, so the link stops working. */
export const unpublishSet = async (setId: string): Promise<void> => {
  await deleteDoc(sharedSetDoc(setId));
};

/** Brings the shared copy in line with `visibility`. `previous` is the copy as
    it is now (null when the set isn't shared). */
export const applySetVisibility = async (
  set: FlashcardSet,
  visibility: SharedVisibility | 'private',
  ownerName: string,
  previous: SharedSet | null,
): Promise<void> => {
  if (visibility === 'private') {
    if (previous) await unpublishSet(set.id);
    return;
  }
  await publishSet(set, visibility, ownerName, previous);
};

/** Copies the set's current content over its shared copy, keeping who can see
    it. Does nothing for a set that isn't shared. */
export const refreshSharedSet = async (set: FlashcardSet, ownerName: string): Promise<void> => {
  const previous = await fetchSharedSet(set.id);
  if (!previous || previous.ownerId !== set.ownerUID) return;
  await publishSet(set, previous.visibility, ownerName, previous);
};

/** Deletes the shared copy, if there is one. Called before the set itself goes,
    so a deleted set can never leave a working link behind. */
export const unpublishIfShared = async (setId: string, ownerUID: string): Promise<void> => {
  const previous = await fetchSharedSet(setId);
  if (previous && previous.ownerId === ownerUID) await unpublishSet(setId);
};

/** True when the set has changed since its shared copy was made (an edit on
    the iPhone, or a save whose copy failed). A second of slack absorbs the
    Timestamp round trip. */
export const isSharedCopyStale = (set: FlashcardSet, shared: SharedSet): boolean =>
  set.updatedAt - shared.sourceUpdatedAt > 1000;
