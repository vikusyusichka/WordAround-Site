/* Firestore flashcard-set CRUD — web port of FlashcardSetService.swift.
   Converts embedded cards, the icon enum, and Timestamps at the boundary so the
   app deals in plain objects + millis. */
import {
  getDoc,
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

export const cardToFirestore = (card: Flashcard): Record<string, unknown> => {
  const out: Record<string, unknown> = {
    id: card.id,
    word: card.word,
    translation: card.translation,
    example: card.example,
  };
  if (card.imageURL) out.imageURL = card.imageURL;
  return out;
};

export const cardFromFirestore = (data: Record<string, unknown>): Flashcard => ({
  id: String(data.id ?? ''),
  word: String(data.word ?? ''),
  translation: String(data.translation ?? ''),
  example: String(data.example ?? ''),
  imageURL: typeof data.imageURL === 'string' ? data.imageURL : undefined,
});

export const iconFromFirestore = (data: unknown): SetIconType => {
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

/** The set as it is now — from the server when online, else the local cache. */
export const fetchSet = async (uid: string, setId: string): Promise<FlashcardSet | null> => {
  const snapshot = await getDoc(flashcardSetDoc(uid, setId));
  return snapshot.exists() ? fromFirestore(snapshot.data(), snapshot.id) : null;
};

/* One card edit at a time, applied to the cards as they are now — not the
   whole list as this screen last saw it. Writing the screen's list let a
   second tab (or the phone) silently undo cards added or changed elsewhere,
   the same way the info editor lost a rename (QA). */
export type CardChange =
  | { type: 'add'; card: Flashcard }
  | { type: 'edit'; card: Flashcard }
  | { type: 'delete'; cardId: string };

export const applyCardChange = (cards: Flashcard[], change: CardChange): Flashcard[] => {
  switch (change.type) {
    case 'add':
      return cards.some((c) => c.id === change.card.id)
        ? cards.map((c) => (c.id === change.card.id ? change.card : c))
        : [...cards, change.card];
    case 'edit':
      /* Deleted elsewhere meanwhile: the edit just made here keeps the card,
         rather than being thrown away without a word. */
      return cards.some((c) => c.id === change.card.id)
        ? cards.map((c) => (c.id === change.card.id ? change.card : c))
        : [...cards, change.card];
    case 'delete':
      return cards.filter((c) => c.id !== change.cardId);
  }
};

/* Changes to one set go out one after another. Each reads the cards only once
   the previous one has handed its write to Firestore, whose reads already
   include writes still on their way — so two quick edits never both start
   from the list before either. Waiting for the server to confirm instead
   would stall every later edit while offline. */
const cardChangeChains = new Map<string, Promise<void>>();

/** Resolves to the cards it wrote and their updatedAt, so a shared copy can
    record the same. */
export const saveCardChange = (
  uid: string,
  setId: string,
  change: CardChange,
): Promise<{ cards: Flashcard[]; updatedAt: number }> => {
  const key = `${uid}/${setId}`;
  const previous = cardChangeChains.get(key) ?? Promise.resolve();
  let handedOver: () => void = () => {};
  const issued = new Promise<void>((resolve) => {
    handedOver = resolve;
  });
  cardChangeChains.set(key, issued);

  return (async () => {
    try {
      await previous;
      const current = await fetchSet(uid, setId);
      if (!current) throw new Error('Set not found');
      const cards = applyCardChange(current.cards, change);
      const now = Date.now();
      const write = updateDoc(flashcardSetDoc(uid, setId), {
        cards: cards.map(cardToFirestore),
        updatedAt: millisToTs(now),
      });
      handedOver();
      await write;
      return { cards, updatedAt: now };
    } finally {
      handedOver();
      if (cardChangeChains.get(key) === issued) cardChangeChains.delete(key);
    }
  })();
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

/** Writes only the fields given (what the editor changed) + updatedAt, so a
    field changed elsewhere meanwhile is left as it is. */
export const updateSetInfo = async (
  uid: string,
  setId: string,
  info: Partial<SetInfoUpdate>,
): Promise<number> => {
  const now = Date.now();
  const data: Record<string, unknown> = { updatedAt: millisToTs(now) };
  if (info.title !== undefined) data.title = info.title;
  if (info.description !== undefined) data.description = info.description;
  if (info.privacy !== undefined) data.privacy = info.privacy;
  if (info.folderID !== undefined) {
    data.folderID = info.folderID ?? null;
    data.folderName = info.folderName ?? null;
  }
  if (info.colorHex !== undefined) data.colorHex = info.colorHex;
  if (info.icon !== undefined) data.icon = { type: info.icon.type, value: info.icon.value };
  await updateDoc(flashcardSetDoc(uid, setId), data);
  return now;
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
