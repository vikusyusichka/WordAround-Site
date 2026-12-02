/* The text language of a Reading mode's setup screen: starts from what the
   learner picked last time in this mode (localStorage at once, Firestore when
   it answers), and remembers every manual pick.

   `suggest` lets a screen propose a language of its own (From Sets: the
   language of the chosen set; My Texts: the language detected in pasted
   text). A suggestion only applies while the learner has not picked a
   language by hand on this visit. */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  fetchRemotePrefs,
  readLocalPrefs,
  resolveModeLanguage,
  saveModeLanguage,
} from '@/lib/readingLanguagePrefs';
import type { ReadingThemeKey } from '@/lib/readingTheme';

export interface ReadingLanguageState {
  languageId: string;
  /** A manual pick from the picker — remembered for this mode. */
  pick: (id: string) => void;
  /** An automatic choice; ignored once the learner has picked by hand. */
  suggest: (id: string) => void;
  /** True once the learner has picked by hand on this visit. */
  isManual: boolean;
  /** Forget the manual pick, so suggestions apply again. */
  resetManual: () => void;
}

export const useReadingLanguage = (
  mode: ReadingThemeKey,
  uid: string | null | undefined,
): ReadingLanguageState => {
  const [languageId, setLanguageId] = useState(() => resolveModeLanguage(readLocalPrefs(), mode));
  const [isManual, setIsManual] = useState(false);
  const manualRef = useRef(false);
  const suggestedRef = useRef(false);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchRemotePrefs(uid)
      .then((prefs) => {
        if (cancelled || !prefs || manualRef.current || suggestedRef.current) return;
        setLanguageId(resolveModeLanguage(prefs, mode));
      })
      .catch(() => {
        /* offline / rules — the localStorage copy already applied */
      });
    return () => {
      cancelled = true;
    };
  }, [uid, mode]);

  const pick = useCallback(
    (id: string) => {
      manualRef.current = true;
      setIsManual(true);
      setLanguageId(id);
      void saveModeLanguage(uid, mode, id).catch(() => {});
    },
    [uid, mode],
  );

  const suggest = useCallback((id: string) => {
    if (manualRef.current) return;
    suggestedRef.current = true;
    setLanguageId(id);
  }, []);

  const resetManual = useCallback(() => {
    manualRef.current = false;
    setIsManual(false);
  }, []);

  return { languageId, pick, suggest, isManual, resetManual };
};
