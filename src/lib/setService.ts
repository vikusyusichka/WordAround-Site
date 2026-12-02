/* Firestore flashcard-set CRUD — web port of FlashcardSetService.swift.
   Converts embedded cards, the icon enum, and Timestamps at the boundary so the
   app deals in plain objects + millis. */
import {
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';
import { sortByOrder } from '@/lib/collectionOrder';
import { cancelProgressSave } from '@/lib/cardProgressService';
import type { Flashcard, FlashcardSet, SetIconType } from '@/lib/models';
import {
  cardProgressDoc,
  flashcardSetDoc,
  flashcardSetsCollection,
  millisToTs,
  tsToMillis,
} from '@/lib/firestore';

const cardToFirestore = (card: Flashcard): Record<string, unknown> => {
  const out: Record<string, unknown> = {
    id: card.id,
    word: card.word,
    translation: card.translation,
    example: card.example,
  };
  if (card.imageURL) out.imageURL = card.imageURL;
  return out;
};

const cardFromFirestore = (data: Record<string, unknown>): Flashcard => ({
  id: String(data.id ?? ''),
  word: String(data.word ?? ''),
  translation: String(data.translation ?? ''),
  example: String(data.example ?? ''),
  imageURL: typeof data.imageURL === 'string' ? data.imageURL : undefined,
});

const iconFromFirestore = (data: unknown): SetIconType => {
  if (data && typeof data === 'object' && 'type' in data && 'value' in data) {
    const { type, value } = data as { type: unknown; value: unknown };
    if (
      (type === 'systemName' || type === 'emoji' || type === 'customImageURL') &&
      typeof value === 'string'
    ) {
      return { type, value };
    }
  }
  return { type: 'systemName', value: 'rectangle.stack.fill' };
};

const toFirestore = (set: FlashcardSet): Record<string, unknown> => ({
  id: set.id,
  ownerUID: set.ownerUID,
  ownerEmail: set.ownerEmail,
  title: set.title,
  description: set.description,
  privacy: set.privacy,
  folderID: set.folderID ?? null,
  folderName: set.folderName ?? null,
  colorHex: set.colorHex,
  icon: { type: set.icon.type, value: set.icon.value },
  cards: set.cards.map(cardToFirestore),
  createdAt: millisToTs(set.createdAt),
  updatedAt: millisToTs(set.updatedAt),
  /* Carried through on every write — this function re-sends the whole document,
     so omitting it would wipe the arrangement on the first edit. */
  ...(typeof set.order === 'number' ? { order: set.order } : {}),
});

/* The document id is the authoritative one: a stored `id` field can be
   missing or empty, and every path built from an empty id is invalid — which
   is how a mistake save died with `invalid-argument` on a topic document
   whose `id` field had gone missing. The field is still read as a fallback so
   nothing regresses for documents that carry it. */
const fromFirestore = (data: Record<string, unknown>, docId?: string): FlashcardSet => ({
  id: docId ?? String(data.id ?? ''),
  ownerUID: String(data.ownerUID ?? ''),
  ownerEmail: String(data.ownerEmail ?? ''),
  title: String(data.title ?? ''),
  description: String(data.description ?? ''),
  privacy: String(data.privacy ?? 'Private'),
  folderID: (data.folderID as string | null) ?? null,
  folderName: (data.folderName as string | null) ?? null,
  colorHex: String(data.colorHex ?? '#FF5759'),
  icon: iconFromFirestore(data.icon),
  cards: Array.isArray(data.cards)
    ? (data.cards as Record<string, unknown>[]).map(cardFromFirestore)
    : [],
  createdAt: tsToMillis(data.createdAt),
  updatedAt: tsToMillis(data.updatedAt),
  ...(typeof data.order === 'number' ? { order: data.order } : {}),
});

export const createSet = async (set: FlashcardSet): Promise<void> => {
  await setDoc(flashcardSetDoc(set.ownerUID, set.id), toFirestore(set));
};

/* Ordered by createdAt on the server; the manual arrangement is applied in
   memory, because a Firestore orderBy would drop every set without the field. */
export const fetchSets = async (uid: string): Promise<FlashcardSet[]> => {
  const snapshot = await getDocs(
    query(flashcardSetsCollection(uid), orderBy('createdAt', 'desc')),
  );
  return sortByOrder(snapshot.docs.map((d) => fromFirestore(d.data(), d.id)));
};

/** Writes the new arrangement in one batch — `ids` in their display order. */
export const reorderSets = async (uid: string, ids: string[]): Promise<void> => {
  const batch = writeBatch(db);
  ids.forEach((id, order) => batch.set(flashcardSetDoc(uid, id), { order }, { merge: true }));
  await batch.commit();
};

export const deleteSet = async (id: string, ownerUID: string): Promise<void> => {
  /* The progress document sits under the set, and Firestore does not delete a
     subcollection with its parent. Both go in one batch, so the set can never
     be deleted while its progress survives (or the other way round); deleting
     a progress document that was never written is not an error. A save still
     waiting to go out is dropped first so it cannot bring the progress back. */
  cancelProgressSave(ownerUID, id);
  const batch = writeBatch(db);
  batch.delete(cardProgressDoc(ownerUID, id));
  batch.delete(flashcardSetDoc(ownerUID, id));
  await batch.commit();
};

/* Persist card edits only (mirrors iOS FlashcardSetDetailViewModel.persistCards). */
export const updateSetCards = async (
  uid: string,
  setId: string,
  cards: Flashcard[],
): Promise<void> => {
  await updateDoc(flashcardSetDoc(uid, setId), {
    cards: cards.map(cardToFirestore),
    updatedAt: millisToTs(Date.now()),
  });
};

/* Everything except the cards (mirrors the web edit screen, which leaves the
   cards to the study screen's own editor). */
export interface SetInfoUpdate {
  title: string;
  description: string;
  privacy: string;
  folderID: string | null;
  folderName: string | null;
  colorHex: string;
  icon: SetIconType;
}

export const updateSetInfo = async (
  uid: string,
  setId: string,
  info: SetInfoUpdate,
): Promise<void> => {
  await updateDoc(flashcardSetDoc(uid, setId), {
    title: info.title,
    description: info.description,
    privacy: info.privacy,
    folderID: info.folderID ?? null,
    folderName: info.folderName ?? null,
    colorHex: info.colorHex,
    icon: { type: info.icon.type, value: info.icon.value },
    updatedAt: millisToTs(Date.now()),
  });
};

/* Folder queries sort client-side (matches iOS — avoids a composite index). */
export const fetchSetsByFolder = async (
  folderID: string,
  uid: string,
): Promise<FlashcardSet[]> => {
  const snapshot = await getDocs(
    query(flashcardSetsCollection(uid), where('folderID', '==', folderID)),
  );
  return snapshot.docs.map((d) => fromFirestore(d.data(), d.id)).sort((a, b) => b.createdAt - a.createdAt);
};

export const fetchSetsByFolderName = async (
  folderName: string,
  uid: string,
): Promise<FlashcardSet[]> => {
  const snapshot = await getDocs(
    query(flashcardSetsCollection(uid), where('folderName', '==', folderName)),
  );
  return snapshot.docs.map((d) => fromFirestore(d.data(), d.id)).sort((a, b) => b.createdAt - a.createdAt);
};
