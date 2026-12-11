/* A tab that stays open across a deploy is running the previous build. Each
   screen's code lives in its own file named after a hash of its contents, so
   when that tab opens a screen it has not loaded yet it asks for a file the new
   deploy may not have — or that is still reaching this edge of the CDN — and
   the import fails with "Failed to fetch dynamically imported module".

   Reloading fixes it: the fresh page comes from the new build and asks for the
   new files. So on that error the app reloads by itself rather than showing an
   error screen. In the first minute after a deploy the new files may not have
   reached this edge yet, so one reload is not always enough (QA saw exactly
   that): it tries a few times, waiting longer each time. The limit is the
   important part — if the file really is missing, every reload fails the same
   way, and reloading without end would loop forever. After the last try the
   error shows instead. */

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

/* Stored as "<time of the last reload>:<reloads so far>". */
export const STALE_RELOAD_KEY = 'wa.staleBuildReloadAt';

/** How long to wait before each reload of one series: the first at once,
    then longer, ~35 s in all — enough for a deploy to reach every edge. */
export const STALE_RELOAD_DELAYS_MS = [0, 4_000, 10_000, 20_000] as const;

/** A reload this recent belongs to the same series; an older one was a
    previous deploy, and a new series starts. */
export const STALE_RELOAD_WINDOW_MS = 60_000;

/* Decided once per page load. React may render the error screen more than
   once (StrictMode does it on purpose); the second render must not read the
   record the first one just wrote and change its mind. */
let decidedThisLoad: number | null | undefined;

/** How long to wait before reloading to pick up the new build, or null when
    the tries are used up (show the error). Records the attempt. */
export const claimStaleBuildReload = (
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = globalThis.sessionStorage,
  now: number = Date.now(),
): number | null => {
  if (decidedThisLoad !== undefined) return decidedThisLoad;
  try {
    if (!storage) return (decidedThisLoad = null);
    const [lastText, countText] = (storage.getItem(STALE_RELOAD_KEY) ?? '').split(':');
    const last = Number(lastText) || 0;
    /* A record from before tries were counted stands for one reload. */
    const sameSeries = now - last < STALE_RELOAD_WINDOW_MS;
    const done = sameSeries ? Number(countText ?? 1) || 1 : 0;
    const delay = STALE_RELOAD_DELAYS_MS[done];
    if (delay === undefined) return (decidedThisLoad = null);
    /* Recorded as of the reload itself, so the wait does not eat the window. */
    storage.setItem(STALE_RELOAD_KEY, `${now + delay}:${done + 1}`);
    return (decidedThisLoad = delay);
  } catch {
    /* No storage (private mode, blocked site data): without a record of the
       last attempt there is no guard against a loop, so do not reload. */
    return (decidedThisLoad = null);
  }
};

/** Tests only. */
export const resetStaleBuildDecision = () => {
  decidedThisLoad = undefined;
};
