/* Firestore storage for card progress — users/{uid}/flashcardSets/{setId}/progress/cards:

     { statuses: { [cardId]: 'learning' | 'mastered' }, updatedAt: Timestamp }

   Answering a run of cards would otherwise be a write per card. Saves are
   instead held for a moment and sent as ONE write of the latest map
   (`queueProgressSave`); leaving the tab sends anything still waiting. The map
   is written whole, so a card taken out of it (undo, restart) is gone on the
   server too. */
import { deleteDoc, getDoc, setDoc } from 'firebase/firestore';

import { isCardStatus, type CardStatus, type CardStatuses } from '@/lib/cardProgress';
import { cardProgressDoc, millisToTs } from '@/lib/firestore';

export const parseStatuses = (data: unknown): CardStatuses => {
  const out: Record<string, CardStatus> = {};
  if (!data || typeof data !== 'object') return out;
  const raw = (data as { statuses?: unknown }).statuses;
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (id && isCardStatus(value)) out[id] = value;
  }
  return out;
};

export const fetchCardProgress = async (uid: string, setId: string): Promise<CardStatuses> => {
  const snapshot = await getDoc(cardProgressDoc(uid, setId));
  return snapshot.exists() ? parseStatuses(snapshot.data()) : {};
};

export const saveCardProgress = async (
  uid: string,
  setId: string,
  statuses: CardStatuses,
): Promise<void> => {
  await setDoc(cardProgressDoc(uid, setId), {
    statuses: { ...statuses },
    updatedAt: millisToTs(Date.now()),
  });
};

export const deleteCardProgress = async (uid: string, setId: string): Promise<void> => {
  cancelProgressSave(uid, setId);
  await deleteDoc(cardProgressDoc(uid, setId));
};

// MARK: - Debounced saving

/** How long answers are collected before one write goes out. */
export const PROGRESS_SAVE_DELAY = 800;

interface PendingSave {
  timer: ReturnType<typeof setTimeout>;
  uid: string;
  setId: string;
  statuses: CardStatuses;
}

const pending = new Map<string, PendingSave>();
const keyOf = (uid: string, setId: string) => `${uid}/${setId}`;

const send = (entry: PendingSave): Promise<void> =>
  saveCardProgress(entry.uid, entry.setId, entry.statuses).catch((error: unknown) => {
    /* The offline cache queues writes while there is no network, so an error
       here is a real refusal (rules, quota). The screen keeps the answers; the
       next answer tries again with the whole map. */
    console.error('Saving card progress failed', error);
  });

/** Saves `statuses` for the set after a short pause. A newer call for the same
    set replaces the waiting one, so a burst of answers is a single write. */
export const queueProgressSave = (
  uid: string,
  setId: string,
  statuses: CardStatuses,
  delay = PROGRESS_SAVE_DELAY,
): void => {
  const key = keyOf(uid, setId);
  const existing = pending.get(key);
  if (existing) clearTimeout(existing.timer);
  const entry: PendingSave = {
    uid,
    setId,
    statuses,
    timer: setTimeout(() => {
      pending.delete(key);
      void send(entry);
    }, delay),
  };
  pending.set(key, entry);
  listenForPageHide();
};

/** Drops a waiting save — used when the set itself is deleted, so a save
    landing a moment later cannot bring its progress document back. */
export const cancelProgressSave = (uid: string, setId: string): void => {
  const key = keyOf(uid, setId);
  const existing = pending.get(key);
  if (existing) clearTimeout(existing.timer);
  pending.delete(key);
};

/** Sends every waiting save now. */
export const flushProgressSaves = (): Promise<void[]> => {
  const entries = [...pending.values()];
  pending.clear();
  return Promise.all(
    entries.map((entry) => {
      clearTimeout(entry.timer);
      return send(entry);
    }),
  );
};

export const hasPendingProgressSave = (uid: string, setId: string): boolean =>
  pending.has(keyOf(uid, setId));

let listening = false;
const listenForPageHide = () => {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  /* `pagehide` covers closing and reloading; `visibilitychange` covers a phone
     switching apps, after which the page may be killed without a pagehide. */
  window.addEventListener('pagehide', () => void flushProgressSaves());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushProgressSaves();
  });
};
