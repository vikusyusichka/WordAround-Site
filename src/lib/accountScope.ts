/* Which account this browser is signed in as, for the things kept in
   localStorage rather than Firestore: the practice log, today's goal, the last
   set and the last note opened. Those used to sit under one key for the whole
   browser, so after a teacher signed out and a student signed in on the same
   computer, the student's Home showed the teacher's last note and the
   teacher's practice minutes (QA). Each account now gets its own key.

   The session store sets the account; the storage modules only ask for a key.
   Kept free of Firebase so those modules stay plain and testable. */

let activeUid: string | null = null;

/* The keys that used to be shared by the whole browser. */
const LEGACY_TO_ADOPT = ['wa.dailyPracticeStats', 'wa.dailyGoal'];
const LEGACY_TO_DROP = [
  'grammarNotes.review.recentlyOpenedNotes',
  'grammarNotes.review.recentlyEditedNotes',
  'grammarNotes.reviewNewToday',
  'wa.lastOpenedSet',
];

/** Called by the session store whenever the signed-in account changes. */
export const setActiveAccount = (uid: string | null): void => {
  activeUid = uid;
  if (!uid) return;
  LEGACY_TO_ADOPT.forEach(adoptLegacy);
  LEGACY_TO_DROP.forEach(dropLegacy);
};

export const activeAccount = (): string | null => activeUid;

/** `base` for the signed-in account. Signed out (or in a unit test) it is a
    key of its own that no account ever reads. */
export const accountKey = (base: string): string => `${base}:${activeUid ?? 'anon'}`;

/** Moves data saved under the old browser-wide key to the signed-in account,
    once, then removes the old key so no other account can pick it up. Only for
    numbers that are the user's own progress (the practice log, today's goal):
    on a browser one person uses it keeps their streak; on a shared one the
    first account to open Home takes the mixed history once. Anything that
    shows another person's content (a note title) is dropped instead — see
    `dropLegacy`. */
export const adoptLegacy = (base: string): void => {
  if (!activeUid) return;
  try {
    const legacy = localStorage.getItem(base);
    if (legacy === null) return;
    const scoped = accountKey(base);
    if (localStorage.getItem(scoped) === null) localStorage.setItem(scoped, legacy);
    localStorage.removeItem(base);
  } catch {
    /* storage blocked — nothing to move */
  }
};

/** Removes data saved under the old browser-wide key without giving it to
    anyone. */
export const dropLegacy = (base: string): void => {
  try {
    localStorage.removeItem(base);
  } catch {
    /* nothing to remove */
  }
};
