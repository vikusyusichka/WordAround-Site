/* Remembers which set the learner opened last, so the home screen can offer
   it back under "Continue learning". Only the id is stored — the set itself is
   read from the sets query, so a renamed or deleted set can never go stale
   here. In this browser, one per signed-in account (see accountScope). */
import { accountKey } from '@/lib/accountScope';

const STORAGE_KEY = 'wa.lastOpenedSet';

export const recordOpenedSet = (setId: string): void => {
  if (!setId) return;
  try {
    localStorage.setItem(accountKey(STORAGE_KEY), setId);
  } catch {
    /* storage full/unavailable — this is a convenience, never a blocker */
  }
};

export const lastOpenedSetId = (): string | null => {
  try {
    return localStorage.getItem(accountKey(STORAGE_KEY));
  } catch {
    return null;
  }
};
