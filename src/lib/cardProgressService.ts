/* Firestore storage for card progress — users/{uid}/flashcardSets/{setId}/progress/cards:

     { statuses: { [cardId]: 'learning' | 'mastered' }, updatedAt: Timestamp }

   Answering a run of cards would otherwise be a write per card. Saves are
   instead held for a moment and sent as ONE write of the latest map
   (`queueProgressSave`); leaving the tab sends anything still waiting. The map
   is written whole, so a card taken out of it (undo, restart) is gone on the
   server too.

   Someone else's shared set has no place under flashcardSets for the learner
   to write to; its progress goes to users/{uid}/sharedSetProgress/{setId}
   instead — same shape, picked by `scope`. */
import { getDoc, setDoc } from 'firebase/firestore';

import { isCardStatus, type CardStatus, type CardStatuses } from '@/lib/cardProgress';
import { cardProgressDoc, millisToTs, sharedSetProgressDoc, tsToMillis } from '@/lib/firestore';

/** Whose set the progress is for: the learner's own, or a shared one. */
export type ProgressScope = 'own' | 'shared';

const progressDoc = (uid: string, setId: string, scope: ProgressScope) =>
  scope === 'shared' ? sharedSetProgressDoc(uid, setId) : cardProgressDoc(uid, setId);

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

export const fetchCardProgress = async (
  uid: string,
  setId: string,
  scope: ProgressScope = 'own',
): Promise<CardStatuses> => {
  const key = keyOf(uid, setId, scope);
  const unsent = readUnsent(key);
  let snapshot;
  try {
    snapshot = await getDoc(progressDoc(uid, setId, scope));
  } catch (error) {
    if (unsent) return unsent.statuses;
    throw error;
  }
  const serverUpdatedAt = snapshot.exists() ? tsToMillis(snapshot.data().updatedAt) : 0;
  /* A save the last visit could not finish (see "Unsent saves") wins over an
     older server copy: show it, and send it again. If the server's copy is
     newer, that save did land (or another device has moved on since). */
  if (unsent && unsent.at > serverUpdatedAt) {
    queueProgressSave(uid, setId, unsent.statuses, { scope, delay: 0 });
    return unsent.statuses;
  }
  if (unsent) clearUnsent(key);
  return snapshot.exists() ? parseStatuses(snapshot.data()) : {};
};

export const saveCardProgress = async (
  uid: string,
  setId: string,
  statuses: CardStatuses,
  scope: ProgressScope = 'own',
): Promise<void> => {
  await setDoc(progressDoc(uid, setId, scope), {
    statuses: { ...statuses },
    updatedAt: millisToTs(Date.now()),
  });
};

// MARK: - Unsent saves
//
// QA: Mastered on a card, F5 straight away, and the card was back to not
// mastered. The write waits out PROGRESS_SAVE_DELAY, and the one sent on
// `pagehide` does not get out before the page is gone. So every queued map is
// also put in localStorage at once (synchronous, survives the reload) and
// taken out when the server has it; the next fetch of that set finds it there.

const UNSENT_PREFIX = 'wa.progress.unsent:';

interface UnsentSave {
  statuses: CardStatuses;
  /** Which queued map this is, so an older write landing late does not clear a newer one. */
  seq: string;
  /** When it was queued, to tell it apart from a newer copy on the server. */
  at: number;
}

const readUnsent = (key: string): UnsentSave | null => {
  try {
    const raw = localStorage.getItem(UNSENT_PREFIX + key);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<UnsentSave> | null;
    if (!data || typeof data.seq !== 'string' || typeof data.at !== 'number') return null;
    return { statuses: parseStatuses(data), seq: data.seq, at: data.at };
  } catch {
    return null;
  }
};

const writeUnsent = (key: string, value: UnsentSave) => {
  try {
    localStorage.setItem(UNSENT_PREFIX + key, JSON.stringify(value));
  } catch {
    /* Storage full or blocked: the debounced write still goes out. */
  }
};

const clearUnsent = (key: string, seq?: string) => {
  try {
    if (seq !== undefined) {
      const raw = localStorage.getItem(UNSENT_PREFIX + key);
      if (raw && (JSON.parse(raw) as UnsentSave).seq !== seq) return;
    }
    localStorage.removeItem(UNSENT_PREFIX + key);
  } catch {
    /* nothing to clean */
  }
};

// MARK: - Debounced saving

/** How long answers are collected before one write goes out. */
export const PROGRESS_SAVE_DELAY = 800;

interface PendingSave {
  timer: ReturnType<typeof setTimeout>;
  uid: string;
  setId: string;
  statuses: CardStatuses;
  scope: ProgressScope;
  seq: string;
}

const pending = new Map<string, PendingSave>();
function keyOf(uid: string, setId: string, scope: ProgressScope = 'own') {
  return scope === 'own' ? `${uid}/${setId}` : `${scope}:${uid}/${setId}`;
}

const send = (entry: PendingSave): Promise<void> =>
  saveCardProgress(entry.uid, entry.setId, entry.statuses, entry.scope).then(
    () => clearUnsent(keyOf(entry.uid, entry.setId, entry.scope), entry.seq),
    (error: unknown) => {
      /* The offline cache queues writes while there is no network, so an
         error here is a real refusal (rules, quota). The screen keeps the
         answers; the next answer tries again with the whole map. */
      console.error('Saving card progress failed', error);
    },
  );

/** Saves `statuses` for the set after a short pause. A newer call for the same
    set replaces the waiting one, so a burst of answers is a single write. */
export const queueProgressSave = (
  uid: string,
  setId: string,
  statuses: CardStatuses,
  { scope = 'own', delay = PROGRESS_SAVE_DELAY }: { scope?: ProgressScope; delay?: number } = {},
): void => {
  const key = keyOf(uid, setId, scope);
  const existing = pending.get(key);
  if (existing) clearTimeout(existing.timer);
  const seq = crypto.randomUUID();
  writeUnsent(key, { statuses, seq, at: Date.now() });
  const entry: PendingSave = {
    uid,
    setId,
    statuses,
    scope,
    seq,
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
  clearUnsent(key);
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
