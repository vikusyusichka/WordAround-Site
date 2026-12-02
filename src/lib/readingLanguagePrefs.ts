/* Remembers the text language last picked in each Reading mode.

   Stored on the user's profile doc as
     users/{uid}.readingPreferences = {
       languageByMode: { myTexts?: 'spanish', fromSets?: …, story?: …, speed?: … },
       lastLanguage: 'spanish',
     }
   (merge-written, so the profile fields iOS owns are untouched), and mirrored
   in localStorage so the picker is right on the first paint and still works
   when Firestore cannot be reached. */
import { getDoc, setDoc } from 'firebase/firestore';

import { isTextLanguageId } from '@/lib/textLanguages';
import { userDoc } from '@/lib/userProfileService';
import type { ReadingThemeKey } from '@/lib/readingTheme';

export interface ReadingLanguagePrefs {
  languageByMode: Partial<Record<ReadingThemeKey, string>>;
  lastLanguage?: string;
}

const STORAGE_KEY = 'wa.reading.languagePrefs.v1';
const MODES: ReadingThemeKey[] = ['myTexts', 'fromSets', 'story', 'speed'];

/** Keep only known modes with known language ids. */
export const sanitizePrefs = (raw: unknown): ReadingLanguagePrefs => {
  const prefs: ReadingLanguagePrefs = { languageByMode: {} };
  if (!raw || typeof raw !== 'object') return prefs;
  const obj = raw as { languageByMode?: unknown; lastLanguage?: unknown };
  if (obj.languageByMode && typeof obj.languageByMode === 'object') {
    const byMode = obj.languageByMode as Record<string, unknown>;
    for (const mode of MODES) {
      const id = byMode[mode];
      if (isTextLanguageId(id)) prefs.languageByMode[mode] = id;
    }
  }
  if (isTextLanguageId(obj.lastLanguage)) prefs.lastLanguage = obj.lastLanguage;
  return prefs;
};

export const readLocalPrefs = (): ReadingLanguagePrefs => {
  try {
    return sanitizePrefs(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return { languageByMode: {} };
  }
};

const writeLocalPrefs = (prefs: ReadingLanguagePrefs) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode / quota — the Firestore copy still holds it */
  }
};

export const fetchRemotePrefs = async (uid: string): Promise<ReadingLanguagePrefs | null> => {
  const snap = await getDoc(userDoc(uid));
  if (!snap.exists()) return null;
  const raw: unknown = snap.get('readingPreferences');
  return raw ? sanitizePrefs(raw) : null;
};

/** Default for a mode: its own last language, then the last one used in any
    Reading mode, then English. */
export const resolveModeLanguage = (prefs: ReadingLanguagePrefs, mode: ReadingThemeKey): string =>
  prefs.languageByMode[mode] ?? prefs.lastLanguage ?? 'english';

export const saveModeLanguage = async (
  uid: string | null | undefined,
  mode: ReadingThemeKey,
  languageId: string,
): Promise<void> => {
  if (!isTextLanguageId(languageId)) return;
  const local = readLocalPrefs();
  writeLocalPrefs({
    languageByMode: { ...local.languageByMode, [mode]: languageId },
    lastLanguage: languageId,
  });
  if (!uid) return;
  await setDoc(
    userDoc(uid),
    { readingPreferences: { languageByMode: { [mode]: languageId }, lastLanguage: languageId } },
    { merge: true },
  );
};
