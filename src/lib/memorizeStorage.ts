/* Where Memorize keeps its place between visits: this browser's localStorage.

   A session is the learner's own scratch state — which question is next, how
   many slips each card has had. It changes on every answer and only matters on
   the device it is being played on, so it stays local rather than costing a
   Firestore write per answer. What a session LEARNS (Studied / Mastered) is
   real progress and goes to Firestore through useCardProgress. */
import { DEFAULT_MEMORIZE_SETTINGS, type MemorizeSettings } from '@/lib/memorizeSession';

const SETTINGS_KEY = 'wordaround.memorize.settings';
const sessionKey = (uid: string, setId: string) => `wordaround.memorize.session.${uid}.${setId}`;

const storage = (): Storage | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked storage (some private modes)
  }
};

export const loadMemorizeSettings = (): MemorizeSettings => {
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_MEMORIZE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<MemorizeSettings>;
    const merged: MemorizeSettings = {
      direction:
        parsed.direction === 'translationToWord' ? 'translationToWord' : 'wordToTranslation',
      choice: typeof parsed.choice === 'boolean' ? parsed.choice : true,
      written: typeof parsed.written === 'boolean' ? parsed.written : true,
      includeMastered: parsed.includeMastered === true,
      sound: parsed.sound === true,
    };
    /* Both steps switched off cannot be played; fall back to both on. */
    return merged.choice || merged.written ? merged : { ...merged, choice: true, written: true };
  } catch {
    return DEFAULT_MEMORIZE_SETTINGS;
  }
};

export const saveMemorizeSettings = (settings: MemorizeSettings): void => {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* full or blocked — settings simply will not persist */
  }
};

/** The raw saved session; restoreSession() validates it against the set. */
export const loadMemorizeSession = (uid: string, setId: string): unknown => {
  try {
    const raw = storage()?.getItem(sessionKey(uid, setId));
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
};

export const saveMemorizeSession = (uid: string, setId: string, session: unknown): void => {
  try {
    storage()?.setItem(sessionKey(uid, setId), JSON.stringify(session));
  } catch {
    /* see saveMemorizeSettings */
  }
};

export const clearMemorizeSession = (uid: string, setId: string): void => {
  try {
    storage()?.removeItem(sessionKey(uid, setId));
  } catch {
    /* nothing to clear */
  }
};
