/* Where to send someone once they are signed in.

   A signed-out visitor who opens a link to a signed-in page (a shared set, a
   class invite, a test) is bounced to sign-in. Without this they always landed
   on /home afterwards and the link was lost.

   The intent lives in localStorage rather than in the URL because the trip to
   "signed in" can cross a Google full-page redirect, a magic-link email opened
   in another tab, or an email verification — none of which carry our search
   params along. It is consumed once, by the signed-in layout, so every way of
   signing in ends up in the same place without each screen knowing about it. */

const STORAGE_KEY = 'wa.returnTo';

/** After a day the intent is stale: whoever signs in next came for something else. */
export const RETURN_TO_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/* Never worth returning to: the auth flow itself, and pages that are where a
   signed-in person lands anyway. */
const BLOCKED_PREFIXES = ['/auth', '/verify-email', '/onboarding'];
const DEFAULT_LANDINGS = ['/', '/home'];

/* Any origin works here: it only lets URL() resolve a path so we can check
   that the result did not escape to another host. */
const BASE = 'https://wordaround.invalid';

/**
 * Returns `raw` as a same-site path (pathname + search + hash) when it is safe
 * and worth returning to, else null. Rejects other origins, protocol-relative
 * `//host` and `/\host` tricks, the auth screens and the default landing pages.
 */
export const safeReturnPath = (raw: unknown): string | null => {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  if (raw.startsWith('//') || raw.startsWith('/\\')) return null;

  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;

  const path = url.pathname;
  if (DEFAULT_LANDINGS.includes(path)) return null;
  if (BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return null;
  }
  return `${path}${url.search}${url.hash}`;
};

interface StoredReturnTo {
  path: string;
  at: number;
}

/** Remembers where to go after sign-in. Unsafe or pointless paths are ignored. */
export const rememberReturnTo = (raw: string, now: number = Date.now()): void => {
  const path = safeReturnPath(raw);
  if (!path) return;
  try {
    const value: StoredReturnTo = { path, at: now };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* Storage full or blocked: the visitor just lands on /home, as before. */
  }
};

export const forgetReturnTo = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to forget */
  }
};

/** The remembered path, if one is waiting and still fresh. Does not clear it. */
export const peekReturnTo = (now: number = Date.now()): string | null => {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<StoredReturnTo>;
    if (typeof parsed.at !== 'number' || now - parsed.at > RETURN_TO_MAX_AGE_MS) return null;
    /* Re-check: localStorage is writable by anything running on the page. */
    return safeReturnPath(parsed.path);
  } catch {
    return null;
  }
};

/** Reads and clears the remembered path. Stale or broken entries are cleared too. */
export const takeReturnTo = (now: number = Date.now()): string | null => {
  const path = peekReturnTo(now);
  forgetReturnTo();
  return path;
};
