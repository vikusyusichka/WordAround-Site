/* A tab that stays open across a deploy is running the previous build. Each
   screen's code lives in its own file named after a hash of its contents, so
   when that tab opens a screen it has not loaded yet it asks for a file the new
   deploy may not have — or that is still reaching this edge of the CDN — and
   the import fails with "Failed to fetch dynamically imported module".

   Reloading fixes it: the fresh page comes from the new build and asks for the
   new files. So on that error the app reloads once by itself rather than
   showing an error screen. "Once" is the important part — if the file really
   is missing, a reload would fail the same way, and reloading again would loop
   forever. A second failure within the window shows the error instead. */

/** Each browser words a failed dynamic import differently. */
const STALE_BUILD_MESSAGES = [
  'Failed to fetch dynamically imported module', // Chrome, Edge
  'error loading dynamically imported module', // Firefox
  'Importing a module script failed', // Safari
  'Unable to preload CSS', // Vite, when a screen's stylesheet is the missing file
];

export const isStaleBuildError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return STALE_BUILD_MESSAGES.some((m) => message.toLowerCase().includes(m.toLowerCase()));
};

export const STALE_RELOAD_KEY = 'wa.staleBuildReloadAt';

/** A reload this recent means the last one did not help. */
export const STALE_RELOAD_WINDOW_MS = 15_000;

/* Decided once per page load. React may render the error screen more than
   once (StrictMode does it on purpose); the second render must not read the
   timestamp the first one just wrote and change its mind. */
let decidedThisLoad: boolean | null = null;

/** True when the page should reload to pick up the new build. Records the
    attempt, so it answers true at most once per window. */
export const claimStaleBuildReload = (
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = globalThis.sessionStorage,
  now: number = Date.now(),
): boolean => {
  if (decidedThisLoad !== null) return decidedThisLoad;
  try {
    if (!storage) return (decidedThisLoad = false);
    const last = Number(storage.getItem(STALE_RELOAD_KEY) ?? 0);
    if (now - last < STALE_RELOAD_WINDOW_MS) return (decidedThisLoad = false);
    storage.setItem(STALE_RELOAD_KEY, String(now));
    return (decidedThisLoad = true);
  } catch {
    /* No storage (private mode, blocked site data): without a record of the
       last attempt there is no guard against a loop, so do not reload. */
    return (decidedThisLoad = false);
  }
};

/** Tests only. */
export const resetStaleBuildDecision = () => {
  decidedThisLoad = null;
};
