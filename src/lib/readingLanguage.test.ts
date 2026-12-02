import { describe, expect, it } from 'vitest';

import { buildFromSetPrompt } from '@/lib/readingFromSets';
import { buildMyTextsPrompt } from '@/lib/readingGenerationService';
import { resolveModeLanguage, sanitizePrefs } from '@/lib/readingLanguagePrefs';
import { READING_MODE_THEME, readingThemeKeyForModeId } from '@/lib/readingTheme';
import { buildSpeedReadingPrompt } from '@/lib/speedReading';
import { buildChoicesPrompt, buildFirstChapterPrompt, buildNextChapterPrompt } from '@/lib/storyMode';
import { detectTextLanguage } from '@/lib/textLanguageDetect';
import {
  MissingLanguageError,
  requireGenerationLanguage,
  TEXT_LANGUAGES,
  textLanguageByIso,
} from '@/lib/textLanguages';

describe('TEXT_LANGUAGES', () => {
  it('has the 30 languages with iso and native names', () => {
    expect(TEXT_LANGUAGES).toHaveLength(30);
    expect(TEXT_LANGUAGES.find((l) => l.id === 'spanish')).toEqual({
      id: 'spanish', iso: 'es', englishName: 'Spanish', nativeName: 'Español',
    });
    expect(textLanguageByIso('uk-UA')?.id).toBe('ukrainian');
  });

  it('requireGenerationLanguage refuses a missing or unknown language', () => {
    expect(requireGenerationLanguage('spanish')).toEqual({ iso: 'es', name: 'Spanish' });
    expect(() => requireGenerationLanguage(undefined)).toThrow(MissingLanguageError);
    expect(() => requireGenerationLanguage('klingon')).toThrow(MissingLanguageError);
  });
});

describe('detectTextLanguage', () => {
  it('reads a Spanish pronoun set', () => {
    expect(detectTextLanguage('yo \n tú \n él \n ella \n nosotros \n vosotros \n ellos')).toBe('spanish');
  });
  it.each([
    ['The cat is sleeping on the sofa and the dog is in the garden.', 'english'],
    ['Der Hund ist im Garten und die Katze schläft auf dem Sofa.', 'german'],
    ['Le chat dort sur le canapé et le chien est dans le jardin.', 'french'],
    ['Кіт спить на дивані, а пес у саду. Це її дім.', 'ukrainian'],
    ['Кошка спит на диване, а собака в саду. Это был дом.', 'russian'],
    ['Kot śpi na kanapie, a pies jest w ogrodzie.', 'polish'],
    ['Η γάτα κοιμάται στον καναπέ.', 'greek'],
  ])('%s → %s', (text, id) => {
    expect(detectTextLanguage(text)).toBe(id);
  });
  it('gives up on too little text', () => {
    expect(detectTextLanguage('x')).toBeNull();
  });
});

const RULE_ES = 'Write the entire text ONLY in Spanish (ISO code "es"). Do not translate the target words.';

describe('prompts carry the language rule', () => {
  it('my texts', () => {
    const p = buildMyTextsPrompt({
      topic: 'cats', languageId: 'spanish', level: 'B1', length: 'short', style: 'casual', focus: 'mainIdea',
    });
    expect(p).toContain('reading passage in Spanish about: cats.');
    expect(p).toContain(RULE_ES);
  });

  it('from sets keeps the words in their original language', () => {
    const p = buildFromSetPrompt({
      vocabulary: { setId: 's', setTitle: 'Basic', words: [{ term: 'yo', translation: 'I' }] },
      targetLanguageId: 'spanish', difficulty: 'A1', length: 'short', generationMode: 'natural', readingFocus: 'mainIdea',
    });
    expect(p).toContain('reading text in Spanish.');
    expect(p).toContain(RULE_ES);
    expect(p).toContain('original form and language');
  });

  it('story start, continuation and choices', () => {
    const config = { languageId: 'spanish', storyType: 'mystery', storyLength: 'multiChapter', difficulty: 'B1' } as const;
    expect(buildFirstChapterPrompt(config)).toContain(RULE_ES);
    expect(buildNextChapterPrompt(config, [], 'Open the door')).toContain(RULE_ES);
    expect(buildChoicesPrompt(config, 'text')).toContain('ONLY in Spanish');
  });

  it('speed', () => {
    expect(buildSpeedReadingPrompt({ target: 'balanced', timer: 'soft', length: 'two' }, 'spanish')).toContain(RULE_ES);
  });

  it('every builder rejects a missing language instead of defaulting to English', () => {
    expect(() =>
      buildMyTextsPrompt({ topic: 'x', languageId: '', level: 'B1', length: 'short', style: 'casual', focus: 'mainIdea' }),
    ).toThrow(MissingLanguageError);
    expect(() => buildSpeedReadingPrompt({ target: 'balanced', timer: 'soft', length: 'two' }, '')).toThrow(
      MissingLanguageError,
    );
  });
});

describe('language preferences', () => {
  it('drops unknown modes and ids', () => {
    expect(
      sanitizePrefs({ languageByMode: { story: 'spanish', speed: 'klingon', other: 'french' }, lastLanguage: 7 }),
    ).toEqual({ languageByMode: { story: 'spanish' } });
  });

  it('mode → last used anywhere → English', () => {
    const prefs = { languageByMode: { story: 'spanish' }, lastLanguage: 'french' };
    expect(resolveModeLanguage(prefs, 'story')).toBe('spanish');
    expect(resolveModeLanguage(prefs, 'speed')).toBe('french');
    expect(resolveModeLanguage({ languageByMode: {} }, 'speed')).toBe('english');
  });
});

describe('READING_MODE_THEME', () => {
  it('maps each mode id to its own colour', () => {
    expect(READING_MODE_THEME[readingThemeKeyForModeId('reading-from-sets')].accent).toBe('var(--color-orange-accent)');
    expect(READING_MODE_THEME[readingThemeKeyForModeId('my-texts')].accent).toBe('var(--color-accent-cyan)');
    expect(READING_MODE_THEME[readingThemeKeyForModeId('story-mode')].accent).toBe('var(--color-accent-rose)');
    expect(READING_MODE_THEME[readingThemeKeyForModeId('speed-reading')].accent).toBe('var(--color-accent-coral)');
    expect(READING_MODE_THEME.fromSets.accentSoft).toBe('color-mix(in srgb, var(--color-orange-accent) 14%, transparent)');
  });
});
