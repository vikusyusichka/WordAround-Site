/* The languages a reading text can be written in — one list for every Reading
   mode (My Texts, From Sets, Story, Speed) and its language picker.

   `id` is the iOS GrammarLanguage raw value ('spanish'), which is what the
   `languageCode` field of a readingItems doc has always held, so docs written
   by iOS and by older web builds keep resolving. `iso` is the ISO 639-1 code
   ('es') the AI prompt, Wikipedia and translation use. The English and native
   names come from the two existing tables rather than a third copy. */
import { ESSAY_LANGUAGES } from '@/lib/essayTypes';
import { APP_LANGUAGES } from '@/lib/languages';

export interface TextLanguage {
  /** iOS-compatible id stored in Firestore, e.g. 'spanish'. */
  id: string;
  /** ISO 639-1 code, e.g. 'es'. */
  iso: string;
  englishName: string;
  nativeName: string;
}

export const TEXT_LANGUAGES: TextLanguage[] = ESSAY_LANGUAGES.map((l) => {
  const iso = l.shortTitle.toLowerCase();
  return {
    id: l.id,
    iso,
    englishName: l.title,
    nativeName: APP_LANGUAGES.find((a) => a.code === iso)?.nativeName ?? l.title,
  };
});

export const DEFAULT_TEXT_LANGUAGE_ID = 'english';

/** Shown as chips before "More" is opened. */
export const POPULAR_TEXT_LANGUAGE_IDS: readonly string[] = [
  'english', 'spanish', 'french', 'german', 'italian', 'portuguese', 'ukrainian', 'polish',
];

export const isTextLanguageId = (id: unknown): id is string =>
  typeof id === 'string' && TEXT_LANGUAGES.some((l) => l.id === id);

export const textLanguageById = (id: string | undefined): TextLanguage =>
  TEXT_LANGUAGES.find((l) => l.id === id) ??
  (TEXT_LANGUAGES.find((l) => l.id === DEFAULT_TEXT_LANGUAGE_ID) as TextLanguage);

export const textLanguageByIso = (iso: string | undefined): TextLanguage | undefined => {
  const needle = (iso ?? '').slice(0, 2).toLowerCase();
  return TEXT_LANGUAGES.find((l) => l.iso === needle);
};

/** Matches English name, native name, id and ISO code. */
export const filterTextLanguages = (query: string): TextLanguage[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) return TEXT_LANGUAGES;
  return TEXT_LANGUAGES.filter(
    (l) =>
      l.englishName.toLowerCase().includes(needle) ||
      l.nativeName.toLowerCase().includes(needle) ||
      l.id.includes(needle) ||
      l.iso === needle,
  );
};

/** What every generator sends along: the language as a code and a name. */
export interface GenerationLanguage {
  iso: string;
  name: string;
}

export class MissingLanguageError extends Error {
  constructor() {
    super('A text language is required to generate a reading.');
    this.name = 'MissingLanguageError';
  }
}

/** Resolve a language id for a generation request. Unlike textLanguageById it
    never falls back to English: generating in the wrong language is the bug
    this guards against, so a missing or unknown id fails before any AI call. */
export const requireGenerationLanguage = (id: string | undefined): GenerationLanguage => {
  if (!isTextLanguageId(id)) throw new MissingLanguageError();
  const lang = textLanguageById(id);
  return { iso: lang.iso, name: lang.englishName };
};

/** The sentence every reading prompt carries. */
export const languageRule = (lang: GenerationLanguage): string =>
  `Write the entire text ONLY in ${lang.name} (ISO code "${lang.iso}"). Do not translate the target words.`;
