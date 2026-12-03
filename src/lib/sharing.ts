/* Who can see a set, folder or test, and the words it can be found by.

   private — only the owner. Nothing is published.
   link    — anyone holding the link can open it; it never shows in search.
   public  — also listed on Discover and the author's page.

   iOS only knows the older `privacy` field ("Private" / "Public"), which never
   did anything. It is still written, so the iPhone shows a sensible label, but
   what actually controls access is whether a shared copy exists. */

export type ShareVisibility = 'private' | 'link' | 'public';

/** The visibilities that publish a copy. */
export type SharedVisibility = Exclude<ShareVisibility, 'private'>;

export const SHARE_VISIBILITIES: readonly ShareVisibility[] = ['private', 'link', 'public'];

export const isSharedVisibility = (value: unknown): value is SharedVisibility =>
  value === 'link' || value === 'public';

/** The iOS `privacy` label for a visibility. iOS has no "by link". */
export const privacyLabelFor = (visibility: ShareVisibility): 'Private' | 'Public' =>
  visibility === 'public' ? 'Public' : 'Private';

/** Short path prefixes for shared pages: /s/ sets, /f/ folders, /t/ tests. */
export type SharePathKind = 's' | 'f' | 't';

export const sharePath = (kind: SharePathKind, id: string): string =>
  `/${kind}/${encodeURIComponent(id)}`;

export const shareUrl = (kind: SharePathKind, id: string, origin: string): string =>
  `${origin}${sharePath(kind, id)}`;

// MARK: - Search tokens

/* Firestore cannot search text. Each shared item instead stores the words of
   its title as tokens — every word, and every beginning of a word from two
   letters on — so "spa", "span" and "spanish" all find "Spanish verbs" with a
   single array-contains query. */

const MIN_TOKEN = 2;
const MAX_TOKEN = 15;
const MAX_TOKENS = 200;

/** Lowercase, with accents taken off Latin letters (é → e, ñ → n). Letters
    such as й, ї and ё are letters of their own alphabet, so they stay. */
export const normalizeSearchText = (text: string): string =>
  text
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC');

export const searchWords = (text: string): string[] =>
  normalizeSearchText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= MIN_TOKEN);

export const buildSearchTokens = (...texts: string[]): string[] => {
  const tokens = new Set<string>();
  for (const word of texts.flatMap(searchWords)) {
    const capped = word.slice(0, MAX_TOKEN);
    for (let length = MIN_TOKEN; length <= capped.length; length += 1) {
      tokens.add(capped.slice(0, length));
      if (tokens.size >= MAX_TOKENS) return [...tokens];
    }
  }
  return [...tokens];
};

/**
 * The one token to query Firestore with for what the user typed: the longest
 * word, since it narrows the results most. The rest of the words are matched
 * on the results with `matchesSearch`. Null when there is nothing to search.
 */
export const searchTokenForQuery = (query: string): string | null => {
  const words = searchWords(query);
  if (words.length === 0) return null;
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
  return longest.slice(0, MAX_TOKEN);
};

/** True when every word typed starts some word of `text`. */
export const matchesSearch = (text: string, query: string): boolean => {
  const wanted = searchWords(query);
  if (wanted.length === 0) return true;
  const have = searchWords(text);
  return wanted.every((w) => have.some((h) => h.startsWith(w.slice(0, MAX_TOKEN))));
};
